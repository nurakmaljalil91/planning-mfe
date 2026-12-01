import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CalendarDto, PlannerTaskDto } from '../../../core/models/planner.models';
import { PlannerTaskService } from '../../../core/services/planner-task.service';
import { endOfLocalDay, taskGroupKey } from '../../../core/utils/task-grouping';
import { AddTaskDialogComponent } from './add-task-dialog.component';

const makeCalendar = (id: number, title: string, isPrimary = false): CalendarDto => ({
  id,
  title,
  description: null,
  timeZone: null,
  isPrimary,
  isPublic: false,
  isVisible: true,
  isGoogleCalendar: false,
  userId: 'me',
  color: null,
  events: [],
  tasks: [],
});

const created = (overrides: Partial<PlannerTaskDto> = {}): PlannerTaskDto => ({
  id: 10,
  calendarId: 1,
  title: 'New',
  note: null,
  priority: 0,
  dueDate: null,
  reminder: null,
  isCompleted: false,
  ...overrides,
});

describe('AddTaskDialogComponent', () => {
  let taskService: jasmine.SpyObj<PlannerTaskService>;

  beforeEach(() => {
    taskService = jasmine.createSpyObj<PlannerTaskService>('PlannerTaskService', ['createTask']);
    taskService.createTask.and.callFake((dto) => of(created({ ...dto, id: 10 } as Partial<PlannerTaskDto>)));
    TestBed.configureTestingModule({
      imports: [AddTaskDialogComponent],
      providers: [{ provide: PlannerTaskService, useValue: taskService }],
    });
  });

  const render = async (calendars: CalendarDto[]): Promise<ComponentFixture<AddTaskDialogComponent>> => {
    const fixture = TestBed.createComponent(AddTaskDialogComponent);
    fixture.componentRef.setInput('calendars', calendars);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const el = (fixture: ComponentFixture<AddTaskDialogComponent>): HTMLElement => fixture.nativeElement;
  const timeInput = (fixture: ComponentFixture<AddTaskDialogComponent>): HTMLInputElement =>
    el(fixture).querySelector('input[type="time"]')!;

  it('offers owned calendars and preselects the primary one', async () => {
    const fixture = await render([makeCalendar(1, 'Work'), makeCalendar(2, 'Personal', true)]);

    const options = Array.from(el(fixture).querySelectorAll('option')).map((o) => o.textContent?.trim());
    expect(options).toEqual(['Work', 'Personal']);
    expect(fixture.componentInstance.calendarId()).toBe('2');
  });

  it('defaults to the first calendar when none is primary', async () => {
    const fixture = await render([makeCalendar(3, 'A'), makeCalendar(4, 'B')]);

    expect(fixture.componentInstance.calendarId()).toBe('3');
  });

  it('hides the calendar select when only one calendar exists', async () => {
    const fixture = await render([makeCalendar(1, 'Only', true)]);

    expect(el(fixture).querySelector('cxs-select')).toBeNull();
  });

  it('explains and sends nothing when the user owns no calendar', async () => {
    const fixture = await render([]);

    expect(el(fixture).textContent).toContain('You need a calendar');
    fixture.componentInstance.title.set('Something');
    fixture.componentInstance.save();
    expect(taskService.createTask).not.toHaveBeenCalled();
  });

  it('requires a non-blank title and sends no request', async () => {
    const fixture = await render([makeCalendar(1, 'Only', true)]);
    fixture.componentInstance.title.set('   ');

    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(taskService.createTask).not.toHaveBeenCalled();
    expect(el(fixture).textContent).toContain('Title is required.');
  });

  it('creates a task with no due date when only a title is entered', async () => {
    const fixture = await render([makeCalendar(1, 'Only', true)]);
    const emitted: PlannerTaskDto[] = [];
    fixture.componentInstance.created.subscribe((t) => emitted.push(t));
    fixture.componentInstance.title.set('  Buy milk ');

    fixture.componentInstance.save();

    expect(taskService.createTask).toHaveBeenCalledOnceWith({ calendarId: 1, title: 'Buy milk', dueDate: null });
    expect(emitted.length).toBe(1);
    expect(taskGroupKey(emitted[0], new Date())).toBe('none');
  });

  it('stores a date-only due date as the end of that local day', async () => {
    const fixture = await render([makeCalendar(1, 'Only', true)]);
    fixture.componentInstance.title.set('Report');
    fixture.componentInstance.onDateChange('2026-12-02');

    fixture.componentInstance.save();

    const dueDate = taskService.createTask.calls.mostRecent().args[0].dueDate!;
    expect(new Date(dueDate)).toEqual(endOfLocalDay(new Date(2026, 11, 2)));
    expect(taskGroupKey({ dueDate }, new Date(2026, 11, 2, 15, 0))).toBe('today');
  });

  it('combines date and time into a local due date', async () => {
    const fixture = await render([makeCalendar(1, 'Work'), makeCalendar(2, 'Personal', true)]);
    fixture.componentInstance.title.set('Standup notes');
    fixture.componentInstance.calendarId.set('1');
    fixture.componentInstance.onDateChange('2026-12-04');
    fixture.componentInstance.dueTime.set('09:30');

    fixture.componentInstance.save();

    expect(taskService.createTask).toHaveBeenCalledOnceWith({
      calendarId: 1,
      title: 'Standup notes',
      dueDate: new Date(2026, 11, 4, 9, 30).toISOString(),
    });
  });

  it('enables the time input only once a date is set', async () => {
    const fixture = await render([makeCalendar(1, 'Only', true)]);
    expect(timeInput(fixture).disabled).toBeTrue();

    fixture.componentInstance.onDateChange('2026-12-04');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(timeInput(fixture).disabled).toBeFalse();
  });

  it('clears the time when the date is cleared', async () => {
    const fixture = await render([makeCalendar(1, 'Only', true)]);
    fixture.componentInstance.onDateChange('2026-12-04');
    fixture.componentInstance.dueTime.set('09:30');

    fixture.componentInstance.onDateChange('');

    expect(fixture.componentInstance.dueTime()).toBe('');
  });

  it('stays open, keeps input and shows an error when create fails', async () => {
    taskService.createTask.and.returnValue(throwError(() => new Error('boom')));
    const fixture = await render([makeCalendar(1, 'Only', true)]);
    let emitted = false;
    let dismissed = false;
    fixture.componentInstance.created.subscribe(() => (emitted = true));
    fixture.componentInstance.dismissed.subscribe(() => (dismissed = true));
    fixture.componentInstance.title.set('Keep me');

    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(emitted).toBeFalse();
    expect(dismissed).toBeFalse();
    expect(fixture.componentInstance.title()).toBe('Keep me');
    expect(el(fixture).textContent).toContain("Couldn't add the task");
  });
});
