export type ReceiverType = 'kiwisdr' | 'websdr' | 'openwebrx';
export type DemodMode = 'am' | 'amn' | 'lsb' | 'usb' | 'cw' | 'cwn' | 'nbfm' | 'iq';

/** Which way new waterfall rows travel: 'up' puts the newest row at the bottom. */
export type WaterfallDirection = 'up' | 'down';

/** Latin Morse, or the Cyrillic (Russian) Morse assignment of the same patterns. */
export type MorseAlphabet = 'latin' | 'cyrillic';

export type SlavicLanguage = 'ru' | 'uk';

export interface Receiver {
  id: string;
  name: string;
  type: ReceiverType;
  url: string;
  port: number;
  location: string;
  country: string;
  lat: number;
  lon: number;
  bands?: string;
  maxUsers?: number;
  users?: number;
  snr?: number;
  antenna?: string;
  online?: boolean;
}

export interface Bookmark {
  id: string;
  name: string;
  frequency: number;
  mode: DemodMode;
  receiverId?: string;
  createdAt: number;
}

export interface Station {
  name: string;
  frequency: number;
  mode: DemodMode;
  category: 'broadcast' | 'numbers' | 'utility' | 'amateur' | 'time' | 'military';
  language?: string;
  country?: string;
  schedule?: string;
  notes?: string;
}

export interface ConnectionState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  receiver: Receiver | null;
  error?: string;
  users?: number;
}

export interface AudioState {
  volume: number;
  muted: boolean;
  recording: boolean;
  squelchEnabled: boolean;
  squelchLevel: number;
  agcEnabled: boolean;
}

export interface TuningState {
  frequency: number;
  mode: DemodMode;
  filterLow: number;
  filterHigh: number;
  zoom: number;
}

export interface WaterfallLine {
  data: Uint8Array;
  timestamp: number;
}

/** One waterfall row plus the span it was measured over. */
export interface SpectrumFrame {
  bins: Uint8Array;
  startKhz: number;
  endKhz: number;
  source: 'receiver' | 'audio';
}

/** A single glossed token produced by the Russian/Ukrainian translator. */
export interface GlossToken {
  /** The word exactly as it appeared in the input. */
  source: string;
  /** Latin transliteration of `source`. */
  latin: string;
  /** English gloss, or null when the word is not in the dictionary. */
  english: string | null;
  /** Dictionary headword the gloss came from, when it differs from `source`. */
  matched?: string;
  /** True for punctuation, digits and other non-Cyrillic runs. */
  literal?: boolean;
  /** Set when the token is a spoken digit, e.g. "семь" -> "7". */
  digit?: string;
}
