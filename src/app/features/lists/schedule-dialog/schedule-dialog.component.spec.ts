import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CalendarDto, PaginatedResult } from '../../../core/models/planner.models';
import { CalendarService } from '../../../core/services/calendar.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { MOCK_BUCKET_ITEMS } from '../lists.mock';
import { ScheduleDialogComponent } from './schedule-dialog.component';

const calendar = (id: number, title: string, isPrimary = false): CalendarDto =>
  ({ id, title, isPrimary, userId: 'me', color: '#000', isPublic: false, isVisible: true }) as CalendarDto;

const page = (items: CalendarDto[]): PaginatedResult<CalendarDto> => ({
  items,
  pageNumber: 1,
  totalPages: 1,
  totalCount: items.length,
  hasNextPage: false,
  hasPreviousPage: false,
});

describe('ScheduleDialogComponent', () => {
  let fixture: ComponentFixture<ScheduleDialogComponent>;
  let component: ScheduleDialogComponent;
  let calendarService: jasmine.SpyObj<CalendarService>;
  let itemService: jasmine.SpyObj<ListItemService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  async function setup(calendars: CalendarDto[]): Promise<void> {
    calendarService = jasmine.createSpyObj('CalendarService', ['getCalendars', 'getPublicCalendars']);
    calendarService.getCalendars.and.returnValue(of(page(calendars)));
    itemService = jasmine.createSpyObj('ListItemService', ['scheduleItem']);
    await TestBed.configureTestingModule({
      imports: [ScheduleDialogComponent],
      providers: [
        provideRouter([]),
        { provide: CalendarService, useValue: calendarService },
        { provide: ListItemService, useValue: itemService },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ScheduleDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('item', MOCK_BUCKET_ITEMS[0]);
    fixture.detectChanges();
  }

  it('offers only the calendars the user owns, primary first selected', async () => {
    await setup([calendar(7, 'Personal'), calendar(8, 'Main', true)]);

    expect(calendarService.getCalendars).toHaveBeenCalled();
    expect(calendarService.getPublicCalendars).not.toHaveBeenCalled();
    const options = Array.from(host().querySelectorAll('option')).map((o) => o.textContent?.trim());
    expect(options).toEqual(jasmine.arrayContaining(['Personal', 'Main']));
    expect(component.calendarId()).toBe('8');
  });

  it('schedules with local times sent as UTC', async () => {
    await setup([calendar(7, 'Personal')]);
    const scheduledItem = { ...MOCK_BUCKET_ITEMS[0], scheduledEvent: { id: 1, startTime: 'x', isAllDay: false } };
    itemService.scheduleItem.and.returnValue(of(scheduledItem));
    const scheduled = jasmine.createSpy('scheduled');
    component.scheduled.subscribe(scheduled);

    component.date.set('2027-01-16');
    component.startTime.set('10:00');
    component.endTime.set('11:00');
    component.save();

    expect(itemService.scheduleItem).toHaveBeenCalledWith(41, {
      calendarId: 7,
      startTime: new Date(2027, 0, 16, 10, 0).toISOString(),
      endTime: new Date(2027, 0, 16, 11, 0).toISOString(),
      isAllDay: false,
    });
    expect(scheduled).toHaveBeenCalledWith(scheduledItem);
  });

  it('sends all-day as 00:00 to 23:59 local', async () => {
    await setup([calendar(7, 'Personal')]);
    component.date.set('2027-01-16');
    component.isAllDay.set(true);

    expect(component.buildRequest()).toEqual({
      calendarId: 7,
      startTime: new Date(2027, 0, 16, 0, 0).toISOString(),
      endTime: new Date(2027, 0, 16, 23, 59).toISOString(),
      isAllDay: true,
    });
  });

  it('blocks saving when the end is before the start', async () => {
    await setup([calendar(7, 'Personal')]);
    component.startTime.set('11:00');
    component.endTime.set('10:00');
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="time-error"]')?.textContent).toContain('End time must be after');
    component.save();
    expect(itemService.scheduleItem).not.toHaveBeenCalled();
  });

  it('stays open with the chosen values when scheduling fails', async () => {
    await setup([calendar(7, 'Personal')]);
    itemService.scheduleItem.and.returnValue(throwError(() => new Error('boom')));
    const scheduled = jasmine.createSpy('scheduled');
    component.scheduled.subscribe(scheduled);
    component.date.set('2027-01-16');

    component.save();
    fixture.detectChanges();

    expect(scheduled).not.toHaveBeenCalled();
    expect(component.date()).toBe('2027-01-16');
    expect(host().textContent).toContain("Couldn't schedule it.");
  });

  it('explains when the user has no calendars', async () => {
    await setup([]);
    expect(host().querySelector('[data-testid="no-calendars"]')?.textContent).toContain('calendar of your own');
    component.save();
    expect(itemService.scheduleItem).not.toHaveBeenCalled();
  });
});
