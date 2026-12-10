import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CxsAlertComponent, CxsButtonComponent } from 'cerxos-ui';
import { switchMap } from 'rxjs';

import { PlannerListItem } from '../../../core/models/planner.models';
import { ListService } from '../../../core/services/list.service';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';

/**
 * Grocery trip actions for a list: a prompt to start a new trip once staples are bought, and Clear done
 * with a confirmation. The list page opens either from its actions menu through {@link startNewTrip}
 * and {@link openClearDone}, and updates its items from the outputs.
 */
@Component({
  selector: 'app-grocery-trip',
  standalone: true,
  imports: [CxsAlertComponent, CxsButtonComponent, ConfirmDialogComponent],
  template: `
    @if (newTripPrompt(); as prompt) {
      <cxs-alert data-testid="new-trip-prompt" variant="info">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ prompt }}</span>
          <cxs-button
            size="sm"
            variant="primary"
            [disabled]="isStartingTrip()"
            (click)="startNewTrip()"
          >
            Start new trip
          </cxs-button>
        </div>
      </cxs-alert>
    }
    @if (isConfirmingClear()) {
      <app-confirm-dialog
        confirmLabel="Clear done"
        title="Clear done items"
        [busy]="isClearing()"
        [error]="clearError()"
        [message]="clearDoneMessage()"
        (confirmed)="confirmClearDone()"
        (dismissed)="isConfirmingClear.set(false)"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroceryTripComponent {
  private readonly listService = inject(ListService);

  readonly listId = input.required<number>();
  readonly items = input.required<PlannerListItem[]>();
  /** The server unchecked the bought staples; emits the list's items as they are now. */
  readonly tripStarted = output<PlannerListItem[]>();
  /** Checked items that are not staples were deleted. */
  readonly doneCleared = output<void>();
  /** An action failed, with a message to show. */
  readonly failed = output<string>();

  readonly isStartingTrip = signal(false);
  readonly isConfirmingClear = signal(false);
  readonly isClearing = signal(false);
  readonly clearError = signal<string | null>(null);

  private readonly done = computed(() => this.items().filter((i) => i.isChecked));
  /** Checked staples, which a new trip brings back. */
  readonly checkedStapleCount = computed(() => this.done().filter((i) => i.isStaple).length);
  readonly newTripPrompt = computed(() => {
    const count = this.checkedStapleCount();
    return count > 0
      ? `${count} ${count === 1 ? 'staple' : 'staples'} bought - start a new trip?`
      : null;
  });
  /** Checked items that are not staples, which Clear done deletes. */
  readonly clearableCount = computed(() => this.done().filter((i) => !i.isStaple).length);
  readonly clearDoneMessage = computed(() => {
    const count = this.clearableCount();
    const items = count === 1 ? '1 done item' : `${count} done items`;
    return `Delete ${items}? Staples are kept for your next trip.`;
  });

  /** Unchecks every checked staple so it is on the list for the next trip. */
  startNewTrip(): void {
    if (this.isStartingTrip()) {
      return;
    }
    this.isStartingTrip.set(true);
    const listId = this.listId();
    this.listService
      .startNewTrip(listId)
      .pipe(switchMap(() => this.listService.getItems(listId)))
      .subscribe({
        next: (items) => {
          this.isStartingTrip.set(false);
          this.tripStarted.emit(items);
        },
        error: () => {
          this.isStartingTrip.set(false);
          this.failed.emit("Couldn't start a new trip. Please try again.");
        },
      });
  }

  /** Asks before deleting the checked items that are not staples. */
  openClearDone(): void {
    this.clearError.set(null);
    this.isConfirmingClear.set(true);
  }

  confirmClearDone(): void {
    this.isClearing.set(true);
    this.clearError.set(null);
    this.listService.clearDone(this.listId()).subscribe({
      next: () => {
        this.isClearing.set(false);
        this.isConfirmingClear.set(false);
        this.doneCleared.emit();
      },
      error: () => {
        this.isClearing.set(false);
        this.clearError.set("Couldn't clear done items. Please try again.");
      },
    });
  }
}
