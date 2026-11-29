import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';

const context = {
  setTransform: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
  stroke: vi.fn(), closePath: vi.fn(), fill: vi.fn(), arc: vi.fn(), fillText: vi.fn(), strokeRect: vi.fn(),
} as unknown as CanvasRenderingContext2D;

describe('Dashboard', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders account summaries and draws both charts again on resize', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 640, height: 320, top: 0, right: 640, bottom: 320, left: 0, x: 0, y: 0, toJSON: () => ({}),
    });

    const { unmount } = render(<Dashboard user={{ name: 'Johan', email: 'johan@example.test' }} />);
    expect(screen.getByText('Bienvenido, Johan')).toBeTruthy();
    expect(screen.getByText('johan@example.test')).toBeTruthy();
    expect(screen.getByText('36%')).toBeTruthy();
    expect(screen.getByText('19')).toBeTruthy();
    expect(screen.getByText('Monitoreo iniciado correctamente')).toBeTruthy();
    expect(context.setTransform).toHaveBeenCalledTimes(2);
    expect(context.arc).toHaveBeenCalled();
    expect(context.strokeRect).toHaveBeenCalled();

    fireEvent(window, new Event('resize'));
    expect(context.setTransform).toHaveBeenCalledTimes(4);
    unmount();
  });
});
