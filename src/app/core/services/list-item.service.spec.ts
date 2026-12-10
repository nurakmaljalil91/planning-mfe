import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { BaseResponse } from '../models/planner.models';
import { MOCK_BUCKET_ITEMS, MOCK_WISHLIST_ITEMS } from '../../features/lists/lists.mock';
import { ListItemService } from './list-item.service';

const BASE_URL = `${environment.apiBaseUrl}/api/listitems`;

const ok = <T>(data: T): BaseResponse<T> => ({ success: true, message: null, errors: null, data });

describe('ListItemService', () => {
  let service: ListItemService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ListItemService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gets an item', () => {
    let result: unknown;
    service.getItem(31).subscribe((item) => (result = item));

    const req = http.expectOne(`${BASE_URL}/31`);
    expect(req.request.method).toBe('GET');
    req.flush(ok(MOCK_WISHLIST_ITEMS[0]));

    expect(result).toEqual(MOCK_WISHLIST_ITEMS[0]);
  });

  it('puts the item fields', () => {
    const fields = { text: 'Standing Desk', price: 1099, currency: 'MYR', priority: 'high' as const };
    service.updateItem(32, fields).subscribe();

    const req = http.expectOne(`${BASE_URL}/32`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(fields);
    req.flush(ok(MOCK_WISHLIST_ITEMS[1]));
  });

  it('checks an item without a done note', () => {
    service.checkItem(32).subscribe();

    const req = http.expectOne(`${BASE_URL}/32/check`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    expect('doneNote' in req.request.body).toBeFalse();
    req.flush(ok(MOCK_WISHLIST_ITEMS[1]));
  });

  it('leaves out a blank done note', () => {
    service.checkItem(41, '   ').subscribe();

    const req = http.expectOne(`${BASE_URL}/41/check`);
    expect(req.request.body).toEqual({});
    req.flush(ok(MOCK_BUCKET_ITEMS[0]));
  });

  it('checks an item with a trimmed done note', () => {
    service.checkItem(41, ' Went with family ').subscribe();

    const req = http.expectOne(`${BASE_URL}/41/check`);
    expect(req.request.body).toEqual({ doneNote: 'Went with family' });
    req.flush(ok(MOCK_BUCKET_ITEMS[2]));
  });

  it('unchecks an item', () => {
    service.uncheckItem(34).subscribe();

    const req = http.expectOne(`${BASE_URL}/34/uncheck`);
    expect(req.request.method).toBe('POST');
    req.flush(ok(MOCK_WISHLIST_ITEMS[3]));
  });

  it('schedules a bucket item', () => {
    const dto = {
      calendarId: 7,
      startTime: '2027-01-16T02:00:00.000Z',
      endTime: '2027-01-16T03:00:00.000Z',
      isAllDay: false,
    };
    service.scheduleItem(42, dto).subscribe();

    const req = http.expectOne(`${BASE_URL}/42/schedule`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(dto);
    req.flush(ok(MOCK_BUCKET_ITEMS[1]));
  });

  it('deletes an item', () => {
    let completed = false;
    service.deleteItem(12).subscribe({ complete: () => (completed = true) });

    const req = http.expectOne(`${BASE_URL}/12`);
    expect(req.request.method).toBe('DELETE');
    req.flush(ok('deleted'));

    expect(completed).toBeTrue();
  });
});
