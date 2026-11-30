import { describe, expect, it } from 'vitest';
import type { User } from '../../entities/user/model/types';
import { getHomeRoute, hasPermission, hasRole, paths } from './paths';

const user = (overrides: Partial<User> = {}): User => ({
  id: 'u-1',
  name: 'Test User',
  email: 'test@example.com',
  roles: ['USER'],
  permissions: ['events:read'],
  ...overrides,
});

describe('route access helpers', () => {
  it('routes unauthenticated users to the public home', () => {
    expect(getHomeRoute(null)).toBe(paths.public.home);
    expect(getHomeRoute(undefined)).toBe(paths.public.home);
  });

  it('prefers the admin dashboard when the user has both known roles', () => {
    expect(getHomeRoute(user({ roles: ['USER', 'ADMIN'] }))).toBe(paths.admin.dashboard);
  });

  it('routes a regular user to their dashboard and unknown roles to forbidden', () => {
    expect(getHomeRoute(user())).toBe(paths.user.dashboard);
    expect(getHomeRoute(user({ roles: [] }))).toBe(paths.forbidden);
  });

  it('checks role and permission membership safely', () => {
    const current = user();
    expect(hasRole(current, ['USER'])).toBe(true);
    expect(hasRole(current, ['ADMIN'])).toBe(false);
    expect(hasRole(null, ['ADMIN'])).toBe(false);
    expect(hasPermission(current, 'events:read')).toBe(true);
    expect(hasPermission(current, 'events:delete')).toBe(false);
    expect(hasPermission(undefined, 'events:read')).toBe(false);
  });
});
