import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { preloadFor } from '../hooks/useNearViewport';
import { reel } from '../testing';
import { ReelPlayer } from './ReelPlayer';

type FrameCallback = (now: number, meta: { mediaTime: number; presentedFrames: number }) => void;

/** jsdom has no video frames: installs requestVideoFrameCallback and returns a "show this frame" trigger. */
function fakeFrames() {
  const pending = new Map<number, FrameCallback>();
  let id = 0;
  const proto = HTMLVideoElement.prototype as unknown as Record<string, unknown>;
  proto.requestVideoFrameCallback = (cb: FrameCallback) => {
    pending.set(++id, cb);
    return id;
  };
  proto.cancelVideoFrameCallback = (handle: number) => pending.delete(handle);
  return {
    pending,
    show(mediaTime: number, presentedFrames = 1) {
      const callbacks = [...pending.values()];
      pending.clear();
      act(() => callbacks.forEach((cb) => cb(performance.now(), { mediaTime, presentedFrames })));
    },
  };
}

afterEach(() => {
  const proto = HTMLVideoElement.prototype as unknown as Record<string, unknown>;
  delete proto.requestVideoFrameCallback;
  delete proto.cancelVideoFrameCallback;
  vi.unstubAllGlobals();
});

describe('ReelPlayer', () => {
  it('has native controls, a caption track, no autoplay, and the telemetry in words', () => {
    const { container } = render(<ReelPlayer reel={reel()} />);
    const video = container.querySelector('video')!;
    expect(video).toHaveAttribute('controls');
    expect(video).not.toHaveAttribute('autoplay');
    expect(video).toHaveAccessibleName('Desk camera spray');
    const track = container.querySelector('track')!;
    expect(track).toHaveAttribute('kind', 'captions');
    expect(decodeURIComponent(track.src)).toContain('[No sound]');
    expect(screen.getByText(/2 shots in 0\.1 s, peak climb 4\.0°, widest drift 1\.0°/)).toBeInTheDocument();
  });

  it('moves the HUD with the frame on screen and stops listening on unmount', () => {
    const frames = fakeFrames();
    const { container, unmount } = render(<ReelPlayer reel={reel()} />);
    frames.show(0.15);
    const dot = container.querySelector('.hud circle')!;
    expect(dot).toHaveAttribute('cx', '-0.5');
    expect(dot).toHaveAttribute('cy', '-3');
    expect(container.querySelector('.hud-text')).toHaveTextContent('0.15 s shots 1/2 climb 3.0° drift -0.5°');
    expect(frames.pending.size).toBe(1);
    unmount();
    expect(frames.pending.size).toBe(0);
  });

  it('ends on the numbers of the last frame when a paused seek follows right after another frame', async () => {
    const frames = fakeFrames();
    const { container, unmount } = render(<ReelPlayer reel={reel()} />);
    frames.show(0);
    frames.show(0.15); // Paused: no other frame comes to correct the text.
    await waitFor(() => expect(container.querySelector('.hud-text')).toHaveTextContent('0.15 s shots 1/2'));
    unmount();
  });

  it('can switch the overlay off', async () => {
    const { container } = render(<ReelPlayer reel={reel()} />);
    const toggle = screen.getByRole('button', { name: 'Recoil overlay' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelector('.hud')).toBeNull();
  });

  it('downloads nothing for a distant reel and only metadata for a near one', () => {
    let notify: IntersectionObserverCallback = () => {};
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          notify = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const { container } = render(<ReelPlayer reel={reel()} />);
    const video = container.querySelector('video')!;
    expect(video).toHaveAttribute('preload', 'none');
    act(() => notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(video).toHaveAttribute('preload', 'metadata');
    expect(preloadFor(true, true)).toBe('none');
  });

  it('says so when no source can be played', () => {
    const { container } = render(<ReelPlayer reel={reel()} />);
    act(() => void container.querySelector('source')!.dispatchEvent(new Event('error')));
    expect(screen.getByRole('alert')).toHaveTextContent('cannot play the clip');
  });
});
