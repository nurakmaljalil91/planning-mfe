import { PlannerListItem } from '../../../core/models/planner.models';

/** The dialog the list detail page has open, with the item it acts on. */
export type DetailDialog =
  | { type: 'edit-list' }
  | { type: 'delete-list' }
  | { type: 'add-item' }
  | { type: 'edit-item'; item: PlannerListItem }
  | { type: 'delete-item'; item: PlannerListItem }
  | { type: 'done-note'; item: PlannerListItem }
  | { type: 'schedule'; item: PlannerListItem };
