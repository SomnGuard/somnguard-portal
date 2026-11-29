import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listRoles: vi.fn(), createRole: vi.fn(), updateRole: vi.fn(), deleteRole: vi.fn(),
  listFeatures: vi.fn(), createFeature: vi.fn(), updateFeature: vi.fn(), deleteFeature: vi.fn(),
  listModules: vi.fn(), listModuleFeatures: vi.fn(), assignFeature: vi.fn(), removeFeature: vi.fn(),
  assignUserRole: vi.fn(), removeUserRole: vi.fn(), toast: vi.fn(),
}));

vi.mock('../api/admin-rbac.api', () => ({
  listRolesAdminApi: mocks.listRoles, createRoleAdminApi: mocks.createRole, updateRoleAdminApi: mocks.updateRole, deleteRoleAdminApi: mocks.deleteRole,
  listFeaturesAdminApi: mocks.listFeatures, createFeatureAdminApi: mocks.createFeature, updateFeatureAdminApi: mocks.updateFeature, deleteFeatureAdminApi: mocks.deleteFeature,
  listModulesAdminApi: mocks.listModules, listModuleFeaturesAdminApi: mocks.listModuleFeatures,
  assignRoleFeatureAdminApi: mocks.assignFeature, removeRoleFeatureAdminApi: mocks.removeFeature,
  assignUserRoleAdminApi: mocks.assignUserRole, removeUserRoleAdminApi: mocks.removeUserRole,
}));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));

import { RolesPage } from './RolesPage';

const roles = [
  { id: 'role-admin', code: 'ADMIN', name: 'Administrador', description: 'Acceso completo', isActive: true },
  { id: 'role-user', code: 'USER', name: 'Usuario', description: '', isActive: false },
];
const modules = [{ id: 'module-device', code: 'DEVICE', name: 'Dispositivos' }];
const features = [
  { id: 'feature-read', moduleId: 'module-device', code: 'device.read', name: 'Leer dispositivo', description: 'Consultar' },
  { id: 'feature-write', moduleId: 'module-device', code: 'device.write', name: 'Editar dispositivo', description: '' },
];

describe('RolesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listRoles.mockResolvedValue(roles);
    mocks.listFeatures.mockResolvedValue(features);
    mocks.listModules.mockResolvedValue(modules);
    mocks.listModuleFeatures.mockResolvedValue(features);
    mocks.createRole.mockResolvedValue({});
    mocks.updateRole.mockResolvedValue({});
    mocks.deleteRole.mockResolvedValue(undefined);
    mocks.createFeature.mockResolvedValue({});
    mocks.updateFeature.mockResolvedValue({});
    mocks.deleteFeature.mockResolvedValue(undefined);
    mocks.assignFeature.mockResolvedValue({ id: 'relation-1' });
    mocks.removeFeature.mockResolvedValue(undefined);
    mocks.assignUserRole.mockResolvedValue({});
    mocks.removeUserRole.mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('creates, edits and deletes roles and features', async () => {
    render(<RolesPage />);
    expect((await screen.findAllByText('Administrador')).length).toBeGreaterThan(0);
    expect(screen.getByText('ADMIN · Activo')).toBeTruthy();
    expect(screen.getByText('USER · Inactivo')).toBeTruthy();

    const roleSection = screen.getByRole('heading', { name: 'Roles' }).closest('section')!;
    fireEvent.change(within(roleSection).getByLabelText('Código'), { target: { value: ' AUDITOR ' } });
    fireEvent.change(within(roleSection).getByLabelText('Nombre'), { target: { value: ' Auditor ' } });
    fireEvent.change(within(roleSection).getByLabelText('Descripción'), { target: { value: ' Read only ' } });
    fireEvent.click(within(roleSection).getByRole('button', { name: 'Crear rol' }));
    await waitFor(() => expect(mocks.createRole).toHaveBeenCalledWith({ code: 'AUDITOR', name: 'Auditor', description: 'Read only' }));

    const adminArticle = screen.getAllByText('Administrador')[0].closest('article')!;
    fireEvent.click(within(adminArticle).getByRole('button', { name: 'Editar' }));
    fireEvent.change(within(roleSection).getByLabelText('Nombre'), { target: { value: 'Administrador principal' } });
    fireEvent.click(within(roleSection).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(mocks.updateRole).toHaveBeenCalledWith('role-admin', expect.objectContaining({ name: 'Administrador principal' })));
    fireEvent.click(within(screen.getAllByText('Administrador')[0].closest('article')!).getByRole('button', { name: 'Editar' }));
    fireEvent.click(within(roleSection).getByRole('button', { name: 'Cancelar' }));

    fireEvent.click(within(screen.getAllByText('Usuario')[0].closest('article')!).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(mocks.deleteRole).toHaveBeenCalledWith('role-user'));

    const featureSection = screen.getByRole('heading', { name: 'Funcionalidades' }).closest('section')!;
    fireEvent.change(within(featureSection).getByLabelText('Código'), { target: { value: ' event.read ' } });
    fireEvent.change(within(featureSection).getByLabelText('Nombre'), { target: { value: ' Leer eventos ' } });
    fireEvent.change(within(featureSection).getByLabelText('Descripción'), { target: { value: ' Lectura ' } });
    fireEvent.click(within(featureSection).getByRole('button', { name: 'Crear funcionalidad' }));
    await waitFor(() => expect(mocks.createFeature).toHaveBeenCalledWith({ moduleId: 'module-device', code: 'event.read', name: 'Leer eventos', description: 'Lectura' }));

    const featureArticle = screen.getAllByText('Leer dispositivo')[0].closest('article')!;
    fireEvent.click(within(featureArticle).getByRole('button', { name: 'Editar' }));
    fireEvent.change(within(featureSection).getByLabelText('Nombre'), { target: { value: 'Consultar dispositivo' } });
    fireEvent.click(within(featureSection).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(mocks.updateFeature).toHaveBeenCalledWith('feature-read', expect.objectContaining({ name: 'Consultar dispositivo' })));
    fireEvent.click(within(screen.getAllByText('Editar dispositivo')[0].closest('article')!).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(mocks.deleteFeature).toHaveBeenCalledWith('feature-write'));
  });

  it('assigns feature permissions partially, retries failures and manages a user role', async () => {
    render(<RolesPage />);
    expect((await screen.findAllByText('Administrador')).length).toBeGreaterThan(0);
    const featureAssignment = screen.getByRole('heading', { name: 'Funcionalidad a rol' }).closest('section')!;
    await waitFor(() => expect(within(featureAssignment).getByText('Leer dispositivo')).toBeTruthy());
    mocks.assignFeature.mockResolvedValueOnce({ id: 'relation-1' }).mockRejectedValueOnce(new Error('feature write failed'));
    fireEvent.click(within(featureAssignment).getByRole('button', { name: 'Seleccionar todas' }));
    fireEvent.click(within(featureAssignment).getByRole('button', { name: 'Asignar 2 funcionalidades' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Asignación parcial' })));
    fireEvent.click(within(featureAssignment).getByRole('button', { name: 'Asignar 1 funcionalidad' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Permisos asignados' })));

    fireEvent.change(within(featureAssignment).getByLabelText('ID del vínculo para retirar'), { target: { value: ' relation-1 ' } });
    fireEvent.click(within(featureAssignment).getByRole('button', { name: 'Retirar vínculo' }));
    await waitFor(() => expect(mocks.removeFeature).toHaveBeenCalledWith('relation-1'));

    const userAssignment = screen.getByRole('heading', { name: 'Rol a usuario' }).closest('section')!;
    fireEvent.change(within(userAssignment).getByLabelText('UUID del usuario'), { target: { value: ' user-1 ' } });
    fireEvent.change(within(userAssignment).getByLabelText('Rol'), { target: { value: 'role-admin' } });
    fireEvent.click(within(userAssignment).getByRole('button', { name: 'Asignar rol' }));
    await waitFor(() => expect(mocks.assignUserRole).toHaveBeenCalledWith('user-1', 'role-admin'));
    fireEvent.click(within(userAssignment).getByRole('button', { name: 'Quitar rol' }));
    await waitFor(() => expect(mocks.removeUserRole).toHaveBeenCalledWith('user-1', 'role-admin'));
  });

  it('reports loading and mutation errors and respects canceled deletes', async () => {
    mocks.createRole.mockRejectedValueOnce(new Error('role create failed'));
    mocks.createFeature.mockRejectedValueOnce(new Error('feature create failed'));
    mocks.deleteRole.mockRejectedValueOnce(new Error('role delete failed'));
    mocks.deleteFeature.mockRejectedValueOnce(new Error('feature delete failed'));
    mocks.assignUserRole.mockRejectedValueOnce(new Error('assignment failed'));
    mocks.removeUserRole.mockRejectedValueOnce(new Error('removal failed'));
    render(<RolesPage />);
    expect((await screen.findAllByText('Administrador')).length).toBeGreaterThan(0);

    const roleSection = screen.getByRole('heading', { name: 'Roles' }).closest('section')!;
    fireEvent.change(within(roleSection).getByLabelText('Código'), { target: { value: 'BAD' } });
    fireEvent.change(within(roleSection).getByLabelText('Nombre'), { target: { value: 'Bad role' } });
    fireEvent.click(within(roleSection).getByRole('button', { name: 'Crear rol' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo guardar el rol' })));

    const featureSection = screen.getByRole('heading', { name: 'Funcionalidades' }).closest('section')!;
    fireEvent.change(within(featureSection).getByLabelText('Código'), { target: { value: 'bad' } });
    fireEvent.change(within(featureSection).getByLabelText('Nombre'), { target: { value: 'Bad feature' } });
    fireEvent.click(within(featureSection).getByRole('button', { name: 'Crear funcionalidad' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo guardar la funcionalidad' })));

    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(within(screen.getAllByText('Administrador')[0].closest('article')!).getByRole('button', { name: 'Eliminar' }));
    expect(mocks.deleteRole).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getAllByText('Administrador')[0].closest('article')!).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo eliminar' })));

    fireEvent.click(within(screen.getAllByText('Leer dispositivo')[0].closest('article')!).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo eliminar' })));

    const userAssignment = screen.getByRole('heading', { name: 'Rol a usuario' }).closest('section')!;
    fireEvent.change(within(userAssignment).getByLabelText('UUID del usuario'), { target: { value: 'user-1' } });
    fireEvent.change(within(userAssignment).getByLabelText('Rol'), { target: { value: 'role-admin' } });
    fireEvent.click(within(userAssignment).getByRole('button', { name: 'Asignar rol' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo asignar el rol' })));
    fireEvent.click(within(userAssignment).getByRole('button', { name: 'Quitar rol' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo retirar el rol' })));
  });
});
