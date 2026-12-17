import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../store';

const SPECTRUM_HEIGHT = 140;
const SCALE_HEIGHT = 26;
const MIN_DB = -130;
const MAX_DB = -20;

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

export interface WaterfallHandle {
  pushLine: (bins: Uint8Array) => void;
}

interface Props {
  /** Latest waterfall row from the receiver, dB-encoded bytes. */
  latestBins: Uint8Array | null;
  spanStartKhz: number;
  spanEndKhz: number;
  onTune: (frequencyKhz: number) => void;
}

export function WaterfallDisplay({ latestBins, spanStartKhz, spanEndKhz, onTune }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const waterfallRef = useRef<HTMLCanvasElement>(null);
  const spectrumRef = useRef<HTMLCanvasElement>(null);
  const scaleRef = useRef<HTMLCanvasElement>(null);

  const paletteRef = useRef(buildPalette('classic'));
  const peakHoldRef = useRef<Float32Array | null>(null);
  const lastBinsRef = useRef<Uint8Array | null>(null);

  const [size, setSize] = useState({ width: 900, height: 320 });
  const [hoverFreq, setHoverFreq] = useState<number | null>(null);

  const frequency = useStore((s) => s.frequency);
  const colorScheme = useStore((s) => s.colorScheme);
  const connectionStatus = useStore((s) => s.connectionStatus);

  useEffect(() => {
    paletteRef.current = buildPalette(colorScheme);
  }, [colorScheme]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width: Math.max(320, Math.floor(width)), height: Math.max(220, Math.floor(height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const waterfallHeight = Math.max(80, size.height - SPECTRUM_HEIGHT - SCALE_HEIGHT);

  // Resizing a canvas clears it to transparent; paint the backdrop so unfilled
  // rows read as empty sky rather than a white gap.
  useEffect(() => {
    const ctx = waterfallRef.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    ctx.fillStyle = '#01030a';
    ctx.fillRect(0, 0, size.width, waterfallHeight);
  }, [size.width, waterfallHeight]);

  // Scroll the waterfall by one row and draw the newest line at the top.
  useEffect(() => {
    if (!latestBins || latestBins.length === 0) return;
    lastBinsRef.current = latestBins;

    const canvas = waterfallRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx) return;

    const w = canvas.width;

    ctx.drawImage(canvas, 0, 1);

    const row = ctx.createImageData(w, 1);
    const pixels = row.data;
    const lut = paletteRef.current;
    const bins = latestBins;
    const binCount = bins.length;

    for (let x = 0; x < w; x++) {
      const binIdx = Math.min(binCount - 1, Math.floor((x / w) * binCount));
      const db = bins[binIdx] - 255;
      const norm = Math.max(0, Math.min(1, (db - MIN_DB) / (MAX_DB - MIN_DB)));
      const c = Math.floor(norm * 255) * 3;
      const o = x * 4;
      pixels[o] = lut[c];
      pixels[o + 1] = lut[c + 1];
      pixels[o + 2] = lut[c + 2];
      pixels[o + 3] = 255;
    }

    ctx.putImageData(row, 0, 0);
  }, [latestBins]);

  // Spectrum trace with decaying peak hold.
  useEffect(() => {
    const bins = latestBins ?? lastBinsRef.current;
    const canvas = spectrumRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(80, 110, 140, 0.18)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(130, 160, 190, 0.55)';
    ctx.font = '10px ui-monospace, monospace';
    for (let i = 1; i < 5; i++) {
      const db = MAX_DB - ((MAX_DB - MIN_DB) / 5) * i;
      ctx.fillText(`${Math.round(db)}`, 3, (h / 5) * i - 3);
    }

    if (!bins || bins.length === 0) {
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
      peakHoldRef.current = new Float32Array(w).fill(0);
    }
    const peaks = peakHoldRef.current;
    const binCount = bins.length;

    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const binIdx = Math.min(binCount - 1, Math.floor((x / w) * binCount));
      const db = bins[binIdx] - 255;
      const norm = Math.max(0, Math.min(1, (db - MIN_DB) / (MAX_DB - MIN_DB)));
      const y = h - norm * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      peaks[x] = Math.max(peaks[x] * 0.985, norm);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(0, 230, 170, 0.35)');
    grad.addColorStop(1, 'rgba(0, 230, 170, 0.02)');
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const binIdx = Math.min(binCount - 1, Math.floor((x / w) * binCount));
      const db = bins[binIdx] - 255;
      const norm = Math.max(0, Math.min(1, (db - MIN_DB) / (MAX_DB - MIN_DB)));
      const y = h - norm * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#00e6aa';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const y = h - peaks[x] * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255, 190, 60, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [latestBins, connectionStatus]);

  // Frequency scale with adaptive tick spacing.
  useEffect(() => {
    const canvas = scaleRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const span = spanEndKhz - spanStartKhz;

    ctx.fillStyle = '#0a0f16';
    ctx.fillRect(0, 0, w, h);

    const targetTicks = Math.max(4, Math.floor(w / 110));
    const rawStep = span / targetTicks;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const step = [1, 2, 5, 10].map(m => m * magnitude).find(s => s >= rawStep) ?? magnitude * 10;

    ctx.strokeStyle = 'rgba(110, 140, 170, 0.45)';
    ctx.fillStyle = 'rgba(165, 195, 225, 0.9)';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';

    const first = Math.ceil(spanStartKhz / step) * step;
    for (let f = first; f <= spanEndKhz; f += step) {
      const x = ((f - spanStartKhz) / span) * w;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, 7);
      ctx.stroke();
      const label = span > 2000 ? `${(f / 1000).toFixed(f % 1000 === 0 ? 0 : 1)}M` : `${f.toFixed(step < 1 ? 1 : 0)}`;
      ctx.fillText(label, x, 19);
    }
    ctx.textAlign = 'left';
  }, [spanStartKhz, spanEndKhz, size.width]);

  const freqToX = useCallback(
    (f: number) => ((f - spanStartKhz) / (spanEndKhz - spanStartKhz)) * size.width,
    [spanStartKhz, spanEndKhz, size.width]
  );

  const xToFreq = useCallback(
    (x: number) => spanStartKhz + (x / size.width) * (spanEndKhz - spanStartKhz),
    [spanStartKhz, spanEndKhz, size.width]
  );

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const f = xToFreq(e.clientX - rect.left);
    onTune(Math.round(f * 100) / 100);
  };

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHoverFreq(xToFreq(e.clientX - rect.left));
  };

  const cursorX = freqToX(frequency);
  const inRange = frequency >= spanStartKhz && frequency <= spanEndKhz;

  return (
    <div className="waterfall-wrap" ref={wrapRef}>
      <canvas
        ref={spectrumRef}
        className="spectrum-canvas"
        width={size.width}
        height={SPECTRUM_HEIGHT}
        style={{ height: SPECTRUM_HEIGHT }}
      />
      <canvas
        ref={scaleRef}
        className="scale-canvas"
        width={size.width}
        height={SCALE_HEIGHT}
        style={{ height: SCALE_HEIGHT }}
      />
      <div
        className="waterfall-interactive"
        onClick={handleClick}
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverFreq(null)}
        style={{ height: waterfallHeight }}
      >
        <canvas
          ref={waterfallRef}
          className="waterfall-canvas"
          width={size.width}
          height={waterfallHeight}
          style={{ height: waterfallHeight }}
        />
        {inRange && (
          <div className="tune-cursor" style={{ left: cursorX }}>
            <span className="tune-cursor-label">{frequency.toFixed(2)}</span>
          </div>
        )}
        {hoverFreq !== null && (
          <div className="hover-readout" style={{ left: Math.min(size.width - 70, Math.max(4, freqToX(hoverFreq))) }}>
            {hoverFreq.toFixed(2)} kHz
          </div>
        )}
      </div>
    </div>
  );
}
