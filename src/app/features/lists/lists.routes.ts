import { Routes } from '@angular/router';

/** Lists routes, mounted under the planning routes (`/planning/lists` in the shell). */
export const LISTS_ROUTES: Routes = [
  {
    path: 'lists',
    title: 'Lists',
    loadComponent: () => import('./lists-page/lists-page.component').then((m) => m.ListsPageComponent),
  },
  {
    path: 'lists/shared/:id',
    title: "Friend's wishlist",
    loadComponent: () =>
      import('./shared-wishlist-page/shared-wishlist-page.component').then((m) => m.SharedWishlistPageComponent),
  },
  {
    path: 'lists/:id',
    title: 'List',
    loadComponent: () =>
      import('./list-detail-page/list-detail-page.component').then((m) => m.ListDetailPageComponent),
  },
];
