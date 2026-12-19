import { ImaAdpcmDecoder } from './adpcm';
import { RelaySocket } from './relay-socket';
import type { DemodMode, Receiver } from '../types';

const SND_TAG = 0x534e44; // 'SND'
const WF_TAG = 0x572f46; // 'W/F'
const MSG_TAG = 0x4d5347; // 'MSG'

/** Bins in one waterfall row, fixed by the KiwiSDR protocol. */
export const WF_BINS = 1024;
/** Deepest zoom the receiver accepts. */
export const KIWI_MAX_ZOOM = 14;
/** Span assumed until the receiver reports its own bandwidth. */
export const DEFAULT_MAX_FREQ_KHZ = 30000;

export interface KiwiEvents {
  onAudio?: (samples: Int16Array, sampleRate: number) => void;
  /** One waterfall row, dB-encoded bytes, covering the current zoom span. */
  onWaterfall?: (bins: Uint8Array) => void;
  onSignal?: (dbm: number) => void;
  onStatus?: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onError?: (message: string) => void;
  onInfo?: (info: Record<string, string>) => void;
  /** Fires once the receiver reports the frequency range it covers. */
  onSpan?: (maxFreqKhz: number) => void;
  /** Deepest zoom this particular receiver allows. */
  onZoomLimit?: (maxZoom: number) => void;
}

export interface KiwiConnectOptions {
  receiver: Receiver;
  frequency: number;
  mode: DemodMode;
  callsign?: string;
  /** Playback sample rate, reported to the receiver's rate-adjust logic. */
  outputRate?: number;
  /** Initial waterfall zoom level. */
  zoom?: number;
  /** Left edge of the initial waterfall span, in kHz. */
  startKhz?: number;
  /** Waterfall row rate, 1 (1 Hz) to 4 (fast). */
  wfSpeed?: number;
}

/** Passband edges in Hz relative to the tuned carrier, per demodulation mode. */
const MODE_FILTERS: Record<DemodMode, [number, number]> = {
  am: [-4900, 4900],
  amn: [-2500, 2500],
  lsb: [-2700, -300],
  usb: [300, 2700],
  cw: [300, 700],
  cwn: [470, 530],
  nbfm: [-6000, 6000],
  iq: [-5000, 5000],
};

export function filterForMode(mode: DemodMode): [number, number] {
  return MODE_FILTERS[mode] ?? MODE_FILTERS.am;
}

/**
 * Span the audio-derived spectrum covers, in kHz.
 *
 * With no waterfall channel the display falls back to an FFT of the
 * demodulated audio, which only contains the passband the receiver is tuned
 * to — on one side of the carrier for single sideband, both for AM and FM.
 * The display and the frame builder have to agree exactly, so both take the
 * span from here.
 */
export function audioSpanKhz(frequencyKhz: number, mode: DemodMode): [number, number] {
  const [low, high] = filterForMode(mode);
  const edgeKhz = (Math.max(300, Math.abs(low), Math.abs(high)) * 1.15) / 1000;
  if (low >= 0) return [frequencyKhz, frequencyKhz + edgeKhz];
  if (high <= 0) return [frequencyKhz - edgeKhz, frequencyKhz];
  return [frequencyKhz - edgeKhz, frequencyKhz + edgeKhz];
}

export class KiwiSdrClient {
  private snd: RelaySocket | null = null;
  private wf: RelaySocket | null = null;
  private decoder = new ImaAdpcmDecoder();
  private text = new TextDecoder();
  private events: KiwiEvents;
  private audioRate = 12000;
  private closing = false;
  private keepAlive: number | null = null;
  private sawAudio = false;
  private sawWaterfall = false;
  private maxFreqKhz = DEFAULT_MAX_FREQ_KHZ;
  private maxZoom = KIWI_MAX_ZOOM;
  private zoom = 0;
  private startKhz = 0;

  constructor(events: KiwiEvents) {
    this.events = events;
  }

  get connected(): boolean {
    return this.snd?.isOpen ?? false;
  }

  /** Set when the receiver says it will not serve this client. */
  private refusal: string | null = null;

  /** True once at least one broadband waterfall row has arrived. */
  get hasWaterfall(): boolean {
    return this.sawWaterfall;
  }

  get spanMaxKhz(): number {
    return this.maxFreqKhz;
  }

  get zoomLimit(): number {
    return this.maxZoom;
  }

  async connect(opts: KiwiConnectOptions): Promise<void> {
    this.closing = false;
    this.refusal = null;
    this.sawAudio = false;
    this.sawWaterfall = false;
    this.decoder.reset();

    const stamp = Math.floor(Date.now() / 1000);
    const base = `ws://${opts.receiver.url}:${opts.receiver.port}/kiwi/${stamp}`;
    const auth = `SET auth t=kiwi p=${opts.callsign ?? ''}`;
    const outRate = Math.round(opts.outputRate && opts.outputRate > 8000 ? opts.outputRate : 48000);

    this.events.onStatus?.('connecting');

    const snd = new RelaySocket({
      onBinary: (data) => this.handleSound(data),
      onText: (text) => this.handleText(text),
      onClose: () => {
        if (!this.closing) {
          this.events.onStatus?.('disconnected');
          // A refusal already explains itself; don't bury it under a generic one.
          this.events.onError?.(this.refusal ?? 'Receiver closed the connection');
        }
      },
      onError: (message) => {
        if (!this.closing) this.events.onError?.(message);
      },
    });

    await snd.connect(`${base}/SND`);
    this.snd = snd;

    snd.send(auth);
    snd.send(`SET AR OK in=12000 out=${outRate}`);
    snd.send('SET squelch=0 max=0');
    snd.send('SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50');
    snd.send('SET compression=1');
    this.tune(opts.frequency, opts.mode);

    // Waterfall is a separate channel; audio still works if it fails.
    try {
      const wf = new RelaySocket({
        onBinary: (data) => this.handleWaterfall(data),
        onText: (text) => this.handleText(text),
      });
      await wf.connect(`${base}/W/F`);
      this.wf = wf;

      wf.send(auth);
      wf.send('SET send_dB=1');
      wf.send('SET maxdb=-10 mindb=-110');
      wf.send('SET interp=13');
      // Waterfall compression must be off. A receiver sends raw dB bytes at
      // zoom 0 either way, but at any deeper zoom it switches to a 4-bit ADPCM
      // packing — 517 bytes instead of 1024 — which would be drawn as noise.
      wf.send('SET wf_comp=0');
      this.setWfSpeed(opts.wfSpeed ?? 3);
      this.setZoom(opts.zoom ?? 0, opts.startKhz ?? 0);
    } catch {
      this.wf = null;
    }

    this.keepAlive = window.setInterval(() => {
      this.snd?.send('SET keepalive');
      this.wf?.send('SET keepalive');
    }, 5000);

    this.events.onStatus?.('connected');
  }

  private handleSound(data: Uint8Array): void {
    if (data.length < 3) return;

    const tag = (data[0] << 16) | (data[1] << 8) | data[2];

    // KiwiSDR sends control messages as binary frames tagged 'MSG', not as
    // WebSocket text frames.
    if (tag === MSG_TAG) {
      this.handleText(this.text.decode(data.subarray(3)).trim());
      return;
    }
    if (tag !== SND_TAG || data.length < 12) return;

    const smeterRaw = ((data[8] << 8) | data[9]) & 0x0fff;
    this.events.onSignal?.(smeterRaw / 10 - 127);

    const payload = data.subarray(10);
    if (payload.length === 0) return;

    this.sawAudio = true;
    this.events.onAudio?.(this.decoder.decode(payload), this.audioRate);
  }

  private handleWaterfall(data: Uint8Array): void {
    if (data.length < 3) return;

    const tag = (data[0] << 16) | (data[1] << 8) | data[2];

    if (tag === MSG_TAG) {
      this.handleText(this.text.decode(data.subarray(3)).trim());
      return;
    }
    // Header is 'W/F ' plus three 32-bit words (x_bin, flags/zoom, sequence).
    if (tag !== WF_TAG || data.length <= 16) return;

    const bins = data.subarray(16);
    if (bins.length > 0) {
      this.sawWaterfall = true;
      const row = new Uint8Array(bins);
      // At any zoom above 0 the first bin comes back as a floor value far
      // below the noise, which would draw as a black notch at the left edge.
      if (row.length > 1 && row[0] + 60 < row[1]) row[0] = row[1];
      this.events.onWaterfall?.(row);
    }
  }

  private handleText(raw: string): void {
    const text = raw.startsWith('MSG ') ? raw.slice(4) : raw;

    const info: Record<string, string> = {};
    for (const token of text.split(' ')) {
      const eq = token.indexOf('=');
      if (eq > 0) {
        try {
          info[token.slice(0, eq)] = decodeURIComponent(token.slice(eq + 1));
        } catch {
          info[token.slice(0, eq)] = token.slice(eq + 1);
        }
      } else if (token) {
        info[token] = 'true';
      }
    }

    if (info.audio_rate) {
      const rate = parseFloat(info.audio_rate);
      if (Number.isFinite(rate) && rate > 1000) this.audioRate = rate;
    }
    if (info.sample_rate) {
      const rate = parseFloat(info.sample_rate);
      if (Number.isFinite(rate) && rate > 1000) this.audioRate = rate;
    }

    // The receiver reports the span it covers in Hz; everything about zoom and
    // the frequency scale is derived from it rather than assuming 0-30 MHz.
    const bandwidth = parseFloat(info.bandwidth ?? '');
    const centerFreq = parseFloat(info.center_freq ?? '');
    if (Number.isFinite(bandwidth) && bandwidth > 100000) {
      const topHz = Number.isFinite(centerFreq) ? centerFreq + bandwidth / 2 : bandwidth;
      const maxKhz = Math.round(topHz / 1000);
      if (maxKhz > 100 && maxKhz !== this.maxFreqKhz) {
        this.maxFreqKhz = maxKhz;
        this.events.onSpan?.(maxKhz);
      }
    }

    // Receivers advertise their own zoom ceiling, which can be well under 14.
    const zoomMax = parseInt(info.zoom_max ?? '', 10);
    const zoomCap = parseInt(info.zoom_cap ?? '', 10);
    const limits = [zoomMax, zoomCap].filter((v) => Number.isFinite(v) && v > 0);
    if (limits.length > 0) {
      const limit = Math.min(KIWI_MAX_ZOOM, ...limits);
      if (limit !== this.maxZoom) {
        this.maxZoom = limit;
        this.events.onZoomLimit?.(limit);
      }
    }

    if (info.too_busy !== undefined) {
      // The value is how many connections of this kind the receiver still
      // allows. Zero from a receiver that is streaming to us means it permits
      // no third-party clients at all: firmware 1.902 serves audio for about
      // ten seconds, sends this, and hangs up. Its own web page still works.
      const free = parseInt(info.too_busy, 10);
      this.refusal =
        free === 0
          ? 'This receiver allows no third-party clients — only its own web page. It drops other apps after a few seconds.'
          : 'Receiver is full — every listener slot is in use';
      this.events.onError?.(this.refusal);
    }
    if (info.badp === '1') {
      this.events.onError?.('Receiver rejected the connection (password required)');
    }
    if (info.down === '1') {
      this.events.onError?.('Receiver is offline for maintenance');
    }

    this.events.onInfo?.(info);
  }

  get receivingAudio(): boolean {
    return this.sawAudio;
  }

  tune(frequency: number, mode: DemodMode): void {
    const [low, high] = filterForMode(mode);
    this.snd?.send(
      `SET mod=${mode} low_cut=${low} high_cut=${high} freq=${frequency.toFixed(2)}`
    );
  }

  setAgc(enabled: boolean, manualGain = 50): void {
    this.snd?.send(
      `SET agc=${enabled ? 1 : 0} hang=0 thresh=-100 slope=6 decay=1000 manGain=${manualGain}`
    );
  }

  setSquelch(level: number): void {
    this.snd?.send(`SET squelch=${level > 0 ? 1 : 0} max=${level}`);
  }

  /**
   * Sets the waterfall span.
   *
   * `start` is not a frequency: the receiver counts in bins of the deepest
   * zoom level, so a left edge in kHz has to be converted first. Span at zoom
   * `z` is `maxFreqKhz / 2^z`, always delivered as {@link WF_BINS} bins.
   */
  setZoom(zoom: number, startKhz: number): void {
    const z = Math.min(this.maxZoom, Math.max(0, Math.round(zoom)));
    const span = this.maxFreqKhz / Math.pow(2, z);
    const start = Math.min(Math.max(0, startKhz), Math.max(0, this.maxFreqKhz - span));
    this.zoom = z;
    this.startKhz = start;

    const counter = Math.round(
      (start / this.maxFreqKhz) * Math.pow(2, KIWI_MAX_ZOOM) * WF_BINS
    );
    this.wf?.send(`SET zoom=${z} start=${counter}`);
  }

  /** Waterfall row rate: 1 = 1 Hz, 2 = slow, 3 = medium, 4 = fast. */
  setWfSpeed(speed: number): void {
    const s = Math.min(4, Math.max(1, Math.round(speed)));
    this.wf?.send(`SET wf_speed=${s}`);
  }

  get currentZoom(): number {
    return this.zoom;
  }

  get currentStartKhz(): number {
    return this.startKhz;
  }

  close(): void {
    this.closing = true;
    if (this.keepAlive !== null) {
      window.clearInterval(this.keepAlive);
      this.keepAlive = null;
    }
    this.snd?.close();
    this.wf?.close();
    this.snd = null;
    this.wf = null;
    this.decoder.reset();
  }
}
