import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { UploadedFile } from '../models/planner.models';
import { FileUploadService } from './file-upload.service';

const BASE_URL = `${environment.fileServiceBaseUrl}/api/files`;

describe('FileUploadService', () => {
  let service: FileUploadService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FileUploadService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts the file as multipart form data under "file" and returns the upload', () => {
    const file = new File(['png'], 'desk.png', { type: 'image/png' });
    const uploaded: UploadedFile = {
      id: 9,
      url: 'https://cerxos.test/media/images/desk.png',
      key: 'images/desk.png',
      originalFileName: 'desk.png',
      contentType: 'image/png',
      sizeBytes: 3,
    };
    let result: UploadedFile | undefined;

    service.upload(file).subscribe((value) => (result = value));

    const req = http.expectOne(`${BASE_URL}/upload`);
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('file')).toBe(file);
    req.flush({ success: true, message: null, errors: null, data: uploaded });
    expect(result).toEqual(uploaded);
  });

  it('deletes a discarded upload', () => {
    let done = false;
    service.discard(9).subscribe({ complete: () => (done = true) });

    const req = http.expectOne(`${BASE_URL}/9`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ success: true, message: null, errors: null, data: null });
    expect(done).toBeTrue();
  });

  it('completes quietly when discarding fails', () => {
    let failed = false;
    let done = false;
    service.discard(9).subscribe({ error: () => (failed = true), complete: () => (done = true) });

    http.expectOne(`${BASE_URL}/9`).flush(null, { status: 503, statusText: 'Unavailable' });

    expect(failed).toBeFalse();
    expect(done).toBeTrue();
  });
});
