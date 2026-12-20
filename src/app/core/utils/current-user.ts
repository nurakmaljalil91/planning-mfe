const TOKEN_KEY = 'auth_token';

/**
 * Reads the signed-in user's id (the `sub` claim) from the access token the shell stores, or `null` when there is
 * no readable token. Only used to tell the owner's view of a list from a friend's; the server enforces access.
 */
export function currentUserId(storage: Pick<Storage, 'getItem'> = localStorage): string | null {
  const token = storage.getItem(TOKEN_KEY);
  const payload = token?.split('.')[1];
  if (!payload) {
    return null;
  }

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const claims = JSON.parse(atob(base64)) as { sub?: unknown };
    return typeof claims.sub === 'string' && claims.sub ? claims.sub : null;
  } catch {
    return null;
  }
}

/** Whether a list belongs to someone other than the signed-in user, as a friend's shared wishlist does. */
export function isOthersList(list: { ownerId?: string | null }, userId: string | null = currentUserId()): boolean {
  return !!list.ownerId && !!userId && list.ownerId !== userId;
}
