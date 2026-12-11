import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ListKind, PlannerListItem, UploadedFile } from '../../../core/models/planner.models';
import { FileUploadService } from '../../../core/services/file-upload.service';
import { ListItemService } from '../../../core/services/list-item.service';
import { ListService } from '../../../core/services/list.service';
import { makeListItem, MOCK_BUCKET_ITEMS, MOCK_GROCERY_ITEMS, MOCK_WISHLIST_ITEMS } from '../lists.mock';
import { ItemEditorDialogComponent } from './item-editor-dialog.component';

describe('ItemEditorDialogComponent', () => {
  let fixture: ComponentFixture<ItemEditorDialogComponent>;
  let component: ItemEditorDialogComponent;
  let listService: jasmine.SpyObj<ListService>;
  let itemService: jasmine.SpyObj<ListItemService>;
  let fileService: jasmine.SpyObj<FileUploadService>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const labels = (): string[] =>
    Array.from(host().querySelectorAll('label')).map((l) => l.textContent?.trim() ?? '');

  async function setup(kind: ListKind, item: PlannerListItem | null, currency = 'MYR'): Promise<void> {
    listService = jasmine.createSpyObj('ListService', ['addItem']);
    itemService = jasmine.createSpyObj('ListItemService', ['updateItem']);
    fileService = jasmine.createSpyObj('FileUploadService', ['upload', 'discard']);
    fileService.discard.and.returnValue(of(undefined));
    await TestBed.configureTestingModule({
      imports: [ItemEditorDialogComponent],
      providers: [
        { provide: ListService, useValue: listService },
        { provide: ListItemService, useValue: itemService },
        { provide: FileUploadService, useValue: fileService },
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

  it('shows name, note, quantity, unit, an aisle picker and a staple toggle for grocery items', async () => {
    await setup('grocery', MOCK_GROCERY_ITEMS[0]);

    expect(labels()).toEqual(jasmine.arrayContaining(['Name', 'Quantity', 'Unit', 'Aisle', 'Note']));
    expect(host().querySelector('[data-testid="staple-toggle"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="wishlist-fields"]')).toBeNull();
    expect(host().querySelector('[data-testid="bucket-fields"]')).toBeNull();
  });

  it('shows only name, note, quantity and unit for general items', async () => {
    await setup('general', makeListItem({ text: 'Passport' }));

    expect(labels()).toEqual(jasmine.arrayContaining(['Name', 'Quantity', 'Unit', 'Note']));
    expect(labels()).not.toContain('Aisle');
    expect(host().querySelector('[data-testid="grocery-fields"]')).toBeNull();
    expect(host().querySelector('[data-testid="wishlist-fields"]')).toBeNull();
    expect(host().querySelector('[data-testid="bucket-fields"]')).toBeNull();
  });

  it('saves a grocery item’s aisle and staple flag', async () => {
    await setup('grocery', MOCK_GROCERY_ITEMS[1]);
    itemService.updateItem.and.returnValue(of({ ...MOCK_GROCERY_ITEMS[1], aisle: 'dairy_eggs', isStaple: true }));
    component.update('aisle', 'dairy_eggs');
    component.update('isStaple', true);

    component.save();

    expect(itemService.updateItem).toHaveBeenCalledWith(12, {
      text: 'Milk',
      note: null,
      quantity: null,
      unit: null,
      aisle: 'dairy_eggs',
      isStaple: true,
    });
  });

  it('loads an existing grocery item’s aisle and staple flag into the form', async () => {
    await setup('grocery', makeListItem({ id: 5, text: 'Rice', aisle: 'pantry', isStaple: true }));

    expect(component.draft().aisle).toBe('pantry');
    expect(component.draft().isStaple).toBeTrue();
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
      imageFileId: null,
    });
  });

  it('saves an edited quantity', async () => {
    await setup('grocery', MOCK_GROCERY_ITEMS[0]);
    itemService.updateItem.and.returnValue(of({ ...MOCK_GROCERY_ITEMS[0], quantity: 12 }));
    const saved = jasmine.createSpy('saved');
    component.saved.subscribe(saved);
    component.update('quantity', '12');

    component.save();

    expect(itemService.updateItem).toHaveBeenCalledWith(11, {
      text: 'Eggs',
      note: null,
      quantity: 12,
      unit: 'pcs',
      aisle: null,
      isStaple: false,
    });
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

  describe('picture', () => {
    const upload = (id: number): UploadedFile => ({
      id,
      url: `https://cerxos.test/media/images/${id}.png`,
      key: `images/${id}.png`,
      originalFileName: `${id}.png`,
      contentType: 'image/png',
      sizeBytes: 3,
    });
    const png = (): File => new File(['png'], 'desk.png', { type: 'image/png' });
    const withImage = (item: PlannerListItem): PlannerListItem => ({
      ...item,
      imageFileId: 7,
      imageUrl: 'https://cerxos.test/media/images/7.png',
    });

    it('offers a picture for wishlist and bucket items only', async () => {
      const field = (): Element | null => host().querySelector('[data-testid="image-field"]');
      await setup('wishlist', null);
      expect(field()?.textContent).toContain('Picture');
      TestBed.resetTestingModule();
      await setup('bucket', null);
      expect(field()?.textContent).toContain('Picture');
      TestBed.resetTestingModule();
      await setup('grocery', MOCK_GROCERY_ITEMS[0]);
      expect(host().querySelector('[data-testid="image-field"]')).toBeNull();
      TestBed.resetTestingModule();
      await setup('general', null);
      expect(host().querySelector('[data-testid="image-field"]')).toBeNull();
    });

    it('uploads a chosen picture and saves its id with a new item', async () => {
      await setup('wishlist', null);
      fileService.upload.and.returnValue(of(upload(21)));
      listService.addItem.and.returnValue(of({ ...MOCK_WISHLIST_ITEMS[1], imageFileId: 21 }));
      component.update('text', 'Standing Desk');

      component.onImageChosen(png());
      component.save();

      expect(fileService.upload).toHaveBeenCalled();
      expect(component.draft().imageUrl).toBe('https://cerxos.test/media/images/21.png');
      expect(listService.addItem).toHaveBeenCalledWith(3, jasmine.objectContaining({ imageFileId: 21 }));
      expect(fileService.discard).not.toHaveBeenCalled();
    });

    it('keeps the picture when only the text is edited', async () => {
      await setup('bucket', withImage(MOCK_BUCKET_ITEMS[0]));
      itemService.updateItem.and.returnValue(of(withImage(MOCK_BUCKET_ITEMS[0])));
      component.update('text', 'See Mount Fuji in spring');

      component.save();

      expect(itemService.updateItem).toHaveBeenCalledWith(41, jasmine.objectContaining({
        text: 'See Mount Fuji in spring',
        imageFileId: 7,
      }));
    });

    it('sends no picture after it is removed, leaving the saved file to PlannerService', async () => {
      await setup('wishlist', withImage(MOCK_WISHLIST_ITEMS[0]));
      itemService.updateItem.and.returnValue(of(MOCK_WISHLIST_ITEMS[0]));

      component.onImageCleared();
      component.save();

      expect(itemService.updateItem).toHaveBeenCalledWith(31, jasmine.objectContaining({ imageFileId: null }));
      expect(fileService.discard).not.toHaveBeenCalled();
    });

    it('deletes an upload replaced before saving', async () => {
      await setup('wishlist', null);
      fileService.upload.and.returnValues(of(upload(21)), of(upload(22)));

      component.onImageChosen(png());
      component.onImageChosen(png());

      expect(fileService.discard).toHaveBeenCalledOnceWith(21);
      expect(component.draft().imageFileId).toBe(22);
    });

    it('deletes unsaved uploads on cancel', async () => {
      await setup('bucket', withImage(MOCK_BUCKET_ITEMS[0]));
      fileService.upload.and.returnValue(of(upload(21)));
      const dismissed = jasmine.createSpy('dismissed');
      component.dismissed.subscribe(dismissed);

      component.onImageChosen(png());
      component.dismiss();

      expect(fileService.discard).toHaveBeenCalledOnceWith(21);
      expect(dismissed).toHaveBeenCalled();
    });

    it('shows an upload error, stays open and keeps the other fields', async () => {
      await setup('wishlist', withImage(MOCK_WISHLIST_ITEMS[0]));
      fileService.upload.and.returnValue(throwError(() => new Error('boom')));
      const dismissed = jasmine.createSpy('dismissed');
      component.dismissed.subscribe(dismissed);
      component.update('price', '3899');

      component.onImageChosen(png());
      fixture.detectChanges();

      expect(host().textContent).toContain("Couldn't upload the picture.");
      expect(component.draft().imageFileId).toBe(7);
      expect(component.draft().price).toBe('3899');
      expect(dismissed).not.toHaveBeenCalled();
    });

    it('does not save while a picture is uploading', async () => {
      await setup('wishlist', MOCK_WISHLIST_ITEMS[0]);
      component.isUploading.set(true);

      component.save();

      expect(itemService.updateItem).not.toHaveBeenCalled();
    });
  });
});
