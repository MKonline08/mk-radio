import { ImaAdpcmDecoder } from './adpcm';
import { RelaySocket } from './relay-socket';
import type { DemodMode, Receiver } from '../types';

const SND_TAG = 0x534e44; // 'SND'
const WF_TAG = 0x572f46; // 'W/F'
const MSG_TAG = 0x4d5347; // 'MSG'

export interface KiwiEvents {
  onAudio?: (samples: Int16Array, sampleRate: number) => void;
  onWaterfall?: (bins: Uint8Array) => void;
  onSignal?: (dbm: number) => void;
  onStatus?: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onError?: (message: string) => void;
  onInfo?: (info: Record<string, string>) => void;
}

export interface KiwiConnectOptions {
  receiver: Receiver;
  frequency: number;
  mode: DemodMode;
  callsign?: string;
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

  constructor(events: KiwiEvents) {
    this.events = events;
  }

  get connected(): boolean {
    return this.snd?.isOpen ?? false;
  }

  async connect(opts: KiwiConnectOptions): Promise<void> {
    this.closing = false;
    this.sawAudio = false;
    this.decoder.reset();

    const stamp = Math.floor(Date.now() / 1000);
    const base = `ws://${opts.receiver.url}:${opts.receiver.port}/kiwi/${stamp}`;
    const auth = `SET auth t=kiwi p=${opts.callsign ?? ''}`;

    this.events.onStatus?.('connecting');

    const snd = new RelaySocket({
      onBinary: (data) => this.handleSound(data),
      onText: (text) => this.handleText(text),
      onClose: () => {
        if (!this.closing) {
          this.events.onStatus?.('disconnected');
          this.events.onError?.('Receiver closed the connection');
        }
      },
      onError: (message) => {
        if (!this.closing) this.events.onError?.(message);
      },
    });

    await snd.connect(`${base}/SND`);
    this.snd = snd;

    snd.send(auth);
    snd.send('SET AR OK in=12000 out=48000');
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
      wf.send('SET zoom=0 start=0');
      wf.send('SET maxdb=-10 mindb=-110');
      wf.send('SET wf_speed=4');
      wf.send('SET interp=13');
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
    if (tag !== WF_TAG || data.length < 17) return;

    const bins = data.subarray(16);
    if (bins.length > 0) this.events.onWaterfall?.(new Uint8Array(bins));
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

    if (info.too_busy === '1' || info.too_busy === 'true') {
      this.events.onError?.('Receiver is full — every listener slot is in use');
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

  setZoom(zoom: number, start: number): void {
    this.wf?.send(`SET zoom=${zoom} start=${start}`);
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
