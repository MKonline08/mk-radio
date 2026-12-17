import { create } from 'zustand';
import type { Bookmark, DemodMode, Receiver } from './types';
import { staticReceivers } from './data/receivers';

const BOOKMARK_KEY = 'mkradio.bookmarks';
const SETTINGS_KEY = 'mkradio.settings';

function loadBookmarks(): Bookmark[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_KEY);
    return raw ? (JSON.parse(raw) as Bookmark[]) : [];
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
  waterfallSpeed: number;
  colorScheme: 'classic' | 'thermal' | 'viridis';
}

function loadSettings(): Settings {
  const defaults: Settings = {
    volume: 0.7,
    muted: false,
    callsign: '',
    waterfallSpeed: 1,
    colorScheme: 'classic',
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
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

  bookmarks: Bookmark[];
  morseEnabled: boolean;
  morseText: string;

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
  setMorseEnabled: (enabled: boolean) => void;
  setMorseText: (text: string) => void;
  addBookmark: (bookmark: Omit<Bookmark, 'id' | 'createdAt'>) => void;
  removeBookmark: (id: string) => void;
}

const initialSettings = loadSettings();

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

  bookmarks: loadBookmarks(),
  morseEnabled: false,
  morseText: '',

  directoryStatus: 'idle',
  setDirectoryStatus: (directoryStatus) => set({ directoryStatus }),
  setReceivers: (receivers) => set({ receivers }),
  setActiveReceiver: (activeReceiver) => set({ activeReceiver }),
  setConnectionStatus: (connectionStatus, connectionError = null) =>
    set({ connectionStatus, connectionError }),
  setFrequency: (frequency) => set({ frequency }),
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
  setMorseEnabled: (morseEnabled) => set({ morseEnabled, morseText: '' }),
  setMorseText: (morseText) => set({ morseText }),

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
      waterfallSpeed: 1,
      colorScheme: state.colorScheme,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable */
  }
}
