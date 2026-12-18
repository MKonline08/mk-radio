import { useMemo, useState } from 'react';
import {
  PHONETIC_RU,
  PHONETIC_UK,
  PHRASES,
} from '../data/translate-ru-uk';
import {
  detectLanguage,
  digitGroups,
  englishLine,
  glossText,
  hasCyrillic,
  reverseLookup,
  transliterate,
} from '../services/translate';
import { morseReference } from '../services/morse';
import { useStore } from '../store';
import type { SlavicLanguage } from '../types';

type LanguageChoice = 'auto' | SlavicLanguage;
type Tab = 'translate' | 'compose' | 'alphabet' | 'morse' | 'phrases';

const TABS: { id: Tab; label: string }[] = [
  { id: 'translate', label: 'Translate' },
  { id: 'compose', label: 'English →' },
  { id: 'alphabet', label: 'Spelling alphabet' },
  { id: 'morse', label: 'Cyrillic Morse' },
  { id: 'phrases', label: 'Phrasebook' },
];

export function TranslatorPanel() {
  const morseText = useStore((s) => s.morseText);
  const morseAlphabet = useStore((s) => s.morseAlphabet);
  const setMorseAlphabet = useStore((s) => s.setMorseAlphabet);
  const setTranslatorOpen = useStore((s) => s.setTranslatorOpen);

  const [tab, setTab] = useState<Tab>('translate');
  const [input, setInput] = useState('');
  const [choice, setChoice] = useState<LanguageChoice>('auto');
  const [composeQuery, setComposeQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const detection = useMemo(() => detectLanguage(input), [input]);
  const language: SlavicLanguage = choice === 'auto' ? detection.language : choice;

  const tokens = useMemo(
    () => (input.trim() ? glossText(input, language) : []),
    [input, language]
  );
  const english = useMemo(() => englishLine(tokens), [tokens]);
  const latin = useMemo(
    () => (input.trim() ? transliterate(input, language) : ''),
    [input, language]
  );
  const groups = useMemo(
    () => (input.trim() ? digitGroups(input, language) : []),
    [input, language]
  );
  const composeHits = useMemo(
    () => reverseLookup(composeQuery, language),
    [composeQuery, language]
  );

  const glossed = tokens.filter((t) => !t.literal);
  const known = glossed.filter((t) => t.english !== null).length;
  const coverage = glossed.length > 0 ? Math.round((known / glossed.length) * 100) : 0;

  const copyEnglish = async () => {
    try {
      await navigator.clipboard.writeText(english);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const phonetic = language === 'uk' ? PHONETIC_UK : PHONETIC_RU;

  return (
    <div className="translator-panel">
      <div className="translator-head">
        <span className="translator-title">Russian / Ukrainian translator</span>

        <div className="translator-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`chip ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          className="wf-select"
          value={choice}
          onChange={(e) => setChoice(e.target.value as LanguageChoice)}
          title="Source language"
        >
          <option value="auto">
            Auto{choice === 'auto' && input.trim() ? ` · ${language === 'uk' ? 'UK' : 'RU'}` : ''}
          </option>
          <option value="ru">Russian</option>
          <option value="uk">Ukrainian</option>
        </select>

        <button className="map-close" onClick={() => setTranslatorOpen(false)} title="Close">
          ×
        </button>
      </div>

      {tab === 'translate' && (
        <div className="translator-body">
          <div className="translator-input-col">
            <textarea
              className="translator-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste or type Cyrillic text — a decoded message, a station name, anything you heard spelled out…"
              spellCheck={false}
            />
            <div className="translator-actions">
              <button
                className="wf-btn text"
                onClick={() => setInput(morseText)}
                disabled={!morseText}
                title="Load the text the CW decoder has produced"
              >
                ← CW decoder
              </button>
              <button className="wf-btn text" onClick={() => setInput('')} disabled={!input}>
                Clear
              </button>
              <button
                className="wf-btn text"
                onClick={() => void copyEnglish()}
                disabled={!english}
              >
                {copied ? 'Copied' : 'Copy English'}
              </button>
              <label className="toggle compact" title="Which letters the CW decoder writes">
                <input
                  type="checkbox"
                  checked={morseAlphabet === 'cyrillic'}
                  onChange={(e) => setMorseAlphabet(e.target.checked ? 'cyrillic' : 'latin')}
                />
                <span>CW in Cyrillic</span>
              </label>
            </div>
          </div>

          <div className="translator-output-col">
            {input.trim() === '' ? (
              <div className="empty-note">
                Word-by-word glossing with a built-in shortwave vocabulary. Nothing is sent
                anywhere — the dictionary ships with the app and works offline.
              </div>
            ) : (
              <>
                <div className="translator-line">
                  <span className="translator-label">English</span>
                  <p className="translator-english">{english || '—'}</p>
                </div>

                {groups.length > 0 && (
                  <div className="translator-line">
                    <span className="translator-label">Number groups</span>
                    <p className="translator-digits">{groups.join('  ')}</p>
                  </div>
                )}

                <div className="translator-line">
                  <span className="translator-label">Transliteration</span>
                  <p className="translator-latin">{latin}</p>
                </div>

                <div className="translator-line">
                  <span className="translator-label">
                    Word by word · {coverage}% in dictionary
                  </span>
                  <div className="gloss-grid">
                    {glossed.map((token, i) => (
                      <div key={`${token.source}-${i}`} className={`gloss ${token.english ? '' : 'unknown'}`}>
                        <span className="gloss-source">{token.source}</span>
                        <span className="gloss-latin">{token.latin}</span>
                        <span className="gloss-english">
                          {token.digit ? `${token.digit} · ` : ''}
                          {token.english ?? 'not in dictionary'}
                        </span>
                        {token.matched && <span className="gloss-stem">from {token.matched}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'compose' && (
        <div className="translator-body">
          <div className="translator-input-col">
            <input
              className="search-input"
              value={composeQuery}
              onChange={(e) => setComposeQuery(e.target.value)}
              placeholder="English word or phrase…"
              spellCheck={false}
            />
            <div className="empty-note small">
              Looks the English up in the same vocabulary, in {language === 'uk' ? 'Ukrainian' : 'Russian'}.
              Switch language with the selector above.
            </div>
          </div>
          <div className="translator-output-col">
            {composeHits.length === 0 ? (
              <div className="empty-note">
                {composeQuery.trim().length < 2
                  ? 'Type at least two letters.'
                  : 'No entry for that. The vocabulary covers radio, military, weather and everyday words rather than the whole language.'}
              </div>
            ) : (
              <div className="gloss-grid">
                {composeHits.map((hit, i) => (
                  <div key={`${hit.word}-${i}`} className="gloss">
                    <span className="gloss-source">{hit.word}</span>
                    <span className="gloss-latin">{transliterate(hit.word, language)}</span>
                    <span className="gloss-english">{hit.english}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'alphabet' && (
        <div className="translator-reference">
          <div className="reference-note">
            How {language === 'uk' ? 'Ukrainian' : 'Russian'} operators spell letters out on the
            air — the equivalent of Alpha, Bravo, Charlie.
          </div>
          <div className="phonetic-grid">
            {phonetic.map(([letter, word, roman]) => (
              <div key={letter} className="phonetic-cell">
                <span className="phonetic-letter">{letter}</span>
                <span className="phonetic-word">{word}</span>
                <span className="phonetic-latin">{roman}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'morse' && (
        <div className="translator-reference">
          <div className="reference-note">
            Russian Morse uses the same patterns as Latin Morse, assigned to Cyrillic letters.
            Turn on <strong>CW in Cyrillic</strong> on the Translate tab to have the decoder write
            these instead.
          </div>
          <div className="morse-grid">
            {morseReference('cyrillic').map(([letter, pattern]) => (
              <div key={letter} className="morse-cell">
                <span className="morse-letter">{letter}</span>
                <span className="morse-pattern">{pattern}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'phrases' && (
        <div className="translator-reference">
          <div className="reference-note">
            Set phrases heard in radio traffic. These are matched as whole phrases when they appear
            in text on the Translate tab.
          </div>
          <div className="phrase-list">
            {PHRASES.map((entry, i) => (
              <div key={i} className="phrase-row">
                <span className="phrase-en">{entry.en}</span>
                <span className="phrase-src">
                  {entry.ru && <em>RU</em>}
                  {entry.ru}
                </span>
                <span className="phrase-src">
                  {entry.uk && <em>UK</em>}
                  {entry.uk}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="translator-foot">
        {hasCyrillic(input) && choice === 'auto' && (
          <span>
            Detected {detection.language === 'uk' ? 'Ukrainian' : 'Russian'}
            {detection.confidence > 0 ? ` (${Math.round(detection.confidence * 100)}% of the
            distinguishing letters)` : ''}
          </span>
        )}
        <span className="dim">
          Glossary translation: words and set phrases, not fluent prose. No network, no API key.
        </span>
      </div>
    </div>
  );
}
