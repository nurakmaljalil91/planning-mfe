import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { CxsToggleComponent } from 'cerxos-ui';

import { ListVisibility, PlannerList } from '../../../core/models/planner.models';
import { ListService } from '../../../core/services/list.service';

/** The result of saving a wishlist's sharing. */
export type ShareSaved = { list: PlannerList; message: string };

/**
 * The "Share with friends" switch on a wishlist. It shows the new state straight away, and goes back to the saved
 * state, reporting an error, when saving fails.
 */
@Component({
  selector: 'app-share-control',
  standalone: true,
  imports: [CxsToggleComponent],
  template: `
    <div class="flex flex-col gap-1" data-testid="share-control">
      <cxs-toggle
        label="Share with friends"
        size="sm"
        [checked]="shared()"
        [disabled]="saving()"
        (checkedChange)="onChange($event)"
      />
      <p class="text-xs text-(--cxs-color-on-surface-muted)">
        {{ shared() ? 'Your friends can see this wishlist, but not change it.' : 'Only you can see this wishlist.' }}
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShareControlComponent {
  private readonly listService = inject(ListService);

  readonly list = input.required<PlannerList>();
  readonly saved = output<ShareSaved>();
  readonly failed = output<string>();

  /** The visibility being saved, shown until the server answers. */
  private readonly pending = signal<ListVisibility | null>(null);
  readonly saving = computed(() => this.pending() !== null);
  readonly shared = computed(() => (this.pending() ?? this.list().visibility) === 'friends');

  onChange(shared: boolean): void {
    const list = this.list();
    if (this.saving() || shared === this.shared()) {
      return;
    }
    const visibility: ListVisibility = shared ? 'friends' : 'private';
    this.pending.set(visibility);

    this.listService.setVisibility(list.id, visibility).subscribe({
      next: (updated) => {
        this.pending.set(null);
        const message = shared ? `"${list.name}" is now shared with your friends.` : `"${list.name}" is now private.`;
        this.saved.emit({ list: updated, message });
      },
      error: () => {
        this.pending.set(null);
        this.failed.emit(
          shared
            ? `Couldn't share "${list.name}" with your friends. Please try again.`
            : `Couldn't make "${list.name}" private. Please try again.`,
        );
      },
    });
  }
}
