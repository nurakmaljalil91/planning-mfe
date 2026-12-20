import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Observable } from 'rxjs';
import {
  CxsAccordionComponent,
  CxsAccordionItemComponent,
  CxsActionMenuComponent,
  CxsActionMenuItem,
  CxsBadgeComponent,
  CxsButtonComponent,
  CxsInputComponent,
  CxsRadioChipGroupComponent,
} from 'cerxos-ui';

import { PlannerList, PlannerListItem } from '../../../core/models/planner.models';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import { isOthersList } from '../../../core/utils/current-user';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { GroceryTripComponent } from '../grocery-trip/grocery-trip.component';
import { DoneNoteDialogComponent } from '../done-note-dialog/done-note-dialog.component';
import { ItemEditorDialogComponent } from '../item-editor-dialog/item-editor-dialog.component';
import { ListFormDialogComponent } from '../list-form-dialog/list-form-dialog.component';
import { ListItemCardComponent } from '../list-item-card/list-item-card.component';
import { ListItemRowComponent } from '../list-item-row/list-item-row.component';
import { ListViewPreference } from '../list-view';
import {
  defaultCurrency,
  deleteMessage,
  doneSectionTitle,
  groupByAisle,
  ITEM_TEXT_MAX,
  kindLabel,
  listActionItems,
  movedBackMessage,
  sortItems,
  suggestBoughtItems,
  totalLabels,
  upsertSorted,
  withPending,
} from '../list-utils';
import { ScheduleDialogComponent } from '../schedule-dialog/schedule-dialog.component';
import { ShareControlComponent } from '../share-control/share-control.component';
import { DetailDialog, dialogItem } from './detail-dialog';

/** One list: quick-add, open items, the Done (or Bought) section and kind-specific details. */
@Component({
  selector: 'app-list-detail-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    CxsAccordionComponent,
    CxsAccordionItemComponent,
    CxsActionMenuComponent,
    CxsBadgeComponent,
    CxsButtonComponent,
    CxsInputComponent,
    CxsRadioChipGroupComponent,
    ShareControlComponent,
    ListItemRowComponent,
    ListItemCardComponent,
    ListFormDialogComponent,
    ConfirmDialogComponent,
    GroceryTripComponent,
    ItemEditorDialogComponent,
    DoneNoteDialogComponent,
    ScheduleDialogComponent,
  ],
  templateUrl: './list-detail-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListDetailPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly listService = inject(ListService);
  private readonly itemService = inject(ListItemService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly listId = signal(0);
  readonly list = signal<PlannerList | null>(null);
  readonly items = signal<PlannerListItem[]>([]);
  readonly isLoading = signal(true);
  readonly notFound = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly statusMessage = signal<string | null>(null);
  readonly quickAddText = signal('');
  readonly doneExpanded = signal(false);
  readonly dialog = signal<DetailDialog | null>(null);
  readonly isDeleting = signal(false);
  readonly deleteError = signal<string | null>(null);
  /** Checked state shown while a check or uncheck is saving or waiting for a done note. */
  readonly pendingChecked = signal<ReadonlyMap<number, boolean>>(new Map());
  /** List or grid for wishlists and bucket lists; remembered per list in this browser. */
  readonly viewPreference = new ListViewPreference(() => this.kind());

  readonly kind = computed(() => this.list()?.kind ?? 'general');
  readonly openItems = computed(() => this.items().filter((i) => !i.isChecked));
  readonly doneItems = computed(() => this.items().filter((i) => i.isChecked));
  readonly isGrocery = computed(() => this.kind() === 'grocery');
  private readonly groceryTrip = viewChild(GroceryTripComponent);
  readonly aisleGroups = computed(() => (this.isGrocery() ? groupByAisle(this.openItems()) : []));
  readonly suggestions = computed(() => this.isGrocery() ? suggestBoughtItems(this.items(), this.quickAddText()) : []);
  readonly doneTitle = computed(() => `${doneSectionTitle(this.kind())} (${this.doneItems().length})`);
  readonly totals = computed(() => (this.kind() === 'wishlist' ? totalLabels(this.list()?.unboughtTotals) : []));
  readonly currency = computed(() => defaultCurrency(this.items(), this.list()?.unboughtTotals));
  readonly listActions = computed(() => listActionItems(this.kind(), this.list()?.isArchived ?? false));

  readonly editItemTarget = computed(() => dialogItem(this.dialog(), 'edit-item'));
  readonly deleteItemTarget = computed(() => dialogItem(this.dialog(), 'delete-item'));
  readonly doneNoteTarget = computed(() => dialogItem(this.dialog(), 'done-note'));
  readonly scheduleTarget = computed(() => dialogItem(this.dialog(), 'schedule'));

  readonly kindLabel = kindLabel;
  readonly deleteMessage = deleteMessage;
  readonly textMax = ITEM_TEXT_MAX;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.listId.set(Number(params.get('id')));
      this.viewPreference.restore(this.listId());
      this.load();
    });
  }

  load(): void {
    const id = this.listId();
    this.isLoading.set(true);
    this.notFound.set(false);
    this.loadError.set(null);
    this.dialog.set(null);

    if (!Number.isInteger(id) || id <= 0) {
      this.notFound.set(true);
      this.isLoading.set(false);
      return;
    }

    forkJoin({ list: this.listService.getList(id), items: this.listService.getItems(id) }).subscribe({
      next: ({ list, items }) => {
        if (isOthersList(list)) {
          return void this.router.navigate(['../shared', id], { relativeTo: this.route, replaceUrl: true });
        }
        this.list.set(list);
        this.items.set(sortItems(items));
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403)) {
          this.notFound.set(true);
        } else {
          this.loadError.set("Couldn't load this list.");
        }
        this.isLoading.set(false);
      },
    });
  }

  // --- Items -------------------------------------------------------------------------------

  quickAdd(): void {
    const text = this.quickAddText().trim();
    if (!text || text.length > this.textMax) {
      return;
    }
    // Clear straight away so the next item can be typed while this one saves.
    this.quickAddText.set('');
    this.actionError.set(null);
    this.statusMessage.set(null);

    this.listService.addItem(this.listId(), { text }).subscribe({
      next: (item) => {
        this.items.update((items) => upsertSorted(items, item));
        if (item.reused) {
          this.statusMessage.set(movedBackMessage(item));
        }
        this.refreshList();
      },
      error: () => {
        this.actionError.set(`Couldn't add "${text}". Please try again.`);
        if (!this.quickAddText()) {
          this.quickAddText.set(text);
        }
      },
    });
  }

  /** Puts a bought item back on the list from a quick-add suggestion, keeping the add field ready. */
  pickSuggestion(item: PlannerListItem): void {
    this.quickAddText.set('');
    this.host.nativeElement.querySelector<HTMLInputElement>('[data-testid="quick-add"] input')?.focus();
    this.onCheckedChange(item, false);
  }

  onTripStarted(items: PlannerListItem[]): void {
    this.actionError.set(null);
    this.items.set(sortItems(items));
    this.refreshList();
  }

  onDoneCleared(): void {
    this.items.update((items) => items.filter((i) => !i.isChecked || i.isStaple));
    this.refreshList();
  }

  displayChecked(item: PlannerListItem): boolean {
    return this.pendingChecked().get(item.id) ?? item.isChecked;
  }

  isBusy(item: PlannerListItem): boolean {
    return this.pendingChecked().has(item.id);
  }

  onCheckedChange(item: PlannerListItem, checked: boolean): void {
    if (this.isBusy(item) || checked === item.isChecked) {
      return;
    }
    this.actionError.set(null);
    this.statusMessage.set(null);
    this.setPending(item.id, checked);
    // Render the pending state now, so reverting it later is a real change for the checkbox.
    this.changeDetector.detectChanges();

    if (checked && this.kind() === 'bucket') {
      this.dialog.set({ type: 'done-note', item });
      return;
    }
    this.saveChecked(item, checked);
  }

  onDoneNote(item: PlannerListItem, note: string | null): void {
    this.dialog.set(null);
    this.saveChecked(item, true, note);
  }

  cancelDoneNote(item: PlannerListItem): void {
    this.dialog.set(null);
    this.setPending(item.id, undefined);
  }

  onItemSaved(item: PlannerListItem): void {
    this.dialog.set(null);
    this.items.update((items) => upsertSorted(items, item));
    this.refreshList();
  }

  onScheduled(item: PlannerListItem): void {
    this.dialog.set(null);
    this.items.update((items) => upsertSorted(items, item));
  }

  confirmDeleteItem(item: PlannerListItem): void {
    this.runDelete(this.itemService.deleteItem(item.id), item.text, () => {
      this.items.update((items) => items.filter((i) => i.id !== item.id));
      this.refreshList();
    });
  }

  openItemDialog(type: 'edit-item' | 'delete-item' | 'schedule', item: PlannerListItem): void {
    this.actionError.set(null);
    this.deleteError.set(null);
    this.dialog.set({ type, item });
  }

  openAddItem(): void {
    this.dialog.set({ type: 'add-item' });
  }

  // --- List --------------------------------------------------------------------------------

  onListAction(action: CxsActionMenuItem): void {
    const list = this.list();
    if (!list) {
      return;
    }
    this.actionError.set(null);
    switch (action.value) {
      case 'edit':
        this.dialog.set({ type: 'edit-list' });
        break;
      case 'archive':
      case 'unarchive':
        this.setArchived(list, action.value === 'archive');
        break;
      case 'delete':
        this.deleteError.set(null);
        this.dialog.set({ type: 'delete-list' });
        break;
      case 'new-trip':
        this.groceryTrip()?.startNewTrip();
        break;
      case 'clear-done':
        this.groceryTrip()?.openClearDone();
        break;
    }
  }

  onListSaved(list: PlannerList): void {
    this.dialog.set(null);
    this.list.set(list);
  }

  confirmDeleteList(list: PlannerList): void {
    this.runDelete(this.listService.deleteList(list.id), list.name, () => this.backToLists());
  }

  closeDialog(): void {
    this.dialog.set(null);
  }

  // --- Helpers -----------------------------------------------------------------------------

  /** Runs a confirmed delete of [name], closing its dialog on success or showing why it failed. */
  private runDelete(request: Observable<unknown>, name: string, done: () => void): void {
    this.isDeleting.set(true);
    this.deleteError.set(null);
    request.subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.dialog.set(null);
        done();
      },
      error: () => {
        this.isDeleting.set(false);
        this.deleteError.set(`Couldn't delete "${name}". Please try again.`);
      },
    });
  }

  private saveChecked(item: PlannerListItem, checked: boolean, doneNote?: string | null): void {
    const request = checked
      ? this.itemService.checkItem(item.id, doneNote)
      : this.itemService.uncheckItem(item.id);
    request.subscribe({
      next: (updated) => {
        this.setPending(item.id, undefined);
        this.items.update((items) => upsertSorted(items, updated));
        if (!checked && this.isGrocery()) {
          this.statusMessage.set(movedBackMessage(updated));
        }
        this.refreshList();
      },
      error: () => {
        this.setPending(item.id, undefined);
        const verb = checked ? 'check' : 'uncheck';
        this.actionError.set(`Couldn't ${verb} "${item.text}". Please try again.`);
      },
    });
  }

  private setArchived(list: PlannerList, isArchived: boolean): void {
    this.listService.updateList(list.id, { isArchived }).subscribe({
      next: (updated) => {
        if (isArchived) {
          this.backToLists();
        } else {
          this.list.set(updated);
        }
      },
      error: () =>
        this.actionError.set(`Couldn't ${isArchived ? 'archive' : 'unarchive'} "${list.name}". Please try again.`),
    });
  }

  /** Reloads the list for its counts and wishlist totals; the items are already up to date. */
  private refreshList(): void {
    this.listService.getList(this.listId()).subscribe({
      next: (list) => this.list.set(list),
      error: () => undefined,
    });
  }

  private setPending(id: number, checked: boolean | undefined): void {
    this.pendingChecked.update((current) => withPending(current, id, checked));
  }

  private backToLists(): void {
    void this.router.navigate(['..'], { relativeTo: this.route });
  }
}
