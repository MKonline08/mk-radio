import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { audioEngine } from '../services/audio-engine';

interface Props {
  onToggleRecording: () => void;
}

export function AudioControls({ onToggleRecording }: Props) {
  const volume = useStore((s) => s.volume);
  const muted = useStore((s) => s.muted);
  const recording = useStore((s) => s.recording);
  const agcEnabled = useStore((s) => s.agcEnabled);
  const squelchLevel = useStore((s) => s.squelchLevel);
  const morseEnabled = useStore((s) => s.morseEnabled);
  const colorScheme = useStore((s) => s.colorScheme);
  const connectionStatus = useStore((s) => s.connectionStatus);

  const setVolume = useStore((s) => s.setVolume);
  const setMuted = useStore((s) => s.setMuted);
  const setAgcEnabled = useStore((s) => s.setAgcEnabled);
  const setSquelchLevel = useStore((s) => s.setSquelchLevel);
  const setMorseEnabled = useStore((s) => s.setMorseEnabled);
  const setColorScheme = useStore((s) => s.setColorScheme);

  const [elapsed, setElapsed] = useState(0);
  const [bufferHealth, setBufferHealth] = useState(0);

  useEffect(() => {
    if (!recording) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [recording]);

  useEffect(() => {
    const id = window.setInterval(() => setBufferHealth(audioEngine.bufferLead), 500);
    return () => window.clearInterval(id);
  }, []);

  const disabled = connectionStatus !== 'connected';
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="audio-controls">
      <div className="audio-row">
        <button
          className={`icon-btn ${muted ? 'muted' : ''}`}
          onClick={() => setMuted(!muted)}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? '🔇' : volume > 0.5 ? '🔊' : '🔉'}
        </button>
        <input
          className="volume-slider"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          aria-label="Volume"
        />
        <span className="volume-value">{Math.round(volume * 100)}</span>
      </div>

      <div className="audio-row">
        <button
          className={`record-btn ${recording ? 'recording' : ''}`}
          onClick={onToggleRecording}
          disabled={disabled && !recording}
        >
          <span className="record-dot" />
          {recording ? `Stop · ${mm}:${ss}` : 'Record'}
        </button>
      </div>

      <div className="toggle-row">
        <label className="toggle">
          <input
            type="checkbox"
            checked={agcEnabled}
            onChange={(e) => setAgcEnabled(e.target.checked)}
          />
          <span>AGC</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={morseEnabled}
            onChange={(e) => setMorseEnabled(e.target.checked)}
          />
          <span>CW decode</span>
        </label>
      </div>

      <div className="slider-row">
        <label className="control-label">Squelch</label>
        <input
          type="range"
          min={0}
          max={100}
          value={squelchLevel}
          onChange={(e) => setSquelchLevel(parseInt(e.target.value, 10))}
          className="volume-slider"
        />
        <span className="volume-value">{squelchLevel || 'off'}</span>
      </div>

      <div className="slider-row">
        <label className="control-label">Palette</label>
        <select
          className="step-select wide"
          value={colorScheme}
          onChange={(e) => setColorScheme(e.target.value as typeof colorScheme)}
        >
          <option value="classic">Classic</option>
          <option value="thermal">Thermal</option>
          <option value="viridis">Viridis</option>
        </select>
      </div>

      <div className="buffer-row" title="Audio buffered ahead of playback">
        <span className="control-label">Buffer</span>
        <div className="buffer-track">
          <div
            className={`buffer-fill ${bufferHealth < 0.05 ? 'low' : bufferHealth > 0.6 ? 'high' : ''}`}
            style={{ width: `${Math.min(100, (bufferHealth / 0.75) * 100)}%` }}
          />
        </div>
        <span className="volume-value">{(bufferHealth * 1000).toFixed(0)}ms</span>
      </div>
    </div>
  );
}
