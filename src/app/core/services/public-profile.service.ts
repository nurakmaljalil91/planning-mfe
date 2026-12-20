import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { BaseResponse } from '../models/planner.models';

/** The public part of another user's profile, from UserService. */
export type PublicProfile = {
  userId: string;
  username: string;
  displayName: string | null;
  imageUrl: string | null;
};

/** Client for UserService's public profiles, used to name the owner of a friend's shared wishlist. */
@Injectable({ providedIn: 'root' })
export class PublicProfileService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.userServiceBaseUrl}/api/publicprofiles`;

  getProfile(userId: string): Observable<PublicProfile> {
    return this.http
      .get<BaseResponse<PublicProfile>>(`${this.baseUrl}/${userId}`)
      .pipe(map((response) => response.data));
  }
}
