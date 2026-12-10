import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CxsButtonComponent,
  CxsDatepickerComponent,
  CxsDialogComponent,
  CxsInputComponent,
  CxsRadioChipGroupComponent,
  CxsRadioChipOption,
  CxsSelectComponent,
  CxsTextareaComponent,
  CxsToggleComponent,
} from 'cerxos-ui';

import { ListKind, PlannerListItem } from '../../../core/models/planner.models';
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

/**
 * Adds an item with all its fields, or edits an existing one, showing only the fields for the
 * list's kind. It renders open; the parent mounts it to open and unmounts it on `saved` or
 * `dismissed`. A failed save keeps it open with the entered values.
 */
@Component({
  selector: 'app-item-editor-dialog',
  standalone: true,
  imports: [
    FormsModule,
    CxsDialogComponent,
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

  readonly isEdit = computed(() => this.item() !== null);
  readonly showQuantity = computed(() => usesQuantity(this.kind()));
  readonly isWishlist = computed(() => this.kind() === 'wishlist');
  readonly isBucket = computed(() => this.kind() === 'bucket');
  readonly isGrocery = computed(() => this.kind() === 'grocery');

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

  save(): void {
    if (this.isSaving()) {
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
        this.saved.emit(result);
      },
      error: () => {
        this.isSaving.set(false);
        this.error.set(item ? "Couldn't save the item. Please try again." : "Couldn't add the item. Please try again.");
      },
    });
  }
}
