import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import { MOCK_GROCERY_ITEMS, MOCK_GROCERY_LIST } from '../lists.mock';
import { ListDetailPageComponent } from './list-detail-page.component';

describe('ListDetailPageComponent loading', () => {
  let fixture: ComponentFixture<ListDetailPageComponent>;
  let listService: jasmine.SpyObj<ListService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  async function setup(id: string): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['getList', 'getItems']);
    listService.getItems.and.returnValue(of(MOCK_GROCERY_ITEMS));
    await TestBed.configureTestingModule({
      imports: [ListDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })), snapshot: {} } },
        { provide: ListService, useValue: listService },
        { provide: ListItemService, useValue: {} },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ListDetailPageComponent);
  }

  it('shows not found for a list the user does not own', async () => {
    await setup('999999');
    listService.getList.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    fixture.detectChanges();

    const notFound = host().querySelector('[data-testid="list-not-found"]') as HTMLElement;
    expect(notFound.textContent).toContain('List not found');
    expect(notFound.querySelector('a')?.textContent).toContain('Back to Lists');
  });

  it('shows not found for an id that is not a number', async () => {
    await setup('abc');
    fixture.detectChanges();

    expect(listService.getList).not.toHaveBeenCalled();
    expect(host().querySelector('[data-testid="list-not-found"]')).not.toBeNull();
  });

  it('shows a retryable error for other failures', async () => {
    await setup('1');
    listService.getList.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    fixture.detectChanges();
    expect(host().textContent).toContain("Couldn't load this list.");

    listService.getList.and.returnValue(of(MOCK_GROCERY_LIST));
    const retry = Array.from(host().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Retry');
    retry?.click();
    fixture.detectChanges();

    expect(host().querySelector('[data-testid="list-title"]')?.textContent).toContain('Groceries');
  });
});
