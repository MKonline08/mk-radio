import { create } from 'zustand';
import type { Bookmark, DemodMode, MorseAlphabet, Receiver, WaterfallDirection } from './types';
import { staticReceivers } from './data/receivers';

const BOOKMARK_KEY = 'mkradio.bookmarks';
const SETTINGS_KEY = 'mkradio.settings';

/** Widest span any supported receiver reports, used before one connects. */
export const DEFAULT_MAX_FREQ_KHZ = 30000;
export const MAX_ZOOM = 14;

function loadBookmarks(): Bookmark[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_KEY);
    const parsed = raw ? (JSON.parse(raw) as Bookmark[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookmarks(bookmarks: Bookmark[]): void {
  try {
    localStorage.setItem(BOOKMARK_KEY, JSON.stringify(bookmarks));
  } catch {
    /* storage unavailable — bookmarks stay in-session only */
  }
}

interface Settings {
  volume: number;
  muted: boolean;
  callsign: string;
  colorScheme: 'classic' | 'thermal' | 'viridis';
  waterfallDirection: WaterfallDirection;
  waterfallSpeed: number;
  autoContrast: boolean;
  floorDb: number;
  ceilDb: number;
  spectrumSmoothing: number;
  morseAlphabet: MorseAlphabet;
}

const defaultSettings: Settings = {
  volume: 0.7,
  muted: false,
  callsign: '',
  colorScheme: 'classic',
  waterfallDirection: 'up',
  waterfallSpeed: 3,
  autoContrast: true,
  floorDb: -115,
  ceilDb: -45,
  spectrumSmoothing: 0.45,
  morseAlphabet: 'latin',
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    const stored = JSON.parse(raw) as Partial<Settings>;
    const merged = { ...defaultSettings, ...stored };
    // Guard against values written by an older build or hand-edited storage.
    if (merged.waterfallDirection !== 'up' && merged.waterfallDirection !== 'down') {
      merged.waterfallDirection = defaultSettings.waterfallDirection;
    }
    if (!Number.isFinite(merged.floorDb) || !Number.isFinite(merged.ceilDb) || merged.ceilDb <= merged.floorDb) {
      merged.floorDb = defaultSettings.floorDb;
      merged.ceilDb = defaultSettings.ceilDb;
    }
    if (!Number.isFinite(merged.waterfallSpeed)) merged.waterfallSpeed = defaultSettings.waterfallSpeed;
    merged.waterfallSpeed = Math.min(4, Math.max(1, Math.round(merged.waterfallSpeed)));
    if (merged.morseAlphabet !== 'latin' && merged.morseAlphabet !== 'cyrillic') {
      merged.morseAlphabet = defaultSettings.morseAlphabet;
    }
    return merged;
  } catch {
    return defaultSettings;
  }
}

export interface AppState {
  receivers: Receiver[];
  activeReceiver: Receiver | null;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  connectionError: string | null;

  frequency: number;
  mode: DemodMode;
  signalDbm: number;

  volume: number;
  muted: boolean;
  recording: boolean;
  agcEnabled: boolean;
  squelchLevel: number;

  callsign: string;
  colorScheme: Settings['colorScheme'];

  /** Full span the connected receiver covers, in kHz (0 .. maxFreqKhz). */
  maxFreqKhz: number;
  /** Waterfall zoom level: span = maxFreqKhz / 2^zoom. */
  zoom: number;
  /** Deepest zoom the connected receiver allows; some cap it well below 14. */
  maxZoom: number;
  /** Centre of the displayed span, in kHz. */
  centerKhz: number;
  /** Keep the displayed span centred on the tuned frequency. */
  followTuning: boolean;
  waterfallDirection: WaterfallDirection;
  waterfallSpeed: number;
  autoContrast: boolean;
  floorDb: number;
  ceilDb: number;
  spectrumSmoothing: number;
  /** Whether displayed spectrum comes from the receiver or from decoded audio. */
  spanSource: 'receiver' | 'audio';

  bookmarks: Bookmark[];
  morseEnabled: boolean;
  morseText: string;
  morseAlphabet: MorseAlphabet;
  morseWpm: number;
  translatorOpen: boolean;

  directoryStatus: 'idle' | 'loading' | 'ready' | 'failed';
  setDirectoryStatus: (status: AppState['directoryStatus']) => void;
  setReceivers: (receivers: Receiver[]) => void;
  setActiveReceiver: (receiver: Receiver | null) => void;
  setConnectionStatus: (status: AppState['connectionStatus'], error?: string | null) => void;
  setFrequency: (frequency: number) => void;
  setMode: (mode: DemodMode) => void;
  setSignalDbm: (dbm: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setRecording: (recording: boolean) => void;
  setAgcEnabled: (enabled: boolean) => void;
  setSquelchLevel: (level: number) => void;
  setCallsign: (callsign: string) => void;
  setColorScheme: (scheme: Settings['colorScheme']) => void;

  setMaxFreqKhz: (khz: number) => void;
  setMaxZoom: (maxZoom: number) => void;
  setZoom: (zoom: number) => void;
  zoomBy: (delta: number, aroundKhz?: number) => void;
  setCenterKhz: (khz: number) => void;
  panByKhz: (deltaKhz: number) => void;
  setFollowTuning: (follow: boolean) => void;
  setWaterfallDirection: (direction: WaterfallDirection) => void;
  setWaterfallSpeed: (speed: number) => void;
  setAutoContrast: (enabled: boolean) => void;
  setContrast: (floorDb: number, ceilDb: number) => void;
  setSpectrumSmoothing: (value: number) => void;
  setSpanSource: (source: AppState['spanSource']) => void;

  setMorseEnabled: (enabled: boolean) => void;
  setMorseText: (text: string) => void;
  setMorseAlphabet: (alphabet: MorseAlphabet) => void;
  setMorseWpm: (wpm: number) => void;
  setTranslatorOpen: (open: boolean) => void;
  addBookmark: (bookmark: Omit<Bookmark, 'id' | 'createdAt'>) => void;
  removeBookmark: (id: string) => void;
}

const initialSettings = loadSettings();

/** Span in kHz shown at a given zoom level. */
export function spanForZoom(maxFreqKhz: number, zoom: number): number {
  return maxFreqKhz / Math.pow(2, Math.min(MAX_ZOOM, Math.max(0, zoom)));
}

/** Clamps a centre frequency so the visible span stays inside 0..maxFreqKhz. */
export function clampCenter(centerKhz: number, maxFreqKhz: number, zoom: number): number {
  const span = spanForZoom(maxFreqKhz, zoom);
  const half = span / 2;
  if (span >= maxFreqKhz) return maxFreqKhz / 2;
  return Math.min(maxFreqKhz - half, Math.max(half, centerKhz));
}

export const useStore = create<AppState>((set, get) => ({
  receivers: staticReceivers,
  activeReceiver: null,
  connectionStatus: 'disconnected',
  connectionError: null,

  frequency: 4625,
  mode: 'usb',
  signalDbm: -120,

  volume: initialSettings.volume,
  muted: initialSettings.muted,
  recording: false,
  agcEnabled: true,
  squelchLevel: 0,

  callsign: initialSettings.callsign,
  colorScheme: initialSettings.colorScheme,

  maxFreqKhz: DEFAULT_MAX_FREQ_KHZ,
  zoom: 0,
  maxZoom: MAX_ZOOM,
  centerKhz: DEFAULT_MAX_FREQ_KHZ / 2,
  followTuning: true,
  waterfallDirection: initialSettings.waterfallDirection,
  waterfallSpeed: initialSettings.waterfallSpeed,
  autoContrast: initialSettings.autoContrast,
  floorDb: initialSettings.floorDb,
  ceilDb: initialSettings.ceilDb,
  spectrumSmoothing: initialSettings.spectrumSmoothing,
  spanSource: 'receiver',

  bookmarks: loadBookmarks(),
  morseEnabled: false,
  morseText: '',
  morseAlphabet: initialSettings.morseAlphabet,
  morseWpm: 0,
  translatorOpen: false,

  directoryStatus: 'idle',
  setDirectoryStatus: (directoryStatus) => set({ directoryStatus }),
  setReceivers: (receivers) => set({ receivers }),
  setActiveReceiver: (activeReceiver) => set({ activeReceiver }),
  setConnectionStatus: (connectionStatus, connectionError = null) =>
    set({ connectionStatus, connectionError }),
  setFrequency: (frequency) => {
    const { followTuning, maxFreqKhz, zoom } = get();
    set(
      followTuning
        ? { frequency, centerKhz: clampCenter(frequency, maxFreqKhz, zoom) }
        : { frequency }
    );
  },
  setMode: (mode) => set({ mode }),
  setSignalDbm: (signalDbm) => set({ signalDbm }),

  setVolume: (volume) => {
    set({ volume });
    persistSettings(get());
  },
  setMuted: (muted) => {
    set({ muted });
    persistSettings(get());
  },
  setRecording: (recording) => set({ recording }),
  setAgcEnabled: (agcEnabled) => set({ agcEnabled }),
  setSquelchLevel: (squelchLevel) => set({ squelchLevel }),
  setCallsign: (callsign) => {
    set({ callsign });
    persistSettings(get());
  },
  setColorScheme: (colorScheme) => {
    set({ colorScheme });
    persistSettings(get());
  },

  setMaxFreqKhz: (khz) => {
    if (!Number.isFinite(khz) || khz < 100) return;
    const { zoom, followTuning, frequency, centerKhz } = get();
    set({
      maxFreqKhz: khz,
      centerKhz: clampCenter(followTuning ? frequency : centerKhz, khz, zoom),
    });
  },
  setMaxZoom: (limit) => {
    const maxZoom = Math.min(MAX_ZOOM, Math.max(0, Math.round(limit)));
    const { zoom, maxFreqKhz, followTuning, frequency, centerKhz } = get();
    const next = Math.min(zoom, maxZoom);
    set({
      maxZoom,
      zoom: next,
      centerKhz: clampCenter(followTuning ? frequency : centerKhz, maxFreqKhz, next),
    });
  },
  setZoom: (zoom) => {
    const { maxZoom } = get();
    const next = Math.min(maxZoom, Math.max(0, Math.round(zoom)));
    const { maxFreqKhz, followTuning, frequency, centerKhz } = get();
    set({
      zoom: next,
      centerKhz: clampCenter(followTuning ? frequency : centerKhz, maxFreqKhz, next),
    });
  },
  zoomBy: (delta, aroundKhz) => {
    const { zoom, maxZoom, maxFreqKhz, centerKhz, followTuning, frequency } = get();
    const next = Math.min(maxZoom, Math.max(0, zoom + Math.round(delta)));
    if (next === zoom) return;

    // Zooming towards the cursor keeps the signal under it roughly in place.
    const anchor = aroundKhz ?? (followTuning ? frequency : centerKhz);
    const ratio = Math.pow(2, zoom - next); // < 1 when zooming in
    const nextCenter = anchor - (anchor - centerKhz) * ratio;

    // Centring is deliberately sticky: a wheel zoom anchored at the cursor
    // still follows the tuned frequency while "Centred" is on.
    set({
      zoom: next,
      centerKhz: clampCenter(followTuning ? frequency : nextCenter, maxFreqKhz, next),
    });
  },
  setCenterKhz: (khz) => {
    const { maxFreqKhz, zoom } = get();
    set({ centerKhz: clampCenter(khz, maxFreqKhz, zoom), followTuning: false });
  },
  panByKhz: (deltaKhz) => {
    const { centerKhz, maxFreqKhz, zoom } = get();
    set({ centerKhz: clampCenter(centerKhz + deltaKhz, maxFreqKhz, zoom), followTuning: false });
  },
  setFollowTuning: (followTuning) => {
    const { frequency, maxFreqKhz, zoom, centerKhz } = get();
    set({
      followTuning,
      centerKhz: clampCenter(followTuning ? frequency : centerKhz, maxFreqKhz, zoom),
    });
  },
  setWaterfallDirection: (waterfallDirection) => {
    set({ waterfallDirection });
    persistSettings(get());
  },
  setWaterfallSpeed: (speed) => {
    set({ waterfallSpeed: Math.min(4, Math.max(1, Math.round(speed))) });
    persistSettings(get());
  },
  setAutoContrast: (autoContrast) => {
    set({ autoContrast });
    persistSettings(get());
  },
  setContrast: (floorDb, ceilDb) => {
    // Keep at least 10 dB between the two so the display never collapses.
    const floor = Math.min(floorDb, ceilDb - 10);
    set({ floorDb: floor, ceilDb, autoContrast: false });
    persistSettings(get());
  },
  setSpectrumSmoothing: (value) => {
    set({ spectrumSmoothing: Math.min(0.95, Math.max(0, value)) });
    persistSettings(get());
  },
  setSpanSource: (spanSource) => {
    if (get().spanSource !== spanSource) set({ spanSource });
  },

  setMorseEnabled: (morseEnabled) => set({ morseEnabled, morseText: '' }),
  setMorseText: (morseText) => set({ morseText }),
  setMorseAlphabet: (morseAlphabet) => {
    set({ morseAlphabet, morseText: '' });
    persistSettings(get());
  },
  setMorseWpm: (morseWpm) => {
    if (get().morseWpm !== morseWpm) set({ morseWpm });
  },
  setTranslatorOpen: (translatorOpen) => set({ translatorOpen }),

  addBookmark: (bookmark) => {
    const next: Bookmark = {
      ...bookmark,
      id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    };
    const bookmarks = [next, ...get().bookmarks];
    set({ bookmarks });
    saveBookmarks(bookmarks);
  },

  removeBookmark: (id) => {
    const bookmarks = get().bookmarks.filter((b) => b.id !== id);
    set({ bookmarks });
    saveBookmarks(bookmarks);
  },
}));

function persistSettings(state: AppState): void {
  try {
    const settings: Settings = {
      volume: state.volume,
      muted: state.muted,
      callsign: state.callsign,
      colorScheme: state.colorScheme,
      waterfallDirection: state.waterfallDirection,
      waterfallSpeed: state.waterfallSpeed,
      autoContrast: state.autoContrast,
      floorDb: state.floorDb,
      ceilDb: state.ceilDb,
      spectrumSmoothing: state.spectrumSmoothing,
      morseAlphabet: state.morseAlphabet,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable */
  }
}
