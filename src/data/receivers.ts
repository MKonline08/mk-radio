import { Receiver } from '../types';

/**
 * Receivers that are not in the KiwiSDR directory.
 *
 * KiwiSDR entries are fetched live at startup (see services/directory.ts) —
 * public receivers appear and disappear constantly, so hard-coding them goes
 * stale quickly. These two protocols have no equivalent live index, and both
 * are long-running institutional installations.
 */
export const staticReceivers: Receiver[] = [
  {
    id: 'twente-websdr',
    name: 'University of Twente',
    type: 'websdr',
    url: 'websdr.ewi.utwente.nl',
    port: 8901,
    location: 'Enschede',
    country: 'Netherlands',
    lat: 52.2215,
    lon: 6.8937,
    bands: '0-29000 kHz',
    antenna: 'Mini-Whip',
  },
  {
    id: 'websdr-hackgreen',
    name: 'Hack Green Secret Nuclear Bunker',
    type: 'websdr',
    url: 'hackgreensdr.org',
    port: 8901,
    location: 'Nantwich, Cheshire',
    country: 'United Kingdom',
    lat: 53.0,
    lon: -2.56,
    bands: '0-30000 kHz',
  },
  {
    id: 'websdr-jo32',
    name: 'WebSDR JO32KF',
    type: 'websdr',
    url: 'websdr.datasloth.net',
    port: 8901,
    location: 'Apeldoorn',
    country: 'Netherlands',
    lat: 52.21,
    lon: 5.96,
    bands: 'HF',
  },
];

export const defaultReceivers = staticReceivers;

export function getReceiverById(id: string): Receiver | undefined {
  return staticReceivers.find((r) => r.id === id);
}
