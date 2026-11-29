import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ devices: vi.fn(), events: vi.fn(), unread: vi.fn(), retry: vi.fn(), toast: vi.fn() }));
vi.mock('../../device-management/api/devices.api', () => ({ listDevicesApi: mocks.devices }));
vi.mock('../../user-events/api/events.api', () => ({ listEventsApi: mocks.events }));
vi.mock('../../notifications/api/notifications.api', () => ({ getUnreadCountApi: mocks.unread, retryPendingNotificationsApi: mocks.retry }));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));

import { AdminDashboard } from './AdminDashboard';

const devicePage = (totalItems: number) => ({ data: [], pagination: { page: 1, pageSize: 1, totalItems, totalPages: totalItems } });

describe('AdminDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.devices.mockImplementation(({ status }: { status?: string }) => Promise.resolve(devicePage(status ? 4 : 9)));
    mocks.events.mockImplementation(({ from }: { from?: string }) => Promise.resolve({
      data: from ? [] : [{ id: 'e-1', eventTypeName: 'Parpadeo', deviceId: 'device-12345678', severityName: 'Alta', severityPriority: 3, occurredAt: '2026-11-28T10:00:00Z' }],
      pagination: { page: 1, pageSize: 5, totalItems: from ? 8 : 1, totalPages: 1 },
    }));
    mocks.unread.mockResolvedValue(6);
    mocks.retry.mockResolvedValue({ sent: 2, failed: 1 });
  });

  it('loads API metrics, displays recent events and retries pending notifications', async () => {
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    expect(await screen.findByText(/device-1…/)).toBeTruthy();
    expect(screen.getByText('Parpadeo')).toBeTruthy();
    expect(screen.getByText('9')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    expect(screen.getAllByRole('link')).toHaveLength(4);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar avisos' }));
    await waitFor(() => expect(mocks.retry).toHaveBeenCalledOnce());
    await waitFor(() => expect(mocks.devices).toHaveBeenCalledTimes(4));
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reintento completado', msg: 'La API procesó 3 notificaciones pendientes.' }));
  });

  it('keeps failed metrics unavailable, reports partial failure, and refreshes data manually', async () => {
    mocks.devices.mockRejectedValueOnce(new Error('device service down'));
    mocks.events.mockRejectedValueOnce(new Error('event service down')).mockResolvedValueOnce({ data: [], pagination: { page: 1, pageSize: 5, totalItems: 0, totalPages: 0 } });
    mocks.unread.mockRejectedValueOnce(new Error('notifications down'));
    mocks.retry.mockRejectedValueOnce(new Error('retry failed'));
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);

    expect(await screen.findByText('No hay eventos recientes para mostrar.')).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dashboard parcialmente disponible' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar avisos' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudieron reintentar las notificaciones' })));
    fireEvent.click(screen.getByRole('button', { name: '↻ Actualizar' }));
    await waitFor(() => expect(mocks.devices).toHaveBeenCalledTimes(4));
  });
});
