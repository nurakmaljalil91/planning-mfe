import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CxsActionMenuComponent,
  CxsActionMenuItem,
  CxsBadgeComponent,
  CxsButtonComponent,
  CxsToggleComponent,
} from 'cerxos-ui';

import { PlannerList } from '../../../core/models/planner.models';
import { ListService } from '../../../core/services/list.service';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { ListFormDialogComponent } from '../list-form-dialog/list-form-dialog.component';
import { kindLabel } from '../list-utils';

type ListDialog =
  | { type: 'create' }
  | { type: 'edit'; list: PlannerList }
  | { type: 'delete'; list: PlannerList };

const ACTIVE_ACTIONS: CxsActionMenuItem[] = [
  { label: 'Rename or change kind', value: 'edit' },
  { label: 'Archive', value: 'archive' },
  { label: 'Delete', value: 'delete', tone: 'danger' },
];

const ARCHIVED_ACTIONS: CxsActionMenuItem[] = [
  { label: 'Unarchive', value: 'unarchive' },
  { label: 'Delete', value: 'delete', tone: 'danger' },
];

/** Overview of the user's lists, with create, edit, archive and delete. */
@Component({
  selector: 'app-lists-page',
  standalone: true,
  imports: [
    RouterLink,
    CxsButtonComponent,
    CxsBadgeComponent,
    CxsActionMenuComponent,
    CxsToggleComponent,
    ListFormDialogComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './lists-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListsPageComponent implements OnInit {
  private readonly listService = inject(ListService);

  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  /** Every list loaded, archived ones included when `showArchived` is on. */
  readonly lists = signal<PlannerList[]>([]);
  readonly showArchived = signal(false);
  readonly dialog = signal<ListDialog | null>(null);
  readonly isDeleting = signal(false);
  readonly deleteError = signal<string | null>(null);

  readonly activeLists = computed(() => this.lists().filter((l) => !l.isArchived));
  readonly archivedLists = computed(() => this.lists().filter((l) => l.isArchived));

  readonly editTarget = computed(() => {
    const dialog = this.dialog();
    return dialog?.type === 'edit' ? dialog.list : null;
  });
  readonly deleteTarget = computed(() => {
    const dialog = this.dialog();
    return dialog?.type === 'delete' ? dialog.list : null;
  });

  readonly activeActions = ACTIVE_ACTIONS;
  readonly archivedActions = ARCHIVED_ACTIONS;
  readonly kindLabel = kindLabel;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.listService.getLists(this.showArchived()).subscribe({
      next: (lists) => {
        this.lists.set(lists);
        this.isLoading.set(false);
      },
      error: () => {
        this.loadError.set("Couldn't load your lists.");
        this.isLoading.set(false);
      },
    });
  }

  onShowArchivedChange(show: boolean): void {
    this.showArchived.set(show);
    this.load();
  }

  openCreate(): void {
    this.dialog.set({ type: 'create' });
  }

  onAction(list: PlannerList, action: CxsActionMenuItem): void {
    this.actionError.set(null);
    switch (action.value) {
      case 'edit':
        this.dialog.set({ type: 'edit', list });
        break;
      case 'archive':
        this.setArchived(list, true);
        break;
      case 'unarchive':
        this.setArchived(list, false);
        break;
      case 'delete':
        this.deleteError.set(null);
        this.dialog.set({ type: 'delete', list });
        break;
    }
  }

  onSaved(saved: PlannerList): void {
    this.dialog.set(null);
    const exists = this.lists().some((l) => l.id === saved.id);
    this.lists.update((lists) =>
      sortLists(exists ? lists.map((l) => (l.id === saved.id ? saved : l)) : [...lists, saved]),
    );
  }

  confirmDelete(list: PlannerList): void {
    this.isDeleting.set(true);
    this.deleteError.set(null);
    this.listService.deleteList(list.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.dialog.set(null);
        this.lists.update((lists) => lists.filter((l) => l.id !== list.id));
      },
      error: () => {
        this.isDeleting.set(false);
        this.deleteError.set(`Couldn't delete "${list.name}". Please try again.`);
      },
    });
  }

  deleteMessage(list: PlannerList): string {
    return `Delete "${list.name}" and all its items? This cannot be undone.`;
  }

  closeDialog(): void {
    this.dialog.set(null);
  }

  private setArchived(list: PlannerList, isArchived: boolean): void {
    this.listService.updateList(list.id, { isArchived }).subscribe({
      next: (updated) => {
        this.lists.update((lists) =>
          isArchived && !this.showArchived()
            ? lists.filter((l) => l.id !== list.id)
            : sortLists(lists.map((l) => (l.id === list.id ? updated : l))),
        );
      },
      error: () =>
        this.actionError.set(
          `Couldn't ${isArchived ? 'archive' : 'unarchive'} "${list.name}". Please try again.`,
        ),
    });
  }
}

/** Same order as the API: sort order, then name. */
function sortLists(lists: PlannerList[]): PlannerList[] {
  return [...lists].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}
