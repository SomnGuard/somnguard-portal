import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import * as api from '../api/auth.api';
import * as storage from '../../../shared/api/secureStorage';
import type { User } from '../api/auth.api';

vi.mock('../api/auth.api', () => ({
  loginApi: vi.fn(),
  registerApi: vi.fn(),
  verifyEmailApi: vi.fn(),
  forgotPasswordApi: vi.fn(),
  verifyResetCodeApi: vi.fn(),
  resetPasswordApi: vi.fn(),
  refreshApi: vi.fn(),
  logoutApi: vi.fn(),
}));
vi.mock('../../../shared/api/secureStorage', () => ({
  clearTokens: vi.fn(),
  clearUser: vi.fn(),
  getUser: vi.fn(),
  hydrateMemoryFromStorage: vi.fn(),
  setTokens: vi.fn(),
  setUser: vi.fn(),
}));

const savedUser: User = {
  id: 'u-1', email: 'johan@example.com', name: 'Johan', roles: ['USER'], permissions: ['events:read'],
};

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <output>{auth.isInitializing ? 'loading' : auth.user?.name ?? 'signed-out'}</output>
      <button onClick={() => void auth.login('johan@example.com', 'local-password')}>login</button>
      <button onClick={() => void auth.register({ email: 'johan@example.com' } as never)}>register</button>
      <button onClick={() => void auth.verifyEmail({ email: 'johan@example.com', code: '123456' } as never)}>verify</button>
      <button onClick={() => void auth.forgot('johan@example.com')}>forgot</button>
      <button onClick={() => void auth.verifyResetCode('123456', 'johan@example.com')}>verify-reset</button>
      <button onClick={() => void auth.resetPassword('reset-token', 'new-password', 'johan@example.com')}>reset</button>
      <button onClick={() => void auth.refresh()}>refresh</button>
      <button onClick={() => void auth.logout()}>logout</button>
    </div>
  );
}

function mountProvider() {
  return render(<AuthProvider><Probe /></AuthProvider>);
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(storage.getUser).mockReturnValue(null);
    vi.mocked(api.refreshApi).mockResolvedValue({ token: 'fresh-token' } as never);
    vi.mocked(api.loginApi).mockResolvedValue(savedUser);
    vi.mocked(api.registerApi).mockResolvedValue(undefined as never);
    vi.mocked(api.verifyEmailApi).mockResolvedValue({ message: 'verified' } as never);
    vi.mocked(api.forgotPasswordApi).mockResolvedValue({ message: 'sent' } as never);
    vi.mocked(api.verifyResetCodeApi).mockResolvedValue({ message: 'accepted' } as never);
    vi.mocked(api.resetPasswordApi).mockResolvedValue({ message: 'reset' } as never);
    vi.mocked(api.logoutApi).mockResolvedValue(undefined as never);
  });

  it('hydrates local storage and finishes initialization with no saved session', async () => {
    mountProvider();
    expect(await screen.findByText('signed-out')).toBeTruthy();
    expect(storage.hydrateMemoryFromStorage).toHaveBeenCalledOnce();
    expect(storage.getUser).toHaveBeenCalledOnce();
    expect(api.refreshApi).not.toHaveBeenCalled();
  });

  it('refreshes a saved session and repairs missing profile fields', async () => {
    vi.mocked(storage.getUser).mockReturnValue({
      email: 'johan@example.com', roles: null, permissions: null,
    } as never);
    mountProvider();
    expect(await screen.findByText('johan')).toBeTruthy();
    expect(storage.setTokens).toHaveBeenCalledWith('fresh-token', null);
    expect(storage.setUser).toHaveBeenCalledWith(expect.objectContaining({
      name: 'johan', roles: [], permissions: [], token: 'fresh-token',
    }));
  });

  it('clears a saved session when refresh fails', async () => {
    vi.mocked(storage.getUser).mockReturnValue(savedUser);
    vi.mocked(api.refreshApi).mockRejectedValueOnce(new Error('expired'));
    mountProvider();
    expect(await screen.findByText('signed-out')).toBeTruthy();
    expect(storage.clearUser).toHaveBeenCalled();
    expect(storage.clearTokens).toHaveBeenCalled();
  });

  it('delegates authentication operations and persists login state', async () => {
    mountProvider();
    await screen.findByText('signed-out');
    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    expect(await screen.findByText('Johan')).toBeTruthy();
    expect(api.loginApi).toHaveBeenCalledWith('johan@example.com', 'local-password');
    expect(storage.setUser).toHaveBeenCalledWith(savedUser);

    fireEvent.click(screen.getByRole('button', { name: 'register' }));
    fireEvent.click(screen.getByRole('button', { name: 'verify' }));
    fireEvent.click(screen.getByRole('button', { name: 'forgot' }));
    fireEvent.click(screen.getByRole('button', { name: 'verify-reset' }));
    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    await waitFor(() => {
      expect(api.registerApi).toHaveBeenCalledOnce();
      expect(api.verifyEmailApi).toHaveBeenCalledOnce();
      expect(api.forgotPasswordApi).toHaveBeenCalledWith('johan@example.com');
      expect(api.verifyResetCodeApi).toHaveBeenCalledWith('123456', 'johan@example.com');
      expect(api.resetPasswordApi).toHaveBeenCalledWith({ token: 'reset-token', newPassword: 'new-password', email: 'johan@example.com' });
    });
  });

  it('updates a current session on refresh and logs out locally when the server fails', async () => {
    mountProvider();
    await screen.findByText('signed-out');
    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    await screen.findByText('Johan');

    vi.mocked(api.refreshApi).mockResolvedValueOnce({ token: 'next-token', refreshToken: 'next-refresh' } as never);
    fireEvent.click(screen.getByRole('button', { name: 'refresh' }));
    await waitFor(() => expect(storage.setUser).toHaveBeenLastCalledWith(expect.objectContaining({ token: 'next-token' })));

    vi.mocked(api.logoutApi).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'logout' }));
    expect(await screen.findByText('signed-out')).toBeTruthy();
    expect(storage.clearUser).toHaveBeenCalled();
    expect(storage.clearTokens).toHaveBeenCalled();
  });

  it('clears credentials when the session-expired event fires', async () => {
    mountProvider();
    await screen.findByText('signed-out');
    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    await screen.findByText('Johan');
    window.dispatchEvent(new Event('auth:session-expired'));
    expect(await screen.findByText('signed-out')).toBeTruthy();
    expect(storage.clearUser).toHaveBeenCalled();
    expect(storage.clearTokens).toHaveBeenCalled();
  });

  it('throws when useAuth is called outside its provider', () => {
    expect(() => render(<Probe />)).toThrow('useAuth must be used within AuthProvider');
  });
});
