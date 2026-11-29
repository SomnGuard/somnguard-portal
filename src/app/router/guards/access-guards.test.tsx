import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { User } from '../../../entities/user/model/types';
import { useAuth } from '../../../features/auth/model/AuthContext';
import { RequireAuth } from './RequireAuth';
import { RequirePermission } from './RequirePermission';

vi.mock('../../../features/auth/model/AuthContext', () => ({ useAuth: vi.fn() }));

const createState = (user: User | null, isInitializing = false): ReturnType<typeof useAuth> => ({
  user,
  isAuthenticated: Boolean(user),
  isInitializing,
  login: vi.fn(async () => user!),
  register: vi.fn(async () => {}),
  verifyEmail: vi.fn(async () => ''),
  forgot: vi.fn(async () => ''),
  verifyResetCode: vi.fn(async () => ''),
  resetPassword: vi.fn(async () => ''),
  refresh: vi.fn(async () => {}),
  logout: vi.fn(async () => {}),
});

const user: User = {
  id: 'user-1', name: 'Johan', email: 'johan@example.com', roles: ['USER'], permissions: ['events:read'],
};

function renderGate(gate: 'auth' | 'permission', state: ReturnType<typeof createState>) {
  vi.mocked(useAuth).mockReturnValue(state);
  const element = gate === 'auth' ? <RequireAuth /> : <RequirePermission permission="events:read" />;
  return render(
    <MemoryRouter initialEntries={['/private']}>
      <Routes>
        <Route path="/" element={<p>Inicio público</p>} />
        <Route path="/403" element={<p>Sin permiso</p>} />
        <Route element={element}>
          <Route path="/private" element={<p>Contenido privado</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('protected route gates', () => {
  beforeEach(() => vi.mocked(useAuth).mockReset());
  afterEach(() => cleanup());

  it('keeps RequireAuth loading until authentication has initialized', () => {
    renderGate('auth', createState(null, true));
    expect(screen.getByText('Cargando sesión...')).toBeTruthy();
    expect(screen.queryByText('Contenido privado')).toBeNull();
  });

  it('redirects an anonymous RequireAuth visitor to the public page', () => {
    renderGate('auth', createState(null));
    expect(screen.getByText('Inicio público')).toBeTruthy();
  });

  it('renders private content for an authenticated RequireAuth user', () => {
    renderGate('auth', createState(user));
    expect(screen.getByText('Contenido privado')).toBeTruthy();
  });

  it('redirects RequirePermission while permissions are loading', () => {
    renderGate('permission', createState(user, true));
    expect(screen.getByText('Cargando sesión...')).toBeTruthy();
  });

  it('sends users without an identity to the public page', () => {
    renderGate('permission', createState(null));
    expect(screen.getByText('Inicio público')).toBeTruthy();
  });

  it('sends users without a required permission to the forbidden page', () => {
    renderGate('permission', createState({ ...user, permissions: [] }));
    expect(screen.getByText('Sin permiso')).toBeTruthy();
  });

  it('renders the route when the required permission exists', () => {
    renderGate('permission', createState(user));
    expect(screen.getByText('Contenido privado')).toBeTruthy();
  });
});
