import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  list: vi.fn(), create: vi.fn(), update: vi.fn(), assign: vi.fn(), unassign: vi.fn(), claim: vi.fn(),
  token: vi.fn(), detail: vi.fn(), rotate: vi.fn(), toast: vi.fn(),
}));

vi.mock('../api/devices.api', () => ({
  listDevicesApi: mocks.list,
  createDeviceApi: mocks.create,
  updateDeviceApi: mocks.update,
  assignDeviceApi: mocks.assign,
  unassignDeviceApi: mocks.unassign,
  claimDeviceApi: mocks.claim,
  createProvisioningTokenApi: mocks.token,
  getDeviceApi: mocks.detail,
  rotateDeviceKeyApi: mocks.rotate,
}));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));

import { DeviceListPage } from './DeviceListPage';

const unassigned = {
  id: 'device-12345678-aaaa', serialNumber: 'SG-001', firmwareVersion: '1.2.0', status: 'DEVICE_ACTIVE',
  statusCategory: 'ACTIVE', claimCode: 'claim-one', lastHeartbeatAt: 'not-a-date', assignedUserId: null,
};
const assigned = {
  id: 'device-87654321-bbbb', serialNumber: 'SG-002', firmwareVersion: '1.1.0', status: 'DEVICE_OFFLINE',
  assignedUserId: 'user-12345678-aaaa', lastSeenIp: '127.0.0.1', appliedConfigVersion: 2, pendingConfigUpdate: true,
};
const page = (data = [unassigned, assigned], current = 1, totalPages = 2) => ({
  data,
  pagination: { page: current, pageSize: 20, totalItems: data.length ? 35 : 0, totalPages },
});

describe('DeviceListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.list.mockResolvedValue(page());
    mocks.create.mockResolvedValue({ ...unassigned, apiKey: 'api-key-once', claimCode: 'claim-created' });
    mocks.update.mockResolvedValue(unassigned);
    mocks.assign.mockResolvedValue(assigned);
    mocks.unassign.mockResolvedValue(unassigned);
    mocks.claim.mockResolvedValue(unassigned);
    mocks.token.mockResolvedValue({ tokenId: 'token-id', token: 'provision-token', expiresAt: '2026-11-29T00:00:00Z', maxUses: 3 });
    mocks.detail.mockResolvedValue({ ...assigned, serialNumber: 'SG-002', claimCode: 'claim-detail' });
    mocks.rotate.mockResolvedValue({ deviceId: assigned.id, apiKey: 'rotated-key', rotatedAt: '2026-11-28T00:00:00Z' });
  });

  it('loads devices, filters by status, paginates and shows empty results', async () => {
    render(<DeviceListPage />);
    expect(await screen.findByText('SG-001')).toBeTruthy();
    expect(screen.getByText('Sin asignar')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText('35 dispositivos · página 1 de 2')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'DEVICE_OFFLINE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(mocks.list).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, status: 'DEVICE_OFFLINE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(mocks.list).toHaveBeenLastCalledWith({ page: 2, pageSize: 20, status: 'DEVICE_OFFLINE' }));

    mocks.list.mockImplementation(async ({ page: requestedPage }: { page: number }) => requestedPage === 1 ? page([], 1, 0) : page([assigned], 2, 2));
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    expect(await screen.findByText('No hay dispositivos para mostrar.')).toBeTruthy();
  });

  it('creates a device and displays one-time credentials', async () => {
    render(<DeviceListPage />);
    await screen.findByText('SG-001');
    fireEvent.click(screen.getByRole('button', { name: '＋ Registrar dispositivo' }));
    fireEvent.change(screen.getByLabelText('Número de serie'), { target: { value: ' SG-NEW ' } });
    fireEvent.change(screen.getByLabelText('Versión de firmware'), { target: { value: ' 2.0 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear dispositivo' }));
    expect(await screen.findByText(/API Key: api-key-once/)).toBeTruthy();
    expect(mocks.create).toHaveBeenCalledWith({ serialNumber: 'SG-NEW', firmwareVersion: '2.0' });
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dispositivo creado' }));
    fireEvent.click(screen.getByLabelText('Cerrar'));
  });

  it('reports API load and create failures', async () => {
    mocks.list.mockRejectedValueOnce(new Error('list down'));
    render(<DeviceListPage />);
    expect(await screen.findByText('No hay dispositivos para mostrar.')).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudieron cargar los dispositivos' }));
    mocks.create.mockRejectedValueOnce(new Error('create down'));
    fireEvent.click(screen.getByRole('button', { name: '＋ Registrar dispositivo' }));
    fireEvent.change(screen.getByLabelText('Número de serie'), { target: { value: 'SG-ERR' } });
    fireEvent.change(screen.getByLabelText('Versión de firmware'), { target: { value: '2.0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear dispositivo' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo crear el dispositivo' })));
  });

  it('edits, assigns, unassigns, loads details and rotates a key', async () => {
    render(<DeviceListPage />);
    await screen.findByText('SG-001');
    const firstRow = screen.getByText('SG-001').closest('tr');
    expect(firstRow).toBeTruthy();
    fireEvent.click(within(firstRow!).getByRole('button', { name: 'Editar' }));
    const editDialog = screen.getByRole('dialog');
    fireEvent.change(screen.getByLabelText('Versión de firmware'), { target: { value: '1.3.0' } });
    fireEvent.change(within(editDialog).getByLabelText('Estado'), { target: { value: 'DEVICE_OFFLINE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(unassigned.id, { firmwareVersion: '1.3.0', status: 'DEVICE_OFFLINE' }));

    const refreshedFirst = screen.getByText('SG-001').closest('tr')!;
    fireEvent.click(within(refreshedFirst).getByRole('button', { name: 'Asignar' }));
    fireEvent.change(screen.getByLabelText('ID de usuario (UUID)'), { target: { value: ' user-uuid ' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Asignar' }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith(unassigned.id, 'user-uuid'));
    const secondRow = screen.getByText('SG-002').closest('tr')!;
    fireEvent.click(within(secondRow).getByRole('button', { name: 'Desasignar' }));
    await waitFor(() => expect(mocks.unassign).toHaveBeenCalledWith(assigned.id));

    fireEvent.click(within(secondRow).getByRole('button', { name: 'Detalle' }));
    expect(await screen.findByText('IP reciente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rotar API Key' }));
    expect(await screen.findByText('Nueva API Key')).toBeTruthy();
    expect(screen.getByText('rotated-key')).toBeTruthy();
  });

  it('claims a device and generates an optional-serial provisioning token', async () => {
    render(<DeviceListPage />);
    await screen.findByText('SG-001');
    fireEvent.click(screen.getByRole('button', { name: 'Vincular por código' }));
    fireEvent.change(screen.getByLabelText('Código de vinculación'), { target: { value: ' claim-code ' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Vincular' }));
    await waitFor(() => expect(mocks.claim).toHaveBeenCalledWith('claim-code'));

    fireEvent.click(screen.getByRole('button', { name: 'Token de aprovisionamiento' }));
    fireEvent.change(screen.getByLabelText('Número de serie (opcional)'), { target: { value: 'SG-OPT' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generar token' }));
    expect(await screen.findByText('provision-token')).toBeTruthy();
    expect(mocks.token).toHaveBeenCalledWith('SG-OPT');
  });
});
