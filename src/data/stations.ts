import { Station } from '../types';

export const stationDatabase: Station[] = [
  // Numbers Stations
  { name: 'UVB-76 "The Buzzer"', frequency: 4625, mode: 'usb', category: 'numbers', country: 'Russia', language: 'Russian', schedule: '24/7', notes: 'Continuous buzzing tone with occasional voice messages' },
  { name: 'The Pip', frequency: 3756, mode: 'usb', category: 'numbers', country: 'Russia', language: 'Russian', schedule: '24/7', notes: 'Continuous pip tone' },
  { name: 'The Squeaky Wheel', frequency: 5473, mode: 'usb', category: 'numbers', country: 'Russia', language: 'Russian', schedule: '24/7', notes: 'Squeaky wheel sound with occasional voice' },
  { name: 'S06s (Russian Man)', frequency: 4310, mode: 'usb', category: 'numbers', country: 'Russia', language: 'Russian', schedule: 'Variable', notes: 'Russian male voice reading numbers' },
  { name: 'E06 Mazielka', frequency: 5340, mode: 'usb', category: 'numbers', country: 'Poland', language: 'English/German', schedule: 'Variable', notes: 'Polish intelligence, various frequencies' },
  { name: 'HM01 Cuban Numbers', frequency: 6855, mode: 'usb', category: 'numbers', country: 'Cuba', language: 'Spanish', schedule: 'Variable', notes: 'Atencion! followed by number groups' },
  { name: 'V02a Czech Lady', frequency: 5097, mode: 'usb', category: 'numbers', country: 'Czech Republic', language: 'Czech', schedule: 'Variable' },
  { name: 'E11 Oblique', frequency: 6840, mode: 'usb', category: 'numbers', country: 'Unknown', language: 'English', schedule: 'Variable' },
  { name: 'M12 Kalliope', frequency: 5782, mode: 'cw', category: 'numbers', country: 'Russia', schedule: 'Variable', notes: 'Morse code numbers station' },
  { name: 'XPA/XPA2', frequency: 5745, mode: 'am', category: 'numbers', country: 'Unknown', schedule: 'Variable', notes: 'Music box melody followed by numbers' },

  // Time Signals
  { name: 'WWV', frequency: 2500, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal from Fort Collins, Colorado' },
  { name: 'WWV', frequency: 5000, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal' },
  { name: 'WWV', frequency: 10000, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal' },
  { name: 'WWV', frequency: 15000, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal' },
  { name: 'WWV', frequency: 20000, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal' },
  { name: 'WWVH', frequency: 2500, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal from Hawaii' },
  { name: 'WWVH', frequency: 5000, mode: 'am', category: 'time', country: 'United States', schedule: '24/7', notes: 'NIST time signal from Hawaii' },
  { name: 'CHU', frequency: 3330, mode: 'am', category: 'time', country: 'Canada', schedule: '24/7', notes: 'NRC time signal from Ottawa' },
  { name: 'CHU', frequency: 7850, mode: 'am', category: 'time', country: 'Canada', schedule: '24/7', notes: 'NRC time signal from Ottawa' },
  { name: 'CHU', frequency: 14670, mode: 'am', category: 'time', country: 'Canada', schedule: '24/7', notes: 'NRC time signal from Ottawa' },
  { name: 'BPM', frequency: 5000, mode: 'am', category: 'time', country: 'China', schedule: '24/7', notes: 'Chinese time signal' },
  { name: 'BPM', frequency: 10000, mode: 'am', category: 'time', country: 'China', schedule: '24/7', notes: 'Chinese time signal' },
  { name: 'RWM', frequency: 4996, mode: 'am', category: 'time', country: 'Russia', schedule: '24/7', notes: 'Russian time signal from Moscow' },
  { name: 'RWM', frequency: 9996, mode: 'am', category: 'time', country: 'Russia', schedule: '24/7', notes: 'Russian time signal from Moscow' },
  { name: 'RWM', frequency: 14996, mode: 'am', category: 'time', country: 'Russia', schedule: '24/7', notes: 'Russian time signal from Moscow' },
  { name: 'JJY', frequency: 8000, mode: 'am', category: 'time', country: 'Japan', schedule: '24/7', notes: 'Japanese time signal' },
  { name: 'DCF77', frequency: 77.5, mode: 'cw', category: 'time', country: 'Germany', schedule: '24/7', notes: 'German LF time signal (77.5 kHz)' },

  // International Broadcasters
  { name: 'BBC World Service', frequency: 5875, mode: 'am', category: 'broadcast', country: 'United Kingdom', language: 'English', notes: 'Various frequencies and schedules' },
  { name: 'BBC World Service', frequency: 6195, mode: 'am', category: 'broadcast', country: 'United Kingdom', language: 'English' },
  { name: 'BBC World Service', frequency: 9410, mode: 'am', category: 'broadcast', country: 'United Kingdom', language: 'English' },
  { name: 'BBC World Service', frequency: 12095, mode: 'am', category: 'broadcast', country: 'United Kingdom', language: 'English' },
  { name: 'Voice of America', frequency: 6080, mode: 'am', category: 'broadcast', country: 'United States', language: 'English' },
  { name: 'Voice of America', frequency: 9760, mode: 'am', category: 'broadcast', country: 'United States', language: 'English' },
  { name: 'Voice of America', frequency: 15580, mode: 'am', category: 'broadcast', country: 'United States', language: 'English' },
  { name: 'Radio China International', frequency: 9570, mode: 'am', category: 'broadcast', country: 'China', language: 'English' },
  { name: 'Radio China International', frequency: 11790, mode: 'am', category: 'broadcast', country: 'China', language: 'English' },
  { name: 'NHK World Radio Japan', frequency: 6090, mode: 'am', category: 'broadcast', country: 'Japan', language: 'English' },
  { name: 'NHK World Radio Japan', frequency: 9560, mode: 'am', category: 'broadcast', country: 'Japan', language: 'Japanese' },
  { name: 'Deutsche Welle', frequency: 6075, mode: 'am', category: 'broadcast', country: 'Germany', language: 'German' },
  { name: 'All India Radio', frequency: 9950, mode: 'am', category: 'broadcast', country: 'India', language: 'English' },
  { name: 'All India Radio', frequency: 11620, mode: 'am', category: 'broadcast', country: 'India', language: 'Hindi' },
  { name: 'Radio Romania International', frequency: 7220, mode: 'am', category: 'broadcast', country: 'Romania', language: 'English' },
  { name: 'Radio Romania International', frequency: 9790, mode: 'am', category: 'broadcast', country: 'Romania', language: 'English' },
  { name: 'Radio Havana Cuba', frequency: 6000, mode: 'am', category: 'broadcast', country: 'Cuba', language: 'English' },
  { name: 'Radio Havana Cuba', frequency: 6060, mode: 'am', category: 'broadcast', country: 'Cuba', language: 'English' },
  { name: 'Radio Exterior de España', frequency: 9690, mode: 'am', category: 'broadcast', country: 'Spain', language: 'Spanish' },
  { name: 'KBS World Radio', frequency: 9770, mode: 'am', category: 'broadcast', country: 'South Korea', language: 'English' },
  { name: 'Voice of Turkey', frequency: 9830, mode: 'am', category: 'broadcast', country: 'Turkey', language: 'English' },
  { name: 'Radio Australia', frequency: 9580, mode: 'am', category: 'broadcast', country: 'Australia', language: 'English' },
  { name: 'Radio New Zealand Pacific', frequency: 11725, mode: 'am', category: 'broadcast', country: 'New Zealand', language: 'English' },
  { name: 'Voice of Russia', frequency: 7260, mode: 'am', category: 'broadcast', country: 'Russia', language: 'English' },
  { name: 'Radio Ukraine International', frequency: 5840, mode: 'am', category: 'broadcast', country: 'Ukraine', language: 'Ukrainian' },

  // Utility Stations
  { name: 'VOLMET Shannon', frequency: 3413, mode: 'usb', category: 'utility', country: 'Ireland', language: 'English', schedule: '24/7', notes: 'Aviation weather broadcasts' },
  { name: 'VOLMET Shannon', frequency: 5505, mode: 'usb', category: 'utility', country: 'Ireland', language: 'English', schedule: '24/7' },
  { name: 'VOLMET Shannon', frequency: 8957, mode: 'usb', category: 'utility', country: 'Ireland', language: 'English', schedule: '24/7' },
  { name: 'VOLMET New York', frequency: 6604, mode: 'usb', category: 'utility', country: 'United States', language: 'English', schedule: '24/7', notes: 'Aviation weather' },
  { name: 'VOLMET New York', frequency: 10051, mode: 'usb', category: 'utility', country: 'United States', language: 'English', schedule: '24/7' },
  { name: 'NAA Cutler VLF', frequency: 24.0, mode: 'cw', category: 'military', country: 'United States', notes: 'US Navy VLF transmitter' },
  { name: 'GBR Rugby VLF', frequency: 16.0, mode: 'cw', category: 'military', country: 'United Kingdom', notes: 'Royal Navy VLF' },
  { name: 'NDB Beacons (various)', frequency: 320, mode: 'am', category: 'utility', notes: 'Non-directional beacons 190-535 kHz' },

  // Amateur Radio Band Segments
  { name: '160m Band CW', frequency: 1810, mode: 'cw', category: 'amateur', notes: 'Amateur 160m CW segment' },
  { name: '160m Band SSB', frequency: 1900, mode: 'lsb', category: 'amateur', notes: 'Amateur 160m SSB segment' },
  { name: '80m Band CW', frequency: 3500, mode: 'cw', category: 'amateur', notes: 'Amateur 80m CW segment' },
  { name: '80m Band SSB', frequency: 3700, mode: 'lsb', category: 'amateur', notes: 'Amateur 80m SSB segment' },
  { name: '40m Band CW', frequency: 7000, mode: 'cw', category: 'amateur', notes: 'Amateur 40m CW segment' },
  { name: '40m Band SSB', frequency: 7100, mode: 'lsb', category: 'amateur', notes: 'Amateur 40m SSB segment' },
  { name: '30m Band CW/Digital', frequency: 10100, mode: 'cw', category: 'amateur', notes: 'Amateur 30m CW/Digital' },
  { name: '20m Band CW', frequency: 14000, mode: 'cw', category: 'amateur', notes: 'Amateur 20m CW segment' },
  { name: '20m Band SSB', frequency: 14200, mode: 'usb', category: 'amateur', notes: 'Amateur 20m SSB segment' },
  { name: '17m Band SSB', frequency: 18130, mode: 'usb', category: 'amateur', notes: 'Amateur 17m SSB' },
  { name: '15m Band CW', frequency: 21000, mode: 'cw', category: 'amateur', notes: 'Amateur 15m CW segment' },
  { name: '15m Band SSB', frequency: 21200, mode: 'usb', category: 'amateur', notes: 'Amateur 15m SSB segment' },
  { name: '12m Band SSB', frequency: 24930, mode: 'usb', category: 'amateur', notes: 'Amateur 12m SSB' },
  { name: '10m Band CW', frequency: 28000, mode: 'cw', category: 'amateur', notes: 'Amateur 10m CW segment' },
  { name: '10m Band SSB', frequency: 28400, mode: 'usb', category: 'amateur', notes: 'Amateur 10m SSB segment' },
];

export const bandPlan = [
  { name: 'VLF', start: 3, end: 30, color: '#8b5cf6' },
  { name: 'LF', start: 30, end: 300, color: '#6366f1' },
  { name: 'MF', start: 300, end: 3000, color: '#3b82f6' },
  { name: 'HF', start: 3000, end: 30000, color: '#06b6d4' },
];

export function searchStations(query: string): Station[] {
  const q = query.toLowerCase();
  return stationDatabase.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.category.includes(q) ||
    (s.country && s.country.toLowerCase().includes(q)) ||
    (s.language && s.language.toLowerCase().includes(q)) ||
    (s.notes && s.notes.toLowerCase().includes(q)) ||
    s.frequency.toString().includes(q)
  );
}
