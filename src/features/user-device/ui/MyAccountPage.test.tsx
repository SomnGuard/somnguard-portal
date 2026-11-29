import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listDevices: vi.fn(), claimDevice: vi.fn(), unassignDevice: vi.fn(), getMe: vi.fn(), updateMe: vi.fn(), toast: vi.fn(),
  translate: vi.fn((key: string) => key),
}));
vi.mock('../../device-management/api/devices.api', () => ({ listDevicesApi: mocks.listDevices, claimDeviceApi: mocks.claimDevice, unassignDeviceApi: mocks.unassignDevice }));
vi.mock('../api/account.api', () => ({ getMeApi: mocks.getMe, updateMeApi: mocks.updateMe }));
vi.mock('../../auth/model/AuthContext', () => ({ useAuth: () => ({ user: { email: 'driver@example.test', firstName: 'Base', lastName: 'User', phone: '555' } }) }));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));
vi.mock('../../../shared/i18n/LanguageContext', () => ({ useLang: () => ({ t: mocks.translate }) }));

import { MyAccountPage } from './MyAccountPage';

const device = { id: 'device-1', serialNumber: 'SG-001', status: 'DEVICE_ACTIVE', firmwareVersion: '2.0.0', lastHeartbeatAt: 'bad-date' };

describe('MyAccountPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listDevices.mockResolvedValue({ data: [device], pagination: { page: 1, pageSize: 5, totalItems: 1, totalPages: 1 } });
    mocks.getMe.mockResolvedValue({ firstName: 'Ana', lastName: 'Pérez', phone: '3000' });
    mocks.updateMe.mockResolvedValue({ firstName: 'Ana María', lastName: 'Pérez', phone: null });
    mocks.claimDevice.mockResolvedValue({ ...device, serialNumber: 'SG-CLAIMED' });
    mocks.unassignDevice.mockResolvedValue(undefined);
  });

  it('updates profile data, shows an assigned device and unlinks it', async () => {
    render(<MyAccountPage />);
    expect(await screen.findByText('SG-001')).toBeTruthy();
    const profile = screen.getByRole('heading', { name: 'acc.profile' }).closest('section')!;
    fireEvent.change(within(profile).getByLabelText('acc.firstName'), { target: { value: ' Ana María ' } });
    fireEvent.change(within(profile).getByLabelText('acc.lastName'), { target: { value: ' Pérez ' } });
    fireEvent.change(within(profile).getByLabelText('acc.phone'), { target: { value: ' ' } });
    fireEvent.click(within(profile).getByRole('button', { name: 'acc.save' }));
    await waitFor(() => expect(mocks.updateMe).toHaveBeenCalledWith({ firstName: 'Ana María', lastName: 'Pérez', phone: null }));
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Perfil actualizado' }));

    const deviceCard = screen.getByRole('heading', { name: 'acc.device' }).closest('section')!;
    expect(within(deviceCard).getByText('bad-date')).toBeTruthy();
    fireEvent.click(within(deviceCard).getByRole('button', { name: 'acc.unlink' }));
    await waitFor(() => expect(mocks.unassignDevice).toHaveBeenCalledWith('device-1'));
    expect(await screen.findByRole('heading', { name: 'acc.claimTitle' })).toBeTruthy();
  });

  it('loads profile fallback, uppercases and claims a device when none is assigned', async () => {
    mocks.listDevices.mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 5, totalItems: 0, totalPages: 0 } });
    mocks.getMe.mockRejectedValueOnce(new Error('profile unavailable'));
    render(<MyAccountPage />);
    expect(await screen.findByText('acc.noDevice')).toBeTruthy();
    const claimForm = screen.getByRole('heading', { name: 'acc.claimTitle' }).closest('section')!;
    const code = within(claimForm).getByLabelText('acc.claimCode');
    fireEvent.change(code, { target: { value: 'clm-abc-12' } });
    expect((code as HTMLInputElement).value).toBe('CLM-ABC-12');
    fireEvent.click(within(claimForm).getByRole('button', { name: 'acc.claimBtn' }));
    await waitFor(() => expect(mocks.claimDevice).toHaveBeenCalledWith('CLM-ABC-12'));
    expect(await screen.findByText('SG-CLAIMED')).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dispositivo vinculado' }));
  });

  it('reports load, profile validation/save, claim and unlink failures', async () => {
    mocks.listDevices.mockRejectedValueOnce(new Error('devices unavailable'));
    render(<MyAccountPage />);
    expect(await screen.findByText('acc.claimTitle')).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo cargar tu cuenta' }));
    const profile = screen.getByRole('heading', { name: 'acc.profile' }).closest('section')!;
    fireEvent.change(within(profile).getByLabelText('acc.firstName'), { target: { value: '   ' } });
    fireEvent.submit(within(profile).getByRole('button', { name: 'acc.save' }).closest('form')!);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Revisa los datos' }));

    mocks.updateMe.mockRejectedValueOnce(new Error('profile write failed'));
    fireEvent.change(within(profile).getByLabelText('acc.firstName'), { target: { value: 'Ana' } });
    fireEvent.change(within(profile).getByLabelText('acc.lastName'), { target: { value: 'User' } });
    fireEvent.click(within(profile).getByRole('button', { name: 'acc.save' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo guardar' })));

    const claimForm = screen.getByRole('heading', { name: 'acc.claimTitle' }).closest('section')!;
    mocks.claimDevice.mockRejectedValueOnce(new Error('claim failed'));
    fireEvent.change(within(claimForm).getByLabelText('acc.claimCode'), { target: { value: 'CLM-FAIL' } });
    fireEvent.click(within(claimForm).getByRole('button', { name: 'acc.claimBtn' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo vincular' })));
  });
});
