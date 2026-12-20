import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CxsActionMenuComponent,
  CxsActionMenuItem,
  CxsBadgeComponent,
  CxsBadgeVariant,
  CxsButtonComponent,
  CxsCheckboxComponent,
} from 'cerxos-ui';

import { ListKind, PlannerListItem } from '../../../core/models/planner.models';
import {
  BUCKET_CATEGORIES,
  formatCheckedDate,
  formatMoney,
  formatScheduled,
  formatTargetDate,
  PRIORITIES,
  toLocalDateString,
  usesQuantity,
} from '../list-utils';
import { usesImage } from '../list-images';

const ROW_ACTIONS: CxsActionMenuItem[] = [
  { label: 'Edit', value: 'edit' },
  { label: 'Delete', value: 'delete', tone: 'danger' },
];

const PRIORITY_VARIANT: Record<string, CxsBadgeVariant> = {
  high: 'danger',
  medium: 'primary',
  low: 'neutral',
};

/** One list item: checkbox, text, kind-specific details and actions. */
@Component({
  selector: 'app-list-item-row',
  standalone: true,
  imports: [RouterLink, CxsCheckboxComponent, CxsBadgeComponent, CxsActionMenuComponent, CxsButtonComponent],
  templateUrl: './list-item-row.component.html',
  styleUrl: './list-item-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListItemRowComponent {
  readonly item = input.required<PlannerListItem>();
  readonly kind = input.required<ListKind>();
  /** Checked state to show; differs from `item.isChecked` while a change is saving or prompting. */
  readonly checked = input(false);
  readonly busy = input(false);
  /** Shows the item without a checkbox, editor or actions, as on a friend's shared wishlist. */
  readonly readonly = input(false);

  readonly checkedChange = output<boolean>();
  readonly edit = output<void>();
  readonly delete = output<void>();
  readonly schedule = output<void>();

  readonly actions = ROW_ACTIONS;

  readonly quantityLabel = computed(() => {
    const item = this.item();
    if (!usesQuantity(this.kind()) || item.quantity === null) {
      return null;
    }
    return item.unit ? `${item.quantity} ${item.unit}` : String(item.quantity);
  });

  readonly priceLabel = computed(() => {
    const item = this.item();
    return this.kind() === 'wishlist' && item.price !== null && item.currency
      ? formatMoney(item.price, item.currency)
      : null;
  });

  readonly priority = computed(() => {
    const value = this.item().priority;
    if (this.kind() !== 'wishlist' || !value) {
      return null;
    }
    const label = PRIORITIES.find((p) => p.value === value)?.label ?? value;
    return { label: `${label} priority`, variant: PRIORITY_VARIANT[value] ?? 'neutral', value };
  });

  /** The picture of a wishlist or bucket item, or null. */
  readonly imageUrl = computed(() => (usesImage(this.kind()) ? this.item().imageUrl : null));

  readonly isStaple = computed(() => this.kind() === 'grocery' && this.item().isStaple);

  readonly url = computed(() => (this.kind() === 'wishlist' ? this.item().url : null));

  readonly categoryLabel = computed(() => {
    const value = this.item().category;
    return this.kind() === 'bucket' && value
      ? (BUCKET_CATEGORIES.find((c) => c.value === value)?.label ?? value).toLowerCase()
      : null;
  });

  readonly targetLabel = computed(() => {
    const target = this.item().targetDate;
    return this.kind() === 'bucket' && target ? formatTargetDate(target) : null;
  });

  readonly scheduled = computed(() => {
    const event = this.item().scheduledEvent;
    if (this.kind() !== 'bucket' || !event) {
      return null;
    }
    return {
      label: `Scheduled: ${formatScheduled(event.startTime, event.isAllDay)}`,
      date: toLocalDateString(new Date(event.startTime)),
    };
  });

  readonly canSchedule = computed(
    () => this.kind() === 'bucket' && !this.item().isChecked && !this.item().scheduledEvent,
  );

  readonly checkedDateLabel = computed(() => {
    const item = this.item();
    if (!item.isChecked || !item.checkedAt) {
      return null;
    }
    const prefix = this.kind() === 'wishlist' ? 'Bought' : 'Done';
    return `${prefix} ${formatCheckedDate(item.checkedAt)}`;
  });

  readonly doneNote = computed(() =>
    this.kind() === 'bucket' && this.item().isChecked ? this.item().doneNote : null,
  );

  onAction(action: CxsActionMenuItem): void {
    if (action.value === 'edit') {
      this.edit.emit();
    } else if (action.value === 'delete') {
      this.delete.emit();
    }
  }
}
