# PlanningMfe

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 20.3.9.

## Routes

The shell mounts `./Routes` (`PLANNING_ROUTES`) at `/planning`. Paths below are relative to that.

| Path | Page |
| --- | --- |
| `` | Calendar. Accepts `?date=YYYY-MM-DD` to open on that date (invalid values are ignored). |
| `manage-calendar` | Public calendar administration (Admin only). |
| `lists` | Lists overview: create, rename, change kind, archive/unarchive and delete lists. |
| `lists/:id` | One list: quick-add, check/uncheck, edit and delete items, and a collapsible Done section. |

### Lists

Lists are PlannerService data (`/api/lists`, `/api/listitems`) and come in four kinds:

- **general** and **grocery**: text, note, quantity and unit.
- **wishlist**: price and currency, link and priority. Checked means bought; the page shows the
  unbought total per currency and a "Bought" section.
- **bucket**: category and target date. Checking asks for an optional done note. Open items can be
  scheduled as a Planner event in one of the user's own calendars ("Schedule it"); a scheduled item
  links to `/planning?date=<event date>`.

The editor only sends the fields for the list's kind, because PlannerService rejects the others.
Code lives in `src/app/features/lists/`; `lists.mock.ts` holds sample lists of every kind for tests.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
