import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { spectrumFeed } from '../services/spectrum-feed';
import type { SpectrumFrame } from '../types';
import { audioSpanKhz, filterForMode } from '../services/kiwisdr';
import { spanForZoom, useStore } from '../store';

const SPECTRUM_MAX_HEIGHT = 150;
const SPECTRUM_MIN_HEIGHT = 76;
const SCALE_HEIGHT = 24;
/** Absolute limits of the dB axis, beyond which contrast controls cannot go. */
const DB_FLOOR_LIMIT = -140;
const DB_CEIL_LIMIT = -10;
/** Newest rows are drawn one at a time; a burst is capped so a stall cannot
 *  spend a whole frame catching up. */
const MAX_ROWS_PER_FRAME = 6;

type ColorScheme = 'classic' | 'thermal' | 'viridis';

/** 256-entry lookup table so per-pixel colouring is a table read, not a branch chain. */
function buildPalette(scheme: ColorScheme): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r = 0;
    let g = 0;
    let b = 0;

    if (scheme === 'classic') {
      if (t < 0.25) {
        const k = t / 0.25;
        r = 0; g = 0; b = 40 + k * 140;
      } else if (t < 0.5) {
        const k = (t - 0.25) / 0.25;
        r = 0; g = k * 200; b = 180 - k * 60;
      } else if (t < 0.75) {
        const k = (t - 0.5) / 0.25;
        r = k * 255; g = 200 + k * 55; b = 120 - k * 120;
      } else {
        const k = (t - 0.75) / 0.25;
        r = 255; g = 255 - k * 215; b = 0;
      }
    } else if (scheme === 'thermal') {
      r = Math.min(255, t * 510);
      g = t < 0.5 ? 0 : (t - 0.5) * 510;
      b = t < 0.75 ? Math.max(0, 60 - t * 80) : (t - 0.75) * 1020;
    } else {
      // viridis-like
      r = 255 * (0.28 - 0.5 * t + 1.3 * t * t);
      g = 255 * (0.0 + 0.95 * t - 0.15 * t * t);
      b = 255 * (0.33 + 0.9 * t - 1.1 * t * t);
    }

    lut[i * 3] = r;
    lut[i * 3 + 1] = g;
    lut[i * 3 + 2] = b;
  }
  return lut;
}

function formatSpan(khz: number): string {
  if (khz >= 1000) return `${(khz / 1000).toFixed(khz >= 10000 ? 0 : 2)} MHz`;
  if (khz >= 10) return `${khz.toFixed(0)} kHz`;
  return `${khz.toFixed(2)} kHz`;
}

/** Peak byte value of a frame over one pixel column, or -1 when out of span. */
function columnPeak(frame: SpectrumFrame, loKhz: number, hiKhz: number): number {
  const span = frame.endKhz - frame.startKhz;
  if (span <= 0) return -1;
  const count = frame.bins.length;
  const a = ((loKhz - frame.startKhz) / span) * count;
  const b = ((hiKhz - frame.startKhz) / span) * count;
  let from = Math.floor(Math.min(a, b));
  let to = Math.ceil(Math.max(a, b));
  if (to <= 0 || from >= count) return -1;
  if (from < 0) from = 0;
  if (to > count) to = count;
  if (to === from) to = from + 1;

  let peak = 0;
  for (let i = from; i < to; i++) {
    const v = frame.bins[i];
    if (v > peak) peak = v;
  }
  return peak;
}

interface Props {
  onTune: (frequencyKhz: number) => void;
}

export function WaterfallDisplay({ onTune }: Props) {
  const stackRef = useRef<HTMLDivElement>(null);
  const waterfallRef = useRef<HTMLCanvasElement>(null);
  const spectrumRef = useRef<HTMLCanvasElement>(null);
  const scaleRef = useRef<HTMLCanvasElement>(null);

  const paletteRef = useRef(buildPalette('classic'));
  const peakHoldRef = useRef<Float32Array | null>(null);
  const smoothRef = useRef<Float32Array | null>(null);
  const queueRef = useRef<SpectrumFrame[]>([]);
  const lastFrameRef = useRef<SpectrumFrame | null>(spectrumFeed.latest);
  const paintedSpanRef = useRef<string>('');
  const autoRangeRef = useRef<{ floor: number; ceil: number } | null>(null);

  const [size, setSize] = useState({ width: 900, height: 360 });
  const [hover, setHover] = useState<{ x: number; freq: number; db: number | null } | null>(null);
  const [dragging, setDragging] = useState(false);

  const frequency = useStore((s) => s.frequency);
  const mode = useStore((s) => s.mode);
  const colorScheme = useStore((s) => s.colorScheme);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const zoom = useStore((s) => s.zoom);
  const centerKhz = useStore((s) => s.centerKhz);
  const maxFreqKhz = useStore((s) => s.maxFreqKhz);
  const maxZoom = useStore((s) => s.maxZoom);
  const followTuning = useStore((s) => s.followTuning);
  const direction = useStore((s) => s.waterfallDirection);
  const waterfallSpeed = useStore((s) => s.waterfallSpeed);
  const autoContrast = useStore((s) => s.autoContrast);
  const floorDb = useStore((s) => s.floorDb);
  const ceilDb = useStore((s) => s.ceilDb);
  const smoothing = useStore((s) => s.spectrumSmoothing);
  const spanSource = useStore((s) => s.spanSource);
  const translatorOpen = useStore((s) => s.translatorOpen);

  const zoomBy = useStore((s) => s.zoomBy);
  const setZoom = useStore((s) => s.setZoom);
  const panByKhz = useStore((s) => s.panByKhz);
  const setFollowTuning = useStore((s) => s.setFollowTuning);
  const setDirection = useStore((s) => s.setWaterfallDirection);
  const setColorScheme = useStore((s) => s.setColorScheme);
  const setWaterfallSpeed = useStore((s) => s.setWaterfallSpeed);
  const setAutoContrast = useStore((s) => s.setAutoContrast);
  const setContrast = useStore((s) => s.setContrast);
  const setTranslatorOpen = useStore((s) => s.setTranslatorOpen);

  // The audio fallback shows only the demodulated passband, so the axis has to
  // follow the tuned frequency rather than the receiver's own span.
  const audioSpan = useMemo<[number, number]>(
    () => audioSpanKhz(frequency, mode),
    [frequency, mode]
  );

  const receiverSpan = spanForZoom(maxFreqKhz, zoom);
  const [spanStartKhz, spanEndKhz] =
    spanSource === 'audio' ? audioSpan : [centerKhz - receiverSpan / 2, centerKhz + receiverSpan / 2];
  const spanKhz = spanEndKhz - spanStartKhz;

  useEffect(() => {
    paletteRef.current = buildPalette(colorScheme);
  }, [colorScheme]);

  // The canvases are measured against the stack that holds them, not the whole
  // panel: the toolbar and the hint line are outside it, and counting their
  // height in would push the newest waterfall row off the bottom edge.
  useEffect(() => {
    const el = stackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({
        width: Math.max(320, Math.floor(width)),
        height: Math.max(SPECTRUM_MIN_HEIGHT + SCALE_HEIGHT + 40, Math.floor(height)),
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // With the translator or the CW panel open there may be little room left, so
  // the trace gives ground first and the waterfall keeps what is left.
  const spectrumHeight = Math.min(
    SPECTRUM_MAX_HEIGHT,
    Math.max(SPECTRUM_MIN_HEIGHT, Math.floor(size.height * 0.42))
  );
  const waterfallHeight = Math.max(40, size.height - spectrumHeight - SCALE_HEIGHT);

  const freqToX = useCallback(
    (f: number) => ((f - spanStartKhz) / spanKhz) * size.width,
    [spanStartKhz, spanKhz, size.width]
  );

  const xToFreq = useCallback(
    (x: number) => spanStartKhz + (x / Math.max(1, size.width)) * spanKhz,
    [spanStartKhz, spanKhz, size.width]
  );

  // Collect rows out-of-band; the animation frame below drains them.
  useEffect(() => {
    return spectrumFeed.subscribe((frame) => {
      lastFrameRef.current = frame;
      const queue = queueRef.current;
      queue.push(frame);
      if (queue.length > 40) queue.splice(0, queue.length - 40);
    });
  }, []);

  // Resizing a canvas clears it to transparent; paint the backdrop so unfilled
  // rows read as empty sky rather than a white gap.
  useEffect(() => {
    const ctx = waterfallRef.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    ctx.fillStyle = '#01030a';
    ctx.fillRect(0, 0, size.width, waterfallHeight);
    paintedSpanRef.current = '';
  }, [size.width, waterfallHeight]);

  const activeRange = useCallback((): { floor: number; ceil: number } => {
    if (autoContrast && autoRangeRef.current) return autoRangeRef.current;
    return { floor: floorDb, ceil: ceilDb };
  }, [autoContrast, floorDb, ceilDb]);

  /** Tracks the noise floor and signal peak so weak bands stay legible. */
  const updateAutoRange = useCallback((frame: SpectrumFrame) => {
    const bins = frame.bins;
    const hist = new Uint32Array(256);
    for (let i = 0; i < bins.length; i++) hist[bins[i]]++;

    const total = bins.length;
    let cumulative = 0;
    let p10 = 0;
    let p998 = 255;
    let found = false;
    for (let v = 0; v < 256; v++) {
      cumulative += hist[v];
      if (cumulative <= total * 0.1) p10 = v;
      // Near the very top of the distribution, so a handful of narrow carriers
      // still fit inside the range instead of saturating against its ceiling.
      if (!found && cumulative >= total * 0.998) {
        p998 = v;
        found = true;
      }
    }

    // Bytes are dB-encoded: value - 255 = dBm.
    const noise = p10 - 255;
    const peak = p998 - 255;
    const targetFloor = Math.max(DB_FLOOR_LIMIT, noise - 4);
    const targetCeil = Math.min(DB_CEIL_LIMIT, Math.max(peak + 4, targetFloor + 30));

    const prev = autoRangeRef.current;
    autoRangeRef.current = prev
      ? {
          floor: prev.floor * 0.88 + targetFloor * 0.12,
          ceil: prev.ceil * 0.88 + targetCeil * 0.12,
        }
      : { floor: targetFloor, ceil: targetCeil };
  }, []);

  const drawRow = useCallback(
    (frame: SpectrumFrame, ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const row = ctx.createImageData(width, 1);
      const pixels = row.data;
      const lut = paletteRef.current;
      const { floor, ceil } = activeRange();
      const scale = 255 / Math.max(1, ceil - floor);
      const khzPerPx = spanKhz / width;

      for (let x = 0; x < width; x++) {
        const lo = spanStartKhz + x * khzPerPx;
        const peak = columnPeak(frame, lo, lo + khzPerPx);
        const o = x * 4;
        pixels[o + 3] = 255;
        if (peak < 0) {
          pixels[o] = 1;
          pixels[o + 1] = 3;
          pixels[o + 2] = 10;
          continue;
        }
        const db = peak - 255;
        let c = Math.round((db - floor) * scale);
        if (c < 0) c = 0;
        else if (c > 255) c = 255;
        c *= 3;
        pixels[o] = lut[c];
        pixels[o + 1] = lut[c + 1];
        pixels[o + 2] = lut[c + 2];
      }

      if (direction === 'up') {
        // Newest row at the bottom, history travelling upwards.
        ctx.drawImage(ctx.canvas, 0, -1);
        ctx.putImageData(row, 0, height - 1);
      } else {
        ctx.drawImage(ctx.canvas, 0, 1);
        ctx.putImageData(row, 0, 0);
      }
    },
    [activeRange, direction, spanKhz, spanStartKhz]
  );

  const drawSpectrum = useCallback(
    (frame: SpectrumFrame | null, fresh: boolean) => {
      const canvas = spectrumRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const w = size.width;
      const h = spectrumHeight;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, w, h);

      const { floor, ceil } = activeRange();
      const range = Math.max(1, ceil - floor);

      // Horizontal dB grid, labelled on the left.
      ctx.strokeStyle = 'rgba(80, 110, 140, 0.18)';
      ctx.lineWidth = 1;
      ctx.fillStyle = 'rgba(140, 170, 200, 0.6)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      for (let i = 0; i <= 4; i++) {
        const y = (h / 4) * i;
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
        ctx.stroke();
        const db = ceil - (range / 4) * i;
        if (i > 0) ctx.fillText(`${Math.round(db)} dBm`, 4, y - 3);
      }

      if (!frame) {
        ctx.fillStyle = 'rgba(130, 160, 190, 0.5)';
        ctx.font = '13px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          connectionStatus === 'connected' ? 'Waiting for spectrum data…' : 'Not connected',
          w / 2,
          h / 2
        );
        ctx.textAlign = 'left';
        return;
      }

      if (!peakHoldRef.current || peakHoldRef.current.length !== w) {
        peakHoldRef.current = new Float32Array(w);
        smoothRef.current = new Float32Array(w).fill(0);
      }
      const peaks = peakHoldRef.current;
      const smooth = smoothRef.current ?? new Float32Array(w);
      const alpha = 1 - Math.min(0.95, Math.max(0, smoothing));
      const khzPerPx = spanKhz / w;

      // The trace is re-stroked every animation frame, but it is only averaged
      // again when a new row has actually arrived — otherwise the smoothing
      // control would mean nothing at 60 frames a second.
      for (let x = 0; x < w; x++) {
        if (fresh) {
          const lo = spanStartKhz + x * khzPerPx;
          const peak = columnPeak(frame, lo, lo + khzPerPx);
          const norm = peak < 0 ? 0 : Math.max(0, Math.min(1, (peak - 255 - floor) / range));
          smooth[x] = smooth[x] * (1 - alpha) + norm * alpha;
        }
        peaks[x] = Math.max(peaks[x] * 0.995, smooth[x]);
      }

      const trace = (y: (x: number) => number) => {
        ctx.beginPath();
        for (let x = 0; x < w; x++) {
          const py = y(x);
          if (x === 0) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
      };

      const curve = (x: number) => h - smooth[x] * h;

      trace(curve);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(0, 230, 170, 0.38)');
      grad.addColorStop(1, 'rgba(0, 230, 170, 0.02)');
      ctx.fillStyle = grad;
      ctx.fill();

      trace(curve);
      ctx.strokeStyle = '#00e6aa';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      trace((x) => h - peaks[x] * h);
      ctx.strokeStyle = 'rgba(255, 190, 60, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    },
    [activeRange, connectionStatus, size.width, spectrumHeight, smoothing, spanKhz, spanStartKhz]
  );

  // Single animation frame drives both canvases.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      let fresh = false;
      const canvas = waterfallRef.current;
      const ctx = canvas?.getContext('2d', { alpha: false });
      const queue = queueRef.current;

      if (canvas && ctx) {
        const spanKey = `${spanStartKhz.toFixed(3)}:${spanEndKhz.toFixed(3)}:${direction}`;
        if (paintedSpanRef.current && paintedSpanRef.current !== spanKey) {
          // History drawn against a different span would line up with the wrong
          // frequencies, so it is cleared rather than left to mislead.
          ctx.fillStyle = '#01030a';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        paintedSpanRef.current = spanKey;

        if (queue.length > 0) {
          fresh = true;
          const rows = queue.splice(0, Math.min(MAX_ROWS_PER_FRAME, queue.length));
          for (const frame of rows) {
            updateAutoRange(frame);
            drawRow(frame, ctx, canvas.width, canvas.height);
          }
          if (queue.length > 0) queue.length = 0;
        }
      }

      drawSpectrum(lastFrameRef.current, fresh);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [drawRow, drawSpectrum, updateAutoRange, direction, spanStartKhz, spanEndKhz]);

  // Frequency scale with adaptive tick spacing.
  useEffect(() => {
    const canvas = scaleRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = size.width;
    const h = SCALE_HEIGHT;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0a0f16';
    ctx.fillRect(0, 0, w, h);

    const targetTicks = Math.max(3, Math.floor(w / 120));
    const rawStep = spanKhz / targetTicks;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, rawStep))));
    const step =
      [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep) ?? magnitude * 10;

    ctx.strokeStyle = 'rgba(110, 140, 170, 0.45)';
    ctx.fillStyle = 'rgba(175, 205, 235, 0.92)';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';

    const decimals = step >= 10 ? 0 : step >= 1 ? 1 : step >= 0.1 ? 2 : 3;
    const first = Math.ceil(spanStartKhz / step) * step;
    for (let f = first; f <= spanEndKhz + step * 0.001; f += step) {
      const x = ((f - spanStartKhz) / spanKhz) * w;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, 6);
      ctx.stroke();
      const label =
        spanKhz > 2000 ? `${(f / 1000).toFixed(f % 1000 === 0 ? 0 : 2)} MHz` : f.toFixed(decimals);
      // Labels at the very edges would be half cut off by the canvas border.
      const half = ctx.measureText(label).width / 2;
      ctx.fillText(label, Math.min(w - half - 2, Math.max(half + 2, x)), 18);
    }
    ctx.textAlign = 'left';
  }, [spanStartKhz, spanEndKhz, spanKhz, size.width]);

  // Wheel has to be bound by hand: React's listener is passive, so it cannot
  // stop the page from scrolling when the gesture is meant to zoom.
  useEffect(() => {
    const el = stackRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const at = xToFreq(e.clientX - rect.left);
      if (e.shiftKey) {
        panByKhz((e.deltaY > 0 ? 0.25 : -0.25) * spanKhz);
      } else {
        zoomBy(e.deltaY > 0 ? -1 : 1, at);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [panByKhz, spanKhz, xToFreq, zoomBy]);

  // Auto contrast is tracked in a ref so it costs no renders; the readout in
  // the toolbar is refreshed once a second while it is on.
  const [, setAutoTick] = useState(0);
  useEffect(() => {
    if (!autoContrast) return;
    const id = window.setInterval(() => setAutoTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [autoContrast]);

  const dbAt = useCallback((freq: number) => {
    const frame = lastFrameRef.current;
    if (!frame) return null;
    const peak = columnPeak(frame, freq - 0.01, freq + 0.01);
    return peak < 0 ? null : peak - 255;
  }, []);

  const pointerStateRef = useRef<{ x: number; startX: number; moved: boolean } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStateRef.current = { x: e.clientX, startX: e.clientX, moved: false };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const freq = spanStartKhz + (localX / Math.max(1, rect.width)) * spanKhz;
    setHover({ x: localX, freq, db: dbAt(freq) });

    const state = pointerStateRef.current;
    if (!state) return;
    const dx = e.clientX - state.x;
    if (Math.abs(e.clientX - state.startX) > 3) state.moved = true;
    if (state.moved && dx !== 0) {
      panByKhz((-dx / Math.max(1, rect.width)) * spanKhz);
      state.x = e.clientX;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = pointerStateRef.current;
    pointerStateRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!state || state.moved) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const f = spanStartKhz + ((e.clientX - rect.left) / Math.max(1, rect.width)) * spanKhz;
    onTune(Math.round(f * 100) / 100);
  };

  const cursorX = freqToX(frequency);
  const inRange = frequency >= spanStartKhz && frequency <= spanEndKhz;
  const [filterLow, filterHigh] = filterForMode(mode);
  const passbandLeft = freqToX(frequency + filterLow / 1000);
  const passbandRight = freqToX(frequency + filterHigh / 1000);
  const range = activeRange();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  return (
    <div className="waterfall-wrap">
      <div className="wf-toolbar">
        <div className="wf-tool-group">
          <button
            className="wf-btn"
            onClick={() => zoomBy(-1)}
            disabled={zoom === 0}
            title="Zoom out (mouse wheel down over the display)"
          >
            −
          </button>
          <span className="wf-zoom-readout" title="Visible span">
            {formatSpan(spanKhz)}
          </span>
          <button
            className="wf-btn"
            onClick={() => zoomBy(1)}
            disabled={zoom >= maxZoom || spanSource === 'audio'}
            title="Zoom in (mouse wheel up over the display)"
          >
            +
          </button>
          <button
            className="wf-btn text"
            onClick={() => setZoom(0)}
            disabled={zoom === 0}
            title="Show the receiver's whole span"
          >
            Full
          </button>
          <button
            className={`wf-btn text ${followTuning ? 'on' : ''}`}
            onClick={() => setFollowTuning(!followTuning)}
            title="Keep the display centred on the tuned frequency"
          >
            {followTuning ? '◎ Centred' : '◌ Free'}
          </button>
        </div>

        <div className="wf-tool-group">
          <button
            className="wf-btn text"
            onClick={() => setDirection(direction === 'up' ? 'down' : 'up')}
            title="Direction new waterfall rows travel"
          >
            {direction === 'up' ? '↑ Up' : '↓ Down'}
          </button>
          <select
            className="wf-select"
            value={waterfallSpeed}
            onChange={(e) => setWaterfallSpeed(parseInt(e.target.value, 10))}
            title="Waterfall row rate"
          >
            <option value={1}>1 Hz</option>
            <option value={2}>Slow</option>
            <option value={3}>Medium</option>
            <option value={4}>Fast</option>
          </select>
          <select
            className="wf-select"
            value={colorScheme}
            onChange={(e) => setColorScheme(e.target.value as ColorScheme)}
            title="Colour palette"
          >
            <option value="classic">Classic</option>
            <option value="thermal">Thermal</option>
            <option value="viridis">Viridis</option>
          </select>
        </div>

        <div className="wf-tool-group contrast">
          <button
            className={`wf-btn text ${autoContrast ? 'on' : ''}`}
            onClick={() =>
              // Leaving auto keeps the levels it had settled on, so the picture
              // does not jump when the sliders take over.
              autoContrast
                ? setContrast(Math.round(range.floor), Math.round(range.ceil))
                : setAutoContrast(true)
            }
            title="Track the noise floor automatically"
          >
            Auto
          </button>
          <label className="wf-slider-label" title="Weakest level shown">
            Floor
            <input
              type="range"
              min={DB_FLOOR_LIMIT}
              max={DB_CEIL_LIMIT - 10}
              value={Math.round(range.floor)}
              disabled={autoContrast}
              onChange={(e) => setContrast(parseInt(e.target.value, 10), ceilDb)}
            />
          </label>
          <label className="wf-slider-label" title="Strongest level shown">
            Top
            <input
              type="range"
              min={DB_FLOOR_LIMIT + 10}
              max={DB_CEIL_LIMIT}
              value={Math.round(range.ceil)}
              disabled={autoContrast}
              onChange={(e) => setContrast(floorDb, parseInt(e.target.value, 10))}
            />
          </label>
          <span className="wf-range-readout">
            {Math.round(range.floor)} … {Math.round(range.ceil)} dBm
          </span>
        </div>

        <div className="wf-tool-group right">
          <span className={`wf-source ${spanSource}`} title={
            spanSource === 'receiver'
              ? "Broadband spectrum from the receiver's own waterfall channel"
              : 'No waterfall channel — showing an FFT of the demodulated audio, which covers only the passband you are tuned to'
          }>
            {spanSource === 'receiver' ? 'RX span' : 'Audio passband'}
          </span>
          <button
            className={`wf-btn text ${translatorOpen ? 'on' : ''}`}
            onClick={() => setTranslatorOpen(!translatorOpen)}
            title="Russian / Ukrainian translator"
          >
            РУ/УК
          </button>
        </div>
      </div>

      <div
        className={`wf-stack ${dragging ? 'dragging' : ''}`}
        ref={stackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHover(null)}
      >
        <canvas
          ref={spectrumRef}
          className="spectrum-canvas"
          width={Math.round(size.width * dpr)}
          height={Math.round(spectrumHeight * dpr)}
          style={{ width: size.width, height: spectrumHeight }}
        />
        <canvas
          ref={scaleRef}
          className="scale-canvas"
          width={Math.round(size.width * dpr)}
          height={Math.round(SCALE_HEIGHT * dpr)}
          style={{ width: size.width, height: SCALE_HEIGHT }}
        />
        <canvas
          ref={waterfallRef}
          className="waterfall-canvas"
          width={size.width}
          height={waterfallHeight}
          style={{ width: size.width, height: waterfallHeight }}
        />

        <div className="wf-overlay">
          {inRange && passbandRight > passbandLeft && (
            <div
              className="passband-band"
              style={{ left: passbandLeft, width: Math.max(2, passbandRight - passbandLeft) }}
            />
          )}
          {inRange && (
            <div className="tune-cursor" style={{ left: cursorX }}>
              <span className="tune-cursor-label">{frequency.toFixed(2)}</span>
            </div>
          )}
          {hover && (
            <>
              <div className="hover-line" style={{ left: hover.x }} />
              <div
                className="hover-readout"
                style={{ left: Math.min(size.width - 96, Math.max(4, hover.x + 8)) }}
              >
                {hover.freq.toFixed(hover.freq < 100 ? 3 : 2)} kHz
                {hover.db !== null && <em>{Math.round(hover.db)} dBm</em>}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="wf-hint">
        Click to tune · drag to pan · wheel to zoom · shift+wheel to scroll the span
      </div>
    </div>
  );
}
