import { PlannerList, PlannerListItem } from '../../core/models/planner.models';

/** Builds a list item with every optional field empty; override what a test needs. */
export function makeListItem(overrides: Partial<PlannerListItem> = {}): PlannerListItem {
  return {
    id: 1,
    listId: 1,
    text: 'Item',
    note: null,
    quantity: null,
    unit: null,
    isChecked: false,
    checkedAt: null,
    sortOrder: 0,
    price: null,
    currency: null,
    url: null,
    imageFileId: null,
    imageUrl: null,
    priority: null,
    category: null,
    targetDate: null,
    doneNote: null,
    scheduledEvent: null,
    aisle: null,
    isStaple: false,
    ...overrides,
  };
}

/** Builds a list; override what a test needs. */
export function makeList(overrides: Partial<PlannerList> = {}): PlannerList {
  return {
    id: 1,
    name: 'List',
    kind: 'general',
    visibility: 'private',
    ownerId: 'owner-1',
    sortOrder: 0,
    isArchived: false,
    openCount: 0,
    totalCount: 0,
    unboughtTotals: null,
    ...overrides,
  };
}

export const MOCK_GROCERY_LIST = makeList({
  id: 1,
  name: 'Groceries',
  kind: 'grocery',
  openCount: 8,
  totalCount: 10,
});

export const MOCK_GENERAL_LIST = makeList({
  id: 2,
  name: 'Packing',
  kind: 'general',
  sortOrder: 1,
  openCount: 2,
  totalCount: 2,
});

export const MOCK_WISHLIST = makeList({
  id: 3,
  name: 'Things to buy',
  kind: 'wishlist',
  sortOrder: 2,
  openCount: 3,
  totalCount: 4,
  unboughtTotals: [
    { currency: 'MYR', amount: 5098 },
    { currency: 'USD', amount: 49 },
  ],
});

export const MOCK_BUCKET_LIST = makeList({
  id: 4,
  name: 'Bucket list',
  kind: 'bucket',
  sortOrder: 3,
  openCount: 2,
  totalCount: 3,
});

export const MOCK_ARCHIVED_LIST = makeList({
  id: 5,
  name: 'Old trip',
  kind: 'general',
  sortOrder: 4,
  isArchived: true,
});

/** Non-archived lists in sort order, as `GET /api/lists` returns them. */
export const MOCK_LISTS: PlannerList[] = [
  MOCK_GROCERY_LIST,
  MOCK_GENERAL_LIST,
  MOCK_WISHLIST,
  MOCK_BUCKET_LIST,
];

export const MOCK_GROCERY_ITEMS: PlannerListItem[] = [
  makeListItem({ id: 11, listId: 1, text: 'Eggs', quantity: 10, unit: 'pcs', sortOrder: 0 }),
  makeListItem({ id: 12, listId: 1, text: 'Milk', sortOrder: 1 }),
  makeListItem({
    id: 13,
    listId: 1,
    text: 'Bread',
    isChecked: true,
    checkedAt: '2026-12-09T10:00:00Z',
    sortOrder: 2,
  }),
];

export const MOCK_WISHLIST_ITEMS: PlannerListItem[] = [
  makeListItem({
    id: 31,
    listId: 3,
    text: 'Google Pixel 9',
    price: 3999,
    currency: 'MYR',
    priority: 'high',
    url: 'https://store.google.com/pixel',
    sortOrder: 0,
  }),
  makeListItem({
    id: 32,
    listId: 3,
    text: 'Standing Desk',
    price: 1099,
    currency: 'MYR',
    priority: 'medium',
    sortOrder: 1,
  }),
  makeListItem({
    id: 33,
    listId: 3,
    text: 'E-book',
    price: 49,
    currency: 'USD',
    priority: 'low',
    sortOrder: 2,
  }),
  makeListItem({
    id: 34,
    listId: 3,
    text: 'Headphones',
    price: 899,
    currency: 'MYR',
    priority: 'medium',
    isChecked: true,
    checkedAt: '2026-12-01T08:00:00Z',
    sortOrder: 3,
  }),
];

export const MOCK_BUCKET_ITEMS: PlannerListItem[] = [
  makeListItem({
    id: 41,
    listId: 4,
    text: 'See Mount Fuji',
    category: 'travel',
    targetDate: '2027-04-01',
    sortOrder: 0,
  }),
  makeListItem({
    id: 42,
    listId: 4,
    text: 'Learn to swim',
    category: 'learn',
    sortOrder: 1,
    scheduledEvent: { id: 900, startTime: '2027-01-16T02:00:00Z', isAllDay: false },
  }),
  makeListItem({
    id: 43,
    listId: 4,
    text: 'Skydive',
    category: 'adventure',
    isChecked: true,
    checkedAt: '2026-11-20T09:00:00Z',
    doneNote: 'Went with family',
    sortOrder: 2,
  }),
];
