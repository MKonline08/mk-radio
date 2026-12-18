import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import type { DemodMode } from '../types';

const MODES: { id: DemodMode; label: string; hint: string }[] = [
  { id: 'am', label: 'AM', hint: 'Amplitude modulation — shortwave broadcast' },
  { id: 'amn', label: 'AMN', hint: 'Narrow AM' },
  { id: 'lsb', label: 'LSB', hint: 'Lower sideband — below 10 MHz amateur' },
  { id: 'usb', label: 'USB', hint: 'Upper sideband — above 10 MHz, utility' },
  { id: 'cw', label: 'CW', hint: 'Morse code' },
  { id: 'cwn', label: 'CWN', hint: 'Narrow CW' },
  { id: 'nbfm', label: 'FM', hint: 'Narrowband FM' },
];

const STEPS = [0.01, 0.1, 1, 5, 9, 10, 100, 1000];

interface Props {
  onTune: (frequency: number) => void;
  onModeChange: (mode: DemodMode) => void;
}

export function ControlPanel({ onTune, onModeChange }: Props) {
  const frequency = useStore((s) => s.frequency);
  const mode = useStore((s) => s.mode);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const addBookmark = useStore((s) => s.addBookmark);
  const activeReceiver = useStore((s) => s.activeReceiver);
  const maxFreqKhz = useStore((s) => s.maxFreqKhz);

  const [draft, setDraft] = useState(frequency.toFixed(2));
  const [step, setStep] = useState(1);
  const [editing, setEditing] = useState(false);
  const freqBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editing) setDraft(frequency.toFixed(2));
  }, [frequency, editing]);

  const commit = () => {
    const parsed = parseFloat(draft.replace(/,/g, ''));
    setEditing(false);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= maxFreqKhz) {
      onTune(parsed);
    } else {
      setDraft(frequency.toFixed(2));
    }
  };

  const nudge = (direction: number) => {
    const next = Math.round((frequency + direction * step) * 100) / 100;
    if (next > 0 && next <= maxFreqKhz) onTune(next);
  };

  // React binds wheel listeners passively, which makes preventDefault throw a
  // console error, so this one is bound by hand.
  useEffect(() => {
    const el = freqBoxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const next = Math.round((frequency + (e.deltaY < 0 ? 1 : -1) * step) * 100) / 100;
      if (next > 0 && next <= maxFreqKhz) onTune(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [frequency, step, maxFreqKhz, onTune]);

  const saveBookmark = () => {
    const name = window.prompt('Bookmark name:', `${frequency.toFixed(2)} kHz ${mode.toUpperCase()}`);
    if (name) {
      addBookmark({ name, frequency, mode, receiverId: activeReceiver?.id });
    }
  };

  const disabled = connectionStatus !== 'connected';

  return (
    <div className="control-panel">
      <div className="freq-block">
        <div className="freq-display" ref={freqBoxRef}>
          <input
            className="freq-input"
            value={draft}
            onChange={(e) => {
              setEditing(true);
              setDraft(e.target.value);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                nudge(1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                nudge(-1);
              } else if (e.key === 'Escape') {
                setEditing(false);
                setDraft(frequency.toFixed(2));
                e.currentTarget.blur();
              }
            }}
            spellCheck={false}
            inputMode="decimal"
            aria-label="Tuned frequency in kilohertz"
          />
          <span className="freq-unit">kHz</span>
        </div>
        <div className="freq-sub">{(frequency / 1000).toFixed(4)} MHz</div>
      </div>

      <div className="control-group">
        <label className="control-label">Tuning step</label>
        <div className="step-row">
          <button className="nudge-btn" onClick={() => nudge(-1)} title="Step down">−</button>
          <select
            className="step-select"
            value={step}
            onChange={(e) => setStep(parseFloat(e.target.value))}
          >
            {STEPS.map((s) => (
              <option key={s} value={s}>
                {s < 1 ? `${(s * 1000).toFixed(0)} Hz` : `${s} kHz`}
              </option>
            ))}
          </select>
          <button className="nudge-btn" onClick={() => nudge(1)} title="Step up">+</button>
        </div>
      </div>

      <div className="control-group mode-group">
        <label className="control-label">Mode</label>
        <div className="mode-grid">
          {MODES.map((m) => (
            <button
              key={m.id}
              className={`mode-btn ${mode === m.id ? 'active' : ''}`}
              onClick={() => onModeChange(m.id)}
              title={m.hint}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <label className="control-label">Actions</label>
        <div className="action-row">
          <button className="action-btn" onClick={saveBookmark} disabled={disabled} title="Save this frequency">
            ★ Bookmark
          </button>
        </div>
      </div>
    </div>
  );
}
