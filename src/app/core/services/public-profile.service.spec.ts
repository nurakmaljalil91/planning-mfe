import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { PublicProfileService } from './public-profile.service';

describe('PublicProfileService', () => {
  it("gets a user's public profile from UserService", () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(PublicProfileService);
    const http = TestBed.inject(HttpTestingController);
    let name: string | null = null;

    service.getProfile('u-1').subscribe((profile) => (name = profile.displayName));

    const req = http.expectOne(`${environment.userServiceBaseUrl}/api/publicprofiles/u-1`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: null, errors: null, data: { userId: 'u-1', username: 'ben', displayName: 'Ben', imageUrl: null } });
    expect(name as string | null).toBe('Ben');
    http.verify();
  });
});
