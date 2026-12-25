import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { CalendarDto, CalendarSubscriptionDto } from '../core/models/planner.models';
import { CalendarService } from '../core/services/calendar.service';
import { EventService } from '../core/services/event.service';
import { PlannerTaskService } from '../core/services/planner-task.service';
import { ReminderService } from '../core/services/reminder.service';
import { CalendarComponent } from './calendar.component';
import {
  makeCalendar,
  makeEvent,
  makePaginatedResult,
  makeReminder,
  makeTask
} from './testing/calendar-fixtures';

const OWN_ID = 1;
const SUBSCRIBED_ID = 2;
const OWN_PUBLIC_ID = 3;
const UNKNOWN_ID = 99;

describe('CalendarComponent view-only items', () => {
  let fixture: ComponentFixture<CalendarComponent>;
  let component: CalendarComponent;
  let calendarService: jasmine.SpyObj<CalendarService>;
  let eventService: jasmine.SpyObj<EventService>;
  let taskService: jasmine.SpyObj<PlannerTaskService>;
  let reminderService: jasmine.SpyObj<ReminderService>;

  const subscriptionTo = (calendar: CalendarDto): CalendarSubscriptionDto => ({
    id: calendar.id,
    userId: 'me',
    calendarId: calendar.id,
    isVisible: true,
    calendar
  });

  const openById = (id: string): void => {
    const item = component.items().find((candidate) => candidate.id === id);
    if (!item) {
      throw new Error(`Calendar item ${id} not loaded`);
    }
    component.openItem(new MouseEvent('click'), item);
    render();
  };

  const render = (): void => {
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
  };

  const dialog = (): HTMLElement => fixture.nativeElement.querySelector('cxs-dialog') as HTMLElement;

  const textOf = (testId: string): string | null =>
    dialog().querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;

  const buttons = (): HTMLElement[] =>
    Array.from(dialog().querySelectorAll('cxs-button') as NodeListOf<HTMLElement>);

  beforeEach(async () => {
    calendarService = jasmine.createSpyObj<CalendarService>('CalendarService', [
      'getCalendars',
      'getUserSubscriptions',
      'getPublicCalendars'
    ]);
    eventService = jasmine.createSpyObj<EventService>('EventService', ['getEvents', 'updateEvent', 'deleteEvent']);
    taskService = jasmine.createSpyObj<PlannerTaskService>('PlannerTaskService', [
      'getTasks',
      'updateTask',
      'deleteTask',
      'completeTask'
    ]);
    reminderService = jasmine.createSpyObj<ReminderService>('ReminderService', [
      'getReminders',
      'updateReminder',
      'deleteReminder'
    ]);

    const subscribed = makeCalendar({ id: SUBSCRIBED_ID, title: 'Public holidays', isPrimary: false, isPublic: true });
    const ownPublic = makeCalendar({ id: OWN_PUBLIC_ID, title: 'My public', isPrimary: false, isPublic: true });
    calendarService.getCalendars.and.returnValue(of(makePaginatedResult([makeCalendar({ id: OWN_ID }), ownPublic])));
    calendarService.getUserSubscriptions.and.returnValue(of([subscriptionTo(subscribed), subscriptionTo(ownPublic)]));
    calendarService.getPublicCalendars.and.returnValue(of(makePaginatedResult([subscribed, ownPublic])));

    const start = new Date(2026, 6, 15, 9, 0).toISOString();
    const end = new Date(2026, 6, 15, 10, 30).toISOString();
    eventService.getEvents.and.returnValue(of(makePaginatedResult([
      makeEvent({ id: 1, calendarId: OWN_ID }),
      makeEvent({
        id: 2,
        calendarId: SUBSCRIBED_ID,
        title: 'Parade',
        startTime: start,
        endTime: end,
        location: 'Main street',
        description: 'Bring water'
      }),
      makeEvent({ id: 3, calendarId: OWN_PUBLIC_ID }),
      makeEvent({ id: 4, calendarId: UNKNOWN_ID, location: null, description: null }),
      makeEvent({
        id: 5,
        calendarId: SUBSCRIBED_ID,
        isAllDay: true,
        startTime: new Date(2026, 6, 16).toISOString(),
        endTime: new Date(2026, 6, 16, 23, 59).toISOString()
      }),
      makeEvent({
        id: 6,
        calendarId: SUBSCRIBED_ID,
        isAllDay: true,
        startTime: new Date(2026, 6, 16).toISOString(),
        endTime: new Date(2026, 6, 18, 23, 59).toISOString()
      })
    ])));
    taskService.getTasks.and.returnValue(of(makePaginatedResult([
      makeTask({ id: 1, calendarId: SUBSCRIBED_ID, title: 'Book seats', dueDate: start }),
      makeTask({ id: 2, calendarId: SUBSCRIBED_ID, dueDate: start, isCompleted: true })
    ])));
    reminderService.getReminders.and.returnValue(of(makePaginatedResult([
      makeReminder({ id: 1, eventId: 2, title: 'Leave home', reminderDateTime: start })
    ])));

    await TestBed.configureTestingModule({
      imports: [CalendarComponent],
      providers: [
        { provide: CalendarService, useValue: calendarService },
        { provide: EventService, useValue: eventService },
        { provide: PlannerTaskService, useValue: taskService },
        { provide: ReminderService, useValue: reminderService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CalendarComponent);
    component = fixture.componentInstance;
    component.currentDate = new Date(2026, 6, 15);
    fixture.detectChanges();
  });

  it('requests up to 100 own calendars', () => {
    expect(calendarService.getCalendars).toHaveBeenCalledWith({ page: 1, total: 100 });
  });

  describe('ownership', () => {
    it('allows editing an item in an own calendar', () => {
      openById('event-1');
      expect(component.canEditSelectedItem()).toBeTrue();
    });

    it('does not allow editing an item in a subscribed calendar', () => {
      openById('event-2');
      expect(component.canEditSelectedItem()).toBeFalse();
    });

    it('allows editing an item in an own calendar the user also subscribes to', () => {
      openById('event-3');

      expect(component.canEditSelectedItem()).toBeTrue();
      const labels = buttons().map((button) => button.textContent?.trim());
      expect(labels).toContain('Save');
      expect(labels).toContain('Delete');
    });

    it('does not allow editing an item in an unknown calendar or without a calendar', () => {
      openById('event-4');
      expect(component.canEditSelectedItem()).toBeFalse();

      component.openItem(new MouseEvent('click'), {
        id: 'event-7',
        title: 'No calendar',
        type: 'event',
        start: new Date(2026, 6, 15)
      });
      expect(component.canEditSelectedItem()).toBeFalse();
    });
  });

  ['event-2', 'task-1', 'reminder-1'].forEach((id) => {
    describe(`opening ${id} from a subscribed calendar`, () => {
      beforeEach(() => openById(id));

      it('shows a view-only dialog without any edit controls', () => {
        expect(textOf('view-only-item')).toContain('View only');
        expect(dialog().querySelector('input, textarea, select, cxs-checkbox')).toBeNull();
        expect(buttons().map((button) => button.textContent?.trim())).toEqual(['Close']);
      });

      it('closes from the Close button', () => {
        buttons()[0].click();
        expect(component.isItemDetailOpen).toBeFalse();
      });

      it('sends no write request', () => {
        component.saveEdit();
        component.deleteItem();
        component.toggleTaskCompleted(true);

        [
          eventService.updateEvent,
          eventService.deleteEvent,
          taskService.updateTask,
          taskService.deleteTask,
          taskService.completeTask,
          reminderService.updateReminder,
          reminderService.deleteReminder
        ].forEach((write) => expect(write).not.toHaveBeenCalled());
      });
    });
  });

  describe('details', () => {
    it('shows the title, times, location, notes and calendar name of an event', () => {
      openById('event-2');

      expect(dialog().textContent).toContain('Parade');
      expect(textOf('view-only-when')).toBe('Wed, Jul 15, 2026 9:00 AM – 10:30 AM');
      expect(textOf('view-only-location')).toBe('Main street');
      expect(textOf('view-only-notes')).toBe('Bring water');
      expect(textOf('view-only-calendar')).toBe('Public holidays');
      expect(textOf('view-only-status')).toBeNull();
    });

    it('omits location, notes and calendar name when they are absent', () => {
      openById('event-4');

      expect(textOf('view-only-location')).toBeNull();
      expect(textOf('view-only-notes')).toBeNull();
      expect(textOf('view-only-calendar')).toBeNull();
    });

    it('shows dates without times for all-day events', () => {
      openById('event-5');
      expect(textOf('view-only-when')).toBe('Thu, Jul 16, 2026 (all day)');

      openById('event-6');
      expect(textOf('view-only-when')).toBe('Thu, Jul 16, 2026 – Sat, Jul 18, 2026 (all day)');
    });

    it('shows due time and completion state of a task as text', () => {
      openById('task-1');
      expect(dialog().textContent).toContain('Book seats');
      expect(textOf('view-only-when')).toBe('Wed, Jul 15, 2026 9:00 AM');
      expect(textOf('view-only-status')).toBe('Not completed');

      openById('task-2');
      expect(textOf('view-only-status')).toBe('Completed');
    });

    it('shows the time of a reminder', () => {
      openById('reminder-1');
      expect(dialog().textContent).toContain('Leave home');
      expect(textOf('view-only-when')).toBe('Wed, Jul 15, 2026 9:00 AM');
    });
  });
});
