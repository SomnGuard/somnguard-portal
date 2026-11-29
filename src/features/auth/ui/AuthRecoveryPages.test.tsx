import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/errors';

const mocks = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../../../shared/ui/Toast', () => ({ useToast: () => mocks.toast }));

import { ResetPasswordPage } from './ResetPasswordPage';
import { VerifyEmailPage } from './VerifyEmailPage';
import { VerifyResetCodePage } from './VerifyResetCodePage';

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('account recovery pages', () => {
  it('handles absent and malformed reset codes without rendering the password form', () => {
    const onBack = vi.fn();
    const onReset = vi.fn();
    const { rerender } = render(<ResetPasswordPage code="" onReset={onReset} onBack={onBack} />);
    expect(screen.getByRole('heading', { name: 'Código no válido' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('No se pudo obtener el código');
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar nuevo código' }));
    expect(onBack).toHaveBeenCalledOnce();

    rerender(<ResetPasswordPage code="12ab" onReset={onReset} onBack={onBack} />);
    expect(screen.getByText('Debe ser un código de 6 dígitos.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar nuevo código' }));
    expect(onReset).not.toHaveBeenCalled();
  });

  it('validates and submits a strong password, toggles visibility, and displays a mapped token error', async () => {
    const onReset = vi.fn().mockResolvedValue(undefined);
    const onSuccess = vi.fn();
    const { rerender } = render(<ResetPasswordPage code="123456" email="driver@example.test" onReset={onReset} onBack={vi.fn()} onSuccess={onSuccess} />);

    expect(screen.getByText('driver@example.test')).toBeTruthy();
    const password = screen.getByLabelText('Nueva contraseña *');
    const confirm = screen.getByLabelText('Confirmar contraseña *');
    fireEvent.change(password, { target: { value: 'weak' } });
    fireEvent.blur(password);
    expect(screen.getByText(/Debe tener 8-72 caracteres/)).toBeTruthy();

    fireEvent.change(password, { target: { value: 'StrongPass1!' } });
    fireEvent.change(confirm, { target: { value: 'Different1!' } });
    fireEvent.blur(confirm);
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    fireEvent.change(confirm, { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Mostrar' })[0]);
    expect(password.getAttribute('type')).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));

    await waitFor(() => expect(onReset).toHaveBeenCalledWith('123456', 'StrongPass1!', 'driver@example.test'));
    expect(await screen.findByRole('status')).toBeTruthy();
    onReset.mockRejectedValueOnce(new ApiError({ status: 400, code: 'BAD_REQUEST', message: 'Código incorrecto' }));
    rerender(<ResetPasswordPage code="123456" onReset={onReset} onBack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Nueva contraseña *'), { target: { value: 'StrongPass1!' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer contraseña' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('verifies an email code and handles validation, expiry, paste and resend actions for reset codes', async () => {
    const onVerifyEmail = vi.fn().mockResolvedValue(undefined);
    const onVerifyReset = vi.fn().mockRejectedValueOnce(new ApiError({ status: 400, code: 'BAD_REQUEST', message: 'code expired' }));
    const onBack = vi.fn();
    const onSuccess = vi.fn();

    const { rerender } = render(<VerifyEmailPage initialEmail="driver@example.test" onVerify={onVerifyEmail} onBack={onBack} onSuccess={onSuccess} />);
    expect(screen.getByText('driver@example.test')).toBeTruthy();
    fireEvent.submit(screen.getByRole('group', { name: 'Código de 6 dígitos' }).closest('form')!);
    expect(screen.getByText('El código es obligatorio.')).toBeTruthy();
    const emailGroup = screen.getByRole('group', { name: 'Código de 6 dígitos' });
    fireEvent.paste(emailGroup, { clipboardData: { getData: () => '12-34a56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar correo' }));
    await waitFor(() => expect(onVerifyEmail).toHaveBeenCalledWith('123456'));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Verificado', type: 'success' }));

    rerender(<VerifyResetCodePage email="driver@example.test" onVerify={onVerifyReset} onBack={onBack} onSuccess={onSuccess} onResend={vi.fn()} />);
    expect(screen.getByText('driver@example.test')).toBeTruthy();
    fireEvent.paste(screen.getByRole('group', { name: 'Código de 6 dígitos' }), { clipboardData: { getData: () => '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar código' }));
    expect(await screen.findByText('El código ha expirado. Solicita un nuevo código.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar nuevo código' }));
    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio de sesión' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
