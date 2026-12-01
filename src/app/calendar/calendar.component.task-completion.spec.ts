import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CalendarSubscriptionDto, EventDto, ReminderDto } from '../core/models/planner.models';
import { CalendarService } from '../core/services/calendar.service';
import { EventService } from '../core/services/event.service';
import { PlannerTaskService } from '../core/services/planner-task.service';
import { ReminderService } from '../core/services/reminder.service';
import { CalendarComponent } from './calendar.component';
import { makeCalendar, makeEvent, makePaginatedResult, makeTask } from './testing/calendar-fixtures';

describe('CalendarComponent task completion', () => {
  let fixture: ComponentFixture<CalendarComponent>;
  let component: CalendarComponent;
  let taskService: jasmine.SpyObj<PlannerTaskService>;

  const openById = (id: string): void => {
    const item = component.items().find((candidate) => candidate.id === id);
    if (!item) {
      throw new Error(`Calendar item ${id} not loaded`);
    }
    component.openItem(new MouseEvent('click'), item);
  };

  const render = (): void => {
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    const calendarService = jasmine.createSpyObj<CalendarService>('CalendarService', [
      'getCalendars',
      'getUserSubscriptions',
      'getPublicCalendars'
    ]);
    const eventService = jasmine.createSpyObj<EventService>('EventService', ['getEvents']);
    const reminderService = jasmine.createSpyObj<ReminderService>('ReminderService', ['getReminders']);
    taskService = jasmine.createSpyObj<PlannerTaskService>('PlannerTaskService', [
      'getTasks',
      'updateTask',
      'completeTask'
    ]);

    calendarService.getCalendars.and.returnValue(of(makePaginatedResult([makeCalendar()])));
    calendarService.getUserSubscriptions.and.returnValue(of([] as CalendarSubscriptionDto[]));
    calendarService.getPublicCalendars.and.returnValue(of(makePaginatedResult([])));
    eventService.getEvents.and.returnValue(of(makePaginatedResult([makeEvent({ id: 1 })] as EventDto[])));
    reminderService.getReminders.and.returnValue(of(makePaginatedResult([] as ReminderDto[])));
    taskService.getTasks.and.returnValue(of(makePaginatedResult([
      makeTask({ id: 1, title: 'Pay bill' }),
      makeTask({ id: 40, title: 'Done task', isCompleted: true, dueDate: '2026-07-21T09:00:00.000Z' })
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

    it('maps completion state onto calendar items', () => {
      expect(component.items().find((item) => item.id === 'task-40')?.completed).toBeTrue();
      expect(component.items().find((item) => item.id === 'task-1')?.completed).toBeFalse();
    });

    it('completes a task immediately and keeps the dialog open and checked', () => {
      taskService.completeTask.and.callFake((id, isCompleted) => of(makeTask({ id, title: 'Pay bill', isCompleted })));
      openById('task-1');
      render();

      component.toggleTaskCompleted(true);

      expect(taskService.completeTask).toHaveBeenCalledOnceWith(1, true);
      expect(component.editDraft?.isCompleted).toBeTrue();
      expect(component.items().find((item) => item.id === 'task-1')?.completed).toBeTrue();
      expect(component.isItemDetailOpen).toBeTrue();
      expect(taskService.updateTask).not.toHaveBeenCalled();
    });

    it('un-completes a completed task', () => {
      taskService.completeTask.and.callFake((id, isCompleted) => of(makeTask({ id, isCompleted })));
      openById('task-40');
      expect(component.editDraft?.isCompleted).toBeTrue();
      render();

      component.toggleTaskCompleted(false);

      expect(taskService.completeTask).toHaveBeenCalledOnceWith(40, false);
      expect(component.items().find((item) => item.id === 'task-40')?.completed).toBeFalse();
    });

    it('reverts the checkbox, keeps the dialog open and shows the error when the toggle fails', () => {
      taskService.completeTask.and.returnValue(throwError(() => new Error('Forbidden')));
      openById('task-1');
      render();

      component.toggleTaskCompleted(true);
      render();

      expect(component.editDraft?.isCompleted).toBeFalse();
      expect(component.isItemDetailOpen).toBeTrue();
      expect(component.error()).toBe('Forbidden');
      expect(component.items().find((item) => item.id === 'task-1')?.completed).toBeFalse();
      const checkbox = fixture.nativeElement.querySelector('cxs-dialog cxs-checkbox input') as HTMLInputElement;
      expect(checkbox.checked).toBeFalse();
    });

    it('Save still sends only title and due date after toggling completion', () => {
      const due = new Date(2026, 6, 20, 14, 30);
      taskService.completeTask.and.callFake((id, isCompleted) => of(makeTask({ id, title: 'Pay bill', isCompleted })));
      taskService.updateTask.and.returnValue(of(makeTask({ id: 1, title: 'Renamed', dueDate: due.toISOString(), isCompleted: true })));
      openById('task-1');
      render();
      component.toggleTaskCompleted(true);
      component.editDraft!.title = 'Renamed';
      component.editDraft!.startDate = '2026-07-20';
      component.editDraft!.startTime = '14:30';

      component.saveEdit();

      expect(taskService.updateTask).toHaveBeenCalledOnceWith(1, { title: 'Renamed', dueDate: due.toISOString() });
    });

    it('renders a Completed checkbox only for tasks', () => {
      openById('task-1');
      render();
      const label = fixture.nativeElement.querySelector('cxs-dialog cxs-checkbox')?.textContent?.trim();
      expect(label).toBe('Completed');

      component.isItemDetailOpen = false;
      openById('event-1');
      render();
      expect(fixture.nativeElement.querySelector('cxs-dialog cxs-checkbox')).toBeNull();
    });

    it('still renders a completed task, with the completed class', () => {
      render();

      const completed = Array.from(fixture.nativeElement.querySelectorAll('.calendar-item--completed') as NodeListOf<HTMLElement>);
      expect(completed.length).toBe(1);
      expect(completed[0].textContent).toContain('Done task');
    });
});
