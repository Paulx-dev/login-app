import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogoPagoComponent } from './dialogo-pago.component';

describe('DialogoPagoComponent', () => {
  let component: DialogoPagoComponent;
  let fixture: ComponentFixture<DialogoPagoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DialogoPagoComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DialogoPagoComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
