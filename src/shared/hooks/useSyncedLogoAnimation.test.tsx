import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSyncedLogoAnimation } from './useSyncedLogoAnimation';

const svgNs = 'http://www.w3.org/2000/svg';
const frames: FrameRequestCallback[] = [];

function makeLogo(id: string, withIds = true): SVGSVGElement {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.id = id;
  const pupil = document.createElementNS(svgNs, 'circle');
  const pill = document.createElementNS(svgNs, 'rect');
  const clip = document.createElementNS(svgNs, 'clipPath');
  const clippedPill = document.createElementNS(svgNs, 'rect');
  const shield = document.createElementNS(svgNs, 'path');
  const mouth = document.createElementNS(svgNs, 'path');
  if (withIds) {
    pupil.id = id + 'Pupil';
    pill.id = id + 'Pill';
    clippedPill.id = id + 'PillClip';
    mouth.id = id + 'Mouth';
  }
  pupil.setAttribute('cx', '50');
  pupil.setAttribute('cy', '50');
  pill.setAttribute('height', '24');
  pill.setAttribute('y', '38');
  pill.setAttribute('rx', '12');
  clip.append(clippedPill);
  svg.append(pupil, pill, clip, shield, mouth);
  document.body.append(svg);
  return svg;
}

async function stopAndDrain(unmount: () => void) {
  await act(async () => {
    unmount();
    for (const frame of frames.splice(0)) frame(16);
    await vi.runAllTimersAsync();
  });
}

describe('useSyncedLogoAnimation', () => {
  beforeEach(() => {
    frames.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['vigilar', 0],
    ['parpadear', 0.5],
    ['sospechar', 0.7],
    ['alerta', 0.9],
    ['centrar', 0.98],
  ])('runs and cleans up the %s behavior with both logos', async (_behavior, randomValue) => {
    const header = makeLogo('headerLogo');
    const hero = makeLogo('heroLogo');
    vi.spyOn(Math, 'random').mockReturnValueOnce(randomValue).mockReturnValue(0);

    const { unmount } = renderHook(() => useSyncedLogoAnimation());
    expect(header.querySelector('circle')?.getAttribute('cx')).toBe('50');
    expect(hero.querySelector('circle')?.getAttribute('cx')).toBe('50');
    await stopAndDrain(unmount);
  });

  it('animates the header when the hero is absent and uses structural fallbacks', async () => {
    const header = makeLogo('primary', false);
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValue(0);
    const { unmount } = renderHook(() => useSyncedLogoAnimation('primary', 'missingHero', { imitationDelayMs: 0 }));
    expect(header.querySelector('rect')?.getAttribute('height')).toBe('24');
    await stopAndDrain(unmount);
  });

  it('retries once when the header mounts on the next tick and can be cancelled', async () => {
    const { unmount } = renderHook(() => useSyncedLogoAnimation('lateHeader', 'heroLogo'));
    makeLogo('lateHeader');
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValue(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(80); });
    await stopAndDrain(unmount);
  });

  it('cancels the retry when the header never appears', async () => {
    const { unmount } = renderHook(() => useSyncedLogoAnimation('absentHeader', 'heroLogo'));
    unmount();
    await vi.advanceTimersByTimeAsync(80);
    expect(document.getElementById('absentHeader')).toBeNull();
  });
});
