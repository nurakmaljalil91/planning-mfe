import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { CalendarService } from '../../core/services/calendar.service';
import { ListService } from '../../core/services/list.service';
import { PublicProfileService } from '../../core/services/public-profile.service';
import { PLANNING_ROUTES } from '../../planning.routes';
import { ListDetailPageComponent } from './list-detail-page/list-detail-page.component';
import { MOCK_BUCKET_ITEMS, MOCK_BUCKET_LIST, MOCK_LISTS } from './lists.mock';
import { ListsPageComponent } from './lists-page/lists-page.component';
import { SharedWishlistPageComponent } from './shared-wishlist-page/shared-wishlist-page.component';
import { LISTS_ROUTES } from './lists.routes';

@Component({ selector: 'app-calendar-stub', template: '' })
class CalendarStubComponent {}

describe('lists routes', () => {
  beforeEach(() => {
    const listService = jasmine.createSpyObj('ListService', [
      'getLists',
      'getList',
      'getItems',
      'deleteList',
      'updateList',
    ]);
    listService.deleteList.and.returnValue(of(undefined));
    listService.updateList.and.returnValue(of({ ...MOCK_BUCKET_LIST, isArchived: true }));
    listService.getLists.and.returnValue(of(MOCK_LISTS));
    listService.getList.and.returnValue(of(MOCK_BUCKET_LIST));
    listService.getItems.and.returnValue(of(MOCK_BUCKET_ITEMS));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'planning',
            children: [{ path: '', component: CalendarStubComponent }, ...LISTS_ROUTES],
          },
        ]),
        { provide: ListService, useValue: listService },
        { provide: PublicProfileService, useValue: jasmine.createSpyObj('PublicProfileService', ['getProfile']) },
        {
          provide: CalendarService,
          useValue: jasmine.createSpyObj('CalendarService', ['getCalendars']),
        },
      ],
    });
  });

  it('are mounted in the planning routes without role restrictions', () => {
    const shellChildren = PLANNING_ROUTES[0].children ?? [];
    for (const path of ['lists', 'lists/shared/:id', 'lists/:id']) {
      const route = shellChildren.find((r) => r.path === path);
      expect(route).withContext(path).toBeDefined();
      expect(route?.data).withContext(path).toBeUndefined();
      expect(route?.canActivate).withContext(path).toBeUndefined();
    }
  });

  it('opens the Lists page at /planning/lists', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/planning/lists', ListsPageComponent);
    expect(page).toBeInstanceOf(ListsPageComponent);
    harness.detectChanges();
    const link = harness.routeNativeElement?.querySelector(
      '[data-list-id="4"] a',
    ) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/planning/lists/4');
  });

  it('opens a list directly and links back and to the calendar date', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/planning/lists/4', ListDetailPageComponent);
    expect(page).toBeInstanceOf(ListDetailPageComponent);
    harness.detectChanges();

    const root = harness.routeNativeElement as HTMLElement;
    expect(root.querySelector('a[href="/planning/lists"]')).not.toBeNull();

    const scheduled = root.querySelector(
      '[data-item-id="42"] [data-testid="scheduled"]',
    ) as HTMLAnchorElement;
    const eventDate = new Date('2027-01-16T02:00:00Z');
    const expectedDate = [
      eventDate.getFullYear(),
      String(eventDate.getMonth() + 1).padStart(2, '0'),
      String(eventDate.getDate()).padStart(2, '0'),
    ].join('-');
    expect(scheduled.getAttribute('href')).toBe(`/planning?date=${expectedDate}`);

    scheduled.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(`/planning?date=${expectedDate}`);
  });

  it("opens a friend's shared wishlist at /planning/lists/shared/:id", async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/planning/lists/shared/4', SharedWishlistPageComponent);

    expect(page).toBeInstanceOf(SharedWishlistPageComponent);
    expect(page.listId()).toBe(4);
  });

  it('returns to the Lists page after deleting or archiving a list', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    const page = await harness.navigateByUrl('/planning/lists/4', ListDetailPageComponent);
    page.confirmDeleteList(MOCK_BUCKET_LIST);
    await harness.fixture.whenStable();
    expect(router.url).toBe('/planning/lists');

    const again = await harness.navigateByUrl('/planning/lists/4', ListDetailPageComponent);
    again.onListAction({ label: 'Archive', value: 'archive' });
    await harness.fixture.whenStable();
    expect(router.url).toBe('/planning/lists');
  });
});
