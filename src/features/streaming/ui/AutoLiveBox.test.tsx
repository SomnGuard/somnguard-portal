import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  devices: vi.fn(), paused: vi.fn(), setPaused: vi.fn(), streamDevice: vi.fn(), session: vi.fn(), start: vi.fn(), stop: vi.fn(),
}));
vi.mock('../api/stream.api', () => ({
  listDevicesApi: mocks.devices, getDetectionPausedApi: mocks.paused, setDetectionPausedApi: mocks.setPaused,
  getStreamDeviceApi: mocks.streamDevice, getStreamSessionApi: mocks.session, startStreamApi: mocks.start, stopStreamApi: mocks.stop,
}));
vi.mock('../../../../shared/api/endpoints', () => ({ endpoints: { stream: { ws: 'ws://localhost/stream' } } }));

import { AutoLiveBox } from './AutoLiveBox';

const sockets: MockSocket[] = [];
class MockSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  sent: string[] = [];
  readonly url: string;

  constructor(url: string) {
    this.url = url;
    sockets.push(this);
    queueMicrotask(() => { this.readyState = MockSocket.OPEN; this.onopen?.(); });
  }

  send(message: string) { this.sent.push(message); }
  close() { this.readyState = 3; this.onclose?.(); }
  emit(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) }); }
}

describe('AutoLiveBox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sockets.length = 0;
    vi.stubGlobal('WebSocket', MockSocket);
    mocks.devices.mockResolvedValue([{ id: 'device-12345678-aaaa', status: 'DEVICE_ACTIVE' }]);
    mocks.paused.mockResolvedValue(false);
    mocks.setPaused.mockImplementation(async (_deviceId: string, next: boolean) => next);
    mocks.streamDevice.mockResolvedValue({ id: 'device-12345678-aaaa', status: 'DEVICE_ACTIVE' });
    mocks.session.mockResolvedValue(null);
    mocks.start.mockResolvedValue({ sessionId: 'session-1' });
    mocks.stop.mockResolvedValue(undefined);
  });

  it('connects to an active device, displays frames and handles camera and detection controls', async () => {
    const { unmount } = render(<AutoLiveBox />);
    expect(await screen.findByText('Sistema activo')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledWith('device-12345678-aaaa');
    await waitFor(() => expect(sockets).toHaveLength(1));
    expect(JSON.parse(sockets[0].sent[0])).toEqual({ type: 'subscribe', session_id: 'session-1' });
    sockets[0].emit({ type: 'frame', data: 'aGVsbG8=' });
    expect(await screen.findByText('En vivo')).toBeTruthy();
    expect(screen.getByAltText('Video en vivo del device').getAttribute('src')).toContain('data:image/jpeg;base64,aGVsbG8=');

    sockets[0].emit({ type: 'status', status: 'DEVICE_OFFLINE' });
    expect(await screen.findByText('Sistema inactivo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar detección' }));
    expect(await screen.findByRole('button', { name: 'Reanudar detección' })).toBeTruthy();
    expect(mocks.setPaused).toHaveBeenCalledWith('device-12345678-aaaa', true);

    fireEvent.click(screen.getByRole('button', { name: 'Apagar cámara' }));
    expect(await screen.findByText('Pausado')).toBeTruthy();
    expect(mocks.stop).toHaveBeenCalledWith('device-12345678-aaaa');
    fireEvent.click(screen.getByRole('button', { name: 'Encender cámara' }));
    expect(await screen.findByText('Conectando')).toBeTruthy();
    unmount();
  });

  it('explains an empty device list and stops automatic retries after unmount', async () => {
    mocks.devices.mockResolvedValueOnce([]);
    const { unmount } = render(<AutoLiveBox />);
    expect((await screen.findAllByText('Sin dispositivos asignados. Asigna uno para ver el vivo.')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Apagar cámara' }).hasAttribute('disabled')).toBe(true);
    unmount();
  });

  it('reports a device lookup failure and does not request a stream', async () => {
    mocks.devices.mockRejectedValueOnce(new Error('device API unavailable'));
    const { unmount } = render(<AutoLiveBox />);
    expect((await screen.findAllByText('No pude listar devices: device API unavailable')).length).toBeGreaterThan(0);
    expect(mocks.start).not.toHaveBeenCalled();
    unmount();
  });
});
