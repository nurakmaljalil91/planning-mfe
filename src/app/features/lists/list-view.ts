import { computed, signal } from '@angular/core';
import { CxsRadioChipOption } from 'cerxos-ui';

import { ListKind } from '../../core/models/planner.models';
import { usesImage } from './list-images';

/** How a list's open items are shown. */
export type ListView = 'list' | 'grid';

const KEY_PREFIX = 'cxs.lists.view.';

/** The view remembered in this browser for a list; list view when nothing is stored. */
export function readListView(listId: number): ListView {
  try {
    return localStorage.getItem(KEY_PREFIX + listId) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

/** Remembers a list's view in this browser. Storage failures (private mode, quota) are ignored. */
export function saveListView(listId: number, view: ListView): void {
  try {
    localStorage.setItem(KEY_PREFIX + listId, view);
  } catch {
    // The choice just isn't remembered.
  }
}

/** Choices for the List/Grid switch. */
export const LIST_VIEW_OPTIONS: readonly CxsRadioChipOption[] = [
  { label: 'List', value: 'list', tone: 'neutral' },
  { label: 'Grid', value: 'grid', tone: 'neutral' },
];

/**
 * A list page's view, restored from and saved to this browser per list. Only wishlists and
 * bucket lists offer the grid; other kinds always show the list.
 */
export class ListViewPreference {
  readonly view = signal<ListView>('list');
  readonly options = LIST_VIEW_OPTIONS;
  readonly offersGrid = computed(() => usesImage(this.kind()));
  readonly showGrid = computed(() => this.offersGrid() && this.view() === 'grid');

  constructor(private readonly kind: () => ListKind) {}

  restore(listId: number): void {
    this.view.set(readListView(listId));
  }

  choose(listId: number, value: string | null): void {
    const view: ListView = value === 'grid' ? 'grid' : 'list';
    this.view.set(view);
    saveListView(listId, view);
  }
}
