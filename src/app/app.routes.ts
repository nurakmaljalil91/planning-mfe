import { Routes } from '@angular/router';
import { LISTS_ROUTES } from './features/lists/lists.routes';
import { HomePage } from './home-page/home-page';

export const routes: Routes = [
  {
    path: '',
    component: HomePage,
  },
  {
    path: 'manage-calendar',
    loadComponent: () =>
      import('./manage-calendar/manage-calendar-page').then((m) => m.ManageCalendarPage),
  },
  ...LISTS_ROUTES,
];
