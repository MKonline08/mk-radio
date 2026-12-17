import { invoke } from '@tauri-apps/api/core';
import type { Receiver } from '../types';

interface DirectoryEntry {
  id: string;
  name: string;
  host: string;
  port: number;
  location: string;
  lat: number;
  lon: number;
  users: number;
  users_max: number;
  bands: string;
  antenna: string;
  snr: number;
}

/** Strips the decorative hardware glyphs operators put in directory names. */
function cleanName(raw: string): string {
  const name = raw.split('|')[0].trim();
  return (name || raw).replace(/\s+/g, ' ').slice(0, 60);
}

function splitLocation(loc: string): { location: string; country: string } {
  const parts = loc.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { location: 'Unknown', country: '' };
  if (parts.length === 1) return { location: parts[0], country: '' };
  return { location: parts.slice(0, -1).join(', '), country: parts[parts.length - 1] };
}

export async function fetchLiveReceivers(): Promise<Receiver[]> {
  const entries = await invoke<DirectoryEntry[]>('fetch_directory');

  return entries.map((e) => {
    const { location, country } = splitLocation(e.location);
    return {
      id: `kiwi-${e.id || `${e.host}:${e.port}`}`,
      name: cleanName(e.name),
      type: 'kiwisdr' as const,
      url: e.host,
      port: e.port,
      location,
      country,
      lat: e.lat,
      lon: e.lon,
      bands: e.bands,
      antenna: e.antenna,
      maxUsers: e.users_max,
      users: e.users,
      snr: e.snr,
      online: e.users < e.users_max,
    };
  });
}
