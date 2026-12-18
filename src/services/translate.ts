import {
  DIGITS,
  PHRASES,
  RU_DICT,
  RU_SUFFIXES,
  TRANSLIT_RU,
  TRANSLIT_UK,
  UK_DICT,
  UK_SUFFIXES,
} from '../data/translate-ru-uk';
import type { GlossToken, SlavicLanguage } from '../types';

const CYRILLIC = /[Ѐ-ӿ]/;
const APOSTROPHES = /[’ʼ՚`´]/g;

export function hasCyrillic(text: string): boolean {
  return CYRILLIC.test(text);
}

function normalize(word: string): string {
  return word.toLowerCase().replace(APOSTROPHES, "'");
}

/** Russian ё and е are freely interchanged on the air and in print. */
function foldYo(word: string): string {
  return word.replace(/ё/g, 'е');
}

export interface Detection {
  language: SlavicLanguage;
  /** 0..1 — how clearly the text picked one language over the other. */
  confidence: number;
}

/**
 * Picks Russian or Ukrainian.
 *
 * Alphabet is the strongest signal: і, ї, є and ґ exist only in Ukrainian,
 * while ы, ъ, э and ё exist only in Russian. Where neither appears the two
 * dictionaries vote.
 */
export function detectLanguage(text: string): Detection {
  const ukLetters = (text.match(/[іїєґ]/gi) ?? []).length;
  const ruLetters = (text.match(/[ыъэё]/gi) ?? []).length;

  if (ukLetters || ruLetters) {
    const total = ukLetters + ruLetters;
    return ukLetters >= ruLetters
      ? { language: 'uk', confidence: ukLetters / total }
      : { language: 'ru', confidence: ruLetters / total };
  }

  let ru = 0;
  let uk = 0;
  for (const word of words(text)) {
    const key = normalize(word);
    if (RU_DICT[foldYo(key)]) ru++;
    if (UK_DICT[key]) uk++;
  }
  const total = ru + uk;
  if (total === 0) return { language: 'ru', confidence: 0 };
  return ru >= uk ? { language: 'ru', confidence: ru / total } : { language: 'uk', confidence: uk / total };
}

/** Spoken digit for one word, if it is one. */
function digitFor(word: string, language: SlavicLanguage): string | undefined {
  return DIGITS[language][foldYo(normalize(word))];
}

function words(text: string): string[] {
  return text.split(/[^\p{L}\p{N}'’ʼ-]+/u).filter(Boolean);
}

export function transliterate(text: string, language: SlavicLanguage): string {
  const table = language === 'uk' ? TRANSLIT_UK : TRANSLIT_RU;
  let out = '';
  for (const char of text) {
    const lower = char.toLowerCase();
    const mapped = table[lower];
    if (mapped === undefined) {
      out += char;
      continue;
    }
    if (char === lower || mapped === '') {
      out += mapped;
    } else {
      // Keep the case of the original letter on multi-letter mappings.
      out += mapped.length > 1
        ? mapped[0].toUpperCase() + mapped.slice(1)
        : mapped.toUpperCase();
    }
  }
  return out;
}

interface WordHit {
  english: string;
  matched: string;
}

/** Dictionary lookup with light suffix stripping, then the sister language. */
function lookupWord(word: string, language: SlavicLanguage): WordHit | null {
  const primary = language === 'uk' ? UK_DICT : RU_DICT;
  const secondary = language === 'uk' ? RU_DICT : UK_DICT;
  const suffixes = language === 'uk' ? UK_SUFFIXES : RU_SUFFIXES;

  const forms = [normalize(word)];
  const folded = foldYo(forms[0]);
  if (folded !== forms[0]) forms.push(folded);

  for (const form of forms) {
    const direct = primary[form];
    if (direct) return { english: direct, matched: form };
  }

  for (const form of forms) {
    if (form.length < 4) continue;
    for (const suffix of suffixes) {
      if (form.length - suffix.length < 3 || !form.endsWith(suffix)) continue;
      const stem = form.slice(0, form.length - suffix.length);
      const hit = primary[stem];
      if (hit) return { english: hit, matched: stem };
      // Many stems only differ by a final soft sign or vowel.
      const hitSoft = primary[`${stem}ь`] ?? primary[`${stem}а`] ?? primary[`${stem}я`];
      if (hitSoft) return { english: hitSoft, matched: stem };
    }
  }

  // The two languages share a great deal of vocabulary; a cross-hit is still
  // worth showing, and the matched headword makes the source obvious.
  for (const form of forms) {
    const cross = secondary[form];
    if (cross) return { english: cross, matched: form };
  }

  return null;
}

/** Phrase lookup table, keyed by the normalised phrase. */
const PHRASE_INDEX: Record<SlavicLanguage, Map<string, string>> = {
  ru: new Map(),
  uk: new Map(),
};
let longestPhrase = 1;

for (const entry of PHRASES) {
  for (const language of ['ru', 'uk'] as SlavicLanguage[]) {
    const source = entry[language];
    if (!source) continue;
    const key = foldYo(normalize(source));
    PHRASE_INDEX[language].set(key, entry.en);
    longestPhrase = Math.max(longestPhrase, key.split(' ').length);
  }
}

/**
 * Glosses a block of Cyrillic text.
 *
 * Set phrases are matched first and kept as single tokens; everything else is
 * looked up word by word. Non-Cyrillic runs — digits, callsigns, punctuation —
 * are passed through untouched so a message keeps its shape.
 */
export function glossText(text: string, language: SlavicLanguage): GlossToken[] {
  const tokens: GlossToken[] = [];
  const parts = text.split(/([^\p{L}\p{N}'’ʼ-]+)/u);

  // Index of word parts, so phrases can span the separators between them.
  const wordIndexes: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] && /[\p{L}\p{N}]/u.test(parts[i])) wordIndexes.push(i);
  }

  const phrases = PHRASE_INDEX[language];
  const consumed = new Set<number>();
  const phraseAt = new Map<number, { english: string; through: number }>();

  for (let w = 0; w < wordIndexes.length; w++) {
    if (consumed.has(w)) continue;
    for (let n = Math.min(longestPhrase, wordIndexes.length - w); n >= 2; n--) {
      const slice: string[] = [];
      for (let k = 0; k < n; k++) slice.push(foldYo(normalize(parts[wordIndexes[w + k]])));
      const english = phrases.get(slice.join(' '));
      if (english) {
        phraseAt.set(w, { english, through: w + n - 1 });
        for (let k = 0; k < n; k++) consumed.add(w + k);
        break;
      }
    }
  }

  let wordCursor = 0;
  let skipUntilPart = -1;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i <= skipUntilPart) continue;

    const isWord = /[\p{L}\p{N}]/u.test(part);
    if (!isWord) {
      tokens.push({ source: part, latin: part, english: null, literal: true });
      continue;
    }

    const phrase = phraseAt.get(wordCursor);
    if (phrase) {
      const lastPart = wordIndexes[phrase.through];
      const source = parts.slice(i, lastPart + 1).join('');
      tokens.push({
        source,
        latin: transliterate(source, language),
        english: phrase.english,
        matched: foldYo(normalize(source)),
      });
      wordCursor = phrase.through + 1;
      skipUntilPart = lastPart;
      continue;
    }

    wordCursor += 1;

    if (!hasCyrillic(part)) {
      tokens.push({ source: part, latin: part, english: null, literal: true });
      continue;
    }

    const digit = digitFor(part, language);
    const hit = lookupWord(part, language);
    tokens.push({
      source: part,
      latin: transliterate(part, language),
      english: hit?.english ?? null,
      matched: hit && hit.matched !== normalize(part) && hit.matched !== foldYo(normalize(part))
        ? hit.matched
        : undefined,
      digit,
    });
  }

  return tokens;
}

/** A single line of English, with unknown words left in transliteration. */
export function englishLine(tokens: GlossToken[]): string {
  const out: string[] = [];
  for (const token of tokens) {
    if (token.literal) {
      const trimmed = token.source.replace(/\s+/g, ' ');
      if (/[.,!?;:]/.test(trimmed)) out.push(trimmed.trim());
      continue;
    }
    out.push(token.english ?? `[${token.latin}]`);
  }
  return out
    .join(' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

/**
 * Pulls number groups out of spoken digits.
 *
 * Numbers stations read traffic as groups of single digits, so "два ноль семь
 * пять" is 2075 rather than four separate words.
 */
export function digitGroups(text: string, language: SlavicLanguage): string[] {
  const groups: string[] = [];
  let current = '';

  for (const word of words(text)) {
    const digit = digitFor(word, language);
    if (digit !== undefined) {
      current += digit;
      continue;
    }
    if (current) {
      groups.push(current);
      current = '';
    }
  }
  if (current) groups.push(current);
  // A lone digit is almost always a quantity in running speech; traffic read as
  // digits comes in groups, so single digits are left out.
  return groups.filter((group) => group.length > 1);
}

export interface ReverseHit {
  word: string;
  english: string;
}

/** English -> Russian/Ukrainian, for composing rather than reading. */
export function reverseLookup(query: string, language: SlavicLanguage): ReverseHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const dict = language === 'uk' ? UK_DICT : RU_DICT;
  const exact: ReverseHit[] = [];
  const partial: ReverseHit[] = [];

  for (const [word, english] of Object.entries(dict)) {
    if (!english) continue;
    const lower = english.toLowerCase();
    if (lower === q || lower.split(/\s*\/\s*/).includes(q)) {
      exact.push({ word, english });
    } else if (lower.includes(q)) {
      partial.push({ word, english });
    }
    if (exact.length + partial.length > 60) break;
  }

  for (const entry of PHRASES) {
    const source = entry[language];
    if (!source) continue;
    const lower = entry.en.toLowerCase();
    if (lower === q) exact.push({ word: source, english: entry.en });
    else if (lower.includes(q)) partial.push({ word: source, english: entry.en });
  }

  return [...exact, ...partial].slice(0, 24);
}
