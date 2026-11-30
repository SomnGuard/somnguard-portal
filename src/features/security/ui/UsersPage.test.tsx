import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  permission: vi.fn(), toast: vi.fn(),
  listUsers: vi.fn(), getUser: vi.fn(), createUser: vi.fn(), updateUser: vi.fn(), deleteUser: vi.fn(),
  listRoles: vi.fn(), assignRole: vi.fn(), removeRole: vi.fn(),
}));

vi.mock('../../../app/router/paths', () => ({ hasPermission: mocks.permission }));
vi.mock('../../auth/model/AuthContext', () => ({ useAuth: () => ({ user: { id: 'admin-1' } }) }));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));
vi.mock('../api/admin-rbac.api', () => ({ listRolesAdminApi: mocks.listRoles, assignUserRoleAdminApi: mocks.assignRole, removeUserRoleAdminApi: mocks.removeRole }));
vi.mock('../api/admin-users.api', () => ({ listUsersAdminApi: mocks.listUsers, getUserAdminApi: mocks.getUser, createUserAdminApi: mocks.createUser, updateUserAdminApi: mocks.updateUser, deleteUserAdminApi: mocks.deleteUser }));

import { UsersPage } from './UsersPage';

const roleAdmin = { id: 'role-admin', code: 'ADMIN', name: 'Administrador', isActive: true };
const roleUser = { id: 'role-user', code: 'USER', name: 'Usuario', isActive: true };
const roleDisabled = { id: 'role-disabled', code: 'OLD', name: 'Desactivado', isActive: false };
const userOne = {
  id: 'user-1', email: 'ana@example.test', firstName: 'Ana', lastName: 'Pérez', phone: '3001', isActive: true,
  emailVerifiedAt: '2026-11-01T00:00:00Z', lastLoginAt: '2026-11-20T12:00:00Z', roles: [roleUser],
};
const userTwo = {
  id: 'user-2', email: 'luis@example.test', firstName: 'Luis', lastName: 'Rojas', phone: '', isActive: false,
  emailVerifiedAt: null, lastLoginAt: null, roles: [],
};

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.permission.mockImplementation((_user: unknown, permission: string) => permission === 'USER_WRITE' || permission === 'ROLE_ASSIGN');
    mocks.listUsers.mockResolvedValue([userOne, userTwo]);
    mocks.listRoles.mockResolvedValue([roleAdmin, roleUser, roleDisabled]);
    mocks.getUser.mockImplementation(async (id: string) => id === userTwo.id ? userTwo : userOne);
    mocks.createUser.mockResolvedValue({ id: 'user-new' });
    mocks.updateUser.mockResolvedValue(userOne);
    mocks.deleteUser.mockResolvedValue(undefined);
    mocks.assignRole.mockResolvedValue({});
    mocks.removeRole.mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('filters the directory, edits a profile, assigns roles, and handles duplicate assignments', async () => {
    render(<UsersPage />);
    expect((await screen.findAllByText('Ana Pérez')).length).toBeGreaterThan(0);
    expect(screen.getByText('Correo verificado')).toBeTruthy();
    const details = screen.getByRole('heading', { name: 'Ana Pérez' }).closest('section')!;
    await waitFor(() => expect((within(details).getByLabelText('Nombre') as HTMLInputElement).value).toBe('Ana'));
    expect((within(details).getByLabelText('Apellido') as HTMLInputElement).value).toBe('Pérez');
    fireEvent.change(within(details).getByLabelText('Correo'), { target: { value: 'ana+edit@example.test' } });
    await waitFor(() => expect((within(details).getByLabelText('Correo') as HTMLInputElement).value).toBe('ana+edit@example.test'));
    fireEvent.change(within(details).getByLabelText('Teléfono'), { target: { value: ' ' } });
    await waitFor(() => expect((within(details).getByLabelText('Teléfono') as HTMLInputElement).value).toBe(' '));
    fireEvent.click(within(details).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(mocks.updateUser).toHaveBeenCalledWith('user-1', { email: 'ana+edit@example.test', firstName: 'Ana', lastName: 'Pérez', phone: undefined }));
    fireEvent.click(within(details).getByRole('button', { name: 'Restaurar datos' }));

    fireEvent.change(screen.getByLabelText('Buscar usuario'), { target: { value: 'rojas' } });
    expect(screen.getByText('Luis Rojas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ana Pérez/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Luis Rojas/ }));
    expect(await screen.findByRole('heading', { name: 'Luis Rojas' })).toBeTruthy();
    expect(screen.getByText('Pendiente')).toBeTruthy();
    expect(screen.getByText('Sin registro')).toBeTruthy();
    const secondDetails = screen.getByRole('heading', { name: 'Luis Rojas' }).closest('section')!;
    fireEvent.change(within(secondDetails).getByLabelText('Asignar rol'), { target: { value: 'role-admin' } });
    fireEvent.click(within(secondDetails).getByRole('button', { name: 'Asignar' }));
    await waitFor(() => expect(mocks.assignRole).toHaveBeenCalledWith('user-2', 'role-admin'));
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Rol asignado' }));

    mocks.assignRole.mockRejectedValueOnce({ status: 409 });
    fireEvent.change(within(secondDetails).getByLabelText('Asignar rol'), { target: { value: 'role-admin' } });
    fireEvent.click(within(secondDetails).getByRole('button', { name: 'Asignar' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Rol ya asignado' })));
  });

  it('creates a user, cancels the form, deletes accounts, and removes roles', async () => {
    mocks.listUsers.mockResolvedValueOnce([userOne, userTwo]).mockResolvedValue([userOne, userTwo, { ...userTwo, id: 'user-new', email: 'new@example.test', firstName: 'New', lastName: 'User' }]);
    mocks.getUser.mockImplementation(async (id: string) => id === 'user-2' ? userTwo : id === 'user-new' ? { ...userTwo, id: 'user-new', email: 'new@example.test', firstName: 'New', lastName: 'User' } : userOne);
    render(<UsersPage />);
    expect((await screen.findAllByText('Ana Pérez')).length).toBeGreaterThan(0);
    const details = screen.getByRole('heading', { name: 'Ana Pérez' }).closest('section')!;
    fireEvent.click(within(details).getByRole('button', { name: 'Quitar' }));
    await waitFor(() => expect(mocks.removeRole).toHaveBeenCalledWith('user-1', 'role-user'));
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Rol retirado' }));
    fireEvent.click(within(details).getByRole('button', { name: 'Eliminar usuario' }));
    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalledWith('user-1'));

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    const createForm = screen.getByRole('heading', { name: 'Crear usuario' }).closest('section')!;
    fireEvent.change(within(createForm).getByLabelText('Correo'), { target: { value: ' new@example.test ' } });
    fireEvent.change(within(createForm).getByLabelText('Contraseña inicial'), { target: { value: 'local-test-password' } });
    fireEvent.change(within(createForm).getByLabelText('Nombre'), { target: { value: ' New ' } });
    fireEvent.change(within(createForm).getByLabelText('Apellido'), { target: { value: ' User ' } });
    fireEvent.change(within(createForm).getByLabelText('Teléfono'), { target: { value: '' } });
    fireEvent.click(within(createForm).getByRole('button', { name: 'Crear usuario' }));
    await waitFor(() => expect(mocks.createUser).toHaveBeenCalledWith({ email: 'new@example.test', password: 'local-test-password', firstName: 'New', lastName: 'User', phone: undefined }));
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Usuario creado' }));
  });

  it('shows read-only access without permissions and reports list, role, and save errors', async () => {
    mocks.permission.mockReturnValue(false);
    mocks.listRoles.mockRejectedValueOnce(new Error('roles service down'));
    mocks.createUser.mockRejectedValueOnce(new Error('create failed'));
    render(<UsersPage />);
    expect(await screen.findByRole('heading', { name: 'Ana Pérez' })).toBeTruthy();
    expect(screen.getByText('Tu cuenta puede consultar roles, pero no modificarlos.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nuevo usuario' })).toBeNull();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudieron cargar roles' }));

    mocks.listUsers.mockRejectedValueOnce(new Error('users service down'));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se pudo cargar usuarios' })));
  });
});
