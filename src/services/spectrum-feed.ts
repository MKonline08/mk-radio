import type { SpectrumFrame } from '../types';

type Listener = (frame: SpectrumFrame) => void;

/**
 * Carries waterfall rows from the receiver to the display.
 *
 * Rows arrive up to about 20 times a second. Pushing them through React state
 * re-renders the tree at that rate for data only a canvas ever reads, so they
 * travel out-of-band instead and the display drains them in its own animation
 * frame.
 */
class SpectrumFeed {
  private listeners = new Set<Listener>();
  private last: SpectrumFrame | null = null;

  push(frame: SpectrumFrame): void {
    this.last = frame;
    for (const listener of this.listeners) listener(frame);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Most recent row, for a display that mounts mid-stream. */
  get latest(): SpectrumFrame | null {
    return this.last;
  }

  clear(): void {
    this.last = null;
  }
}

export const spectrumFeed = new SpectrumFeed();
export type { SpectrumFrame };
