import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CxsButtonComponent,
  CxsDatepickerComponent,
  CxsDialogComponent,
  CxsFileInputComponent,
  CxsInputComponent,
  CxsRadioChipGroupComponent,
  CxsRadioChipOption,
  CxsSelectComponent,
  CxsTextareaComponent,
  CxsToggleComponent,
} from 'cerxos-ui';

import { ListKind, PlannerListItem } from '../../../core/models/planner.models';
import { FileUploadService } from '../../../core/services/file-upload.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import {
  AISLE_OPTIONS,
  BUCKET_CATEGORIES,
  DraftErrors,
  draftFromItem,
  emptyDraft,
  fieldsFromDraft,
  ItemDraft,
  PRIORITIES,
  usesQuantity,
  validateDraft,
} from '../list-utils';
import { IMAGE_ACCEPT, MAX_IMAGE_BYTES, usesImage } from '../list-images';

/**
 * Adds an item with all its fields, or edits an existing one, showing only the fields for the
 * list's kind. It renders open; the parent mounts it to open and unmounts it on `saved` or
 * `dismissed`. A failed save keeps it open with the entered values.
 *
 * Wishlist and bucket items can have a picture: choosing one uploads it to FileService straight
 * away and shows it, and saving sends its id. Uploads that end up unused (replaced or removed
 * before saving, or left behind by Cancel) are deleted; the saved picture is only ever replaced
 * through the item, and PlannerService deletes the old file.
 */
@Component({
  selector: 'app-item-editor-dialog',
  standalone: true,
  imports: [
    FormsModule,
    CxsDialogComponent,
    CxsFileInputComponent,
    CxsInputComponent,
    CxsTextareaComponent,
    CxsSelectComponent,
    CxsDatepickerComponent,
    CxsRadioChipGroupComponent,
    CxsToggleComponent,
    CxsButtonComponent,
  ],
  templateUrl: './item-editor-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemEditorDialogComponent implements OnInit {
  private readonly listService = inject(ListService);
  private readonly itemService = inject(ListItemService);
  private readonly fileService = inject(FileUploadService);
  /** Pictures uploaded while this editor is open that are not saved on the item yet. */
  private readonly unsavedUploads = new Set<number>();

  readonly listId = input.required<number>();
  readonly kind = input.required<ListKind>();
  /** The item to edit; leave unset to add a new item. */
  readonly item = input<PlannerListItem | null>(null);
  /** Currency preselected for new prices. */
  readonly defaultCurrency = input('MYR');

  readonly saved = output<PlannerListItem>();
  readonly dismissed = output<void>();

  readonly draft = signal<ItemDraft>(emptyDraft());
  readonly errors = signal<DraftErrors>({});
  readonly isSaving = signal(false);
  readonly error = signal<string | null>(null);
  readonly isUploading = signal(false);
  readonly imageError = signal<string | null>(null);
  private readonly fileInput = viewChild(CxsFileInputComponent);

  readonly isEdit = computed(() => this.item() !== null);
  readonly showQuantity = computed(() => usesQuantity(this.kind()));
  readonly isWishlist = computed(() => this.kind() === 'wishlist');
  readonly isBucket = computed(() => this.kind() === 'bucket');
  readonly isGrocery = computed(() => this.kind() === 'grocery');
  readonly showImage = computed(() => usesImage(this.kind()));
  readonly imageAccept = IMAGE_ACCEPT;
  readonly maxImageBytes = MAX_IMAGE_BYTES;

  readonly priorityOptions: readonly CxsRadioChipOption[] = PRIORITIES.map((p) => ({
    label: p.label,
    value: p.value,
    tone: p.value === 'high' ? 'danger' : p.value === 'medium' ? 'primary' : 'neutral',
  }));
  readonly categories = BUCKET_CATEGORIES;
  readonly aisles = AISLE_OPTIONS;

  ngOnInit(): void {
    const item = this.item();
    this.draft.set(item ? draftFromItem(item, this.defaultCurrency()) : emptyDraft(this.defaultCurrency()));
  }

  update<K extends keyof ItemDraft>(key: K, value: ItemDraft[K] | null | undefined): void {
    this.draft.update((draft) => ({ ...draft, [key]: value ?? '' }));
    if (this.errors()[key]) {
      this.errors.update((errors) => ({ ...errors, [key]: undefined }));
    }
  }

  /** Uploads a chosen picture and shows it; the item keeps its old picture until saved. */
  onImageChosen(file: File | null): void {
    if (!file) {
      return;
    }
    this.imageError.set(null);
    this.isUploading.set(true);
    this.fileService.upload(file).subscribe({
      next: (uploaded) => {
        this.isUploading.set(false);
        this.setImage(uploaded.id, uploaded.url);
        this.unsavedUploads.add(uploaded.id);
      },
      error: () => {
        this.isUploading.set(false);
        this.imageError.set("Couldn't upload the picture. Please try again.");
        // Drop the preview of the file that failed, so the saved picture shows again.
        this.fileInput()?.writeValue(null);
      },
    });
  }

  onImageCleared(): void {
    this.imageError.set(null);
    this.setImage(null, null);
  }

  /** Closes without saving, deleting any picture uploaded in this editor. */
  dismiss(): void {
    this.discardUnsavedUploads();
    this.dismissed.emit();
  }

  save(): void {
    if (this.isSaving() || this.isUploading()) {
      return;
    }
    const kind = this.kind();
    const errors = validateDraft(kind, this.draft());
    this.errors.set(errors);
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    const fields = fieldsFromDraft(kind, this.draft());
    const item = this.item();
    this.error.set(null);
    this.isSaving.set(true);

    const request = item
      ? this.itemService.updateItem(item.id, fields)
      : this.listService.addItem(this.listId(), fields);

    request.subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.discardUnsavedUploads(result.imageFileId);
        this.saved.emit(result);
      },
      error: () => {
        this.isSaving.set(false);
        this.error.set(item ? "Couldn't save the item. Please try again." : "Couldn't add the item. Please try again.");
      },
    });
  }

  private setImage(imageFileId: number | null, imageUrl: string | null): void {
    const previous = this.draft().imageFileId;
    if (previous !== null && previous !== imageFileId && this.unsavedUploads.has(previous)) {
      this.unsavedUploads.delete(previous);
      this.fileService.discard(previous).subscribe();
    }
    this.draft.update((draft) => ({ ...draft, imageFileId, imageUrl }));
  }

  private discardUnsavedUploads(keep: number | null = null): void {
    for (const id of this.unsavedUploads) {
      if (id !== keep) {
        this.fileService.discard(id).subscribe();
      }
    }
    this.unsavedUploads.clear();
  }
}
