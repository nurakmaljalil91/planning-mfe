import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  CxsButtonComponent,
  CxsDatepickerComponent,
  CxsDialogComponent,
  CxsSelectComponent,
  CxsToggleComponent,
} from 'cerxos-ui';

import { CalendarDto, PlannerListItem, ScheduleListItemDto } from '../../../core/models/planner.models';
import { CalendarService } from '../../../core/services/calendar.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { parseLocalDate, toLocalDateString } from '../list-utils';

const CALENDARS_PAGE_SIZE = 100;

/**
 * Schedules a bucket item as a Planner event in one of the user's own calendars. It renders open;
 * the parent mounts it to open and unmounts it on `scheduled` or `dismissed`. A failed save keeps
 * it open with the chosen values.
 */
@Component({
  selector: 'app-schedule-dialog',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    CxsDialogComponent,
    CxsSelectComponent,
    CxsDatepickerComponent,
    CxsToggleComponent,
    CxsButtonComponent,
  ],
  templateUrl: './schedule-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScheduleDialogComponent implements OnInit {
  private readonly calendarService = inject(CalendarService);
  private readonly itemService = inject(ListItemService);

  readonly item = input.required<PlannerListItem>();
  readonly scheduled = output<PlannerListItem>();
  readonly dismissed = output<void>();

  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);
  /** Calendars the user owns; `GET /api/calendars` returns only those. */
  readonly calendars = signal<CalendarDto[]>([]);
  readonly calendarId = signal('');
  /** Date as `YYYY-MM-DD`. */
  readonly date = signal(toLocalDateString(new Date()));
  readonly isAllDay = signal(false);
  readonly startTime = signal('10:00');
  readonly endTime = signal('11:00');
  readonly isSaving = signal(false);
  readonly error = signal<string | null>(null);

  readonly hasCalendars = computed(() => this.calendars().length > 0);
  readonly timeError = computed(() => {
    if (this.isAllDay()) {
      return null;
    }
    if (!this.startTime() || !this.endTime()) {
      return 'Choose a start and end time.';
    }
    return this.endTime() <= this.startTime() ? 'End time must be after the start time.' : null;
  });
  readonly canSave = computed(
    () => this.hasCalendars() && !!this.calendarId() && !!this.date() && !this.timeError() && !this.isSaving(),
  );

  ngOnInit(): void {
    this.calendarService.getCalendars({ page: 1, total: CALENDARS_PAGE_SIZE }).subscribe({
      next: (result) => {
        const calendars = result.items ?? [];
        this.calendars.set(calendars);
        const preferred = calendars.find((c) => c.isPrimary) ?? calendars[0];
        this.calendarId.set(preferred ? String(preferred.id) : '');
        this.isLoading.set(false);
      },
      error: () => {
        this.loadError.set("Couldn't load your calendars.");
        this.isLoading.set(false);
      },
    });
  }

  save(): void {
    if (!this.canSave()) {
      return;
    }
    this.error.set(null);
    this.isSaving.set(true);

    this.itemService.scheduleItem(this.item().id, this.buildRequest()).subscribe({
      next: (item) => {
        this.isSaving.set(false);
        this.scheduled.emit(item);
      },
      error: () => {
        this.isSaving.set(false);
        this.error.set("Couldn't schedule it. Please try again.");
      },
    });
  }

  /**
   * Local date and times as UTC ISO strings. All-day runs from 00:00 to 23:59 local, matching the
   * calendar's event composer.
   */
  buildRequest(): ScheduleListItemDto {
    const day = parseLocalDate(this.date());
    const at = (time: string): string => {
      const [hours, minutes] = time.split(':').map(Number);
      const value = new Date(day);
      value.setHours(hours, minutes, 0, 0);
      return value.toISOString();
    };
    const allDay = this.isAllDay();
    return {
      calendarId: Number(this.calendarId()),
      startTime: at(allDay ? '00:00' : this.startTime()),
      endTime: at(allDay ? '23:59' : this.endTime()),
      isAllDay: allDay,
    };
  }
}
