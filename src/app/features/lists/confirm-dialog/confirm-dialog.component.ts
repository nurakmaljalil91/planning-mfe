import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CxsButtonComponent, CxsDialogComponent } from 'cerxos-ui';

/**
 * Asks the user to confirm a destructive action. It renders open; the parent mounts it to open and
 * unmounts it on `confirmed` (once the action finishes) or `dismissed`.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CxsDialogComponent, CxsButtonComponent],
  template: `
    <cxs-dialog size="sm" [open]="true" [title]="title()" (openChange)="!$event && dismissed.emit()">
      <p class="text-sm text-(--cxs-color-on-surface)">{{ message() }}</p>
      @if (error()) {
        <p class="mt-3 text-sm text-(--cxs-color-danger)" role="alert">{{ error() }}</p>
      }
      <div class="flex justify-end gap-2" cxsDialogActions>
        <cxs-button variant="ghost" [disabled]="busy()" (click)="dismissed.emit()">Cancel</cxs-button>
        <cxs-button variant="danger" [disabled]="busy()" (click)="confirmed.emit()">
          {{ confirmLabel() }}
        </cxs-button>
      </div>
    </cxs-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Delete');
  /** Disables both buttons while the confirmed action runs. */
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly confirmed = output<void>();
  readonly dismissed = output<void>();
}
