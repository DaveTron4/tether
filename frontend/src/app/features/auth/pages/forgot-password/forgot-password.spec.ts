import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { testProviders } from '../../../../../testing/providers';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  it('sends the Store ID and login, then shows the same answer whatever the result', async () => {
    await TestBed.configureTestingModule({ imports: [ForgotPassword], providers: testProviders }).compileComponents();
    const fixture = TestBed.createComponent(ForgotPassword);
    const page = fixture.componentInstance;
    page.storeId.set(' MainSt ');
    page.login.set('sam');
    page.send();
    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/auth/forgot-password'));
    expect(req.request.body).toEqual({ store_id: 'mainst', login: 'sam' });
    req.flush({ ok: true });
    expect(page.sent()).toBe(true);
  });
});
