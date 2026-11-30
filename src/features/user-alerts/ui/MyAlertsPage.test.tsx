import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn(), translate: vi.fn((key: string) => key) }));
vi.mock('../../notifications/api/notifications.api', () => ({ listNotificationsApi: mocks.list, markNotificationReadApi: mocks.markRead }));
vi.mock('../../../shared/i18n/LanguageContext', () => ({ useLang: () => ({ t: mocks.translate }) }));

import { MyAlertsPage } from './MyAlertsPage';

const notification = (overrides: Record<string, unknown> = {}) => ({
  id: 'notification-1', title: 'Evento detectado', message: 'Se registró un evento de prueba.', channel: 'in_app',
  status: 'NOTIFICATION_PENDING', createdAt: '2026-11-28T10:00:00Z', readAt: null, ...overrides,
});
const result = (data: ReturnType<typeof notification>[], totalItems = data.length) => ({ data, pagination: { page: 1, pageSize: 50, totalItems, totalPages: 1 } });

describe('MyAlertsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.list.mockResolvedValue(result([
      notification(),
      notification({ id: 'notification-2', title: '', channel: 'email', status: 'NOTIFICATION_READ', readAt: '2026-11-27T10:00:00Z' }),
      notification({ id: 'notification-3', title: 'Canal especial', channel: 'internal', status: 'CUSTOM_STATUS', createdAt: 'bad-date', readAt: '2026-11-26T10:00:00Z' }),
    ], 7));
    mocks.markRead.mockImplementation(async (id: string) => notification({ id, status: 'NOTIFICATION_READ', readAt: '2026-11-28T11:00:00Z' }));
  });

  it('shows notification totals, channel/status labels, unknown values and marks items as read', async () => {
    render(<MyAlertsPage />);
    expect(await screen.findByText('Evento detectado')).toBeTruthy();
    expect(screen.getByText('al.title')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('al.needsReview')).toBeTruthy();
    expect(screen.getByText('En la aplicación')).toBeTruthy();
    expect(screen.getByText('Correo electrónico')).toBeTruthy();
    expect(screen.getByText('Pendiente')).toBeTruthy();
    expect(screen.getByText('CUSTOM_STATUS')).toBeTruthy();
    expect(screen.getByText('bad-date')).toBeTruthy();
    expect(screen.getByText('al.noTitle')).toBeTruthy();

    const firstCard = screen.getByText('Evento detectado').closest('article')!;
    fireEvent.click(within(firstCard).getByRole('button', { name: 'al.markRead' }));
    await waitFor(() => expect(mocks.markRead).toHaveBeenCalledWith('notification-1'));
    expect(await screen.findByText('al.upToDate')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'al.markRead' })).toBeNull();
  });

  it('shows empty and failed-load states', async () => {
    mocks.list.mockResolvedValueOnce(result([], 0));
    const { rerender } = render(<MyAlertsPage />);
    expect(await screen.findByText('al.empty')).toBeTruthy();
    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
    mocks.list.mockRejectedValueOnce(new Error('notifications unavailable'));
    rerender(<MyAlertsPage key="reload" />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('No se pudieron cargar las notificaciones.')).toBeTruthy();
  });

  it('reports a failed read update without removing the unread item', async () => {
    mocks.markRead.mockRejectedValueOnce(new Error('update failed'));
    render(<MyAlertsPage />);
    const firstCard = (await screen.findByText('Evento detectado')).closest('article')!;
    fireEvent.click(within(firstCard).getByRole('button', { name: 'al.markRead' }));
    expect(await screen.findByText('No se pudo marcar como leída. Reintenta.')).toBeTruthy();
    expect(screen.getByText('al.needsReview')).toBeTruthy();
  });
});
