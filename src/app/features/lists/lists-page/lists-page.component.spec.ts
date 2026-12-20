import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ListService } from '../../../core/services/list.service';
import {
  makeList,
  MOCK_ARCHIVED_LIST,
  MOCK_GENERAL_LIST,
  MOCK_LISTS,
  MOCK_WISHLIST,
} from '../lists.mock';
import { ListsPageComponent } from './lists-page.component';

describe('ListsPageComponent', () => {
  let fixture: ComponentFixture<ListsPageComponent>;
  let component: ListsPageComponent;
  let listService: jasmine.SpyObj<ListService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const rowFor = (id: number): HTMLElement | null => host().querySelector(`[data-list-id="${id}"]`);
  const buttonByText = (label: string): HTMLButtonElement =>
    Array.from(host().querySelectorAll('button')).find((b) => b.textContent?.trim() === label) as HTMLButtonElement;

  async function setup(lists = MOCK_LISTS): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['getLists', 'createList', 'updateList', 'deleteList']);
    listService.getLists.and.returnValue(of(lists));

    await TestBed.configureTestingModule({
      imports: [ListsPageComponent],
      providers: [provideRouter([]), { provide: ListService, useValue: listService }],
    }).compileComponents();

    fixture = TestBed.createComponent(ListsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('shows lists in order with kind and open count', async () => {
    await setup();

    expect(listService.getLists).toHaveBeenCalledWith(false);
    const names = Array.from(host().querySelectorAll('[data-testid="list-name"]')).map((n) => n.textContent?.trim());
    expect(names).toEqual(['Groceries', 'Packing', 'Things to buy', 'Bucket list']);

    const groceries = rowFor(1) as HTMLElement;
    expect(groceries.querySelector('[data-kind="grocery"]')?.textContent).toContain('Grocery');
    expect(groceries.querySelector('[data-testid="open-count"]')?.textContent?.trim()).toBe('8');
    expect(groceries.querySelector('a')?.getAttribute('href')).toBe('/1');
  });

  it('marks only wishlists shared with friends as Shared', async () => {
    await setup([
      makeList({ id: 10, name: 'Shared wishes', kind: 'wishlist', visibility: 'friends' }),
      makeList({ id: 11, name: 'Private wishes', kind: 'wishlist', visibility: 'private' }),
    ]);

    const shared = rowFor(10)?.querySelector('[data-testid="shared-badge"]');
    expect(shared?.textContent?.trim()).toBe('Shared');
    expect(rowFor(10)?.querySelector('a')?.textContent).toContain('with friends');
    expect(rowFor(11)?.querySelector('[data-testid="shared-badge"]')).toBeNull();
  });

  it('shows an empty state with a create action', async () => {
    await setup([]);

    const empty = host().querySelector('[data-testid="lists-empty"]') as HTMLElement;
    expect(empty.textContent).toContain('No lists yet');

    buttonByText('Create a list').click();
    fixture.detectChanges();
    expect(host().querySelector('app-list-form-dialog')).not.toBeNull();
  });

  it('shows an error with retry when loading fails', async () => {
    await setup();
    listService.getLists.and.returnValue(throwError(() => new Error('boom')));
    component.load();
    fixture.detectChanges();
    expect(host().textContent).toContain("Couldn't load your lists.");

    listService.getLists.and.returnValue(of(MOCK_LISTS));
    buttonByText('Retry').click();
    fixture.detectChanges();
    expect(rowFor(1)).not.toBeNull();
  });

  it('adds a created list to the page', async () => {
    await setup([]);
    component.openCreate();
    fixture.detectChanges();

    component.onSaved(makeList({ id: 9, name: 'Packing', kind: 'general', sortOrder: 0 }));
    fixture.detectChanges();

    expect(host().querySelector('app-list-form-dialog')).toBeNull();
    expect(rowFor(9)?.textContent).toContain('Packing');
    expect(rowFor(9)?.querySelector('[data-testid="open-count"]')?.textContent?.trim()).toBe('0');
  });

  it('renames a list in place', async () => {
    await setup();
    component.onAction(MOCK_GENERAL_LIST, { label: 'Rename', value: 'edit' });
    fixture.detectChanges();
    expect(host().querySelector('app-list-form-dialog')).not.toBeNull();

    component.onSaved({ ...MOCK_GENERAL_LIST, name: 'Packing - Japan' });
    fixture.detectChanges();
    expect(rowFor(2)?.textContent).toContain('Packing - Japan');
  });

  it('deletes a list after confirming', async () => {
    await setup();
    listService.deleteList.and.returnValue(of(undefined));
    component.onAction(MOCK_WISHLIST, { label: 'Delete', value: 'delete' });
    fixture.detectChanges();
    expect(host().querySelector('app-confirm-dialog')?.textContent).toContain('Delete "Things to buy"');

    buttonByText('Delete').click();
    fixture.detectChanges();

    expect(listService.deleteList).toHaveBeenCalledWith(3);
    expect(rowFor(3)).toBeNull();
  });

  it('keeps the list when delete is cancelled', async () => {
    await setup();
    component.onAction(MOCK_WISHLIST, { label: 'Delete', value: 'delete' });
    fixture.detectChanges();

    buttonByText('Cancel').click();
    fixture.detectChanges();

    expect(listService.deleteList).not.toHaveBeenCalled();
    expect(rowFor(3)).not.toBeNull();
    expect(host().querySelector('app-confirm-dialog')).toBeNull();
  });

  it('removes an archived list from the page', async () => {
    await setup();
    listService.updateList.and.returnValue(of({ ...MOCK_GENERAL_LIST, isArchived: true }));

    component.onAction(MOCK_GENERAL_LIST, { label: 'Archive', value: 'archive' });
    fixture.detectChanges();

    expect(listService.updateList).toHaveBeenCalledWith(2, { isArchived: true });
    expect(rowFor(2)).toBeNull();
  });

  it('shows archived lists and unarchives one', async () => {
    await setup();
    listService.getLists.and.returnValue(of([...MOCK_LISTS, MOCK_ARCHIVED_LIST]));
    listService.updateList.and.returnValue(of({ ...MOCK_ARCHIVED_LIST, isArchived: false }));

    component.onShowArchivedChange(true);
    fixture.detectChanges();

    expect(listService.getLists).toHaveBeenCalledWith(true);
    const archived = host().querySelector('[data-testid="archived-lists"]') as HTMLElement;
    expect(archived.textContent).toContain('Old trip');

    component.onAction(MOCK_ARCHIVED_LIST, { label: 'Unarchive', value: 'unarchive' });
    fixture.detectChanges();

    expect(listService.updateList).toHaveBeenCalledWith(5, { isArchived: false });
    const active = host().querySelector('[data-testid="lists"]') as HTMLElement;
    expect(active.textContent).toContain('Old trip');
    expect(host().querySelector('[data-testid="archived-lists"]')?.textContent).not.toContain('Old trip');
  });

  it('reports a failed archive', async () => {
    await setup();
    listService.updateList.and.returnValue(throwError(() => new Error('boom')));
    component.onAction(MOCK_GENERAL_LIST, { label: 'Archive', value: 'archive' });
    fixture.detectChanges();

    expect(host().textContent).toContain(`Couldn't archive "Packing"`);
    expect(rowFor(2)).not.toBeNull();
  });
});
