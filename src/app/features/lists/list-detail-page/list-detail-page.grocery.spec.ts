import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { PlannerList, PlannerListItem } from '../../../core/models/planner.models';
import { CalendarService } from '../../../core/services/calendar.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import {
  makeListItem,
  MOCK_GROCERY_ITEMS,
  MOCK_GROCERY_LIST,
} from '../lists.mock';
import { ListDetailPageComponent } from './list-detail-page.component';

describe('ListDetailPageComponent (grocery)', () => {
  let fixture: ComponentFixture<ListDetailPageComponent>;
  let component: ListDetailPageComponent;
  let listService: jasmine.SpyObj<ListService>;
  let itemService: jasmine.SpyObj<ListItemService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const row = (id: number): HTMLElement => host().querySelector(`[data-item-id="${id}"]`) as HTMLElement;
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

  describe('grocery aisles and staples', () => {
    const items = [
      makeListItem({ id: 21, listId: 1, text: 'Yogurt', aisle: 'dairy_eggs', sortOrder: 0 }),
      makeListItem({ id: 22, listId: 1, text: 'Bananas', aisle: 'produce', sortOrder: 1 }),
      makeListItem({ id: 23, listId: 1, text: 'Candles', sortOrder: 2 }),
      makeListItem({ id: 24, listId: 1, text: 'Spinach', aisle: 'produce', sortOrder: 3 }),
      makeListItem({ id: 25, listId: 1, text: 'Milk', aisle: 'dairy_eggs', isStaple: true, sortOrder: 4 }),
      makeListItem({
        id: 26,
        listId: 1,
        text: 'Bread',
        aisle: 'bakery',
        isStaple: true,
        isChecked: true,
        checkedAt: '2026-12-09T10:00:00Z',
      }),
    ];
    const headings = (): string[] =>
      Array.from(host().querySelectorAll('[data-testid="open-items"] h2')).map((h) => h.textContent?.trim() ?? '');
    const groupTexts = (aisle: string): string[] =>
      Array.from(host().querySelectorAll(`[data-aisle="${aisle}"] [data-item-id] .item-text`)).map(
        (b) => b.textContent?.trim() ?? '',
      );

    beforeEach(() => setup(MOCK_GROCERY_LIST, items));

    it('groups open items by aisle in store-walk order, with no aisle under Other', () => {
      expect(headings()).toEqual(['Produce', 'Dairy & eggs', 'Other']);
      expect(groupTexts('other')).toEqual(['Candles']);
    });

    it('keeps sort order within an aisle and hides empty aisles', () => {
      expect(groupTexts('produce')).toEqual(['Bananas', 'Spinach']);
      expect(host().querySelector('[data-aisle="bakery"]')).toBeNull();
      expect(host().querySelector('[data-aisle="frozen"]')).toBeNull();
    });

    it('does not group the Done section', () => {
      expect(host().querySelector('[data-testid="done-section"] h2')).toBeNull();
    });

    it('marks staples in the open items and the Done section', () => {
      expect(row(25).querySelector('[data-testid="staple"]')?.textContent?.trim()).toBe('Staple');
      expect(row(26).querySelector('[data-testid="staple"]')).not.toBeNull();
      expect(row(21).querySelector('[data-testid="staple"]')).toBeNull();
    });
  });

  describe('grocery trips', () => {
    const checkedAt = '2026-12-09T10:00:00Z';
    const tripItems = (): PlannerListItem[] => [
      makeListItem({ id: 31, listId: 1, text: 'Rice', aisle: 'pantry', sortOrder: 0 }),
      makeListItem({ id: 32, listId: 1, text: 'Milk', isStaple: true, isChecked: true, checkedAt, sortOrder: 1 }),
      makeListItem({ id: 33, listId: 1, text: 'Bread', isStaple: true, isChecked: true, checkedAt, sortOrder: 2 }),
      makeListItem({ id: 34, listId: 1, text: 'Eggs', isStaple: true, isChecked: true, checkedAt, sortOrder: 3 }),
      makeListItem({ id: 35, listId: 1, text: 'Saffron', isChecked: true, checkedAt, sortOrder: 4 }),
      makeListItem({ id: 36, listId: 1, text: 'Egg noodles', isChecked: true, checkedAt, sortOrder: 5 }),
    ];
    const prompt = (): HTMLElement | null => host().querySelector('[data-testid="new-trip-prompt"]');
    const quickAddInput = (): HTMLInputElement =>
      host().querySelector('[data-testid="quick-add"] input') as HTMLInputElement;
    const typeQuickAdd = (value: string): void => {
      quickAddInput().value = value;
      quickAddInput().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const doneTexts = (): string[] => component.doneItems().map((i) => i.text);

    beforeEach(() => setup(MOCK_GROCERY_LIST, tripItems()));

    it('prompts to start a new trip when staples are checked', () => {
      expect(prompt()?.textContent).toContain('3 staples bought - start a new trip?');
    });

    it('starts a new trip and moves the staples back to the open items', () => {
      listService.startNewTrip.and.returnValue(of(3));
      listService.getItems.and.returnValue(
        of(tripItems().map((i) => (i.isStaple ? { ...i, isChecked: false, checkedAt: null } : i))),
      );

      (prompt()?.querySelector('button') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(listService.startNewTrip).toHaveBeenCalledOnceWith(1);
      expect(component.openItems().map((i) => i.text)).toEqual(['Rice', 'Milk', 'Bread', 'Eggs']);
      expect(doneTexts()).toEqual(['Saffron', 'Egg noodles']);
      expect(prompt()).toBeNull();
    });

    it('offers Start new trip and Clear done in the list actions', () => {
      expect(component.listActions().map((a) => a.value)).toEqual(
        jasmine.arrayContaining(['new-trip', 'clear-done']),
      );
    });

    it('clears done one-offs after confirming and keeps staples', () => {
      listService.clearDone.and.returnValue(of(2));
      component.onListAction({ label: 'Clear done', value: 'clear-done' });
      fixture.detectChanges();
      expect(host().querySelector('app-confirm-dialog')?.textContent).toContain('Delete 2 done items?');

      buttonByText('Clear done').click();
      fixture.detectChanges();

      expect(listService.clearDone).toHaveBeenCalledOnceWith(1);
      expect(doneTexts()).toEqual(['Milk', 'Bread', 'Eggs']);
      expect(host().querySelector('app-confirm-dialog')).toBeNull();
    });

    it('changes nothing when Clear done is cancelled', () => {
      component.onListAction({ label: 'Clear done', value: 'clear-done' });
      fixture.detectChanges();

      buttonByText('Cancel').click();
      fixture.detectChanges();

      expect(listService.clearDone).not.toHaveBeenCalled();
      expect(doneTexts().length).toBe(5);
    });

    it('suggests bought items that contain the typed text', () => {
      typeQuickAdd('eg');

      const suggestions = host().querySelector('[data-testid="suggestions"]') as HTMLElement;
      const labels = Array.from(suggestions.querySelectorAll('button')).map((b) => b.textContent?.trim());
      expect(labels).toEqual(['Eggs', 'Egg noodles']);
    });

    it('puts a picked suggestion back on the list and keeps the add field focused and empty', async () => {
      itemService.uncheckItem.and.returnValue(of({ ...tripItems()[3], isChecked: false, checkedAt: null }));
      quickAddInput().focus();
      typeQuickAdd('eg');

      buttonByText('Eggs').click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(itemService.uncheckItem).toHaveBeenCalledOnceWith(34);
      expect(listService.addItem).not.toHaveBeenCalled();
      expect(component.openItems().map((i) => i.text)).toContain('Eggs');
      expect(quickAddInput().value).toBe('');
      expect(document.activeElement).toBe(quickAddInput());
      expect(host().querySelector('[data-testid="suggestions"]')).toBeNull();
    });

    it('reports a reused item once with the open items', () => {
      listService.addItem.and.returnValue(
        of({ ...tripItems()[3], isChecked: false, checkedAt: null, sortOrder: 9, reused: true }),
      );
      component.quickAddText.set('eggs');

      component.quickAdd();
      fixture.detectChanges();

      expect(component.items().filter((i) => i.text === 'Eggs').length).toBe(1);
      expect(component.openItems().map((i) => i.text)).toContain('Eggs');
      expect(host().querySelector('[data-testid="status"]')?.textContent).toContain(
        '"Eggs" was moved back to the list.',
      );
    });
  });

  describe('grocery list without checked staples', () => {
    beforeEach(() => setup(MOCK_GROCERY_LIST, MOCK_GROCERY_ITEMS));

    it('shows no new-trip prompt but keeps Start new trip in the list actions', () => {
      expect(host().querySelector('[data-testid="new-trip-prompt"]')).toBeNull();
      expect(component.listActions().map((a) => a.value)).toContain('new-trip');
    });
  });
});
