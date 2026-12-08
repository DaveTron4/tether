import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ResetPassword } from './reset-password';

describe('ResetPassword', () => {
  const setup = async (url: string) => {
    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [provideRouter([{ path: 'reset-password', component: ResetPassword }]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(ResetPassword);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController) };
  };

  it('says the link is broken when it has no token', async () => {
    const { fixture } = await setup('/reset-password');
    expect(fixture.componentInstance.state()).toBe('bad');
  });

  it('checks the link, then refuses passwords that differ', async () => {
    const { fixture, http } = await setup('/reset-password?token=abc');
    http.expectOne((r) => r.url.endsWith('/auth/reset-password/check')).flush({ username: 'sam', store_name: 'Main St', store_id: 'main' });
    const page = fixture.componentInstance;
    expect(page.state()).toBe('ready');
    expect(page.info()?.username).toBe('sam');

    page.password.set('longenough1');
    page.again.set('different12');
    page.save();
    expect(page.error()).toMatch(/different/);
    http.expectNone((r) => r.url.endsWith('/auth/reset-password'));
  });
});
