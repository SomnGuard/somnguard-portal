import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthModals } from './AuthModals';

function renderLogin(onLogin: (email: string, password: string) => Promise<void>) {
  return render(
    <AuthModals
      open="login"
      onClose={vi.fn()}
      onSwitch={vi.fn()}
      onLogin={onLogin}
      onRegister={vi.fn()}
      onForgot={vi.fn(async () => 'Código enviado')}
    />,
  );
}

describe('login modal', () => {
  it('validates required fields before starting login', async () => {
    const onLogin = vi.fn(async () => {});
    renderLogin(onLogin);

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    expect(await screen.findByText('El correo es obligatorio.')).toBeTruthy();
    expect(screen.getByText('La contraseña es obligatoria.')).toBeTruthy();
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('submits credentials entered by the user and displays authentication failures', async () => {
    const onLogin = vi.fn(async () => {
      throw new Error('Credenciales inválidas');
    });
    const user = userEvent.setup();
    renderLogin(onLogin);

    await user.type(screen.getByLabelText('Correo electrónico'), 'user@example.com');
    await user.type(screen.getByLabelText('Contraseña'), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => expect(onLogin).toHaveBeenCalledWith('user@example.com', 'StrongPass123!'));
    expect((await screen.findByRole('alert')).textContent).toContain('Credenciales inválidas');
  });

  it('shows the password when requested, switches to registration and closes on Escape', () => {
    const onClose = vi.fn();
    const onSwitch = vi.fn();
    const { rerender } = render(
      <AuthModals open="login" onClose={onClose} onSwitch={onSwitch} onLogin={vi.fn(async () => {})} onRegister={vi.fn(async () => {})} onForgot={vi.fn(async () => '')} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña').getAttribute('type')).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(screen.getByLabelText('Contraseña').getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Regístrate' }));
    expect(onSwitch).toHaveBeenCalledWith('register');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    rerender(<AuthModals open={null} onClose={onClose} onSwitch={onSwitch} onLogin={vi.fn(async () => {})} onRegister={vi.fn(async () => {})} onForgot={vi.fn(async () => '')} />);
    expect(document.body.style.overflow).toBe('');
  });

  it('closes the login modal when the user clicks its backdrop', () => {
    const onClose = vi.fn();
    render(
      <AuthModals open="login" onClose={onClose} onSwitch={vi.fn()} onLogin={vi.fn(async () => {})} onRegister={vi.fn(async () => {})} onForgot={vi.fn(async () => '')} />,
    );
    fireEvent.click(screen.getByRole('dialog', { name: 'Iniciar sesión' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes successfully after login and shows the success feedback path', async () => {
    const onLogin = vi.fn(async () => {});
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <AuthModals open="login" onClose={onClose} onSwitch={vi.fn()} onLogin={onLogin} onRegister={vi.fn(async () => {})} onForgot={vi.fn(async () => '')} />,
    );
    await user.type(screen.getByLabelText('Correo electrónico'), ' USER@EXAMPLE.COM ');
    await user.type(screen.getByLabelText('Contraseña'), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await waitFor(() => expect(onLogin).toHaveBeenCalledWith('user@example.com', 'StrongPass123!'));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('register modal', () => {
  function renderRegister(onRegister = vi.fn(async () => {}), onClose = vi.fn()) {
    return render(
      <MemoryRouter><AuthModals open="register" onClose={onClose} onSwitch={vi.fn()} onLogin={vi.fn(async () => {})} onRegister={onRegister} onForgot={vi.fn(async () => '')} /></MemoryRouter>,
    );
  }

  it('requires valid fields and accepted legal terms before registering', async () => {
    const onRegister = vi.fn(async () => {});
    renderRegister(onRegister);
    fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(await screen.findByText('El nombre es obligatorio.')).toBeTruthy();
    expect(onRegister).not.toHaveBeenCalled();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Nombre'), 'Johan');
    await user.type(screen.getByLabelText('Apellido'), 'Rodriguez');
    await user.type(screen.getByLabelText('Correo electrónico'), 'Johan@example.com');
    await user.type(screen.getByLabelText('Teléfono'), '+57 3001234567');
    await user.type(screen.getByLabelText('Contraseña'), 'StrongPass123!');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(await screen.findByText(/Debes aceptar los Términos/i)).toBeTruthy();
    expect(onRegister).not.toHaveBeenCalled();
  });

  it('submits the sanitized registration payload after terms acceptance', async () => {
    const onRegister = vi.fn(async () => {});
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderRegister(onRegister, onClose);
    await user.type(screen.getByLabelText('Nombre'), 'Johan');
    await user.type(screen.getByLabelText('Apellido'), 'Rodriguez');
    await user.type(screen.getByLabelText('Correo electrónico'), 'Johan@example.com');
    await user.type(screen.getByLabelText('Teléfono'), '+57 3001234567');
    await user.type(screen.getByLabelText('Contraseña'), 'StrongPass123!');
    await user.type(screen.getByLabelText('Confirmar contraseña'), 'StrongPass123!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Registrarse' }));
    await waitFor(() => expect(onRegister).toHaveBeenCalledWith({
      firstName: 'Johan', lastName: 'Rodriguez', email: 'johan@example.com', phone: '+57 3001234567', password: 'StrongPass123!',
    }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('password recovery modal', () => {
  afterEach(() => vi.useRealTimers());

  it('validates email, sends a recovery request and closes after success', async () => {
    vi.useFakeTimers();
    const onForgot = vi.fn(async () => 'sent');
    const onClose = vi.fn();
    render(
      <AuthModals open="forgot" onClose={onClose} onSwitch={vi.fn()} onLogin={vi.fn(async () => {})} onRegister={vi.fn(async () => {})} onForgot={onForgot} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(screen.getByText('El correo es obligatorio.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('status')).toBeTruthy();
    expect(onForgot).toHaveBeenCalledWith('user@example.com');
    await vi.advanceTimersByTimeAsync(400);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
