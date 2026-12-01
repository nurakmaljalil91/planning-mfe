import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { EMPTY, expand, forkJoin, Observable, reduce } from 'rxjs';
import { CxsButtonComponent, CxsCardComponent, CxsCheckboxComponent } from 'cerxos-ui';

import { CalendarDto, PaginatedResult, PlannerTaskDto } from '../../core/models/planner.models';
import { CalendarService } from '../../core/services/calendar.service';
import { PlannerTaskService } from '../../core/services/planner-task.service';
import { daysOverdue, groupTasks, isEndOfLocalDay } from '../../core/utils/task-grouping';
import { AddTaskDialogComponent } from './add-task-dialog/add-task-dialog.component';

/** Page size used when following pages of open tasks. */
export const TASKS_PAGE_SIZE = 200;
/** How long a completed row stays visible with Undo before it leaves the list. */
export const UNDO_WINDOW_MS = 5000;
const CALENDARS_PAGE_SIZE = 100;

/** Completion state of a row: saving the completion, completed and undoable, or undoing. */
type CompletionState = 'saving' | 'done' | 'undoing';

@Component({
  selector: 'app-tasks-widget',
  standalone: true,
  imports: [CxsCardComponent, CxsCheckboxComponent, CxsButtonComponent, AddTaskDialogComponent],
  templateUrl: './tasks-widget.component.html',
  // Shadow DOM isolates the widget from the host shell's stylesheet, so it bundles its own copy of the
  // global Tailwind build (see UpcomingEventsWidgetComponent).
  styleUrls: ['../../../styles.css', './tasks-widget.component.css'],
  encapsulation: ViewEncapsulation.ShadowDom,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TasksWidgetComponent implements OnInit, OnDestroy {
  private readonly taskService = inject(PlannerTaskService);
  private readonly calendarService = inject(CalendarService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly removalTimers = new Map<number, ReturnType<typeof setTimeout>>();

  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly tasks = signal<PlannerTaskDto[]>([]);
  readonly ownedCalendars = signal<CalendarDto[]>([]);
  readonly completion = signal<ReadonlyMap<number, CompletionState>>(new Map());
  readonly isAddOpen = signal(false);
  readonly now = signal(new Date());

  readonly ownedCalendarIds = computed(() => new Set(this.ownedCalendars().map((c) => c.id)));
  readonly groups = computed(() => groupTasks(this.tasks(), this.now()));
  readonly canAdd = computed(() => this.ownedCalendars().length > 0);

  ngOnInit(): void {
    forkJoin({
      calendars: this.calendarService.getCalendars({ page: 1, total: CALENDARS_PAGE_SIZE }),
      tasks: this.loadAllOpenTasks(),
    }).subscribe({
      next: ({ calendars, tasks }) => {
        this.ownedCalendars.set(calendars.items ?? []);
        this.tasks.set(tasks);
        this.now.set(new Date());
        this.isLoading.set(false);
      },
      error: () => {
        this.loadError.set('Failed to load tasks.');
        this.isLoading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    for (const timer of this.removalTimers.values()) {
      clearTimeout(timer);
    }
    this.removalTimers.clear();
  }

  canComplete(task: PlannerTaskDto): boolean {
    return this.ownedCalendarIds().has(task.calendarId);
  }

  completionState(task: PlannerTaskDto): CompletionState | undefined {
    return this.completion().get(task.id);
  }

  onCheckedChange(task: PlannerTaskDto, checked: boolean): void {
    const state = this.completionState(task);
    if (checked && !state) {
      this.complete(task);
    } else if (!checked && state === 'done') {
      this.undo(task);
    }
  }

  /** Marks a task completed optimistically; on failure the row reverts and an error is shown. */
  complete(task: PlannerTaskDto): void {
    this.actionError.set(null);
    this.setCompletion(task.id, 'saving');
    // Render the optimistic state now so a revert is always a real checked -> unchecked change,
    // even when the request fails synchronously.
    this.changeDetector.detectChanges();

    this.taskService.completeTask(task.id, true).subscribe({
      next: () => {
        this.setCompletion(task.id, 'done');
        this.removalTimers.set(
          task.id,
          setTimeout(() => this.removeTask(task.id), UNDO_WINDOW_MS),
        );
      },
      error: () => {
        this.setCompletion(task.id, undefined);
        this.actionError.set(`Couldn't complete "${task.title}". Please try again.`);
      },
    });
  }

  undo(task: PlannerTaskDto): void {
    if (this.completionState(task) !== 'done') {
      return;
    }
    this.clearTimer(task.id);
    this.actionError.set(null);
    this.setCompletion(task.id, 'undoing');

    this.taskService.completeTask(task.id, false).subscribe({
      next: () => this.setCompletion(task.id, undefined),
      error: () => {
        this.removeTask(task.id);
        this.actionError.set(`Couldn't undo "${task.title}". It stays completed.`);
      },
    });
  }

  openAdd(): void {
    if (this.canAdd()) {
      this.isAddOpen.set(true);
    }
  }

  onTaskCreated(task: PlannerTaskDto): void {
    this.now.set(new Date());
    this.tasks.update((tasks) => [...tasks, task]);
    this.isAddOpen.set(false);
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  }

  /** Due time, or null for date-only tasks (stored at the end of a local day). */
  formatTime(iso: string): string | null {
    const due = new Date(iso);
    return isEndOfLocalDay(due) ? null : due.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  overdueLabel(iso: string): string {
    const days = daysOverdue(new Date(iso), this.now());
    if (days === 0) {
      return 'Overdue';
    }
    return days === 1 ? '1 day overdue' : `${days} days overdue`;
  }

  private loadAllOpenTasks(): Observable<PlannerTaskDto[]> {
    const fetchPage = (page: number): Observable<PaginatedResult<PlannerTaskDto>> =>
      this.taskService.getTasks(undefined, {
        isCompleted: false,
        sortBy: 'DueDate',
        page,
        total: TASKS_PAGE_SIZE,
      });

    return fetchPage(1).pipe(
      expand((result, index) => {
        const page = index + 1;
        const hasMore = page * TASKS_PAGE_SIZE < result.totalCount && (result.items?.length ?? 0) > 0;
        return hasMore ? fetchPage(page + 1) : EMPTY;
      }),
      reduce((all, result) => all.concat(result.items ?? []), [] as PlannerTaskDto[]),
    );
  }

  private setCompletion(id: number, state: CompletionState | undefined): void {
    this.completion.update((current) => {
      const next = new Map(current);
      if (state) {
        next.set(id, state);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  private removeTask(id: number): void {
    this.clearTimer(id);
    this.setCompletion(id, undefined);
    this.tasks.update((tasks) => tasks.filter((t) => t.id !== id));
  }

  private clearTimer(id: number): void {
    const timer = this.removalTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.removalTimers.delete(id);
    }
  }
}
