import { ComponentFixture, TestBed } from '@angular/core/testing';
import { testProviders } from '../../../../../testing/providers';

import { ClientFormModal } from './client-form-modal';

describe('ClientFormModal', () => {
  let component: ClientFormModal;
  let fixture: ComponentFixture<ClientFormModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientFormModal],
      providers: testProviders,
    })
    .compileComponents();

    fixture = TestBed.createComponent(ClientFormModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
