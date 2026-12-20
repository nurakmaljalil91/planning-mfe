import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { CxsAccordionComponent, CxsAccordionItemComponent, CxsBadgeComponent, CxsButtonComponent } from 'cerxos-ui';

import { PlannerList, PlannerListItem } from '../../../core/models/planner.models';
import { ListService } from '../../../core/services/list.service';
import { PublicProfileService } from '../../../core/services/public-profile.service';
import { currentUserId } from '../../../core/utils/current-user';
import { ListItemRowComponent } from '../list-item-row/list-item-row.component';
import { sortItems, totalLabels } from '../list-utils';

/**
 * A friend's wishlist, shared with friends, shown read-only: the owner's name, items with their details, what is still
 * to buy and a Bought section, without any editing controls. When the wishlist cannot be read (not shared, no longer
 * friends, or gone) it says the wishlist is not available and links back to Friends.
 */
@Component({
  selector: 'app-shared-wishlist-page',
  standalone: true,
  imports: [
    RouterLink,
    CxsAccordionComponent,
    CxsAccordionItemComponent,
    CxsBadgeComponent,
    CxsButtonComponent,
    ListItemRowComponent,
  ],
  templateUrl: './shared-wishlist-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SharedWishlistPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly listService = inject(ListService);
  private readonly profiles = inject(PublicProfileService);
  private readonly destroyRef = inject(DestroyRef);

  readonly listId = signal(0);
  readonly list = signal<PlannerList | null>(null);
  readonly items = signal<PlannerListItem[]>([]);
  readonly ownerName = signal<string | null>(null);
  readonly isLoading = signal(true);
  readonly unavailable = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly boughtExpanded = signal(false);

  readonly openItems = computed(() => this.items().filter((i) => !i.isChecked));
  readonly boughtItems = computed(() => this.items().filter((i) => i.isChecked));
  readonly totals = computed(() => totalLabels(this.list()?.unboughtTotals));
  readonly title = computed(() => {
    const owner = this.ownerName();
    return owner ? `${owner}'s wishlist` : "A friend's wishlist";
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.listId.set(Number(params.get('id')));
      this.load();
    });
  }

  load(): void {
    const id = this.listId();
    this.isLoading.set(true);
    this.unavailable.set(false);
    this.loadError.set(null);
    this.ownerName.set(null);

    if (!Number.isInteger(id) || id <= 0) {
      this.showUnavailable();
      return;
    }

    forkJoin({ list: this.listService.getList(id), items: this.listService.getItems(id) }).subscribe({
      next: ({ list, items }) => {
        if (list.ownerId && list.ownerId === currentUserId()) {
          // The owner's own wishlist: open it in the editable view.
          void this.router.navigate(['../..', id], { relativeTo: this.route, replaceUrl: true });
          return;
        }
        if (list.kind !== 'wishlist' || list.visibility !== 'friends') {
          this.showUnavailable();
          return;
        }
        this.list.set(list);
        this.items.set(sortItems(items));
        this.isLoading.set(false);
        this.loadOwner(list.ownerId);
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403)) {
          this.showUnavailable();
        } else {
          this.loadError.set("Couldn't load this wishlist.");
          this.isLoading.set(false);
        }
      },
    });
  }

  private loadOwner(ownerId: string): void {
    this.profiles.getProfile(ownerId).subscribe({
      next: (profile) => this.ownerName.set(profile.displayName?.trim() || profile.username),
      // The wishlist is still worth showing without its owner's name.
      error: () => this.ownerName.set(null),
    });
  }

  private showUnavailable(): void {
    this.list.set(null);
    this.items.set([]);
    this.unavailable.set(true);
    this.isLoading.set(false);
  }
}
