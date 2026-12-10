import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  BaseResponse,
  PlannerListItem,
  PlannerListItemFields,
  ScheduleListItemDto,
} from '../models/planner.models';

/** Client for the PlannerService `/api/listitems` endpoints. */
@Injectable({ providedIn: 'root' })
export class ListItemService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/listitems`;

  getItem(id: number): Observable<PlannerListItem> {
    return this.http
      .get<BaseResponse<PlannerListItem>>(`${this.baseUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  /** Replaces the item's fields; fields left out are cleared. */
  updateItem(id: number, fields: PlannerListItemFields): Observable<PlannerListItem> {
    return this.http
      .put<BaseResponse<PlannerListItem>>(`${this.baseUrl}/${id}`, fields)
      .pipe(map((response) => response.data));
  }

  /** Checks an item. A done note is only sent when given (bucket items only). */
  checkItem(id: number, doneNote?: string | null): Observable<PlannerListItem> {
    const note = doneNote?.trim();
    const body = note ? { doneNote: note } : {};
    return this.http
      .post<BaseResponse<PlannerListItem>>(`${this.baseUrl}/${id}/check`, body)
      .pipe(map((response) => response.data));
  }

  uncheckItem(id: number): Observable<PlannerListItem> {
    return this.http
      .post<BaseResponse<PlannerListItem>>(`${this.baseUrl}/${id}/uncheck`, {})
      .pipe(map((response) => response.data));
  }

  /** Creates a Planner event from an open bucket item and links the item to it. */
  scheduleItem(id: number, dto: ScheduleListItemDto): Observable<PlannerListItem> {
    return this.http
      .post<BaseResponse<PlannerListItem>>(`${this.baseUrl}/${id}/schedule`, dto)
      .pipe(map((response) => response.data));
  }

  deleteItem(id: number): Observable<void> {
    return this.http.delete<BaseResponse<string>>(`${this.baseUrl}/${id}`).pipe(map(() => undefined));
  }
}
