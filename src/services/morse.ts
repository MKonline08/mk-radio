import type { MorseAlphabet } from '../types';

/** Patterns shared by both alphabets: digits, punctuation and prosigns. */
const SHARED_TABLE: Record<string, string> = {
  '-----': '0', '.----': '1', '..---': '2', '...--': '3', '....-': '4',
  '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9',
  '.-.-.-': '.', '--..--': ',', '..--..': '?', '-..-.': '/', '-....-': '-',
  '-.--.': '(', '-.--.-': ')', '.-...': '&', '---...': ':', '-.-.-.': ';',
  '-...-': '=', '.-.-.': '+', '.--.-.': '@', '.----.': "'", '.-..-.': '"',
  '...-..-': '$', '..--.-': '_', '...-.-': '<SK>', '-.-.-': '<KA>',
  '....-.': '<SN>', '-.--.--': '<KN>',
};

const LATIN_TABLE: Record<string, string> = {
  ...SHARED_TABLE,
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F',
  '--.': 'G', '....': 'H', '..': 'I', '.---': 'J', '-.-': 'K', '.-..': 'L',
  '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R',
  '...': 'S', '-': 'T', '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X',
  '-.--': 'Y', '--..': 'Z',
  '.-.-': '<AA>',
};

/**
 * Russian Morse ("русская азбука Морзе") assigns the same dot/dash patterns to
 * Cyrillic letters. A Russian operator sending Я keys `.-.-`, which a Latin
 * table cannot represent at all — hence the second table rather than a
 * transliteration of the first.
 */
const CYRILLIC_TABLE: Record<string, string> = {
  ...SHARED_TABLE,
  '.-': 'А', '-...': 'Б', '.--': 'В', '--.': 'Г', '-..': 'Д', '.': 'Е',
  '...-': 'Ж', '--..': 'З', '..': 'И', '.---': 'Й', '-.-': 'К', '.-..': 'Л',
  '--': 'М', '-.': 'Н', '---': 'О', '.--.': 'П', '.-.': 'Р', '...': 'С',
  '-': 'Т', '..-': 'У', '..-.': 'Ф', '....': 'Х', '-.-.': 'Ц', '---.': 'Ч',
  '----': 'Ш', '--.-': 'Щ', '-..-': 'Ь', '-.--': 'Ы', '..-..': 'Э',
  '..--': 'Ю', '.-.-': 'Я',
};

export const MORSE_TABLES: Record<MorseAlphabet, Record<string, string>> = {
  latin: LATIN_TABLE,
  cyrillic: CYRILLIC_TABLE,
};

/** Letter -> pattern, for the reference table in the translator panel. */
export function morseReference(alphabet: MorseAlphabet): [string, string][] {
  const table = MORSE_TABLES[alphabet];
  const pairs: [string, string][] = [];
  for (const [pattern, letter] of Object.entries(table)) {
    if (letter.length === 1) pairs.push([letter, pattern]);
  }
  // Letters, then digits, then punctuation — the order someone reads a CW
  // table in. Plain localeCompare would lead with the punctuation marks.
  const rank = (ch: string) => (/\p{L}/u.test(ch) ? 0 : /[0-9]/.test(ch) ? 1 : 2);
  const locale = alphabet === 'cyrillic' ? 'ru' : 'en';
  return pairs.sort(
    (a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], locale)
  );
}

interface Pulse {
  on: boolean;
  duration: number;
}

/**
 * Envelope-following CW decoder. Tracks energy in the audio passband, adapts a
 * threshold to the noise floor, then classifies mark/space runs against a dot
 * length estimated from the signal itself (no fixed WPM assumption).
 */
export class MorseDecoder {
  private pulses: Pulse[] = [];
  private currentOn = false;
  private currentStart = 0;
  private dotLength = 60; // ms, adapts as pulses arrive
  private noiseFloor = 0;
  private peakLevel = 0;
  private pending = '';
  private output = '';
  private lastSampleTime = 0;
  private table: Record<string, string> = LATIN_TABLE;
  private alphabet: MorseAlphabet = 'latin';

  setAlphabet(alphabet: MorseAlphabet): void {
    if (alphabet === this.alphabet) return;
    this.alphabet = alphabet;
    this.table = MORSE_TABLES[alphabet];
    this.pending = '';
    this.output = '';
  }

  get currentAlphabet(): MorseAlphabet {
    return this.alphabet;
  }

  /** Feed one spectrum frame. `bins` is byte FFT magnitude data. */
  process(bins: Uint8Array, sampleRate: number, fftSize: number, timeMs: number): void {
    // CW tones land between roughly 400-1000 Hz after demodulation.
    const binHz = sampleRate / fftSize;
    const lo = Math.max(1, Math.floor(400 / binHz));
    const hi = Math.min(bins.length - 1, Math.ceil(1000 / binHz));

    let peak = 0;
    for (let i = lo; i <= hi; i++) if (bins[i] > peak) peak = bins[i];

    // Noise floor from the region above the CW window.
    let noiseSum = 0;
    let noiseCount = 0;
    for (let i = hi + 1; i < Math.min(bins.length, hi + 60); i++) {
      noiseSum += bins[i];
      noiseCount++;
    }
    const noise = noiseCount > 0 ? noiseSum / noiseCount : 0;

    this.noiseFloor = this.noiseFloor * 0.95 + noise * 0.05;
    this.peakLevel = Math.max(this.peakLevel * 0.995, peak);

    const threshold = this.noiseFloor + Math.max(12, (this.peakLevel - this.noiseFloor) * 0.4);
    const on = peak > threshold;

    if (this.lastSampleTime === 0) {
      this.lastSampleTime = timeMs;
      this.currentStart = timeMs;
      this.currentOn = on;
      return;
    }
    this.lastSampleTime = timeMs;

    if (on !== this.currentOn) {
      const duration = timeMs - this.currentStart;
      if (duration >= 10) {
        this.pulses.push({ on: this.currentOn, duration });
        if (this.pulses.length > 200) this.pulses.shift();
        this.adaptTiming();
        this.consume({ on: this.currentOn, duration });
      }
      this.currentOn = on;
      this.currentStart = timeMs;
    } else if (!on && timeMs - this.currentStart > this.dotLength * 7) {
      // Long silence: flush any pending symbol and insert a word break.
      this.flushSymbol();
      if (this.output.length > 0 && !this.output.endsWith(' ')) this.output += ' ';
      this.currentStart = timeMs;
    }
  }

  private adaptTiming(): void {
    const marks = this.pulses.filter(p => p.on && p.duration < 500).map(p => p.duration);
    if (marks.length < 6) return;

    const sorted = [...marks].sort((a, b) => a - b);
    // Dots dominate normal text; take a low percentile as the dot estimate.
    const estimate = sorted[Math.floor(sorted.length * 0.3)];
    if (estimate > 15 && estimate < 400) {
      this.dotLength = this.dotLength * 0.8 + estimate * 0.2;
    }
  }

  private consume(pulse: Pulse): void {
    const units = pulse.duration / this.dotLength;

    if (pulse.on) {
      this.pending += units < 2 ? '.' : '-';
      if (this.pending.length > 8) this.flushSymbol();
    } else if (units >= 2 && units < 5) {
      this.flushSymbol();
    } else if (units >= 5) {
      this.flushSymbol();
      if (this.output.length > 0 && !this.output.endsWith(' ')) this.output += ' ';
    }
  }

  private flushSymbol(): void {
    if (!this.pending) return;
    this.output += this.table[this.pending] ?? '';
    this.pending = '';
    if (this.output.length > 2000) this.output = this.output.slice(-1500);
  }

  get text(): string {
    return this.output;
  }

  get wpm(): number {
    // PARIS standard: one dot unit = 1200 ms / WPM.
    return Math.round(1200 / Math.max(this.dotLength, 1));
  }

  reset(): void {
    this.pulses = [];
    this.pending = '';
    this.output = '';
    this.currentOn = false;
    this.currentStart = 0;
    this.lastSampleTime = 0;
    this.dotLength = 60;
    this.noiseFloor = 0;
    this.peakLevel = 0;
  }
}
