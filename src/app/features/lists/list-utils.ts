import { formatDate, formatNumber, getCurrencySymbol } from '@angular/common';

import {
  BucketCategory,
  ListItemPriority,
  ListKind,
  PlannerListItem,
  PlannerListItemFields,
} from '../../core/models/planner.models';

const LOCALE = 'en-US';

export const LIST_KINDS: readonly { value: ListKind; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'grocery', label: 'Grocery' },
  { value: 'wishlist', label: 'Wishlist' },
  { value: 'bucket', label: 'Bucket list' },
];

export const PRIORITIES: readonly { value: ListItemPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export const BUCKET_CATEGORIES: readonly { value: BucketCategory; label: string }[] = [
  { value: 'travel', label: 'Travel' },
  { value: 'experience', label: 'Experience' },
  { value: 'learn', label: 'Learn' },
  { value: 'adventure', label: 'Adventure' },
  { value: 'food', label: 'Food' },
  { value: 'other', label: 'Other' },
];

/** Currency used when a wishlist has no priced items yet. */
export const FALLBACK_CURRENCY = 'MYR';

export function kindLabel(kind: ListKind): string {
  return LIST_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

/** Title of the checked-items section for a list kind. */
export function doneSectionTitle(kind: ListKind): string {
  return kind === 'wishlist' ? 'Bought' : 'Done';
}

/**
 * Formats an amount with the currency's narrow symbol and two decimals: "RM 1,099.00", "$49.00".
 * Letter symbols get a space so they don't run into the number.
 */
export function formatMoney(amount: number, currency: string): string {
  const code = currency.toUpperCase();
  const symbol = getCurrencySymbol(code, 'narrow', LOCALE);
  const number = formatNumber(amount, LOCALE, '1.2-2');
  return /[A-Za-z]$/.test(symbol) ? `${symbol} ${number}` : `${symbol}${number}`;
}

/** Parses `YYYY-MM-DD` as a local calendar date. */
export function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Formats a local date as `YYYY-MM-DD`. */
export function toLocalDateString(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "by Apr 2027" for a bucket item's target date. */
export function formatTargetDate(targetDate: string): string {
  return `by ${formatDate(parseLocalDate(targetDate), 'MMM yyyy', LOCALE)}`;
}

/** Bought-on or done date, e.g. "9 Dec 2026". */
export function formatCheckedDate(iso: string): string {
  return formatDate(iso, 'd MMM yyyy', LOCALE);
}

/** "Sat 10:00", or "Sat 16 Jan" for all-day events, in the browser's time zone. */
export function formatScheduled(startTime: string, isAllDay: boolean): string {
  return formatDate(startTime, isAllDay ? 'EEE d MMM' : 'EEE HH:mm', LOCALE);
}

/**
 * Orders items as the API does: open items by sort order, then checked items with the most
 * recently checked first.
 */
export function sortItems(items: readonly PlannerListItem[]): PlannerListItem[] {
  const open = items
    .filter((i) => !i.isChecked)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const checked = items
    .filter((i) => i.isChecked)
    .sort((a, b) => checkedTime(b) - checkedTime(a) || a.id - b.id);
  return [...open, ...checked];
}

function checkedTime(item: PlannerListItem): number {
  return item.checkedAt ? new Date(item.checkedAt).getTime() : 0;
}

/**
 * Default currency for a new priced wishlist item: the currency of the most recently added
 * priced item (highest id), else the first unbought total's currency, else MYR.
 */
export function defaultCurrency(
  items: readonly PlannerListItem[],
  unboughtTotals?: readonly { currency: string }[] | null,
): string {
  const priced = items.filter((i) => i.price !== null && i.currency);
  if (priced.length > 0) {
    return priced.reduce((latest, i) => (i.id > latest.id ? i : latest)).currency!;
  }
  return unboughtTotals?.[0]?.currency ?? FALLBACK_CURRENCY;
}

/** Values of the item editor form, kept as strings for the inputs. */
export type ItemDraft = {
  text: string;
  note: string;
  quantity: string;
  unit: string;
  price: string;
  currency: string;
  url: string;
  priority: ListItemPriority;
  category: BucketCategory | '';
  targetDate: string;
};

export function emptyDraft(currency = FALLBACK_CURRENCY): ItemDraft {
  return {
    text: '',
    note: '',
    quantity: '',
    unit: '',
    price: '',
    currency,
    url: '',
    priority: 'medium',
    category: '',
    targetDate: '',
  };
}

export function draftFromItem(item: PlannerListItem, fallbackCurrency = FALLBACK_CURRENCY): ItemDraft {
  return {
    text: item.text,
    note: item.note ?? '',
    quantity: item.quantity !== null ? String(item.quantity) : '',
    unit: item.unit ?? '',
    price: item.price !== null ? String(item.price) : '',
    currency: item.currency ?? fallbackCurrency,
    url: item.url ?? '',
    priority: item.priority ?? 'medium',
    category: item.category ?? '',
    targetDate: item.targetDate ?? '',
  };
}

/** Field name to validation message. */
export type DraftErrors = Partial<Record<keyof ItemDraft, string>>;

export const ITEM_TEXT_MAX = 500;

/** Checks the fields that apply to the list kind, matching the PlannerService rules. */
export function validateDraft(kind: ListKind, draft: ItemDraft): DraftErrors {
  const errors: DraftErrors = {};
  const text = draft.text.trim();
  if (!text) {
    errors.text = 'Name is required.';
  } else if (text.length > ITEM_TEXT_MAX) {
    errors.text = `Name must be at most ${ITEM_TEXT_MAX} characters.`;
  }

  if (usesQuantity(kind) && draft.quantity.trim()) {
    const quantity = Number(draft.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.quantity = 'Quantity must be a positive number.';
    }
  }

  if (kind === 'wishlist') {
    if (draft.price.trim()) {
      const price = Number(draft.price);
      if (!Number.isFinite(price) || price < 0) {
        errors.price = 'Price must be 0 or more.';
      } else if (!/^\d+(\.\d{1,2})?$/.test(draft.price.trim())) {
        errors.price = 'Price can have at most 2 decimal places.';
      }
      if (!/^[A-Za-z]{3}$/.test(draft.currency.trim())) {
        errors.currency = 'Use a three-letter currency code, such as MYR.';
      }
    }
    if (draft.url.trim() && !isHttpUrl(draft.url.trim())) {
      errors.url = 'Link must start with http:// or https://.';
    }
  }

  return errors;
}

/** Quantity and unit apply to general and grocery items. */
export function usesQuantity(kind: ListKind): boolean {
  return kind === 'general' || kind === 'grocery';
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname;
  } catch {
    return false;
  }
}

const blankToNull = (value: string): string | null => value.trim() || null;

/**
 * Builds the request fields for a list kind. Only that kind's fields are included, because
 * PlannerService rejects other kinds' fields.
 */
export function fieldsFromDraft(kind: ListKind, draft: ItemDraft): PlannerListItemFields {
  const fields: PlannerListItemFields = {
    text: draft.text.trim(),
    note: blankToNull(draft.note),
  };

  if (usesQuantity(kind)) {
    fields.quantity = draft.quantity.trim() ? Number(draft.quantity) : null;
    fields.unit = blankToNull(draft.unit);
  }

  if (kind === 'wishlist') {
    const hasPrice = !!draft.price.trim();
    fields.price = hasPrice ? Number(draft.price) : null;
    fields.currency = hasPrice ? draft.currency.trim().toUpperCase() : null;
    fields.url = blankToNull(draft.url);
    fields.priority = draft.priority;
  }

  if (kind === 'bucket') {
    fields.category = draft.category || null;
    fields.targetDate = draft.targetDate || null;
  }

  return fields;
}
