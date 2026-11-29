import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ShellLayout, dashboardGroup, eventsGroup } from './ShellLayout';
import { useAuth } from '../../features/auth/model/AuthContext';
import { getUnreadCountApi, listNotificationsApi, markNotificationReadApi } from '../../features/notifications/api/notifications.api';
import { getBrowserNotifyPermission, showBrowserNotification } from '../../features/notifications/api/browserNotify';

vi.mock('../../features/auth/model/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../features/notifications/api/notifications.api', () => ({
  getUnreadCountApi: vi.fn(), listNotificationsApi: vi.fn(), markNotificationReadApi: vi.fn(),
}));
vi.mock('../../features/notifications/api/browserNotify', () => ({
  getBrowserNotifyPermission: vi.fn(), showBrowserNotification: vi.fn(),
}));
vi.mock('../../features/notifications/ui/NotificationPermissionBanner', () => ({
  NotificationPermissionBanner: () => <div data-testid="permission-banner" />,
}));

const notificationRows = [
  { id: 'n-1', title: 'Somnolencia', message: 'Cierre prolongado', createdAt: '2026-11-28T10:00:00Z', channel: 'in_app' },
  { id: 'n-2', title: 'Sistema', message: 'Dispositivo conectado', readAt: '2026-11-27T10:00:00Z' },
];

function renderShell(options: { permissions?: string[]; pathname?: string; listFails?: boolean } = {}) {
  const logout = vi.fn(async () => {});
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', name: 'Johan Rodriguez', email: 'johan@example.com', roles: ['USER'], permissions: options.permissions ?? ['NOTIFICATION_READ'] },
    logout,
  } as never);
  vi.mocked(listNotificationsApi).mockImplementation(async () => {
    if (options.listFails) throw new Error('notifications unavailable');
    return { data: notificationRows, total: notificationRows.length } as never;
  });
  vi.mocked(getUnreadCountApi).mockResolvedValue(1 as never);
  vi.mocked(markNotificationReadApi).mockResolvedValue(undefined as never);
  vi.mocked(getBrowserNotifyPermission).mockReturnValue('granted');

  const menu = [
    dashboardGroup('/user/dashboard'),
    eventsGroup([{ to: '/user/my-alerts', label: 'Mis alertas' }]),
  ];
  const view = render(
    <MemoryRouter initialEntries={[options.pathname ?? '/user/dashboard']}>
      <Routes>
        <Route path="/" element={<p>Inicio público</p>} />
        <Route path="/user" element={<ShellLayout menu={menu} />}>
          <Route path="dashboard" element={<p>Panel de usuario</p>} />
          <Route path="my-alerts" element={<p>Lista completa de alertas</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return { ...view, logout };
}

describe('ShellLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.className = '';
  });
  afterEach(() => {
    document.body.className = '';
  });

  it('renders the active user shell, identity, route content and notification banner', async () => {
    renderShell();
    expect(screen.getByRole('button', { name: 'Ir al inicio' })).toBeTruthy();
    expect(screen.getByText('Johan Rodriguez')).toBeTruthy();
    expect(screen.getByText('Usuario')).toBeTruthy();
    expect(screen.getByText('Panel de usuario')).toBeTruthy();
    expect(screen.getByTestId('permission-banner')).toBeTruthy();
    await waitFor(() => expect(listNotificationsApi).toHaveBeenCalledWith(1, 5));
  });

  it('opens the notification panel, marks an unread item and navigates to all alerts', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(await screen.findByRole('dialog', { name: 'Notificaciones' })).toBeTruthy();
    expect(screen.getByText('Somnolencia')).toBeTruthy();
    expect(screen.getByText('1 sin leer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Somnolencia/ }));
    await waitFor(() => expect(markNotificationReadApi).toHaveBeenCalledWith('n-1'));
    fireEvent.click(screen.getByRole('button', { name: /Ver todas las notificaciones/ }));
    expect(await screen.findByText('Lista completa de alertas')).toBeTruthy();
  });

  it('opens and closes the account menu and logs out to the public page', async () => {
    const { logout } = renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Johan Rodriguez/ }));
    fireEvent.click(screen.getByRole('button', { name: /Cerrar sesión/ }));
    await waitFor(() => expect(logout).toHaveBeenCalledOnce());
    expect(await screen.findByText('Inicio público')).toBeTruthy();
  });

  it('toggles mobile navigation, collapses the sidebar and closes menus with Escape', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir navegación' }));
    expect(document.body.classList.contains('sg-mobile-open')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar navegación' }));
    expect(document.body.classList.contains('sg-mobile-open')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Colapsar navegación' }));
    expect(document.body.classList.contains('sg-collapsed')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Módulo Eventos' }));
    expect(screen.getByRole('link', { name: 'Mis alertas' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.body.classList.contains('sg-mobile-open')).toBe(false);
  });

  it('shows an empty notification state when the service is unavailable', async () => {
    renderShell({ listFails: true });
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(await screen.findByText('No tienes notificaciones')).toBeTruthy();
    expect(screen.getByText('Al día')).toBeTruthy();
  });

  it('navigates from a native notification event to the alert route', async () => {
    renderShell();
    window.dispatchEvent(new Event('sg:notifications-open'));
    expect(await screen.findByText('Lista completa de alertas')).toBeTruthy();
  });

  it('raises native notifications only for new unread items during a background refresh', async () => {
    renderShell();
    await waitFor(() => expect(listNotificationsApi).toHaveBeenCalled());
    vi.mocked(listNotificationsApi).mockResolvedValueOnce({
      data: [{ id: 'n-3', title: 'Nueva alerta', message: 'Nuevo evento' }], total: 1,
    } as never);
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(showBrowserNotification).toHaveBeenCalledWith({
      id: 'n-3', title: 'Nueva alerta', message: 'Nuevo evento',
    }));
  });

  it('does not load notifications or show notification controls without permission', () => {
    renderShell({ permissions: [] });
    expect(screen.queryByTestId('permission-banner')).toBeNull();
    expect(getUnreadCountApi).not.toHaveBeenCalled();
  });
});
