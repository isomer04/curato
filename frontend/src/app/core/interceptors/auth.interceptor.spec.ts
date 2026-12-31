import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from '../services/auth.service';

describe('authInterceptor', () => {
  const unauthorized = { status: 401, statusText: 'Unauthorized' };
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authService: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    authService = jasmine.createSpyObj('AuthService', ['refreshToken', 'logout']);
    authService.refreshToken.and.returnValue(of({ data: { accessToken: 'new' } }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authService },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('repeats a request once after a refresh, and keeps the user logged in if it fails again', () => {
    let status = 0;
    http.get('/api/thing').subscribe({ error: (error) => (status = error.status) });
    httpMock.expectOne('/api/thing').flush(null, unauthorized);

    const repeated = httpMock.expectOne('/api/thing');
    expect(repeated.request.headers.get('Authorization')).toBe('Bearer new');
    repeated.flush(null, unauthorized);

    expect(status).toBe(401);
    expect(authService.logout).not.toHaveBeenCalled();
  });

  it('does not refresh when an MFA code is wrong', () => {
    http.post('/api/auth/verify-mfa', {}).subscribe({ error: () => undefined });
    httpMock.expectOne('/api/auth/verify-mfa').flush(null, unauthorized);
    expect(authService.refreshToken).not.toHaveBeenCalled();
  });
});
