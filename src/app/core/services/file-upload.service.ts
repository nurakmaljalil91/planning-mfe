import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';

import { environment } from '../../../environments/environment';
import { BaseResponse, UploadedFile } from '../models/planner.models';

/** Uploads list item pictures to FileService and deletes uploads that were never saved. */
@Injectable({ providedIn: 'root' })
export class FileUploadService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.fileServiceBaseUrl}/api/files`;

  /** Uploads a file and returns its FileService id and public URL. */
  upload(file: File): Observable<UploadedFile> {
    const form = new FormData();
    form.append('file', file);
    return this.http
      .post<BaseResponse<UploadedFile>>(`${this.baseUrl}/upload`, form)
      .pipe(map((response) => response.data));
  }

  /**
   * Deletes an upload the user discarded before saving. Best-effort: a failure only leaves an
   * unused file behind, so it is swallowed and the stream always completes.
   */
  discard(id: number): Observable<void> {
    return this.http.delete<BaseResponse<unknown>>(`${this.baseUrl}/${id}`).pipe(
      map(() => undefined),
      catchError(() => of(undefined)),
    );
  }
}
