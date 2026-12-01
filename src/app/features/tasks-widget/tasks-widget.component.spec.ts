import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';

import { CalendarDto, PaginatedResult, PlannerTaskDto } from '../../core/models/planner.models';
import { CalendarService } from '../../core/services/calendar.service';
import { PlannerTaskService } from '../../core/services/planner-task.service';
import { endOfLocalDay } from '../../core/utils/task-grouping';
import { TASKS_PAGE_SIZE, TasksWidgetComponent, UNDO_WINDOW_MS } from './tasks-widget.component';

// Wednesday 2 Dec 2026, 10:00 local time
const NOW = new Date(2026, 11, 2, 10, 0);
const day = (offset: number, hours = 12, minutes = 0): string =>
  new Date(2026, 11, 2 + offset, hours, minutes).toISOString();

const page = <T>(items: T[], totalCount = items.length, pageNumber = 1): PaginatedResult<T> => ({
  items,
  pageNumber,
  totalPages: Math.ceil(totalCount / TASKS_PAGE_SIZE) || 1,
  totalCount,
  hasPreviousPage: pageNumber > 1,
  hasNextPage: pageNumber * TASKS_PAGE_SIZE < totalCount,
});

const makeCalendar = (id: number, overrides: Partial<CalendarDto> = {}): CalendarDto => ({
  id,
  title: `Calendar ${id}`,
  description: null,
  timeZone: null,
  isPrimary: false,
  isPublic: false,
  isVisible: true,
  isGoogleCalendar: false,
  userId: 'me',
  color: null,
  events: [],
  tasks: [],
  ...overrides,
});

const makeTask = (id: number, overrides: Partial<PlannerTaskDto> = {}): PlannerTaskDto => ({
  id,
  calendarId: 1,
  title: `Task ${id}`,
  note: null,
  priority: 0,
  dueDate: day(1),
  reminder: null,
  isCompleted: false,
  ...overrides,
});

describe('TasksWidgetComponent', () => {
  let taskService: jasmine.SpyObj<PlannerTaskService>;
  let calendarService: jasmine.SpyObj<CalendarService>;

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(NOW);

    taskService = jasmine.createSpyObj<PlannerTaskService>('PlannerTaskService', ['getTasks', 'completeTask', 'createTask']);
    calendarService = jasmine.createSpyObj<CalendarService>('CalendarService', ['getCalendars']);
    calendarService.getCalendars.and.returnValue(of(page([makeCalendar(1, { isPrimary: true })])));
    taskService.getTasks.and.returnValue(of(page<PlannerTaskDto>([])));

    TestBed.configureTestingModule({
      imports: [TasksWidgetComponent],
      providers: [
        { provide: PlannerTaskService, useValue: taskService },
        { provide: CalendarService, useValue: calendarService },
      ],
    });
  });

  afterEach(() => jasmine.clock().uninstall());

  const render = (tasks: PlannerTaskDto[] = []): ComponentFixture<TasksWidgetComponent> => {
    taskService.getTasks.and.returnValue(of(page(tasks)));
    const fixture = TestBed.createComponent(TasksWidgetComponent);
    fixture.detectChanges();
    return fixture;
  };

  const root = (fixture: ComponentFixture<TasksWidgetComponent>): ShadowRoot =>
    (fixture.nativeElement as HTMLElement).shadowRoot!;

  const text = (fixture: ComponentFixture<TasksWidgetComponent>): string => root(fixture).textContent ?? '';

  const row = (fixture: ComponentFixture<TasksWidgetComponent>, id: number): HTMLElement | null =>
    root(fixture).querySelector(`[data-task-id="${id}"]`);

  const checkbox = (fixture: ComponentFixture<TasksWidgetComponent>, id: number): HTMLInputElement | null =>
    row(fixture, id)?.querySelector('input[type="checkbox"]') ?? null;

  const click = (fixture: ComponentFixture<TasksWidgetComponent>, id: number): void => {
    checkbox(fixture, id)!.click();
    fixture.detectChanges();
  };

  const undoButton = (fixture: ComponentFixture<TasksWidgetComponent>, id: number): HTMLButtonElement | undefined =>
    Array.from(row(fixture, id)?.querySelectorAll('button') ?? []).find((b) => b.textContent?.includes('Undo'));

  describe('loading', () => {
    it('requests open tasks sorted by due date and owned calendars', () => {
      render();

      expect(taskService.getTasks).toHaveBeenCalledOnceWith(undefined, {
        isCompleted: false,
        sortBy: 'DueDate',
        page: 1,
        total: TASKS_PAGE_SIZE,
      });
      expect(calendarService.getCalendars).toHaveBeenCalled();
    });

    it('follows pages until totalCount is reached and renders every task', () => {
      const firstPage = Array.from({ length: TASKS_PAGE_SIZE }, (_, i) => makeTask(i + 1));
      const secondPage = [makeTask(TASKS_PAGE_SIZE + 1, { title: 'Last one' })];
      const total = TASKS_PAGE_SIZE + 1;
      taskService.getTasks.and.callFake((_calendarId, params) =>
        of(params?.page === 1 ? page(firstPage, total, 1) : page(secondPage, total, 2)),
      );

      const fixture = TestBed.createComponent(TasksWidgetComponent);
      fixture.detectChanges();

      expect(taskService.getTasks).toHaveBeenCalledTimes(2);
      expect(taskService.getTasks.calls.argsFor(1)[1]?.page).toBe(2);
      expect(root(fixture).querySelectorAll('[data-task-id]').length).toBe(total);
      expect(text(fixture)).toContain('Last one');
    });

    it('shows a skeleton while loading', () => {
      const pending = new Subject<PaginatedResult<PlannerTaskDto>>();
      taskService.getTasks.and.returnValue(pending);
      const fixture = TestBed.createComponent(TasksWidgetComponent);
      fixture.detectChanges();

      expect(root(fixture).querySelector('[aria-busy="true"]')).not.toBeNull();
    });

    it('shows the empty state with Add still available', () => {
      const fixture = render();

      expect(text(fixture)).toContain('No open tasks.');
      const add = Array.from(root(fixture).querySelectorAll('button')).find((b) => b.textContent?.includes('Add'));
      expect(add?.disabled).toBeFalse();
    });

    it('shows an error and not the empty state when loading fails', () => {
      taskService.getTasks.and.returnValue(throwError(() => new Error('boom')));
      const fixture = TestBed.createComponent(TasksWidgetComponent);
      fixture.detectChanges();

      expect(text(fixture)).toContain('Failed to load tasks.');
      expect(text(fixture)).not.toContain('No open tasks.');
    });
  });

  describe('grouping and rows', () => {
    it('groups tasks under headings in order and puts undated and reminder-only tasks in No due date', () => {
      const fixture = render([
        makeTask(1, { title: 'Someday', dueDate: null }),
        makeTask(2, { title: 'Reminder only', dueDate: null, reminder: day(1) }),
        makeTask(3, { title: 'Far', dueDate: day(30) }),
        makeTask(4, { title: 'Soon', dueDate: day(3) }),
        makeTask(5, { title: 'Later today', dueDate: day(0, 17) }),
        makeTask(6, { title: 'Late', dueDate: day(-3, 9) }),
      ]);

      const headings = Array.from(root(fixture).querySelectorAll('.group-heading')).map((h) => h.textContent?.trim());
      expect(headings).toEqual(['Overdue', 'Today', 'Next 7 days', 'Later', 'No due date']);

      const none = root(fixture).querySelector('[data-group="none"]')!;
      expect(none.textContent).toContain('Someday');
      expect(none.textContent).toContain('Reminder only');
    });

    it('omits empty groups', () => {
      const fixture = render([makeTask(1, { dueDate: day(3) })]);

      expect(text(fixture)).not.toContain('Overdue');
      expect(root(fixture).querySelectorAll('.group-heading').length).toBe(1);
    });

    it('shows date and time, hides the time for date-only tasks, and marks overdue rows', () => {
      const dated = new Date(2026, 11, 4, 17, 0);
      const fixture = render([
        makeTask(1, { title: 'Timed', dueDate: dated.toISOString() }),
        makeTask(2, { title: 'Date only', dueDate: endOfLocalDay(new Date(2026, 11, 5)).toISOString() }),
        makeTask(3, { title: 'Late', dueDate: day(-3, 9) }),
      ]);

      const timed = row(fixture, 1)!;
      expect(timed.querySelector('.task-due-date')?.textContent?.trim())
        .toBe(dated.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
      expect(timed.querySelector('.task-due-time')?.textContent?.trim())
        .toBe(dated.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));

      expect(row(fixture, 2)!.querySelector('.task-due-time')).toBeNull();

      const late = row(fixture, 3)!;
      expect(late.classList).toContain('task-row--overdue');
      expect(late.querySelector('.task-overdue')?.textContent?.trim()).toBe('3 days overdue');
    });

    it('bounds the list height and scrolls', () => {
      const fixture = render([makeTask(1)]);
      const list = root(fixture).querySelector('[data-testid="task-list"]') as HTMLElement;
      const style = getComputedStyle(list);

      expect(style.overflowY).toBe('auto');
      expect(style.maxHeight).not.toBe('none');
    });
  });

  describe('completion', () => {
    it('shows no checkbox for tasks on a subscribed calendar', () => {
      const fixture = render([makeTask(1, { calendarId: 1 }), makeTask(2, { calendarId: 99, title: 'Shared' })]);

      expect(checkbox(fixture, 1)).not.toBeNull();
      expect(checkbox(fixture, 1)?.getAttribute('aria-label')).toBe('Task 1');
      expect(row(fixture, 2)).not.toBeNull();
      expect(checkbox(fixture, 2)).toBeNull();
    });

    it('sends true, strikes the row through with Undo, and removes it after 5 seconds', () => {
      taskService.completeTask.and.returnValue(of(makeTask(1, { isCompleted: true })));
      const fixture = render([makeTask(1)]);

      click(fixture, 1);

      expect(taskService.completeTask).toHaveBeenCalledOnceWith(1, true);
      expect(row(fixture, 1)?.classList).toContain('task-row--completed');
      expect(undoButton(fixture, 1)).toBeDefined();

      jasmine.clock().tick(UNDO_WINDOW_MS - 1);
      fixture.detectChanges();
      expect(row(fixture, 1)).not.toBeNull();

      jasmine.clock().tick(1);
      fixture.detectChanges();
      expect(row(fixture, 1)).toBeNull();
    });

    it('undo within 5 seconds sends false and keeps the row open', () => {
      taskService.completeTask.and.callFake((id, isCompleted) => of(makeTask(id, { isCompleted })));
      const fixture = render([makeTask(1)]);

      click(fixture, 1);
      jasmine.clock().tick(2000);
      undoButton(fixture, 1)!.click();
      fixture.detectChanges();

      expect(taskService.completeTask.calls.mostRecent().args).toEqual([1, false]);

      jasmine.clock().tick(UNDO_WINDOW_MS);
      fixture.detectChanges();
      expect(row(fixture, 1)).not.toBeNull();
      expect(row(fixture, 1)?.classList).not.toContain('task-row--completed');
      expect(checkbox(fixture, 1)?.checked).toBeFalse();
    });

    it('unchecking a just-completed row also undoes', () => {
      taskService.completeTask.and.callFake((id, isCompleted) => of(makeTask(id, { isCompleted })));
      const fixture = render([makeTask(1)]);

      click(fixture, 1);
      click(fixture, 1);

      expect(taskService.completeTask.calls.mostRecent().args).toEqual([1, false]);
      jasmine.clock().tick(UNDO_WINDOW_MS);
      fixture.detectChanges();
      expect(row(fixture, 1)).not.toBeNull();
    });

    it('a completion failure unchecks the row and shows an error', () => {
      taskService.completeTask.and.returnValue(throwError(() => new Error('nope')));
      const fixture = render([makeTask(1)]);

      click(fixture, 1);

      expect(checkbox(fixture, 1)?.checked).toBeFalse();
      expect(row(fixture, 1)?.classList).not.toContain('task-row--completed');
      expect(root(fixture).querySelector('[role="alert"]')?.textContent).toContain("Couldn't complete");
      jasmine.clock().tick(UNDO_WINDOW_MS);
    });

    it('an undo failure removes the row and shows an error', () => {
      taskService.completeTask.and.callFake((id, isCompleted) =>
        isCompleted ? of(makeTask(id, { isCompleted })) : throwError(() => new Error('nope')),
      );
      const fixture = render([makeTask(1)]);

      click(fixture, 1);
      undoButton(fixture, 1)!.click();
      fixture.detectChanges();

      expect(row(fixture, 1)).toBeNull();
      expect(text(fixture)).toContain("Couldn't undo");
    });

    it('clears pending removal timers on destroy', () => {
      taskService.completeTask.and.returnValue(of(makeTask(1, { isCompleted: true })));
      const fixture = render([makeTask(1)]);

      click(fixture, 1);
      const component = fixture.componentInstance;
      fixture.destroy();
      jasmine.clock().tick(UNDO_WINDOW_MS);

      expect(component.tasks().length).toBe(1);
    });
  });

  describe('adding', () => {
    it('disables Add and explains when the user owns no calendar', () => {
      calendarService.getCalendars.and.returnValue(of(page<CalendarDto>([])));
      const fixture = render();

      const add = Array.from(root(fixture).querySelectorAll('button')).find((b) => b.textContent?.includes('Add'));
      expect(add?.disabled).toBeTrue();
      expect(text(fixture)).toContain('Create a calendar');
    });

    it('inserts a created task into its group without reloading', () => {
      const fixture = render([makeTask(1, { dueDate: day(3) })]);
      fixture.componentInstance.isAddOpen.set(true);
      fixture.detectChanges();

      fixture.componentInstance.onTaskCreated(makeTask(2, { title: 'Fresh', dueDate: null }));
      fixture.detectChanges();

      expect(taskService.getTasks).toHaveBeenCalledTimes(1);
      expect(root(fixture).querySelector('[data-group="none"]')?.textContent).toContain('Fresh');
      expect(fixture.componentInstance.isAddOpen()).toBeFalse();
    });
  });
});
