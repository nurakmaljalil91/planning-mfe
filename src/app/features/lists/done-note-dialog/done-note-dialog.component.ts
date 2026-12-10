import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CxsButtonComponent, CxsDialogComponent, CxsTextareaComponent } from 'cerxos-ui';

export const DONE_NOTE_MAX = 1000;

/**
 * Asks for an optional note when a bucket item is marked done. Emits the note, or null when the
 * user skips it; closing the dialog cancels the check.
 */
@Component({
  selector: 'app-done-note-dialog',
  standalone: true,
  imports: [FormsModule, CxsDialogComponent, CxsTextareaComponent, CxsButtonComponent],
  template: `
    <cxs-dialog
      size="sm"
      title="Mark as done"
      [description]="itemText()"
      [open]="true"
      (openChange)="!$event && dismissed.emit()"
    >
      <cxs-textarea
        label="How did it go? (optional)"
        name="doneNote"
        [invalid]="tooLong()"
        [maxlength]="max"
        [ngModel]="note()"
        [rows]="3"
        (ngModelChange)="note.set($event ?? '')"
      >
        @if (tooLong()) {
          <span cxsTextareaError>Keep the note under {{ max }} characters.</span>
        }
      </cxs-textarea>
      <div class="flex justify-end gap-2" cxsDialogActions>
        <cxs-button variant="ghost" (click)="done.emit(null)">Skip note</cxs-button>
        <cxs-button variant="primary" [disabled]="tooLong()" (click)="markDone()">Mark done</cxs-button>
      </div>
    </cxs-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DoneNoteDialogComponent {
  readonly itemText = input.required<string>();
  /** The trimmed note, or null for no note. */
  readonly done = output<string | null>();
  readonly dismissed = output<void>();

  readonly max = DONE_NOTE_MAX;
  readonly note = signal('');
  readonly tooLong = computed(() => this.note().trim().length > DONE_NOTE_MAX);

  markDone(): void {
    if (!this.tooLong()) {
      this.done.emit(this.note().trim() || null);
    }
  }
}
