import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSoloLogoAnimation } from './useSoloLogoAnimation';

const svgNs = 'http://www.w3.org/2000/svg';
const frames: FrameRequestCallback[] = [];

function makeLogo(id: string): SVGSVGElement {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.id = id;
  const pupil = document.createElementNS(svgNs, 'circle');
  const pill = document.createElementNS(svgNs, 'rect');
  const clip = document.createElementNS(svgNs, 'clipPath');
  const clippedPill = document.createElementNS(svgNs, 'rect');
  const shield = document.createElementNS(svgNs, 'path');
  const mouth = document.createElementNS(svgNs, 'path');
  pupil.id = id + 'Pupil';
  pill.id = id + 'Pill';
  clippedPill.id = id + 'PillClip';
  mouth.id = id + 'Mouth';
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

describe('useSoloLogoAnimation', () => {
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

  it('starts once the hero logo mounts during the retry window', async () => {
    const { unmount } = renderHook(() => useSoloLogoAnimation('lateHero'));
    const hero = makeLogo('lateHero');
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValue(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(80); });
    expect(hero.querySelector('rect')?.getAttribute('height')).toBe('24');
    await stopAndDrain(unmount);
  });

  it('stops retrying when no hero logo appears', async () => {
    const { unmount } = renderHook(() => useSoloLogoAnimation('missingHero'));
    unmount();
    await vi.advanceTimersByTimeAsync(80);
    expect(document.getElementById('missingHero')).toBeNull();
  });

  it('does not start an incomplete logo', () => {
    const svg = document.createElementNS(svgNs, 'svg');
    svg.id = 'incompleteHero';
    document.body.append(svg);
    const { unmount } = renderHook(() => useSoloLogoAnimation('incompleteHero'));
    unmount();
    expect(svg.querySelector('circle')).toBeNull();
  });
});
