import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ListService } from '../../../core/services/list.service';
import { makeList, MOCK_WISHLIST } from '../lists.mock';
import { ListFormDialogComponent } from './list-form-dialog.component';

describe('ListFormDialogComponent', () => {
  let fixture: ComponentFixture<ListFormDialogComponent>;
  let component: ListFormDialogComponent;
  let listService: jasmine.SpyObj<ListService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const primaryButton = (): HTMLButtonElement =>
    host().querySelector('[cxsDialogActions] cxs-button[variant="primary"] button') as HTMLButtonElement;

  async function setup(list: ReturnType<typeof makeList> | null = null): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['createList', 'updateList']);
    await TestBed.configureTestingModule({
      imports: [ListFormDialogComponent],
      providers: [{ provide: ListService, useValue: listService }],
    }).compileComponents();
    fixture = TestBed.createComponent(ListFormDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('list', list);
    fixture.detectChanges();
  }

  it('creates a list with general preselected', async () => {
    await setup();
    const created = makeList({ id: 9, name: 'Packing' });
    listService.createList.and.returnValue(of(created));
    const saved = jasmine.createSpy('saved');
    component.saved.subscribe(saved);

    expect(component.kind()).toBe('general');
    component.name.set('  Packing ');
    fixture.detectChanges();
    primaryButton().click();

    expect(listService.createList).toHaveBeenCalledWith({ name: 'Packing', kind: 'general' });
    expect(saved).toHaveBeenCalledWith(created);
  });

  it('does not submit a blank name', async () => {
    await setup();
    component.name.set('   ');
    fixture.detectChanges();

    expect(primaryButton().disabled).toBeTrue();
    component.save();
    expect(listService.createList).not.toHaveBeenCalled();
  });

  it('renames and changes the kind of an existing list', async () => {
    await setup(MOCK_WISHLIST);
    listService.updateList.and.returnValue(of({ ...MOCK_WISHLIST, name: 'Gifts', kind: 'general' }));

    expect(component.name()).toBe('Things to buy');
    expect(component.kind()).toBe('wishlist');
    component.name.set('Gifts');
    component.kind.set('general');
    component.save();

    expect(listService.updateList).toHaveBeenCalledWith(3, { name: 'Gifts', kind: 'general' });
  });

  it('shows an error and stays open when saving fails', async () => {
    await setup();
    listService.createList.and.returnValue(throwError(() => new Error('boom')));
    const saved = jasmine.createSpy('saved');
    component.saved.subscribe(saved);
    component.name.set('Packing');
    component.save();
    fixture.detectChanges();

    expect(saved).not.toHaveBeenCalled();
    expect(host().textContent).toContain("Couldn't create the list.");
  });
});
