import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';

import {
  CalendarSubscriptionDto,
  EventDto,
  PlannerTaskDto,
  ReminderDto,
} from '../core/models/planner.models';
import { CalendarService } from '../core/services/calendar.service';
import { EventService } from '../core/services/event.service';
import { PlannerTaskService } from '../core/services/planner-task.service';
import { ReminderService } from '../core/services/reminder.service';
import { CalendarComponent } from './calendar.component';
import { makeCalendar, makePaginatedResult } from './testing/calendar-fixtures';

describe('CalendarComponent ?date= query param', () => {
  let fixture: ComponentFixture<CalendarComponent>;
  let component: CalendarComponent;

  async function setup(queryParams: Record<string, string> | null): Promise<void> {
    const calendarService = jasmine.createSpyObj<CalendarService>('CalendarService', [
      'getCalendars',
      'getUserSubscriptions',
      'getPublicCalendars',
    ]);
    const eventService = jasmine.createSpyObj<EventService>('EventService', ['getEvents']);
    const taskService = jasmine.createSpyObj<PlannerTaskService>('PlannerTaskService', ['getTasks']);
    const reminderService = jasmine.createSpyObj<ReminderService>('ReminderService', ['getReminders']);
    calendarService.getCalendars.and.returnValue(of(makePaginatedResult([makeCalendar()])));
    calendarService.getUserSubscriptions.and.returnValue(of([] as CalendarSubscriptionDto[]));
    calendarService.getPublicCalendars.and.returnValue(of(makePaginatedResult([])));
    eventService.getEvents.and.returnValue(of(makePaginatedResult([] as EventDto[])));
    taskService.getTasks.and.returnValue(of(makePaginatedResult([] as PlannerTaskDto[])));
    reminderService.getReminders.and.returnValue(of(makePaginatedResult([] as ReminderDto[])));

    const providers: unknown[] = [
      { provide: CalendarService, useValue: calendarService },
      { provide: EventService, useValue: eventService },
      { provide: PlannerTaskService, useValue: taskService },
      { provide: ReminderService, useValue: reminderService },
    ];
    if (queryParams) {
      providers.push({
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
      });
    }

    await TestBed.configureTestingModule({
      imports: [CalendarComponent],
      providers: providers as never[],
    }).compileComponents();

    fixture = TestBed.createComponent(CalendarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const today = (): Date => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  };

  it('opens on the given date', async () => {
    await setup({ date: '2027-01-16' });

    expect(component.currentDate).toEqual(new Date(2027, 0, 16));
    expect(component.selectedDate).toEqual(new Date(2027, 0, 16));
  });

  it('ignores an invalid date', async () => {
    await setup({ date: '2027-02-31' });
    expect(component.selectedDate).toEqual(today());
  });

  it('ignores a malformed value', async () => {
    await setup({ date: 'next-week' });
    expect(component.selectedDate).toEqual(today());
  });

  it('opens on today without the param', async () => {
    await setup({});
    expect(component.selectedDate).toEqual(today());
  });

  it('opens on today when rendered outside a route', async () => {
    await setup(null);
    expect(component.selectedDate).toEqual(today());
  });
});
