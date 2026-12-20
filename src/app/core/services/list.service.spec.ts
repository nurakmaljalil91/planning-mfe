import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { BaseResponse, PlannerListItem } from '../models/planner.models';
import { MOCK_GROCERY_ITEMS, MOCK_LISTS, MOCK_WISHLIST } from '../../features/lists/lists.mock';
import { ListService } from './list.service';

const BASE_URL = `${environment.apiBaseUrl}/api/lists`;

const ok = <T>(data: T): BaseResponse<T> => ({ success: true, message: null, errors: null, data });

describe('ListService', () => {
  let service: ListService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ListService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gets non-archived lists without a query param', () => {
    let result: unknown;
    service.getLists().subscribe((lists) => (result = lists));

    const req = http.expectOne(BASE_URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.has('includeArchived')).toBeFalse();
    req.flush(ok(MOCK_LISTS));

    expect(result).toEqual(MOCK_LISTS);
  });

  it('asks for archived lists when requested', () => {
    service.getLists(true).subscribe();

    const req = http.expectOne((r) => r.url === BASE_URL);
    expect(req.request.params.get('includeArchived')).toBe('true');
    req.flush(ok([]));
  });

  it("lists a friend's shared wishlists", () => {
    let result: unknown;
    service.getSharedLists('friend-1').subscribe((lists) => (result = lists));

    const req = http.expectOne((r) => r.url === `${BASE_URL}/shared`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('ownerId')).toBe('friend-1');
    req.flush(ok([MOCK_WISHLIST]));

    expect(result).toEqual([MOCK_WISHLIST]);
  });

  it('shares a wishlist with friends and makes it private again', () => {
    service.setVisibility(7, 'friends').subscribe();
    let req = http.expectOne(`${BASE_URL}/7`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'friends' });
    req.flush(ok({ ...MOCK_WISHLIST, visibility: 'friends' }));

    service.setVisibility(7, 'private').subscribe();
    req = http.expectOne(`${BASE_URL}/7`);
    expect(req.request.body).toEqual({ visibility: 'private' });
    req.flush(ok(MOCK_WISHLIST));
  });

  it('gets one list', () => {
    let result: unknown;
    service.getList(3).subscribe((list) => (result = list));

    const req = http.expectOne(`${BASE_URL}/3`);
    expect(req.request.method).toBe('GET');
    req.flush(ok(MOCK_WISHLIST));

    expect(result).toEqual(MOCK_WISHLIST);
  });

  it('creates a list', () => {
    service.createList({ name: 'Packing', kind: 'general' }).subscribe();

    const req = http.expectOne(BASE_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Packing', kind: 'general' });
    req.flush(ok(MOCK_LISTS[1]));
  });

  it('patches a list with only the given fields', () => {
    service.updateList(2, { isArchived: true }).subscribe();

    const req = http.expectOne(`${BASE_URL}/2`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isArchived: true });
    req.flush(ok(MOCK_LISTS[1]));
  });

  it('deletes a list', () => {
    let completed = false;
    service.deleteList(2).subscribe({ complete: () => (completed = true) });

    const req = http.expectOne(`${BASE_URL}/2`);
    expect(req.request.method).toBe('DELETE');
    req.flush(ok('deleted'));

    expect(completed).toBeTrue();
  });

  it('gets the items of a list', () => {
    let result: unknown;
    service.getItems(1).subscribe((items) => (result = items));

    const req = http.expectOne(`${BASE_URL}/1/items`);
    expect(req.request.method).toBe('GET');
    req.flush(ok(MOCK_GROCERY_ITEMS));

    expect(result).toEqual(MOCK_GROCERY_ITEMS);
  });

  it('adds an item to a list', () => {
    service.addItem(1, { text: 'Eggs' }).subscribe();

    const req = http.expectOne(`${BASE_URL}/1/items`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ text: 'Eggs' });
    req.flush(ok(MOCK_GROCERY_ITEMS[0]));
  });

  it('sends grocery fields and passes the reused flag through', () => {
    let result: PlannerListItem | undefined;
    service.addItem(1, { text: 'eggs', aisle: 'dairy_eggs', isStaple: true }).subscribe((item) => (result = item));

    const req = http.expectOne(`${BASE_URL}/1/items`);
    expect(req.request.body).toEqual({ text: 'eggs', aisle: 'dairy_eggs', isStaple: true });
    req.flush(ok({ ...MOCK_GROCERY_ITEMS[0], aisle: 'dairy_eggs', isStaple: true, reused: true }));

    expect(result?.reused).toBeTrue();
    expect(result?.aisle).toBe('dairy_eggs');
  });

  it('starts a new trip and emits the unchecked count', () => {
    let result: number | undefined;
    service.startNewTrip(1).subscribe((count) => (result = count));

    const req = http.expectOne(`${BASE_URL}/1/newtrip`);
    expect(req.request.method).toBe('POST');
    req.flush(ok(3));

    expect(result).toBe(3);
  });

  it('clears done items and emits the deleted count', () => {
    let result: number | undefined;
    service.clearDone(1).subscribe((count) => (result = count));

    const req = http.expectOne(`${BASE_URL}/1/cleardone`);
    expect(req.request.method).toBe('POST');
    req.flush(ok(2));

    expect(result).toBe(2);
  });
});
