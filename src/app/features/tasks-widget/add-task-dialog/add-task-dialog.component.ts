import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CxsButtonComponent,
  CxsDatepickerComponent,
  CxsDialogComponent,
  CxsInputComponent,
  CxsSelectComponent,
} from 'cerxos-ui';

import { CalendarDto, PlannerTaskDto } from '../../../core/models/planner.models';
import { PlannerTaskService } from '../../../core/services/planner-task.service';
import { endOfLocalDay } from '../../../core/utils/task-grouping';

/**
 * Dialog for adding a planner task from the dashboard Tasks widget. It renders open; the parent mounts
 * it to open and unmounts it on `created` or `dismissed`, so every open starts from a clean form.
 */
@Component({
  selector: 'app-add-task-dialog',
  standalone: true,
  imports: [
    FormsModule,
    CxsDialogComponent,
    CxsInputComponent,
    CxsSelectComponent,
    CxsDatepickerComponent,
    CxsButtonComponent,
  ],
  templateUrl: './add-task-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddTaskDialogComponent implements OnInit {
  private readonly taskService = inject(PlannerTaskService);

  /** Calendars the user owns; only these can receive new tasks. */
  readonly calendars = input<CalendarDto[]>([]);
  readonly created = output<PlannerTaskDto>();
  readonly dismissed = output<void>();

  readonly title = signal('');
  readonly calendarId = signal<string>('');
  /** Due date as `YYYY-MM-DD`, or empty for no due date. */
  readonly dueDate = signal('');
  /** Due time as `HH:mm`, or empty for end of day. */
  readonly dueTime = signal('');
  readonly isSaving = signal(false);
  readonly titleError = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly hasCalendars = computed(() => this.calendars().length > 0);
  readonly showCalendarSelect = computed(() => this.calendars().length > 1);

  ngOnInit(): void {
    const calendars = this.calendars();
    const preferred = calendars.find((c) => c.isPrimary) ?? calendars[0];
    this.calendarId.set(preferred ? String(preferred.id) : '');
  }

  onDateChange(value: string): void {
    this.dueDate.set(value ?? '');
    if (!value) {
      this.dueTime.set('');
    }
  }

  onOpenChange(open: boolean): void {
    if (!open) {
      this.dismissed.emit();
    }
  }

  save(): void {
    const title = this.title().trim();
    if (!title) {
      this.titleError.set('Title is required.');
      return;
    }
    this.titleError.set(null);

    const calendarId = Number(this.calendarId());
    if (!this.hasCalendars() || !calendarId) {
      this.error.set('Create a calendar before adding tasks.');
      return;
    }

    this.error.set(null);
    this.isSaving.set(true);

    this.taskService
      .createTask({ calendarId, title, dueDate: this.buildDueDate() })
      .subscribe({
        next: (task) => {
          this.isSaving.set(false);
          this.created.emit(task);
        },
        error: () => {
          this.isSaving.set(false);
          this.error.set("Couldn't add the task. Please try again.");
        },
      });
  }

  /** Builds the ISO due date: date-only means the end of that local day. */
  private buildDueDate(): string | null {
    const date = this.dueDate();
    if (!date) {
      return null;
    }

    const [year, month, day] = date.split('-').map(Number);
    const time = this.dueTime();
    if (!time) {
      return endOfLocalDay(new Date(year, month - 1, day)).toISOString();
    }

    const [hours, minutes] = time.split(':').map(Number);
    return new Date(year, month - 1, day, hours, minutes, 0, 0).toISOString();
  }
}
