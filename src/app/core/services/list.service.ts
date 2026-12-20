import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  BaseResponse,
  CreatePlannerListDto,
  ListVisibility,
  PlannerList,
  PlannerListItem,
  PlannerListItemFields,
  UpdatePlannerListDto,
} from '../models/planner.models';
import { toHttpParams } from './http-params';

/** Client for the PlannerService `/api/lists` endpoints. */
@Injectable({ providedIn: 'root' })
export class ListService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/lists`;

  /** Lists the caller's lists; archived lists are only included when asked for. */
  getLists(includeArchived = false): Observable<PlannerList[]> {
    const params = toHttpParams({ includeArchived: includeArchived || undefined });
    return this.http
      .get<BaseResponse<PlannerList[]>>(this.baseUrl, { params })
      .pipe(map((response) => response.data));
  }

  /** Gets a list: one the caller owns, or a friend's wishlist shared with friends. */
  getList(id: number): Observable<PlannerList> {
    return this.http
      .get<BaseResponse<PlannerList>>(`${this.baseUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  /** Lists the non-archived wishlists a friend shares with friends; empty when they are not a friend. */
  getSharedLists(ownerId: string): Observable<PlannerList[]> {
    const params = toHttpParams({ ownerId });
    return this.http
      .get<BaseResponse<PlannerList[]>>(`${this.baseUrl}/shared`, { params })
      .pipe(map((response) => response.data));
  }

  /** Shares a wishlist with friends or makes it private again. */
  setVisibility(id: number, visibility: ListVisibility): Observable<PlannerList> {
    return this.updateList(id, { visibility });
  }

  createList(dto: CreatePlannerListDto): Observable<PlannerList> {
    return this.http
      .post<BaseResponse<PlannerList>>(this.baseUrl, dto)
      .pipe(map((response) => response.data));
  }

  updateList(id: number, dto: UpdatePlannerListDto): Observable<PlannerList> {
    return this.http
      .patch<BaseResponse<PlannerList>>(`${this.baseUrl}/${id}`, dto)
      .pipe(map((response) => response.data));
  }

  deleteList(id: number): Observable<void> {
    return this.http.delete<BaseResponse<string>>(`${this.baseUrl}/${id}`).pipe(map(() => undefined));
  }

  /** Items of a list: open items in sort order, then checked items, most recently checked first. */
  getItems(listId: number): Observable<PlannerListItem[]> {
    return this.http
      .get<BaseResponse<PlannerListItem[]>>(`${this.baseUrl}/${listId}/items`)
      .pipe(map((response) => response.data));
  }

  /**
   * Adds an item. On a grocery list, text matching a checked item reuses that item instead; the
   * returned item then has `reused` set.
   */
  addItem(listId: number, fields: PlannerListItemFields): Observable<PlannerListItem> {
    return this.http
      .post<BaseResponse<PlannerListItem>>(`${this.baseUrl}/${listId}/items`, fields)
      .pipe(map((response) => response.data));
  }

  /** Starts a new trip on a grocery list, unchecking its checked staples; emits how many were unchecked. */
  startNewTrip(listId: number): Observable<number> {
    return this.http
      .post<BaseResponse<number>>(`${this.baseUrl}/${listId}/newtrip`, {})
      .pipe(map((response) => response.data));
  }

  /** Deletes a grocery list's checked items that are not staples; emits how many were deleted. */
  clearDone(listId: number): Observable<number> {
    return this.http
      .post<BaseResponse<number>>(`${this.baseUrl}/${listId}/cleardone`, {})
      .pipe(map((response) => response.data));
  }
}
