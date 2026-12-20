import { currentUserId } from './current-user';

function tokenWith(claims: object): string {
  const encode = (value: object): string =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.signature`;
}

function storageWith(token: string | null): Pick<Storage, 'getItem'> {
  return { getItem: () => token };
}

describe('currentUserId', () => {
  it('reads the sub claim from the stored token', () => {
    expect(currentUserId(storageWith(tokenWith({ sub: 'user-1', name: 'Ünïcode' })))).toBe('user-1');
  });

  it('returns null without a token, with a malformed token or without a sub claim', () => {
    expect(currentUserId(storageWith(null))).toBeNull();
    expect(currentUserId(storageWith('not-a-jwt'))).toBeNull();
    expect(currentUserId(storageWith('a.%%%.c'))).toBeNull();
    expect(currentUserId(storageWith(tokenWith({ name: 'x' })))).toBeNull();
  });
});
