import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { PlannerList, PlannerListItem } from '../../../core/models/planner.models';
import { ListService } from '../../../core/services/list.service';
import { PublicProfileService } from '../../../core/services/public-profile.service';
import { makeListItem, MOCK_GROCERY_LIST, MOCK_WISHLIST, MOCK_WISHLIST_ITEMS } from '../lists.mock';
import { SharedWishlistPageComponent } from './shared-wishlist-page.component';

const FRIEND_LIST: PlannerList = { ...MOCK_WISHLIST, visibility: 'friends', ownerId: 'friend-1' };
const BOUGHT = makeListItem({ id: 39, listId: 3, text: 'Board game', isChecked: true, checkedAt: '2026-12-01T00:00:00Z' });
const BOUGHT_COUNT = MOCK_WISHLIST_ITEMS.filter((i) => i.isChecked).length + 1;

describe('SharedWishlistPageComponent', () => {
  let fixture: ComponentFixture<SharedWishlistPageComponent>;
  let listService: jasmine.SpyObj<ListService>;
  let profiles: jasmine.SpyObj<PublicProfileService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const testId = (id: string): HTMLElement | null => host().querySelector(`[data-testid="${id}"]`);

  async function setup(
    list: PlannerList | HttpErrorResponse,
    items: PlannerListItem[] = [...MOCK_WISHLIST_ITEMS, BOUGHT],
  ): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['getList', 'getItems']);
    listService.getList.and.returnValue(list instanceof HttpErrorResponse ? throwError(() => list) : of(list));
    listService.getItems.and.returnValue(list instanceof HttpErrorResponse ? throwError(() => list) : of(items));
    profiles = jasmine.createSpyObj('PublicProfileService', ['getProfile']);
    profiles.getProfile.and.returnValue(
      of({ userId: 'friend-1', username: 'ben', displayName: 'Ben Lee', imageUrl: null }),
    );

    await TestBed.configureTestingModule({
      imports: [SharedWishlistPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: '3' })) } },
        { provide: ListService, useValue: listService },
        { provide: PublicProfileService, useValue: profiles },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SharedWishlistPageComponent);
    fixture.detectChanges();
  }

  afterEach(() => localStorage.removeItem('auth_token'));

  it("shows the friend's name, the items with their details and the unbought total", async () => {
    await setup(FRIEND_LIST);

    expect(profiles.getProfile).toHaveBeenCalledWith('friend-1');
    expect(testId('wishlist-owner')?.textContent).toContain("Ben Lee's wishlist");
    expect(testId('list-title')?.textContent).toContain('Things to buy');
    const open = testId('open-items') as HTMLElement;
    expect(open.textContent).toContain('Google Pixel 9');
    expect(open.querySelector('[data-testid="price"]')?.textContent).toContain('3,999');
    expect(open.querySelector('[data-priority="high"]')).not.toBeNull();
    expect(open.querySelector('[data-testid="item-link"]')?.getAttribute('href')).toBe('https://store.google.com/pixel');
    expect(testId('unbought-totals')).not.toBeNull();
    expect(testId('bought-section')?.textContent).toContain(`Bought (${BOUGHT_COUNT})`);
  });

  it('has no editing controls', async () => {
    await setup(FRIEND_LIST);

    expect(host().querySelector('input[type="checkbox"]')).toBeNull();
    expect(host().querySelector('[data-testid="quick-add"]')).toBeNull();
    expect(host().querySelector('cxs-action-menu')).toBeNull();
    expect(host().querySelector('button[aria-label^="Edit"]')).toBeNull();
    expect(host().querySelector('[data-testid="share-control"]')).toBeNull();
  });

  it('still shows the wishlist when the owner name cannot be loaded', async () => {
    await setup(FRIEND_LIST);
    profiles.getProfile.and.returnValue(throwError(() => new Error('down')));

    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(testId('wishlist-owner')?.textContent).toContain("A friend's wishlist");
    expect(testId('open-items')).not.toBeNull();
  });

  it('says the wishlist is not available, with a link back to Friends, when it cannot be read', async () => {
    await setup(new HttpErrorResponse({ status: 404 }));

    expect(testId('wishlist-unavailable')?.textContent).toContain('This wishlist is not available');
    expect(testId('back-to-friends')?.getAttribute('href')).toBe('/friends');
    expect(testId('open-items')).toBeNull();
  });

  it('says the wishlist is not available when it is no longer shared or is not a wishlist', async () => {
    await setup({ ...FRIEND_LIST, visibility: 'private' });
    expect(testId('wishlist-unavailable')).not.toBeNull();

    listService.getList.and.returnValue(of({ ...MOCK_GROCERY_LIST, ownerId: 'friend-1', visibility: 'friends' }));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(testId('wishlist-unavailable')).not.toBeNull();
  });

  it('offers a retry when loading fails for another reason', async () => {
    await setup(new HttpErrorResponse({ status: 500 }));

    expect(host().textContent).toContain("Couldn't load this wishlist.");
    expect(testId('wishlist-unavailable')).toBeNull();
  });

  it('opens the editable view when it is your own wishlist', async () => {
    const payload = btoa(JSON.stringify({ sub: 'friend-1' })).replace(/=+$/, '');
    localStorage.setItem('auth_token', `h.${payload}.s`);
    await setup(FRIEND_LIST);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    fixture.componentInstance.load();

    expect(navigate).toHaveBeenCalledWith(['../..', 3], jasmine.objectContaining({ replaceUrl: true }));
  });
});
