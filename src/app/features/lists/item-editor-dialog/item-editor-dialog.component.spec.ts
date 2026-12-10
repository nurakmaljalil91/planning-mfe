import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ListKind, PlannerListItem } from '../../../core/models/planner.models';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import { MOCK_BUCKET_ITEMS, MOCK_GROCERY_ITEMS, MOCK_WISHLIST_ITEMS } from '../lists.mock';
import { ItemEditorDialogComponent } from './item-editor-dialog.component';

describe('ItemEditorDialogComponent', () => {
  let fixture: ComponentFixture<ItemEditorDialogComponent>;
  let component: ItemEditorDialogComponent;
  let listService: jasmine.SpyObj<ListService>;
  let itemService: jasmine.SpyObj<ListItemService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const labels = (): string[] =>
    Array.from(host().querySelectorAll('label')).map((l) => l.textContent?.trim() ?? '');

  async function setup(kind: ListKind, item: PlannerListItem | null, currency = 'MYR'): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['addItem']);
    itemService = jasmine.createSpyObj('ListItemService', ['updateItem']);
    await TestBed.configureTestingModule({
      imports: [ItemEditorDialogComponent],
      providers: [
        { provide: ListService, useValue: listService },
        { provide: ListItemService, useValue: itemService },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ItemEditorDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('listId', 3);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('defaultCurrency', currency);
    fixture.detectChanges();
  }

  it('shows name, price, currency, link, priority and note for wishlist items', async () => {
    await setup('wishlist', MOCK_WISHLIST_ITEMS[0]);

    expect(labels()).toEqual(jasmine.arrayContaining(['Name', 'Price', 'Currency', 'Link', 'Note']));
    expect(host().textContent).toContain('Priority');
    expect(host().querySelector('[data-testid="quantity-fields"]')).toBeNull();
    expect(host().querySelector('[data-testid="bucket-fields"]')).toBeNull();
  });

  it('shows name, category, target date and note for bucket items', async () => {
    await setup('bucket', MOCK_BUCKET_ITEMS[0]);

    expect(labels()).toEqual(jasmine.arrayContaining(['Name', 'Category', 'Target date', 'Note']));
    expect(host().querySelector('[data-testid="wishlist-fields"]')).toBeNull();
    expect(labels()).not.toContain('Link');
  });

  it('shows only name, note, quantity and unit for grocery items', async () => {
    await setup('grocery', MOCK_GROCERY_ITEMS[0]);

    expect(labels()).toEqual(jasmine.arrayContaining(['Name', 'Quantity', 'Unit', 'Note']));
    expect(host().querySelector('[data-testid="wishlist-fields"]')).toBeNull();
    expect(host().querySelector('[data-testid="bucket-fields"]')).toBeNull();
  });

  it('preselects the default currency for a new wishlist item', async () => {
    await setup('wishlist', null, 'MYR');
    expect(component.draft().currency).toBe('MYR');
  });

  it('adds a priced wishlist item without other kinds’ fields', async () => {
    await setup('wishlist', null);
    listService.addItem.and.returnValue(of(MOCK_WISHLIST_ITEMS[1]));
    component.update('text', 'Standing Desk');
    component.update('price', '1099');
    component.update('priority', 'high');

    component.save();

    expect(listService.addItem).toHaveBeenCalledWith(3, {
      text: 'Standing Desk',
      note: null,
      price: 1099,
      currency: 'MYR',
      url: null,
      priority: 'high',
    });
  });

  it('saves an edited quantity', async () => {
    await setup('grocery', MOCK_GROCERY_ITEMS[0]);
    itemService.updateItem.and.returnValue(of({ ...MOCK_GROCERY_ITEMS[0], quantity: 12 }));
    const saved = jasmine.createSpy('saved');
    component.saved.subscribe(saved);
    component.update('quantity', '12');

    component.save();

    expect(itemService.updateItem).toHaveBeenCalledWith(11, { text: 'Eggs', note: null, quantity: 12, unit: 'pcs' });
    expect(saved).toHaveBeenCalled();
  });

  it('shows validation errors and sends nothing', async () => {
    await setup('wishlist', null);
    component.update('price', '-1');
    component.save();
    fixture.detectChanges();

    expect(listService.addItem).not.toHaveBeenCalled();
    expect(host().textContent).toContain('Name is required.');
    expect(host().textContent).toContain('Price must be 0 or more.');
  });

  it('stays open with the entered values when saving fails', async () => {
    await setup('grocery', MOCK_GROCERY_ITEMS[0]);
    itemService.updateItem.and.returnValue(throwError(() => new Error('boom')));
    const saved = jasmine.createSpy('saved');
    component.saved.subscribe(saved);
    component.update('unit', 'dozen');

    component.save();
    fixture.detectChanges();

    expect(saved).not.toHaveBeenCalled();
    expect(component.draft().unit).toBe('dozen');
    expect(host().textContent).toContain("Couldn't save the item.");
  });
});
