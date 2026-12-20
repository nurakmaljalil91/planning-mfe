import { readListView, saveListView } from './list-view';

describe('list view storage', () => {
  const forget = (): void => {
    localStorage.removeItem('cxs.lists.view.3');
    localStorage.removeItem('cxs.lists.view.4');
  };

  beforeEach(forget);
  // Other specs use these list ids, so leave no stored view behind.
  afterEach(forget);

  it('defaults to list view', () => {
    expect(readListView(3)).toBe('list');
  });

  it('remembers the view per list', () => {
    saveListView(3, 'grid');

    expect(readListView(3)).toBe('grid');
    expect(readListView(4)).toBe('list');
  });

  it('treats unknown stored values as list view', () => {
    localStorage.setItem('cxs.lists.view.3', 'mosaic');

    expect(readListView(3)).toBe('list');
  });
});
