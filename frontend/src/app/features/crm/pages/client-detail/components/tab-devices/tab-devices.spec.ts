import { ComponentFixture, TestBed } from '@angular/core/testing';
import { testProviders } from '../../../../../../../testing/providers';

import { TabDevices } from './tab-devices';

describe('TabDevices', () => {
  let component: TabDevices;
  let fixture: ComponentFixture<TabDevices>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TabDevices],
      providers: testProviders,
    })
    .compileComponents();

    fixture = TestBed.createComponent(TabDevices);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
