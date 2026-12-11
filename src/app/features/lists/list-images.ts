import { ListKind } from '../../core/models/planner.models';

/** Wishlist and bucket items can have a picture. */
export function usesImage(kind: ListKind): boolean {
  return kind === 'wishlist' || kind === 'bucket';
}

/** Image types FileService accepts for pictures. */
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp';

/** Largest picture FileService accepts. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
