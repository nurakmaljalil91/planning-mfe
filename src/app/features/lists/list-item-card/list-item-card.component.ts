import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  CxsActionMenuComponent,
  CxsActionMenuItem,
  CxsBadgeComponent,
  CxsBadgeVariant,
  CxsCardComponent,
  CxsCheckboxComponent,
} from 'cerxos-ui';

import { ListKind, PlannerListItem } from '../../../core/models/planner.models';
import { BUCKET_CATEGORIES, formatMoney, formatTargetDate, PRIORITIES } from '../list-utils';

const PRIORITY_VARIANT: Record<string, CxsBadgeVariant> = {
  high: 'danger',
  medium: 'primary',
  low: 'neutral',
};

/**
 * An open wishlist or bucket item as a card for the grid view: its picture (or a placeholder),
 * checkbox, text, and price and priority or category and target date.
 */
@Component({
  selector: 'app-list-item-card',
  standalone: true,
  imports: [CxsCardComponent, CxsCheckboxComponent, CxsBadgeComponent, CxsActionMenuComponent],
  templateUrl: './list-item-card.component.html',
  styleUrl: './list-item-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListItemCardComponent {
  readonly item = input.required<PlannerListItem>();
  readonly kind = input.required<ListKind>();
  /** Checked state to show; differs from `item.isChecked` while a change is saving or prompting. */
  readonly checked = input(false);
  readonly busy = input(false);

  readonly checkedChange = output<boolean>();
  readonly edit = output<void>();
  readonly delete = output<void>();
  readonly schedule = output<void>();

  readonly actions = computed<CxsActionMenuItem[]>(() => {
    const item = this.item();
    const canSchedule = this.kind() === 'bucket' && !item.isChecked && !item.scheduledEvent;
    return [
      { label: 'Edit', value: 'edit' },
      ...(canSchedule ? [{ label: 'Schedule it', value: 'schedule' }] : []),
      { label: 'Delete', value: 'delete', tone: 'danger' as const },
    ];
  });

  /** Placeholder initial and tone for items without a picture. */
  readonly placeholder = computed(() => {
    const item = this.item();
    const tone = this.kind() === 'wishlist' ? (item.priority ?? 'medium') : (item.category ?? 'other');
    return { initial: item.text.trim().charAt(0).toUpperCase() || '?', tone };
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

  onAction(action: CxsActionMenuItem): void {
    if (action.value === 'edit') {
      this.edit.emit();
    } else if (action.value === 'schedule') {
      this.schedule.emit();
    } else if (action.value === 'delete') {
      this.delete.emit();
    }
  }
}
