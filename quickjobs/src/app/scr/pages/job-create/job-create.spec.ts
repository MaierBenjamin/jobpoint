import { ComponentFixture, TestBed } from '@angular/core/testing';

import { JobCreate } from './job-create';

describe('JobCreate', () => {
  let component: JobCreate;
  let fixture: ComponentFixture<JobCreate>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JobCreate]
    })
    .compileComponents();

    fixture = TestBed.createComponent(JobCreate);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should require budget to be at least 10 CHF', () => {
    const budgetControl = component.form.controls['budget'];

    budgetControl.setValue(5);
    expect(budgetControl.invalid).toBeTrue();
    expect(budgetControl.errors).toEqual(jasmine.objectContaining({ min: jasmine.any(Object) }));

    budgetControl.setValue(10);
    expect(budgetControl.valid).toBeTrue();
  });
});
