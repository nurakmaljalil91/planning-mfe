export type BaseResponse<T> = {
  success: boolean;
  message: string | null;
  data: T;
  errors: Record<string, string[]> | null;
}

export type PaginatedResult<T> = {
  items: T[];
  pageNumber: number;
  totalPages: number;
  totalCount: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export type PaginationParams = {
  page?: number;
  total?: number;
  sortBy?: string;
  descending?: boolean;
  filter?: string;
  rangeStart?: string;
  rangeEnd?: string;
}

export enum PriorityLevel {
  None = 0,
  Low = 1,
  Medium = 2,
  High = 3
}

export type ReminderDto = {
  id: number;
  eventId: number;
  title: string;
  reminderDateTime: string;
  isSent: boolean;
}

export type EventDto = {
  id: number;
  calendarId: number;
  title: string;
  description: string | null;
  startTime: string;
  endTime: string;
  location: string | null;
  isAllDay: boolean;
  isRecurring: boolean;
  recurrenceRule: string | null;
  reminders: ReminderDto[];
}

export type PlannerTaskDto = {
  id: number;
  calendarId: number;
  title: string;
  note: string | null;
  priority: 0 | 1 | 2 | 3;
  dueDate: string | null;
  reminder: string | null;
  isCompleted: boolean;
}

export type CalendarDto = {
  id: number;
  title: string;
  description: string | null;
  timeZone: string | null;
  isPrimary: boolean;
  isPublic: boolean;
  isVisible: boolean;
  isGoogleCalendar: boolean;
  userId: string;
  color: string | null;
  events: EventDto[];
  tasks: PlannerTaskDto[];
}

export type CalendarSubscriptionDto = {
  id: number;
  userId: string;
  calendarId: number;
  isVisible: boolean;
  calendar: CalendarDto | null;
}

export type CreateEventDto = {
  calendarId: number;
  title: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  location?: string | null;
  isAllDay?: boolean;
  isRecurring?: boolean;
  recurrenceRule?: string | null;
}

export type UpdateEventDto = {
  title?: string;
  description?: string | null;
  startTime?: string;
  endTime?: string;
  location?: string | null;
  isAllDay?: boolean;
  isRecurring?: boolean;
  recurrenceRule?: string | null;
}

export type CreatePlannerTaskDto = {
  calendarId: number;
  title: string;
  note?: string | null;
  priority?: 0 | 1 | 2 | 3;
  dueDate?: string | null;
  reminder?: string | null;
}

export type UpdatePlannerTaskDto = {
  title?: string;
  note?: string | null;
  priority?: 0 | 1 | 2 | 3;
  dueDate?: string | null;
  reminder?: string | null;
}

export type CreateCalendarDto = {
  title: string;
  description?: string | null;
  timeZone?: string | null;
  isPrimary?: boolean;
}

export type CreatePublicCalendarDto = {
  title: string;
  description?: string | null;
  timeZone?: string | null;
  isPrimary?: boolean;
}

export type UpdateCalendarDto = {
  title?: string;
  description?: string | null;
  timeZone?: string | null;
  color?: string | null;
}

export type CreateReminderDto = {
  eventId: number;
  title: string;
  reminderDateTime: string;
}

export type UpdateReminderDto = {
  title?: string;
  reminderDateTime?: string;
}

/** Kind of a planner list; decides which extra item fields apply. */
export type ListKind = 'general' | 'grocery' | 'wishlist' | 'bucket';

/** Priority of a wishlist item. */
export type ListItemPriority = 'low' | 'medium' | 'high';

/** Category of a bucket list item. */
export type BucketCategory = 'travel' | 'experience' | 'learn' | 'adventure' | 'food' | 'other';

/** Aisle of a grocery item, listed in store-walk order in `GROCERY_AISLES`. */
export type GroceryAisle =
  | 'produce'
  | 'bakery'
  | 'meat_fish'
  | 'dairy_eggs'
  | 'frozen'
  | 'pantry'
  | 'drinks'
  | 'household'
  | 'personal_care'
  | 'other';

/** Grocery aisles in the order a shop is walked; grocery items are grouped in this order. */
export const GROCERY_AISLES: readonly GroceryAisle[] = [
  'produce',
  'bakery',
  'meat_fish',
  'dairy_eggs',
  'frozen',
  'pantry',
  'drinks',
  'household',
  'personal_care',
  'other',
];

/** Sum of a wishlist's unbought item prices in one currency. */
export type UnboughtTotal = {
  currency: string;
  amount: number;
}

/** The Planner event a bucket item was scheduled as. */
export type ScheduledEvent = {
  id: number;
  startTime: string;
  isAllDay: boolean;
}

/** Who can see a list: only its owner, or also the owner's friends (wishlists only). */
export type ListVisibility = 'private' | 'friends';

export type PlannerList = {
  id: number;
  name: string;
  kind: ListKind;
  /** Wishlists can be shared with friends; every other list is private. */
  visibility: ListVisibility;
  /** The user who owns the list; differs from the signed-in user on a friend's shared wishlist. */
  ownerId: string;
  sortOrder: number;
  isArchived: boolean;
  openCount: number;
  totalCount: number;
  /** Only set for wishlist lists. */
  unboughtTotals: UnboughtTotal[] | null;
}

export type PlannerListItem = {
  id: number;
  listId: number;
  text: string;
  note: string | null;
  quantity: number | null;
  unit: string | null;
  isChecked: boolean;
  /** When the item was checked; the bought-on date for wishlists and the done date for bucket lists. */
  checkedAt: string | null;
  sortOrder: number;
  price: number | null;
  currency: string | null;
  url: string | null;
  /** FileService id of the item's picture; wishlist and bucket items only. */
  imageFileId: number | null;
  /** Public URL of the item's picture. */
  imageUrl: string | null;
  priority: ListItemPriority | null;
  category: BucketCategory | null;
  /** Calendar date as `YYYY-MM-DD`. */
  targetDate: string | null;
  doneNote: string | null;
  scheduledEvent: ScheduledEvent | null;
  /** Grocery items only; `null` is shown under Other. */
  aisle: GroceryAisle | null;
  /** Grocery staples come back unchecked when a new trip is started. */
  isStaple: boolean;
  /** Set on an add response when a checked grocery item with the same text was reused. */
  reused?: boolean;
}

export type CreatePlannerListDto = {
  name: string;
  kind: ListKind;
  visibility?: ListVisibility;
}

/** Partial list update; omitted fields are left unchanged. */
export type UpdatePlannerListDto = {
  name?: string;
  kind?: ListKind;
  sortOrder?: number;
  isArchived?: boolean;
  /** Only wishlists can be `friends`; changing a list to another kind makes it private. */
  visibility?: ListVisibility;
}

/**
 * Item fields sent on add and update. The update is a full replace of these fields, so omitted
 * fields are cleared. Kind-specific fields must only be sent for items in lists of that kind.
 */
export type PlannerListItemFields = {
  text: string;
  note?: string | null;
  quantity?: number | null;
  unit?: string | null;
  price?: number | null;
  currency?: string | null;
  url?: string | null;
  priority?: ListItemPriority | null;
  category?: BucketCategory | null;
  targetDate?: string | null;
  aisle?: GroceryAisle | null;
  isStaple?: boolean;
  /**
   * FileService id of an uploaded picture, wishlist and bucket items only. Send the current id back
   * to keep the picture: leaving it out removes it, and PlannerService then deletes the file.
   */
  imageFileId?: number | null;
}

/** A file stored by FileService, as returned by its upload endpoint. */
export type UploadedFile = {
  id: number;
  url: string;
  key: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
}

export type ScheduleListItemDto = {
  calendarId: number;
  startTime: string;
  endTime: string;
  isAllDay: boolean;
}
