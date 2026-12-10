import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CxsButtonComponent,
  CxsDialogComponent,
  CxsInputComponent,
  CxsRadioChipGroupComponent,
  CxsRadioChipOption,
} from 'cerxos-ui';

import { ListKind, PlannerList } from '../../../core/models/planner.models';
import { ListService } from '../../../core/services/list.service';
import { LIST_KINDS } from '../list-utils';

export const LIST_NAME_MAX = 100;

/**
 * Creates a list, or renames and changes the kind of an existing one when `list` is given. It
 * renders open; the parent mounts it to open and unmounts it on `saved` or `dismissed`.
 */
@Component({
  selector: 'app-list-form-dialog',
  standalone: true,
  imports: [FormsModule, CxsDialogComponent, CxsInputComponent, CxsRadioChipGroupComponent, CxsButtonComponent],
  templateUrl: './list-form-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListFormDialogComponent implements OnInit {
  private readonly listService = inject(ListService);

  /** The list to edit; leave unset to create a list. */
  readonly list = input<PlannerList | null>(null);
  readonly saved = output<PlannerList>();
  readonly dismissed = output<void>();

  readonly name = signal('');
  readonly kind = signal<ListKind>('general');
  readonly isSaving = signal(false);
  readonly error = signal<string | null>(null);

  readonly kindOptions: readonly CxsRadioChipOption[] = LIST_KINDS.map((k) => ({
    label: k.label,
    value: k.value,
    tone: 'primary',
  }));

  readonly isEdit = computed(() => this.list() !== null);
  readonly nameError = computed(() =>
    this.name().trim().length > LIST_NAME_MAX ? `Name must be at most ${LIST_NAME_MAX} characters.` : null,
  );
  readonly canSave = computed(() => !!this.name().trim() && !this.nameError() && !this.isSaving());

  ngOnInit(): void {
    const list = this.list();
    if (list) {
      this.name.set(list.name);
      this.kind.set(list.kind);
    }
  }

  save(): void {
    if (!this.canSave()) {
      return;
    }
    const name = this.name().trim();
    const kind = this.kind();
    const list = this.list();
    this.error.set(null);
    this.isSaving.set(true);

    const request = list
      ? this.listService.updateList(list.id, { name, kind })
      : this.listService.createList({ name, kind });

    request.subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.saved.emit(result);
      },
      error: () => {
        this.isSaving.set(false);
        this.error.set(`Couldn't ${list ? 'save' : 'create'} the list. Please try again.`);
      },
    });
  }
}
