import { makeListItem, MOCK_BUCKET_ITEMS, MOCK_GROCERY_LIST, MOCK_WISHLIST_ITEMS } from './lists.mock';
import {
  defaultCurrency,
  deleteMessage,
  draftFromItem,
  emptyDraft,
  fieldsFromDraft,
  formatMoney,
  formatScheduled,
  formatTargetDate,
  groupByAisle,
  listActionItems,
  movedBackMessage,
  sortItems,
  suggestBoughtItems,
  toLocalDateString,
  totalLabels,
  upsertSorted,
  validateDraft,
  withPending,
} from './list-utils';

describe('list utils', () => {
  describe('formatMoney', () => {
    it('puts a space after letter symbols', () => {
      expect(formatMoney(1099, 'MYR')).toBe('RM 1,099.00');
      expect(formatMoney(5098, 'myr')).toBe('RM 5,098.00');
    });

    it('keeps sign symbols next to the number', () => {
      expect(formatMoney(49, 'USD')).toBe('$49.00');
    });
  });

  it('formats a target date as month and year', () => {
    expect(formatTargetDate('2027-04-01')).toBe('by Apr 2027');
  });

  it('formats scheduled times in local time', () => {
    const start = new Date(2027, 0, 16, 10, 0).toISOString();
    expect(formatScheduled(start, false)).toBe('Sat 10:00');
    expect(formatScheduled(new Date(2027, 0, 16).toISOString(), true)).toBe('Sat 16 Jan');
  });

  it('formats local dates as YYYY-MM-DD', () => {
    expect(toLocalDateString(new Date(2027, 0, 6))).toBe('2027-01-06');
  });

  it('sorts open items by sort order and checked items newest first', () => {
    const items = [
      makeListItem({ id: 1, isChecked: true, checkedAt: '2026-12-01T00:00:00Z', sortOrder: 0 }),
      makeListItem({ id: 2, sortOrder: 5 }),
      makeListItem({ id: 3, isChecked: true, checkedAt: '2026-12-05T00:00:00Z', sortOrder: 1 }),
      makeListItem({ id: 4, sortOrder: 2 }),
    ];
    expect(sortItems(items).map((i) => i.id)).toEqual([4, 2, 3, 1]);
  });

  describe('defaultCurrency', () => {
    it('uses the most recently added priced item', () => {
      const items = [
        makeListItem({ id: 1, price: 10, currency: 'USD' }),
        makeListItem({ id: 5, price: 20, currency: 'MYR' }),
        makeListItem({ id: 9, price: null, currency: null }),
      ];
      expect(defaultCurrency(items)).toBe('MYR');
    });

    it('falls back to the totals, then MYR', () => {
      expect(defaultCurrency([], [{ currency: 'SGD' }])).toBe('SGD');
      expect(defaultCurrency([])).toBe('MYR');
    });
  });

  describe('validateDraft', () => {
    it('requires a name', () => {
      expect(validateDraft('general', emptyDraft()).text).toBe('Name is required.');
    });

    it('rejects a non-positive quantity', () => {
      const draft = { ...emptyDraft(), text: 'Eggs', quantity: '0' };
      expect(validateDraft('grocery', draft).quantity).toBeDefined();
    });

    it('checks price, currency and link on wishlist items', () => {
      const draft = {
        ...emptyDraft(),
        text: 'Desk',
        price: '10.999',
        currency: 'RM',
        url: 'ftp://x',
      };
      const errors = validateDraft('wishlist', draft);
      expect(errors.price).toBeDefined();
      expect(errors.currency).toBeDefined();
      expect(errors.url).toBeDefined();
    });

    it('accepts a valid wishlist item', () => {
      const draft = {
        ...emptyDraft(),
        text: 'Desk',
        price: '1099.50',
        currency: 'MYR',
        url: 'https://shop.example/desk',
      };
      expect(validateDraft('wishlist', draft)).toEqual({});
    });

    it('ignores wishlist fields on other kinds', () => {
      const draft = { ...emptyDraft(), text: 'Swim', price: 'abc' };
      expect(validateDraft('bucket', draft)).toEqual({});
    });
  });

  describe('fieldsFromDraft', () => {
    it('sends generic and grocery fields, and no wishlist fields, for grocery items', () => {
      const draft = {
        ...emptyDraft(),
        text: ' Eggs ',
        quantity: '10',
        unit: 'pcs',
        price: '5',
        url: 'https://x.y',
        aisle: 'dairy_eggs' as const,
        isStaple: true,
      };
      expect(fieldsFromDraft('grocery', draft)).toEqual({
        text: 'Eggs',
        note: null,
        quantity: 10,
        unit: 'pcs',
        aisle: 'dairy_eggs',
        isStaple: true,
      });
    });

    it('sends only generic fields for general items', () => {
      const draft = { ...emptyDraft(), text: 'Passport', aisle: 'other' as const, isStaple: true };
      expect(fieldsFromDraft('general', draft)).toEqual({ text: 'Passport', note: null, quantity: null, unit: null });
    });

    it('sends no aisle when none is picked', () => {
      expect(fieldsFromDraft('grocery', { ...emptyDraft(), text: 'Candles' }).aisle).toBeNull();
    });

    it('sends wishlist fields and no quantity', () => {
      const draft = {
        ...emptyDraft('myr'),
        text: 'Desk',
        price: '1099',
        url: 'https://shop.example',
        priority: 'high' as const,
      };
      expect(fieldsFromDraft('wishlist', draft)).toEqual({
        text: 'Desk',
        note: null,
        price: 1099,
        currency: 'MYR',
        url: 'https://shop.example',
        priority: 'high',
        imageFileId: null,
      });
    });

    it('leaves the currency out when there is no price', () => {
      const fields = fieldsFromDraft('wishlist', { ...emptyDraft(), text: 'Desk' });
      expect(fields.price).toBeNull();
      expect(fields.currency).toBeNull();
    });

    it('sends bucket fields and no wishlist fields', () => {
      const draft = {
        ...emptyDraft(),
        text: 'See Mount Fuji',
        category: 'travel' as const,
        targetDate: '2027-04-01',
        price: '9',
      };
      expect(fieldsFromDraft('bucket', draft)).toEqual({
        text: 'See Mount Fuji',
        note: null,
        category: 'travel',
        targetDate: '2027-04-01',
        imageFileId: null,
      });
    });
  });

  it('builds a draft from an item', () => {
    expect(draftFromItem(MOCK_WISHLIST_ITEMS[0])).toEqual(
      jasmine.objectContaining({
        text: 'Google Pixel 9',
        price: '3999',
        currency: 'MYR',
        priority: 'high',
      }),
    );
    expect(draftFromItem(MOCK_BUCKET_ITEMS[0])).toEqual(
      jasmine.objectContaining({ category: 'travel', targetDate: '2027-04-01' }),
    );
  });

  describe('groupByAisle', () => {
    it('groups in store-walk order, puts no aisle under Other and drops empty aisles', () => {
      const groups = groupByAisle([
        makeListItem({ id: 1, text: 'Candles' }),
        makeListItem({ id: 2, text: 'Yogurt', aisle: 'dairy_eggs' }),
        makeListItem({ id: 3, text: 'Bananas', aisle: 'produce' }),
        makeListItem({ id: 4, text: 'Spinach', aisle: 'produce' }),
        makeListItem({ id: 5, text: 'Bin bags', aisle: 'other' }),
      ]);

      expect(groups.map((g) => g.label)).toEqual(['Produce', 'Dairy & eggs', 'Other']);
      expect(groups[0].items.map((i) => i.text)).toEqual(['Bananas', 'Spinach']);
      expect(groups[2].items.map((i) => i.text)).toEqual(['Candles', 'Bin bags']);
    });
  });

  describe('suggestBoughtItems', () => {
    const items = [
      makeListItem({ id: 1, text: 'Eggs', isChecked: true }),
      makeListItem({ id: 2, text: 'Egg noodles', isChecked: true }),
      makeListItem({ id: 3, text: 'Eggplant' }),
      makeListItem({ id: 4, text: 'Veggie stock', isChecked: true }),
    ];

    it('suggests checked items containing the text, ignoring case', () => {
      expect(suggestBoughtItems(items, 'EG').map((i) => i.text)).toEqual(['Eggs', 'Egg noodles', 'Veggie stock']);
      expect(suggestBoughtItems(items, 'noodles').map((i) => i.text)).toEqual(['Egg noodles']);
    });

    it('suggests nothing for blank text and never suggests open items', () => {
      expect(suggestBoughtItems(items, '  ')).toEqual([]);
      expect(suggestBoughtItems(items, 'plant')).toEqual([]);
    });
  });

  describe('list page helpers', () => {
    it('offers trip actions first on grocery lists only', () => {
      expect(listActionItems('grocery', false).map((a) => a.value)).toEqual([
        'new-trip',
        'clear-done',
        'edit',
        'archive',
        'delete',
      ]);
      expect(listActionItems('general', true).map((a) => a.value)).toEqual(['edit', 'unarchive', 'delete']);
    });

    it('words confirmations and status messages', () => {
      const item = makeListItem({ text: 'Eggs' });
      expect(deleteMessage(MOCK_GROCERY_LIST)).toBe(
        `Delete "${MOCK_GROCERY_LIST.name}" and all its items? This cannot be undone.`,
      );
      expect(deleteMessage(item)).toBe('Delete "Eggs"?');
      expect(movedBackMessage(item)).toBe('"Eggs" was moved back to the list.');
    });

    it('labels unbought totals', () => {
      expect(totalLabels(null)).toEqual([]);
      expect(totalLabels([{ currency: 'MYR', amount: 1000 }])[0].label).toBe(formatMoney(1000, 'MYR'));
    });

    it('replaces or adds an item in display order', () => {
      const a = makeListItem({ id: 1, text: 'A', sortOrder: 1 });
      const b = makeListItem({ id: 2, text: 'B', sortOrder: 2 });
      expect(upsertSorted([b], a).map((i) => i.id)).toEqual([1, 2]);
      expect(upsertSorted([a, b], { ...a, text: 'A2' }).map((i) => i.text)).toEqual(['A2', 'B']);
    });

    it('sets and clears a pending checked state without changing the original', () => {
      const original = new Map([[1, true]]);
      const added = withPending(original, 2, false);
      expect(added.get(2)).toBeFalse();
      expect(withPending(added, 1, undefined).has(1)).toBeFalse();
      expect(original.size).toBe(1);
    });
  });
});

