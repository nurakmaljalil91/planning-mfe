// TODO: Split this component into smaller pieces.
/* eslint-disable max-lines */
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  OnInit,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CxsButtonComponent, CxsCheckboxComponent, CxsDialogComponent } from 'cerxos-ui';
import { forkJoin, map, of, switchMap } from 'rxjs';

import { CalendarService } from '../core/services/calendar.service';
import { EventService } from '../core/services/event.service';
import { PlannerTaskService } from '../core/services/planner-task.service';
import { ReminderService } from '../core/services/reminder.service';
import {
  CalendarDto,
  CalendarSubscriptionDto,
  EventDto,
  PlannerTaskDto,
  ReminderDto,
  UpdateEventDto
} from '../core/models/planner.models';
import { expandWeeklyOccurrences } from '../core/utils/recurrence';
import { CalendarItem } from './calendar.mock';
import { CalendarSidebarComponent } from './calendar-sidebar/calendar-sidebar.component';
import { EventComposerComponent } from './event-composer/event-composer.component';

type CalendarView = 'month' | 'week' | 'day';

type CalendarDay = {
  date: Date;
  inMonth: boolean;
  items: CalendarItem[];
}

type EditableItemKind = 'event' | 'task' | 'reminder';

type EditDraft = {
  itemId: string;
  kind: EditableItemKind | null;
  recordId: number | null;
  title: string;
  type: string;
  calendarId: number;
  isAllDay: boolean;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  /** Tasks only: the task's current completion state. */
  isCompleted: boolean;
}

type VisibleRange = {
  start: Date;
  end: Date;
}

/** Items in own calendars beyond this page would open as view-only. */
const OWN_CALENDARS_PAGE_SIZE = 100;

@Component({
  selector: 'app-calendar',
  imports: [CommonModule, FormsModule, CxsButtonComponent, CxsCheckboxComponent, CxsDialogComponent, CalendarSidebarComponent, EventComposerComponent],
  templateUrl: './calendar.component.html',
  styleUrl: './calendar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CalendarComponent implements OnInit {
  private readonly calendarService = inject(CalendarService);
  private readonly eventService = inject(EventService);
  private readonly taskService = inject(PlannerTaskService);
  private readonly reminderService = inject(ReminderService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  /** Optional so the calendar still works where it is rendered outside a route. */
  private readonly route = inject(ActivatedRoute, { optional: true });

  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly isCompletionSaving = signal(false);
  readonly primaryCalendarId = signal<number | null>(null);

  readonly ownCalendars = signal<CalendarDto[]>([]);
  readonly subscriptions = signal<CalendarSubscriptionDto[]>([]);
  readonly publicCalendars = signal<CalendarDto[]>([]);
  readonly availableEvents = signal<EventDto[]>([]);

  readonly selectedItem = signal<CalendarItem | null>(null);

  /**
   * Whether the opened item can be changed: only when its calendar is known to be the user's own.
   * Subscribing to a calendar has no effect on this; PlannerService applies the same rule to writes.
   */
  readonly canEditSelectedItem = computed(() => {
    const calendarId = this.selectedItem()?.calendarId;
    return calendarId !== undefined && this.ownCalendars().some((calendar) => calendar.id === calendarId);
  });

  /** Name of the opened item's calendar when it is one the user can see but does not own. */
  readonly selectedItemCalendarName = computed(() => {
    const calendarId = this.selectedItem()?.calendarId;
    const calendar =
      this.subscriptions().find((sub) => sub.calendarId === calendarId)?.calendar ??
      this.publicCalendars().find((cal) => cal.id === calendarId);
    return calendar?.title ?? null;
  });

  private readonly COLOR_PALETTE = ['#3b82f6', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];

  readonly calendarColorMap = computed(() => {
    const map = new Map<number, string>();
    this.ownCalendars().forEach((cal, i) => {
      map.set(cal.id, cal.color ?? this.COLOR_PALETTE[i % this.COLOR_PALETTE.length]);
    });
    this.subscriptions().forEach((sub, i) => {
      if (sub.calendar) {
        const offset = this.ownCalendars().length + i;
        map.set(sub.calendar.id, sub.calendar.color ?? this.COLOR_PALETTE[offset % this.COLOR_PALETTE.length]);
      }
    });
    return map;
  });

  viewMode: CalendarView = 'month';
  currentDate = this.startOfDay(new Date());
  selectedDate = this.startOfDay(new Date());
  readonly items = signal<CalendarItem[]>([]);
  isComposerOpen = false;
  isItemDetailOpen = false;
  editDraft: EditDraft | null = null;

  readonly weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  readonly hours = Array.from({ length: 13 }, (_, index) => index + 7);

  ngOnInit(): void {
    this.applyDateQueryParam();
    this.loadData();
  }

  /** Opens the calendar on `?date=YYYY-MM-DD` (used by scheduled list items); invalid values are ignored. */
  private applyDateQueryParam(): void {
    const value = this.route?.snapshot?.queryParamMap?.get('date');
    const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
    if (!match) {
      return;
    }
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return;
    }
    this.currentDate = date;
    this.selectedDate = date;
  }

  get viewLabel(): string {
    if (this.viewMode === 'month') {
      return this.currentDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }
    if (this.viewMode === 'week') {
      const start = this.startOfWeek(this.currentDate);
      const end = this.addDays(start, 6);
      return `${this.formatShortDate(start)} - ${this.formatShortDate(end)}`;
    }
    return this.currentDate.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  }

  get monthDays(): CalendarDay[] {
    const first = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth(), 1);
    const start = this.startOfWeek(first);
    const days: CalendarDay[] = [];

    for (let offset = 0; offset < 42; offset += 1) {
      const date = this.addDays(start, offset);
      days.push({
        date,
        inMonth: date.getMonth() === this.currentDate.getMonth(),
        items: this.itemsForDate(date)
      });
    }

    return days;
  }

  get weekDaysWithItems(): CalendarDay[] {
    const start = this.startOfWeek(this.currentDate);
    return Array.from({ length: 7 }, (_, index) => {
      const date = this.addDays(start, index);
      return {
        date,
        inMonth: true,
        items: this.itemsForDate(date)
      };
    });
  }

  setView(mode: CalendarView): void {
    this.viewMode = mode;
    this.isComposerOpen = false;
    this.loadCalendarItems();
  }

  goToday(): void {
    this.currentDate = this.startOfDay(new Date());
    this.selectedDate = this.currentDate;
    this.loadCalendarItems();
  }

  prev(): void {
    if (this.viewMode === 'month') {
      this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() - 1, 1);
    } else if (this.viewMode === 'week') {
      this.currentDate = this.addDays(this.currentDate, -7);
    } else {
      this.currentDate = this.addDays(this.currentDate, -1);
    }

    this.loadCalendarItems();
  }

  next(): void {
    if (this.viewMode === 'month') {
      this.currentDate = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth() + 1, 1);
    } else if (this.viewMode === 'week') {
      this.currentDate = this.addDays(this.currentDate, 7);
    } else {
      this.currentDate = this.addDays(this.currentDate, 1);
    }

    this.loadCalendarItems();
  }

  openComposer(date?: Date): void {
    const targetDate = date ? this.startOfDay(date) : this.startOfDay(this.currentDate);
    this.selectedDate = targetDate;
    this.isComposerOpen = true;
  }

  onComposerSaved(items: CalendarItem[]): void {
    this.items.update((current) => [...current, ...items]);
    this.loadCalendarItems();
  }

  openItem(event: Event, item: CalendarItem): void {
    event.stopPropagation();
    this.selectedItem.set(item);
    this.error.set(null);
    const { kind, recordId } = this.parseItemReference(item.id);
    const startDate = this.formatDateToYYYYMMDD(item.start);
    const endDate = this.formatDateToYYYYMMDD(item.end ?? item.start);
    this.editDraft = {
      itemId: item.id,
      kind,
      recordId,
      title: item.title,
      type: item.type,
      calendarId: item.calendarId ?? this.primaryCalendarId() ?? 0,
      isAllDay: item.isAllDay ?? false,
      startDate,
      endDate,
      startTime: this.formatTimeHHMM(item.start),
      endTime: this.formatTimeHHMM(item.end ?? item.start),
      isCompleted: item.completed ?? false
    };
    this.isItemDetailOpen = true;
  }

  saveEdit(): void {
    const draft = this.editDraft;
    if (!draft || !this.canEditSelectedItem()) {
      return;
    }
    if (draft.recordId === null) {
      this.error.set('This item cannot be edited from the calendar');
      return;
    }
    switch (draft.kind) {
      case 'event':
        this.saveEvent(draft, draft.recordId);
        return;
      case 'task':
        this.saveTask(draft, draft.recordId);
        return;
      case 'reminder':
        this.saveReminder(draft, draft.recordId);
        return;
      default:
        this.error.set('This item cannot be edited from the calendar');
    }
  }

  /**
   * Persists a task's completion state immediately, independent of Save. On failure the checkbox
   * reverts, the dialog stays open and the error is shown.
   */
  toggleTaskCompleted(isCompleted: boolean): void {
    const draft = this.editDraft;
    if (!draft || !this.canEditSelectedItem() || draft.kind !== 'task' || draft.recordId === null) {
      return;
    }

    const previous = draft.isCompleted;
    draft.isCompleted = isCompleted;
    this.error.set(null);
    this.isCompletionSaving.set(true);
    // Render the new state first so a revert is always a real change for the checkbox binding.
    this.changeDetector.detectChanges();

    this.taskService.completeTask(draft.recordId, isCompleted).subscribe({
      next: (updated) => {
        draft.isCompleted = updated.isCompleted;
        this.replaceItem(draft.itemId, this.mapTaskToCalendarItem(updated));
        this.isCompletionSaving.set(false);
      },
      error: (err: unknown) => {
        draft.isCompleted = previous;
        this.isCompletionSaving.set(false);
        this.error.set(err instanceof Error ? err.message : 'Failed to update task completion');
      }
    });
  }

  deleteItem(): void {
    const draft = this.editDraft;
    if (!draft || !this.canEditSelectedItem()) {
      return;
    }
    if (draft.recordId === null) {
      this.error.set('This item cannot be deleted from the calendar');
      return;
    }
    switch (draft.kind) {
      case 'event':
        this.deleteEvent(draft.recordId);
        return;
      case 'task':
        this.deleteTask(draft.recordId, draft.itemId);
        return;
      case 'reminder':
        this.deleteReminder(draft.recordId, draft.itemId);
        return;
      default:
        this.error.set('This item cannot be deleted from the calendar');
    }
  }

  private saveEvent(draft: EditDraft, eventId: number): void {
    const startDate = this.parseDateString(draft.startDate);
    const endDate = this.parseDateString(draft.endDate);
    if (endDate < startDate) {
      this.error.set('End date must be on or after the start date');
      return;
    }
    const start = this.combineDateAndTime(startDate, draft.startTime);
    const end = this.combineDateAndTime(endDate, draft.endTime);
    const dto: UpdateEventDto = {
      title: draft.title.trim(),
      startTime: start.toISOString(),
      endTime: end.toISOString()
    };
    this.isLoading.set(true);
    this.eventService.updateEvent(eventId, dto).subscribe({
      next: (updated) => {
        // Remove all items for this event (including recurring expansions), then re-expand
        this.items.update((current) => [
          ...current.filter((i) => !this.isEventItem(i.id, updated.id)),
          ...this.expandRecurring(updated, this.getVisibleRange())
        ]);
        this.finishDialogAction();
      },
      error: (err: unknown) => this.failDialogAction(err, 'Failed to update event')
    });
  }

  private saveTask(draft: EditDraft, taskId: number): void {
    const dueDate = this.validateSingleDateDraft(draft);
    if (!dueDate) {
      return;
    }
    this.isLoading.set(true);
    this.taskService.updateTask(taskId, {
      title: draft.title.trim(),
      dueDate: dueDate.toISOString()
    }).subscribe({
      next: (updated) => {
        this.replaceItem(draft.itemId, this.mapTaskToCalendarItem(updated));
        this.finishDialogAction();
      },
      error: (err: unknown) => this.failDialogAction(err, 'Failed to update task')
    });
  }

  private saveReminder(draft: EditDraft, reminderId: number): void {
    const remindAt = this.validateSingleDateDraft(draft);
    if (!remindAt) {
      return;
    }
    this.isLoading.set(true);
    this.reminderService.updateReminder(reminderId, {
      title: draft.title.trim(),
      reminderDateTime: remindAt.toISOString()
    }).subscribe({
      next: (updated) => {
        // A reminder's calendar comes from its parent event, which this dialog cannot change.
        this.replaceItem(draft.itemId, this.mapReminderToCalendarItem(updated, draft.calendarId));
        this.finishDialogAction();
      },
      error: (err: unknown) => this.failDialogAction(err, 'Failed to update reminder')
    });
  }

  private deleteEvent(eventId: number): void {
    this.isLoading.set(true);
    this.eventService.deleteEvent(eventId).subscribe({
      next: () => {
        this.items.update((current) => current.filter((i) => !this.isEventItem(i.id, eventId)));
        this.finishDialogAction();
      },
      error: (err: unknown) => this.failDialogAction(err, 'Failed to delete event')
    });
  }

  private deleteTask(taskId: number, itemId: string): void {
    this.isLoading.set(true);
    this.taskService.deleteTask(taskId).subscribe({
      next: () => {
        this.items.update((current) => current.filter((i) => i.id !== itemId));
        this.finishDialogAction();
      },
      error: (err: unknown) => this.failDialogAction(err, 'Failed to delete task')
    });
  }

  private deleteReminder(reminderId: number, itemId: string): void {
    this.isLoading.set(true);
    this.reminderService.deleteReminder(reminderId).subscribe({
      next: () => {
        this.items.update((current) => current.filter((i) => i.id !== itemId));
        this.finishDialogAction();
      },
      error: (err: unknown) => this.failDialogAction(err, 'Failed to delete reminder')
    });
  }

  /** Validates a task/reminder draft and returns its combined date/time, or null after setting an error. */
  private validateSingleDateDraft(draft: EditDraft): Date | null {
    if (!draft.title.trim()) {
      this.error.set('Title is required');
      return null;
    }
    if (!draft.startDate) {
      this.error.set('Date is required');
      return null;
    }
    return this.combineDateAndTime(this.parseDateString(draft.startDate), draft.startTime || '00:00');
  }

  /** Whether an item starts and ends on the same day, so its end date need not be repeated. */
  isSingleDay(item: CalendarItem): boolean {
    return !item.end || this.isSameDay(item.start, item.end);
  }

  private replaceItem(itemId: string, replacement: CalendarItem): void {
    this.items.update((current) => current.map((i) => (i.id === itemId ? replacement : i)));
  }

  private finishDialogAction(): void {
    this.isItemDetailOpen = false;
    this.isLoading.set(false);
    this.error.set(null);
  }

  private failDialogAction(err: unknown, fallback: string): void {
    this.error.set(err instanceof Error ? err.message : fallback);
    this.isLoading.set(false);
  }

  /** Matches an event item id, including recurring occurrences (`event-<id>-<iso>`), without matching other ids sharing a numeric prefix. */
  private isEventItem(itemId: string, eventId: number): boolean {
    const baseId = `event-${eventId}`;
    return itemId === baseId || itemId.startsWith(`${baseId}-`);
  }

  private parseItemReference(itemId: string): { kind: EditableItemKind | null; recordId: number | null } {
    const match = /^(event|task|reminder)-(\d+)(?:-|$)/.exec(itemId);
    if (!match) {
      return { kind: null, recordId: null };
    }
    return { kind: match[1] as EditableItemKind, recordId: Number.parseInt(match[2], 10) };
  }

  itemsForDate(date: Date): CalendarItem[] {
    const visible = this.visibleCalendarIds;
    return this.items().filter(
      (item) =>
        this.isDateInRange(item.start, item.end ?? item.start, date) &&
        (item.calendarId === null || item.calendarId === undefined || visible.has(item.calendarId))
    );
  }

  allDayItemsForDate(date: Date): CalendarItem[] {
    const visible = this.visibleCalendarIds;
    return this.items().filter(
      (item) =>
        item.isAllDay &&
        this.isDateInRange(item.start, item.end ?? item.start, date) &&
        (item.calendarId === null || item.calendarId === undefined || visible.has(item.calendarId))
    );
  }

  itemsForHour(date: Date, hour: number): CalendarItem[] {
    const visible = this.visibleCalendarIds;
    return this.items().filter(
      (item) =>
        !item.isAllDay &&
        this.isSameDay(item.start, date) &&
        item.start.getHours() === hour &&
        (item.calendarId === null || item.calendarId === undefined || visible.has(item.calendarId))
    );
  }

  onVisibilityToggled(event: { type: 'own' | 'subscription'; calendarId: number }): void {
    if (event.type === 'own') {
      this.calendarService.toggleCalendarVisibility(event.calendarId).subscribe({
        next: (updated) => {
          this.ownCalendars.update((cals) =>
            cals.map((c) => (c.id === updated.id ? updated : c))
          );
        }
      });
    } else {
      this.calendarService.toggleSubscriptionVisibility(event.calendarId).subscribe({
        next: (updated) => {
          this.subscriptions.update((subs) =>
            subs.map((s) => (s.calendarId === updated.calendarId ? updated : s))
          );
        }
      });
    }
  }

  onCalendarCreated(title: string): void {
    this.calendarService.createCalendar({ title }).subscribe({
      next: (created) => {
        this.ownCalendars.update((cals) => [...cals, created]);
      }
    });
  }

  onSubscribed(calendarId: number): void {
    this.calendarService.subscribeToCalendar(calendarId).subscribe({
      next: (sub) => {
        this.subscriptions.update((subs) => [...subs, sub]);
      }
    });
  }

  onUnsubscribed(calendarId: number): void {
    this.calendarService.unsubscribeFromCalendar(calendarId).subscribe({
      next: () => {
        this.subscriptions.update((subs) => subs.filter((s) => s.calendarId !== calendarId));
      }
    });
  }

  onCalendarColorChanged(event: { calendarId: number; color: string }): void {
    this.calendarService.updateCalendar(event.calendarId, { color: event.color }).subscribe({
      next: (updated) => {
        this.ownCalendars.update((cals) => cals.map((c) => (c.id === updated.id ? updated : c)));
      }
    });
  }

  calendarColor(item: CalendarItem): string {
    if (item.calendarId === null || item.calendarId === undefined) {
      return 'var(--cxs-color-primary)';
    }
    return this.calendarColorMap().get(item.calendarId) ?? 'var(--cxs-color-primary)';
  }

  formatHour(hour: number): string {
    const period = hour >= 12 ? 'PM' : 'AM';
    const normalized = hour % 12 || 12;
    return `${normalized}:00 ${period}`;
  }

  formatItemTime(item: CalendarItem): string {
    const start = this.formatTime(item.start);
    if (item.type !== 'event' || !item.end) {
      return start;
    }
    return `${start} - ${this.formatTime(item.end)}`;
  }

  isToday(date: Date): boolean {
    return this.isSameDay(date, new Date());
  }

  trackByDate(_index: number, day: CalendarDay): number {
    return day.date.getTime();
  }

  trackByItem(_index: number, item: CalendarItem): string {
    return item.id;
  }

  private get visibleCalendarIds(): Set<number> {
    const ownIds = this.ownCalendars()
      .filter((c) => c.isVisible)
      .map((c) => c.id);
    const subIds = this.subscriptions()
      .filter((s) => s.isVisible)
      .map((s) => s.calendarId);
    return new Set([...ownIds, ...subIds]);
  }

  private loadData(): void {
    this.isLoading.set(true);
    this.error.set(null);

    forkJoin({
      calendars: this.calendarService.getCalendars({ page: 1, total: OWN_CALENDARS_PAGE_SIZE }),
      subscriptions: this.calendarService.getUserSubscriptions(),
      publicCals: this.calendarService.getPublicCalendars({ page: 1, total: 50 })
    }).subscribe({
      next: ({ calendars, subscriptions, publicCals }) => {
        this.ownCalendars.set(calendars.items);
        this.subscriptions.set(subscriptions);
        this.publicCalendars.set(publicCals.items);

        const primary = calendars.items.find((c) => c.isPrimary) ?? calendars.items[0];
        if (primary) {
          this.primaryCalendarId.set(primary.id);
          this.loadCalendarItems();
        } else {
          this.calendarService.createCalendar({ title: 'My Calendar', isPrimary: true }).subscribe({
            next: (created) => {
              this.primaryCalendarId.set(created.id);
              this.ownCalendars.update((cals) => [...cals, created]);
              this.loadCalendarItems();
            },
            error: (err: unknown) => {
              this.error.set(err instanceof Error ? err.message : 'Failed to create default calendar');
              this.isLoading.set(false);
            }
          });
        }
      },
      error: (err: unknown) => {
        this.error.set(err instanceof Error ? err.message : 'Failed to load calendars');
        this.isLoading.set(false);
      }
    });
  }

  private loadCalendarItems(): void {
    const visibleRange = this.getVisibleRange();
    const rangeParams = {
      page: 1,
      total: 500,
      rangeStart: visibleRange.start.toISOString(),
      rangeEnd: visibleRange.end.toISOString()
    };

    this.isLoading.set(true);
    this.error.set(null);

    forkJoin({
      events: this.eventService.getEvents(undefined, rangeParams),
      tasks: this.taskService.getTasks(undefined, rangeParams),
      reminders: this.reminderService.getReminders(undefined, { page: 1, total: 500 })
    }).pipe(
      switchMap((result) => {
        const eventIds = new Set(result.events.items.map((event) => event.id));
        const visibleReminders = result.reminders.items.filter((reminder) => {
          const date = new Date(reminder.reminderDateTime);
          return date >= visibleRange.start && date < visibleRange.end;
        });
        const missingIds = [...new Set(visibleReminders.map((reminder) => reminder.eventId))]
          .filter((id) => !eventIds.has(id));
        const parents = missingIds.length
          ? forkJoin(missingIds.map((id) => this.eventService.getEventById(id)))
          : of([] as EventDto[]);
        return parents.pipe(map((extraEvents) => ({ ...result, visibleReminders, extraEvents })));
      })
    ).subscribe({
      next: ({ events, tasks, visibleReminders, extraEvents }) => {
        const eventList = events?.items ?? [];
        const taskList = tasks?.items ?? [];
        this.availableEvents.set(eventList.filter((event) =>
          this.ownCalendars().some((calendar) => calendar.id === event.calendarId)
        ));
        const eventItems = eventList.flatMap((e) => this.expandRecurring(e, visibleRange));
        const taskItems = taskList.map((t) => this.mapTaskToCalendarItem(t));
        const parentById = new Map([...eventList, ...extraEvents].map((event) => [event.id, event]));
        const reminderItems = visibleReminders.flatMap((reminder) => {
          const parent = parentById.get(reminder.eventId);
          return parent ? [this.mapReminderToCalendarItem(reminder, parent.calendarId)] : [];
        });
        this.items.set([...eventItems, ...taskItems, ...reminderItems]);
        this.isLoading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err instanceof Error ? err.message : 'Failed to load calendar data');
        this.isLoading.set(false);
      }
    });
  }

  private getVisibleRange(): VisibleRange {
    if (this.viewMode === 'month') {
      const first = new Date(this.currentDate.getFullYear(), this.currentDate.getMonth(), 1);
      const start = this.startOfWeek(first);
      return {
        start,
        end: this.addDays(start, 42)
      };
    }

    if (this.viewMode === 'week') {
      const start = this.startOfWeek(this.currentDate);
      return {
        start,
        end: this.addDays(start, 7)
      };
    }

    const start = this.startOfDay(this.currentDate);
    return {
      start,
      end: this.addDays(start, 1)
    };
  }

  private mapEventToCalendarItem(event: EventDto): CalendarItem {
    return {
      id: `event-${event.id}`,
      title: event.title,
      type: 'event',
      start: new Date(event.startTime),
      end: new Date(event.endTime),
      isAllDay: event.isAllDay,
      location: event.location ?? undefined,
      notes: event.description ?? undefined,
      calendarId: event.calendarId
    };
  }

  private mapTaskToCalendarItem(task: PlannerTaskDto): CalendarItem {
    const startRaw = task.dueDate ?? task.reminder;
    const start = startRaw !== null && startRaw !== undefined ? new Date(startRaw) : new Date();
    return {
      id: `task-${task.id}`,
      title: task.title,
      type: 'task',
      start,
      notes: task.note ?? undefined,
      calendarId: task.calendarId,
      completed: task.isCompleted
    };
  }

  private mapReminderToCalendarItem(reminder: ReminderDto, calendarId: number): CalendarItem {
    return {
      id: `reminder-${reminder.id}`,
      title: reminder.title,
      type: 'reminder',
      start: new Date(reminder.reminderDateTime),
      calendarId
    };
  }

  private formatDateToYYYYMMDD(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private parseDateString(dateStr: string): Date {
    const [year, month, day] = dateStr.split('-').map((v) => Number.parseInt(v, 10));
    return new Date(year, month - 1, day);
  }

  private combineDateAndTime(date: Date, time: string): Date {
    const [hours, minutes] = time.split(':').map((value) => Number.parseInt(value, 10));
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes);
  }

  private startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private startOfWeek(date: Date): Date {
    const weekStartsOn = 0;
    const day = date.getDay();
    const diff = (day - weekStartsOn + 7) % 7;
    return this.addDays(this.startOfDay(date), -diff);
  }

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  private isSameDay(first: Date, second: Date): boolean {
    return (
      first.getFullYear() === second.getFullYear() &&
      first.getMonth() === second.getMonth() &&
      first.getDate() === second.getDate()
    );
  }

  private formatTime(date: Date): string {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  private formatShortDate(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  private formatTimeHHMM(date: Date): string {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  private isDateInRange(start: Date, end: Date, date: Date): boolean {
    const s = this.startOfDay(start);
    const e = this.startOfDay(end);
    const d = this.startOfDay(date);
    return d >= s && d <= e;
  }

  private expandRecurring(event: EventDto, visibleRange?: VisibleRange): CalendarItem[] {
    const base = this.mapEventToCalendarItem(event);
    const occurrences = expandWeeklyOccurrences(event, visibleRange);
    if (!occurrences) {
      return [base];
    }
    return occurrences.map(({ start, end }) => ({
      ...base,
      id: `event-${event.id}-${start.toISOString()}`,
      start,
      end
    }));
  }
}
