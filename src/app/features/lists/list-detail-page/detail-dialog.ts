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

/** The item the open dialog acts on, when that dialog is of the given type. */
export function dialogItem(dialog: DetailDialog | null, type: DetailDialog['type']): PlannerListItem | null {
  return dialog && dialog.type === type && 'item' in dialog ? dialog.item : null;
}
