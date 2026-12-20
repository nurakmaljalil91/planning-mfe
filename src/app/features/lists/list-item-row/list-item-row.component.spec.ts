import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ListKind, PlannerListItem } from '../../../core/models/planner.models';
import { makeListItem } from '../lists.mock';
import { ListItemRowComponent } from './list-item-row.component';

describe('ListItemRowComponent', () => {
  let fixture: ComponentFixture<ListItemRowComponent>;

  const thumbnail = (): HTMLImageElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="item-thumbnail"]');

  async function render(kind: ListKind, item: PlannerListItem): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ListItemRowComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(ListItemRowComponent);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('checked', item.isChecked);
    fixture.detectChanges();
  }

  const pictured = (overrides: Partial<PlannerListItem> = {}): PlannerListItem =>
    makeListItem({
      id: 31,
      text: 'Standing Desk',
      imageFileId: 7,
      imageUrl: 'https://cerxos.test/media/images/desk.png',
      ...overrides,
    });

  it('shows an item read-only without checkbox, editor or actions, keeping its details', async () => {
    await TestBed.configureTestingModule({
      imports: [ListItemRowComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(ListItemRowComponent);
    fixture.componentRef.setInput('kind', 'wishlist');
    fixture.componentRef.setInput('item', pictured({ price: 99, currency: 'MYR', url: 'https://shop.test/desk' }));
    fixture.componentRef.setInput('readonly', true);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('cxs-checkbox')).toBeNull();
    expect(root.querySelector('cxs-action-menu')).toBeNull();
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('[data-testid="item-text"]')?.textContent?.trim()).toBe('Standing Desk');
    expect(root.querySelector('[data-testid="price"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="item-link"]')).not.toBeNull();
    expect(thumbnail()).not.toBeNull();
  });

  it('shows a wishlist item’s picture with its text as alternative text', async () => {
    await render('wishlist', pictured());

    expect(thumbnail()?.getAttribute('src')).toBe('https://cerxos.test/media/images/desk.png');
    expect(thumbnail()?.alt).toBe('Standing Desk');
  });

  it('shows the picture of a done bucket item', async () => {
    await render('bucket', pictured({ isChecked: true, checkedAt: '2026-12-01T08:00:00Z' }));

    expect(thumbnail()).not.toBeNull();
  });

  it('shows no thumbnail for an item without a picture', async () => {
    await render('wishlist', makeListItem({ text: 'E-book' }));

    expect(thumbnail()).toBeNull();
  });

  it('shows no thumbnail on grocery lists', async () => {
    await render('grocery', pictured({ text: 'Milk' }));

    expect(thumbnail()).toBeNull();
  });
});
