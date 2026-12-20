import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { PlannerList } from '../../../core/models/planner.models';
import { CalendarService } from '../../../core/services/calendar.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import { MOCK_GROCERY_ITEMS, MOCK_GROCERY_LIST, MOCK_WISHLIST, MOCK_WISHLIST_ITEMS } from '../lists.mock';
import { ListDetailPageComponent } from './list-detail-page.component';

/** A JWT whose payload carries the given `sub`; the signature is never checked in the browser. */
function tokenFor(sub: string): string {
  const encode = (value: object): string => btoa(JSON.stringify(value)).replace(/=+$/, '');
  return `${encode({ alg: 'HS256' })}.${encode({ sub })}.signature`;
}

describe('ListDetailPageComponent sharing', () => {
  let fixture: ComponentFixture<ListDetailPageComponent>;
  let listService: jasmine.SpyObj<ListService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const shareSwitch = (): HTMLButtonElement | null =>
    host().querySelector('[data-testid="share-control"] button[role="switch"]');

  async function setup(list: PlannerList, items = MOCK_WISHLIST_ITEMS): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['getList', 'getItems', 'setVisibility', 'updateList']);
    listService.getList.and.returnValue(of(list));
    listService.getItems.and.returnValue(of(items));

    await TestBed.configureTestingModule({
      imports: [ListDetailPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: String(list.id) })), snapshot: {} },
        },
        { provide: ListService, useValue: listService },
        { provide: ListItemService, useValue: jasmine.createSpyObj('ListItemService', ['checkItem']) },
        {
          provide: CalendarService,
          useValue: jasmine.createSpyObj('CalendarService', { getCalendars: of({ items: [] }) }),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ListDetailPageComponent);
    fixture.detectChanges();
  }

  afterEach(() => localStorage.removeItem('auth_token'));

  it('turns sharing on: saves visibility friends and shows the wishlist as shared', async () => {
    await setup(MOCK_WISHLIST);
    listService.setVisibility.and.returnValue(of({ ...MOCK_WISHLIST, visibility: 'friends' }));

    expect(shareSwitch()?.getAttribute('aria-checked')).toBe('false');
    expect(host().textContent).toContain('Only you can see this wishlist.');
    shareSwitch()!.click();
    fixture.detectChanges();

    expect(listService.setVisibility).toHaveBeenCalledWith(MOCK_WISHLIST.id, 'friends');
    expect(shareSwitch()?.getAttribute('aria-checked')).toBe('true');
    expect(host().textContent).toContain('Your friends can see this wishlist, but not change it.');
    expect(host().querySelector('[data-testid="status"]')?.textContent).toContain('is now shared with your friends');
  });

  it('turns sharing off', async () => {
    await setup({ ...MOCK_WISHLIST, visibility: 'friends' });
    listService.setVisibility.and.returnValue(of(MOCK_WISHLIST));

    shareSwitch()!.click();
    fixture.detectChanges();

    expect(listService.setVisibility).toHaveBeenCalledWith(MOCK_WISHLIST.id, 'private');
    expect(shareSwitch()?.getAttribute('aria-checked')).toBe('false');
  });

  it('goes back to not shared with an error message when saving fails', async () => {
    await setup(MOCK_WISHLIST);
    const response = new Subject<PlannerList>();
    listService.setVisibility.and.returnValue(response);

    shareSwitch()!.click();
    fixture.detectChanges();
    // Shown as shared and locked while saving.
    expect(shareSwitch()?.getAttribute('aria-checked')).toBe('true');
    expect(shareSwitch()?.disabled).toBeTrue();

    response.error(new Error('offline'));
    fixture.detectChanges();

    expect(shareSwitch()?.getAttribute('aria-checked')).toBe('false');
    expect(shareSwitch()?.disabled).toBeFalse();
    expect(host().querySelector('[role="alert"]')?.textContent).toContain("Couldn't share");
  });

  it('offers no share control on other kinds of list', async () => {
    await setup(MOCK_GROCERY_LIST, MOCK_GROCERY_ITEMS);

    expect(host().querySelector('[data-testid="share-control"]')).toBeNull();
  });

  it("opens a friend's wishlist in the read-only view", async () => {
    localStorage.setItem('auth_token', tokenFor('someone-else'));
    await setup({ ...MOCK_WISHLIST, visibility: 'friends', ownerId: 'owner-1' });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    fixture.componentInstance.load();

    expect(navigate).toHaveBeenCalledWith(['../shared', MOCK_WISHLIST.id], jasmine.objectContaining({ replaceUrl: true }));
  });

  it('keeps the owner on the editable view', async () => {
    localStorage.setItem('auth_token', tokenFor('owner-1'));
    await setup({ ...MOCK_WISHLIST, ownerId: 'owner-1' });
    const navigate = spyOn(TestBed.inject(Router), 'navigate');

    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(navigate).not.toHaveBeenCalled();
    expect(shareSwitch()).not.toBeNull();
  });
});
