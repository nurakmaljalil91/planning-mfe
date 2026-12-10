import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { PlannerList, PlannerListItem } from '../../../core/models/planner.models';
import { CalendarService } from '../../../core/services/calendar.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import {
  makeListItem,
  MOCK_BUCKET_ITEMS,
  MOCK_BUCKET_LIST,
  MOCK_GROCERY_ITEMS,
  MOCK_GROCERY_LIST,
  MOCK_WISHLIST,
  MOCK_WISHLIST_ITEMS,
} from '../lists.mock';
import { ListDetailPageComponent } from './list-detail-page.component';

describe('ListDetailPageComponent', () => {
  let fixture: ComponentFixture<ListDetailPageComponent>;
  let component: ListDetailPageComponent;
  let listService: jasmine.SpyObj<ListService>;
  let itemService: jasmine.SpyObj<ListItemService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent ?? '';
  const row = (id: number): HTMLElement => host().querySelector(`[data-item-id="${id}"]`) as HTMLElement;
  const rowCheckbox = (id: number): HTMLInputElement =>
    row(id).querySelector('input[type="checkbox"]') as HTMLInputElement;
  const buttonByText = (label: string): HTMLButtonElement =>
    Array.from(host().querySelectorAll('button')).find((b) => b.textContent?.trim() === label) as HTMLButtonElement;

  async function setup(list: PlannerList, items: PlannerListItem[]): Promise<void> {
    listService = jasmine.createSpyObj('ListService', [
      'getList',
      'getItems',
      'addItem',
      'updateList',
      'deleteList',
      'startNewTrip',
      'clearDone',
    ]);
    itemService = jasmine.createSpyObj('ListItemService', [
      'checkItem',
      'uncheckItem',
      'updateItem',
      'deleteItem',
      'scheduleItem',
    ]);
    listService.getList.and.returnValue(of(list));
    listService.getItems.and.returnValue(of(items));
    params = new BehaviorSubject(convertToParamMap({ id: String(list.id) }));

    await TestBed.configureTestingModule({
      imports: [ListDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable(), snapshot: {} } },
        { provide: ListService, useValue: listService },
        { provide: ListItemService, useValue: itemService },
        {
          provide: CalendarService,
          useValue: jasmine.createSpyObj('CalendarService', { getCalendars: of({ items: [] }) }),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ListDetailPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  describe('generic list', () => {
    beforeEach(() => setup(MOCK_GROCERY_LIST, MOCK_GROCERY_ITEMS));

    it('shows open items and a collapsed Done section with its count', () => {
      const open = host().querySelector('[data-testid="open-items"]') as HTMLElement;
      expect(open.textContent).toContain('Eggs');
      expect(open.textContent).toContain('Milk');
      expect(open.textContent).not.toContain('Bread');

      const doneHeader = host().querySelector('[data-testid="done-section"] button') as HTMLButtonElement;
      expect(doneHeader.textContent).toContain('Done (1)');
      expect(doneHeader.getAttribute('aria-expanded')).toBe('false');
    });

    it('expands the Done section', () => {
      const doneHeader = host().querySelector('[data-testid="done-section"] button') as HTMLButtonElement;
      doneHeader.click();
      fixture.detectChanges();

      expect(doneHeader.getAttribute('aria-expanded')).toBe('true');
      expect(component.doneExpanded()).toBeTrue();
      expect(host().querySelector('[data-testid="done-items"]')?.textContent).toContain('Bread');
    });

    it('shows quantity and unit next to the item', () => {
      expect(row(11).querySelector('[data-testid="quantity"]')?.textContent?.trim()).toBe('10 pcs');
    });

    it('adds several items in a row and keeps the add field focused and empty', async () => {
      let nextId = 100;
      listService.addItem.and.callFake((_id, fields) =>
        of(makeListItem({ id: nextId, listId: 1, text: fields.text, sortOrder: nextId++ })),
      );
      const input = host().querySelector('[data-testid="quick-add"] input') as HTMLInputElement;
      const form = host().querySelector('[data-testid="quick-add"]') as HTMLFormElement;
      input.focus();

      for (const value of ['Eggs again', 'Oat milk']) {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        form.dispatchEvent(new Event('submit'));
        fixture.detectChanges();
        // ngModel writes the cleared value asynchronously.
        await fixture.whenStable();
        fixture.detectChanges();
      }

      expect(listService.addItem.calls.allArgs()).toEqual([
        [1, { text: 'Eggs again' }],
        [1, { text: 'Oat milk' }],
      ]);
      expect(component.openItems().map((i) => i.text)).toEqual(['Eggs', 'Milk', 'Eggs again', 'Oat milk']);
      expect(input.value).toBe('');
      expect(document.activeElement).toBe(input);
      expect(listService.getList).toHaveBeenCalledTimes(3);
    });

    it('ignores blank text', () => {
      component.quickAddText.set('   ');
      component.quickAdd();
      expect(listService.addItem).not.toHaveBeenCalled();
    });

    it('checks an item and moves it to Done', () => {
      itemService.checkItem.and.returnValue(
        of({ ...MOCK_GROCERY_ITEMS[0], isChecked: true, checkedAt: '2026-12-10T10:00:00Z' }),
      );
      listService.getList.and.returnValue(of({ ...MOCK_GROCERY_LIST, openCount: 7 }));

      rowCheckbox(11).click();
      fixture.detectChanges();

      expect(itemService.checkItem).toHaveBeenCalledWith(11, undefined);
      expect(component.openItems().map((i) => i.id)).toEqual([12]);
      expect(component.doneItems().map((i) => i.id)).toEqual([11, 13]);
      expect(text()).toContain('7 open of 10');
    });

    it('unchecks an item from Done', () => {
      itemService.uncheckItem.and.returnValue(of({ ...MOCK_GROCERY_ITEMS[2], isChecked: false, checkedAt: null }));
      component.doneExpanded.set(true);
      fixture.detectChanges();

      rowCheckbox(13).click();
      fixture.detectChanges();

      expect(itemService.uncheckItem).toHaveBeenCalledWith(13);
      expect(component.openItems().map((i) => i.id)).toEqual([11, 12, 13]);
    });

    it('reverts the checkbox when checking fails', () => {
      itemService.checkItem.and.returnValue(throwError(() => new Error('boom')));

      rowCheckbox(12).click();
      fixture.detectChanges();

      expect(rowCheckbox(12).checked).toBeFalse();
      expect(component.openItems().map((i) => i.id)).toContain(12);
      expect(text()).toContain(`Couldn't check "Milk"`);
    });

    it('uses native, labelled checkboxes so they work with the keyboard', () => {
      const checkbox = rowCheckbox(11);
      checkbox.focus();
      expect(document.activeElement).toBe(checkbox);
      expect(checkbox.getAttribute('aria-label')).toBe('Eggs');
      expect(checkbox.tabIndex).toBe(0);
    });

    it('opens the editor and shows the saved quantity', () => {
      buttonByText('Eggs').click();
      fixture.detectChanges();
      expect(host().querySelector('app-item-editor-dialog')).not.toBeNull();

      component.onItemSaved({ ...MOCK_GROCERY_ITEMS[0], quantity: 12, unit: 'pcs' });
      fixture.detectChanges();

      expect(host().querySelector('app-item-editor-dialog')).toBeNull();
      expect(row(11).querySelector('[data-testid="quantity"]')?.textContent?.trim()).toBe('12 pcs');
    });

    it('deletes an item after confirming', () => {
      itemService.deleteItem.and.returnValue(of(undefined));
      component.openItemDialog('delete-item', MOCK_GROCERY_ITEMS[1]);
      fixture.detectChanges();

      buttonByText('Delete').click();
      fixture.detectChanges();

      expect(itemService.deleteItem).toHaveBeenCalledWith(12);
      expect(row(12)).toBeNull();
      expect(host().querySelector('app-confirm-dialog')).toBeNull();
    });

    it('keeps the item when delete is cancelled', () => {
      component.openItemDialog('delete-item', MOCK_GROCERY_ITEMS[1]);
      fixture.detectChanges();

      buttonByText('Cancel').click();
      fixture.detectChanges();

      expect(itemService.deleteItem).not.toHaveBeenCalled();
      expect(row(12)).not.toBeNull();
    });

    it('renames the list from the header', () => {
      component.onListAction({ label: 'Rename or change kind', value: 'edit' });
      fixture.detectChanges();
      expect(host().querySelector('app-list-form-dialog')).not.toBeNull();

      component.onListSaved({ ...MOCK_GROCERY_LIST, name: 'Weekly shop' });
      fixture.detectChanges();

      expect(host().querySelector('[data-testid="list-title"]')?.textContent).toContain('Weekly shop');
    });
  });

  describe('wishlist', () => {
    beforeEach(() => setup(MOCK_WISHLIST, MOCK_WISHLIST_ITEMS));

    it('shows price, priority and a link that opens in a new tab', () => {
      const pixel = row(31);
      expect(pixel.querySelector('[data-testid="price"]')?.textContent?.trim()).toBe('RM 3,999.00');
      expect(pixel.querySelector('[data-priority="high"]')?.textContent).toContain('High priority');
      const link = pixel.querySelector('[data-testid="item-link"]') as HTMLAnchorElement;
      expect(link.href).toBe('https://store.google.com/pixel');
      expect(link.target).toBe('_blank');
      expect(link.rel).toContain('noopener');
    });

    it('shows the unbought total per currency', () => {
      const totals = host().querySelector('[data-testid="unbought-totals"]') as HTMLElement;
      expect(totals.querySelector('[data-currency="MYR"]')?.textContent).toBe('RM 5,098.00');
      expect(totals.querySelector('[data-currency="USD"]')?.textContent).toBe('$49.00');
    });

    it('updates the total when an item is bought and titles Done "Bought"', () => {
      itemService.checkItem.and.returnValue(
        of({ ...MOCK_WISHLIST_ITEMS[1], isChecked: true, checkedAt: new Date().toISOString() }),
      );
      listService.getList.and.returnValue(
        of({
          ...MOCK_WISHLIST,
          openCount: 2,
          unboughtTotals: [
            { currency: 'MYR', amount: 3999 },
            { currency: 'USD', amount: 49 },
          ],
        }),
      );

      rowCheckbox(32).click();
      fixture.detectChanges();

      expect(host().querySelector('[data-currency="MYR"]')?.textContent).toBe('RM 3,999.00');
      const doneHeader = host().querySelector('[data-testid="done-section"] button') as HTMLButtonElement;
      expect(doneHeader.textContent).toContain('Bought (2)');
      const bought = row(32).querySelector('[data-testid="checked-date"]')?.textContent;
      expect(bought).toMatch(/^Bought \d{1,2} \w{3} \d{4}$/);
    });

    it('defaults new item currency from the most recently added priced item', () => {
      expect(component.currency()).toBe('MYR');
    });

    it('hides wishlist details after a kind change and shows them again after switching back', () => {
      component.onListSaved({ ...MOCK_WISHLIST, kind: 'general', unboughtTotals: null });
      fixture.detectChanges();
      expect(row(31).querySelector('[data-testid="price"]')).toBeNull();
      expect(host().querySelector('[data-testid="unbought-totals"]')).toBeNull();

      component.onListSaved(MOCK_WISHLIST);
      fixture.detectChanges();
      expect(row(31).querySelector('[data-testid="price"]')?.textContent?.trim()).toBe('RM 3,999.00');
    });
  });

  describe('bucket list', () => {
    beforeEach(() => setup(MOCK_BUCKET_LIST, MOCK_BUCKET_ITEMS));

    it('shows category and target date, and Schedule it on unscheduled open items', () => {
      const fuji = row(41);
      expect(fuji.querySelector('[data-testid="category"]')?.textContent?.trim()).toBe('travel');
      expect(fuji.querySelector('[data-testid="target-date"]')?.textContent?.trim()).toBe('by Apr 2027');
      expect(fuji.textContent).toContain('Schedule it');
    });

    it('shows the scheduled time instead of Schedule it', () => {
      const swim = row(42);
      expect(swim.querySelector('[data-testid="scheduled"]')?.textContent).toContain('Scheduled:');
      expect(swim.textContent).not.toContain('Schedule it');
    });

    it('asks for a done note and sends it', () => {
      itemService.checkItem.and.returnValue(
        of({ ...MOCK_BUCKET_ITEMS[0], isChecked: true, checkedAt: '2026-12-10', doneNote: 'Went with family' }),
      );

      rowCheckbox(41).click();
      fixture.detectChanges();
      expect(host().querySelector('app-done-note-dialog')).not.toBeNull();
      expect(itemService.checkItem).not.toHaveBeenCalled();

      component.onDoneNote(MOCK_BUCKET_ITEMS[0], 'Went with family');
      component.doneExpanded.set(true);
      fixture.detectChanges();

      expect(itemService.checkItem).toHaveBeenCalledWith(41, 'Went with family');
      expect(row(41).querySelector('[data-testid="done-note"]')?.textContent).toContain('Went with family');
      expect(row(41).querySelector('[data-testid="checked-date"]')?.textContent).toContain('Done');
    });

    it('marks done without a note when skipped', () => {
      itemService.checkItem.and.returnValue(
        of({ ...MOCK_BUCKET_ITEMS[0], isChecked: true, checkedAt: '2026-12-10T10:00:00Z' }),
      );
      rowCheckbox(41).click();
      fixture.detectChanges();

      buttonByText('Skip note').click();
      component.doneExpanded.set(true);
      fixture.detectChanges();

      expect(itemService.checkItem).toHaveBeenCalledWith(41, null);
      expect(row(41).querySelector('[data-testid="done-note"]')).toBeNull();
      expect(row(41).querySelector('[data-testid="checked-date"]')).not.toBeNull();
    });

    it('cancels the check when the done note dialog is closed', () => {
      rowCheckbox(41).click();
      fixture.detectChanges();

      component.cancelDoneNote(MOCK_BUCKET_ITEMS[0]);
      fixture.detectChanges();

      expect(itemService.checkItem).not.toHaveBeenCalled();
      expect(rowCheckbox(41).checked).toBeFalse();
    });

    it('updates the row after scheduling', () => {
      component.openItemDialog('schedule', MOCK_BUCKET_ITEMS[0]);
      fixture.detectChanges();
      expect(host().querySelector('app-schedule-dialog')).not.toBeNull();

      component.onScheduled({
        ...MOCK_BUCKET_ITEMS[0],
        scheduledEvent: { id: 901, startTime: new Date(2027, 0, 16, 10).toISOString(), isAllDay: false },
      });
      fixture.detectChanges();

      expect(host().querySelector('app-schedule-dialog')).toBeNull();
      expect(row(41).querySelector('[data-testid="scheduled"]')?.textContent?.trim()).toBe('Scheduled: Sat 10:00');
    });

    it('shows Schedule it again when the linked event is gone after a reload', () => {
      listService.getItems.and.returnValue(
        of(MOCK_BUCKET_ITEMS.map((i) => (i.id === 42 ? { ...i, scheduledEvent: null } : i))),
      );
      component.load();
      fixture.detectChanges();

      expect(row(42).querySelector('[data-testid="scheduled"]')).toBeNull();
      expect(row(42).textContent).toContain('Schedule it');
    });
  });
});
