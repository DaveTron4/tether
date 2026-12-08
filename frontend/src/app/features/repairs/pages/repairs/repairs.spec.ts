import { ComponentFixture, TestBed } from '@angular/core/testing';
import { testProviders } from '../../../../../testing/providers';

import { Repairs } from './repairs';

describe('Repairs', () => {
  let component: Repairs;
  let fixture: ComponentFixture<Repairs>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Repairs],
      providers: testProviders,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Repairs);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
