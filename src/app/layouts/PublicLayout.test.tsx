import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PublicLayout } from './PublicLayout';
import { useAuth } from '../../features/auth/model/AuthContext';

vi.mock('../../features/auth/model/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../shared/i18n/LanguageContext', () => ({ useLang: () => ({ t: (key: string) => key }) }));
vi.mock('../../shared/ui/Header', () => ({
  Header: ({ onOpen, onLogout }: { onOpen: (modal: string) => void; onLogout: () => void }) => (
    <header>
      <button onClick={() => onOpen('login')}>Abrir login</button>
      <button onClick={() => onOpen('register')}>Abrir registro</button>
      <button onClick={onLogout}>Salir</button>
    </header>
  ),
}));
vi.mock('../../shared/ui/Footer', () => ({ Footer: () => <footer>Footer público</footer> }));
vi.mock('../../shared/ui/SomnguardLogo', () => ({ SomnguardLogoStatic: () => <span>Logo</span> }));
vi.mock('../../features/landing/ui/Hero', () => ({ Hero: () => <main>Landing hero</main> }));
vi.mock('../../features/auth/ui/AuthModals', () => ({
  AuthModals: ({ open, onLogin, onRegister, onForgot, onClose, onSwitch }: {
    open: string | null;
    onLogin: (email: string, password: string) => void;
    onRegister: (payload: { email: string }) => void;
    onForgot: (email: string) => void;
    onClose: () => void;
    onSwitch: (modal: string) => void;
  }) => (
    <section data-testid="modal-state">{open ?? 'closed'}
      <button onClick={() => onLogin('johan+test@example.com', 'password')}>Enviar login</button>
      <button onClick={() => onRegister({ email: 'johan+test@example.com' })}>Enviar registro</button>
      <button onClick={() => onForgot('johan+test@example.com')}>Enviar recuperación</button>
      <button onClick={() => onSwitch('forgot')}>Cambiar a recuperación</button>
      <button onClick={onClose}>Cerrar modal</button>
    </section>
  ),
}));

function LocationText() {
  const location = useLocation();
  return <output data-testid="current-location">{location.pathname}{location.search}</output>;
}

function renderPublic(options: { pathname?: string; authenticated?: boolean; initializing?: boolean } = {}) {
  const logout = vi.fn(async () => {});
  const login = vi.fn(async () => ({ id: 'u-1', email: 'johan@example.com', name: 'Johan', roles: ['USER'], permissions: [] }));
  const register = vi.fn(async () => {});
  const forgot = vi.fn(async () => 'Código enviado');
  vi.mocked(useAuth).mockReturnValue({
    user: options.authenticated ? { id: 'u-1', email: 'johan@example.com', name: 'Johan', roles: ['USER'], permissions: [] } : null,
    isAuthenticated: options.authenticated ?? false,
    isInitializing: options.initializing ?? false,
    login, register, forgot, logout,
  } as never);
  const view = render(
    <MemoryRouter initialEntries={[options.pathname ?? '/']}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<><p>Inicio route</p><LocationText /></>} />
          <Route path="/verify-email" element={<><p>Verificación de correo</p><LocationText /></>} />
          <Route path="/verify-reset-code" element={<><p>Verificar código</p><LocationText /></>} />
          <Route path="/terminos" element={<p>Términos outlet</p>} />
        </Route>
        <Route path="/user/dashboard" element={<p>Panel de usuario</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { ...view, logout, login, register, forgot };
}

describe('PublicLayout', () => {
  it('shows the hero on the public landing and opens the requested auth modal', () => {
    renderPublic();
    expect(screen.getByText('Landing hero')).toBeTruthy();
    expect(screen.getByText('Footer público')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir login' }));
    expect(screen.getByTestId('modal-state').textContent).toContain('login');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir registro' }));
    expect(screen.getByTestId('modal-state').textContent).toContain('register');
  });

  it('sends an authenticated visitor from the landing to their role dashboard', () => {
    renderPublic({ authenticated: true });
    expect(screen.getByText('Panel de usuario')).toBeTruthy();
    expect(screen.queryByText('Landing hero')).toBeNull();
  });

  it('runs the login handler and navigates to the returned role home', async () => {
    const { login } = renderPublic();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar login' }));
    expect(login).toHaveBeenCalledWith('johan+test@example.com', 'password');
    expect(await screen.findByText('Panel de usuario')).toBeTruthy();
  });

  it('runs logout and returns to the public page', async () => {
    const { logout: logoutAgain } = renderPublic();
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
    await waitFor(() => expect(logoutAgain).toHaveBeenCalledOnce());
    expect(screen.getByText('Landing hero')).toBeTruthy();
  });

  it('encodes the email on registration and recovery routes', async () => {
    const { register, unmount } = renderPublic();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar registro' }));
    expect(register).toHaveBeenCalledWith({ email: 'johan+test@example.com' });
    expect(await screen.findByText('Verificación de correo')).toBeTruthy();
    expect(screen.getByTestId('current-location').textContent).toBe('/verify-email?email=johan%2Btest%40example.com');

    unmount();
    const { forgot } = renderPublic();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar recuperación' }));
    expect(forgot).toHaveBeenCalledWith('johan+test@example.com');
    expect(await screen.findByText('Verificar código')).toBeTruthy();
    expect(screen.getByTestId('current-location').textContent).toBe('/verify-reset-code?email=johan%2Btest%40example.com');
  });

  it('renders the auth flow outlet and opens login after a verification redirect state', async () => {
    const { unmount } = renderPublic({ pathname: '/verify-email' });
    expect(screen.getByText('Verificación de correo')).toBeTruthy();
    unmount();
    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: { openLogin: true } }]}>
        <Routes><Route element={<PublicLayout />}><Route path="/" element={<p>Inicio route</p>} /></Route></Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('modal-state').textContent).toContain('login'));
  });

  it('uses the compact back header on legal routes for authenticated users', () => {
    renderPublic({ pathname: '/terminos', authenticated: true });
    expect(screen.getByText('Términos outlet')).toBeTruthy();
    expect(screen.getByRole('button', { name: /nav.back/ })).toBeTruthy();
    expect(screen.queryByText('Landing hero')).toBeNull();
  });

  it('keeps the landing visible while authentication is still initializing', () => {
    renderPublic({ authenticated: true, initializing: true });
    expect(screen.getByText('Landing hero')).toBeTruthy();
  });
});
