export type ReceiverType = 'kiwisdr' | 'websdr' | 'openwebrx';
export type DemodMode = 'am' | 'amn' | 'lsb' | 'usb' | 'cw' | 'cwn' | 'nbfm' | 'iq';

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
