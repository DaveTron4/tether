import { ComponentFixture, TestBed } from '@angular/core/testing';
import { testProviders } from '../../../../../../../testing/providers';

import { ClientTabs } from './client-tabs';

describe('ClientTabs', () => {
  let component: ClientTabs;
  let fixture: ComponentFixture<ClientTabs>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientTabs],
      providers: testProviders,
    })
    .compileComponents();

    fixture = TestBed.createComponent(ClientTabs);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
