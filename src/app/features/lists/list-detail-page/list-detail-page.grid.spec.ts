import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PlannerList, PlannerListItem } from '../../../core/models/planner.models';
import { CalendarService } from '../../../core/services/calendar.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import {
  MOCK_BUCKET_ITEMS,
  MOCK_BUCKET_LIST,
  MOCK_GROCERY_ITEMS,
  MOCK_GROCERY_LIST,
  MOCK_WISHLIST,
  MOCK_WISHLIST_ITEMS,
} from '../lists.mock';
import { ListDetailPageComponent } from './list-detail-page.component';

describe('ListDetailPageComponent grid view', () => {
  let fixture: ComponentFixture<ListDetailPageComponent>;
  let itemService: jasmine.SpyObj<ListItemService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const toggle = (): HTMLElement | null => host().querySelector('[data-testid="view-toggle"]');
  const openItems = (): HTMLElement => host().querySelector('[data-testid="open-items"]') as HTMLElement;
  const card = (id: number): HTMLElement =>
    host().querySelector(`app-list-item-card [data-item-id="${id}"]`) as HTMLElement;

  const pictured: PlannerListItem[] = MOCK_WISHLIST_ITEMS.map((item) =>
    item.id === 31 ? { ...item, imageFileId: 7, imageUrl: 'https://cerxos.test/media/images/pixel.png' } : item,
  );

  async function setup(list: PlannerList, items: PlannerListItem[]): Promise<void> {
    const listService = jasmine.createSpyObj<ListService>('ListService', ['getList', 'getItems']);
    itemService = jasmine.createSpyObj('ListItemService', ['checkItem', 'uncheckItem', 'updateItem', 'deleteItem']);
    listService.getList.and.returnValue(of(list));
    listService.getItems.and.returnValue(of(items));

    await TestBed.configureTestingModule({
      imports: [ListDetailPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: String(list.id) })), snapshot: {} },
        },
        { provide: ListService, useValue: listService },
        { provide: ListItemService, useValue: itemService },
        {
          provide: CalendarService,
          useValue: jasmine.createSpyObj('CalendarService', { getCalendars: of({ items: [] }) }),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ListDetailPageComponent);
    fixture.detectChanges();
  }

  function chooseView(view: 'list' | 'grid'): void {
    const radio = toggle()?.querySelector(`input[type="radio"][value="${view}"]`) as HTMLInputElement;
    radio.click();
    fixture.detectChanges();
  }

  const forgetViews = (): void => {
    for (const id of [MOCK_GROCERY_LIST.id, MOCK_WISHLIST.id, MOCK_BUCKET_LIST.id]) {
      localStorage.removeItem(`cxs.lists.view.${id}`);
    }
  };

  beforeEach(forgetViews);
  afterEach(forgetViews);

  it('offers the toggle on wishlists and bucket lists, starting in list view', async () => {
    await setup(MOCK_WISHLIST, pictured);

    expect(toggle()).not.toBeNull();
    expect(openItems().dataset['view']).toBeUndefined();
    expect(host().querySelector('app-list-item-card')).toBeNull();
  });

  it('offers no toggle on grocery lists', async () => {
    await setup(MOCK_GROCERY_LIST, MOCK_GROCERY_ITEMS);

    expect(toggle()).toBeNull();
  });

  it('shows open items as cards with pictures and keeps the Bought section a list', async () => {
    await setup(MOCK_WISHLIST, pictured);

    chooseView('grid');

    expect(openItems().dataset['view']).toBe('grid');
    expect(card(31).querySelector('[data-testid="card-image"]')?.getAttribute('src')).toBe(
      'https://cerxos.test/media/images/pixel.png',
    );
    expect(card(31).textContent).toContain('High priority');
    expect(host().querySelector('[data-testid="done-items"] app-list-item-card')).toBeNull();
  });

  it('shows a placeholder for a bucket item without a picture', async () => {
    await setup(MOCK_BUCKET_LIST, MOCK_BUCKET_ITEMS);

    chooseView('grid');

    expect(card(41).querySelector('[data-testid="card-placeholder"]')).not.toBeNull();
    expect(card(41).textContent).toContain('travel');
  });

  it('checks an item from its card', async () => {
    await setup(MOCK_WISHLIST, pictured);
    chooseView('grid');
    itemService.checkItem.and.returnValue(of({ ...pictured[0], isChecked: true, checkedAt: '2026-12-11T00:00:00Z' }));

    (card(31).querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    fixture.detectChanges();

    expect(itemService.checkItem).toHaveBeenCalledWith(31, undefined);
    expect(card(31)).toBeNull();
  });

  it('opens the editor from a card', async () => {
    await setup(MOCK_WISHLIST, pictured);
    chooseView('grid');

    (card(31).querySelector('button[aria-label="Edit Google Pixel 9"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(host().querySelector('app-item-editor-dialog')).not.toBeNull();
  });

  it('remembers the grid view for that list only', async () => {
    await setup(MOCK_WISHLIST, pictured);
    chooseView('grid');
    TestBed.resetTestingModule();

    await setup(MOCK_WISHLIST, pictured);
    expect(openItems().dataset['view']).toBe('grid');

    TestBed.resetTestingModule();
    await setup(MOCK_BUCKET_LIST, MOCK_BUCKET_ITEMS);
    expect(openItems().dataset['view']).toBeUndefined();
  });
});
