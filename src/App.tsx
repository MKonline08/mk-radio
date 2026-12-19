import { useCallback, useEffect, useRef, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { Header } from './components/Header';
import { WaterfallDisplay } from './components/WaterfallDisplay';
import { ControlPanel } from './components/ControlPanel';
import { SignalMeter } from './components/SignalMeter';
import { ReceiverBrowser } from './components/ReceiverBrowser';
import { StationBrowser } from './components/StationBrowser';
import { BookmarkPanel } from './components/BookmarkPanel';
import { AudioControls } from './components/AudioControls';
import { WorldMap } from './components/WorldMap';
import { TranslatorPanel } from './components/TranslatorPanel';
import { audioSpanKhz, KiwiSdrClient } from './services/kiwisdr';
import { audioEngine } from './services/audio-engine';
import { MorseDecoder } from './services/morse';
import { spectrumFeed } from './services/spectrum-feed';
import { fetchLiveReceivers } from './services/directory';
import { staticReceivers } from './data/receivers';
import { spanForZoom, useStore } from './store';
import type { DemodMode, Receiver, SpectrumFrame } from './types';
import './App.css';

type SidebarTab = 'receivers' | 'stations' | 'bookmarks';

/** Columns in a spectrum row synthesised from demodulated audio. */
const AUDIO_FRAME_BINS = 256;
/** Analyser byte range, matching AnalyserNode's default dB window. */
const ANALYSER_MIN_DB = -100;
const ANALYSER_MAX_DB = -30;

/**
 * Builds a spectrum row from the demodulated audio.
 *
 * Only used when the receiver supplies no waterfall channel. The result covers
 * the passband rather than the band, and its levels are relative — the display
 * labels it as such rather than passing it off as a calibrated measurement.
 */
function buildAudioFrame(
  spectrum: Uint8Array,
  sampleRate: number,
  frequencyKhz: number,
  mode: DemodMode
): SpectrumFrame {
  const [startKhz, endKhz] = audioSpanKhz(frequencyKhz, mode);
  const binHz = sampleRate / (spectrum.length * 2);
  const bins = new Uint8Array(AUDIO_FRAME_BINS);
  const stepKhz = (endKhz - startKhz) / AUDIO_FRAME_BINS;

  for (let i = 0; i < AUDIO_FRAME_BINS; i++) {
    const rf = startKhz + (i + 0.5) * stepKhz;
    const offsetHz = Math.abs(rf - frequencyKhz) * 1000;
    const index = Math.min(spectrum.length - 1, Math.round(offsetHz / binHz));
    const dbfs = ANALYSER_MIN_DB + (spectrum[index] / 255) * (ANALYSER_MAX_DB - ANALYSER_MIN_DB);
    // Shift into the display's encoding, where byte - 255 reads as dBm.
    bins[i] = Math.max(0, Math.min(255, Math.round(255 + dbfs - 30)));
  }

  return { bins, startKhz, endKhz, source: 'audio' };
}

export default function App() {
  const clientRef = useRef<KiwiSdrClient | null>(null);
  const morseRef = useRef(new MorseDecoder());
  const spectrumBufRef = useRef<Uint8Array>(new Uint8Array(1024));
  const toastTimerRef = useRef<number | null>(null);
  const directoryOnceRef = useRef(false);
  const lastZoomSentRef = useRef<string>('');

  const [tab, setTab] = useState<SidebarTab>('receivers');
  const [mapOpen, setMapOpen] = useState(false);
  const [externalReceiver, setExternalReceiver] = useState<Receiver | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const frequency = useStore((s) => s.frequency);
  const mode = useStore((s) => s.mode);
  const volume = useStore((s) => s.volume);
  const muted = useStore((s) => s.muted);
  const agcEnabled = useStore((s) => s.agcEnabled);
  const squelchLevel = useStore((s) => s.squelchLevel);
  const morseEnabled = useStore((s) => s.morseEnabled);
  const morseText = useStore((s) => s.morseText);
  const morseAlphabet = useStore((s) => s.morseAlphabet);
  const morseWpm = useStore((s) => s.morseWpm);
  const callsign = useStore((s) => s.callsign);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const connectionError = useStore((s) => s.connectionError);
  const activeReceiver = useStore((s) => s.activeReceiver);
  const recording = useStore((s) => s.recording);
  const zoom = useStore((s) => s.zoom);
  const centerKhz = useStore((s) => s.centerKhz);
  const maxFreqKhz = useStore((s) => s.maxFreqKhz);
  const waterfallSpeed = useStore((s) => s.waterfallSpeed);
  const translatorOpen = useStore((s) => s.translatorOpen);

  const setFrequency = useStore((s) => s.setFrequency);
  const setMode = useStore((s) => s.setMode);
  const setSignalDbm = useStore((s) => s.setSignalDbm);
  const setConnectionStatus = useStore((s) => s.setConnectionStatus);
  const setActiveReceiver = useStore((s) => s.setActiveReceiver);
  const setRecording = useStore((s) => s.setRecording);
  const setMorseText = useStore((s) => s.setMorseText);
  const setMorseWpm = useStore((s) => s.setMorseWpm);
  const setMorseAlphabet = useStore((s) => s.setMorseAlphabet);
  const setCallsign = useStore((s) => s.setCallsign);
  const setReceivers = useStore((s) => s.setReceivers);
  const setDirectoryStatus = useStore((s) => s.setDirectoryStatus);
  const setMaxFreqKhz = useStore((s) => s.setMaxFreqKhz);
  const setMaxZoom = useStore((s) => s.setMaxZoom);
  const setSpanSource = useStore((s) => s.setSpanSource);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  const loadDirectory = useCallback(async () => {
    setDirectoryStatus('loading');
    try {
      const live = await fetchLiveReceivers();
      setReceivers([...staticReceivers, ...live]);
      setDirectoryStatus('ready');
    } catch {
      setDirectoryStatus('failed');
    }
  }, [setReceivers, setDirectoryStatus]);

  useEffect(() => {
    // StrictMode mounts effects twice in development; the directory is a 2 MB
    // fetch, so it runs once either way.
    if (directoryOnceRef.current) return;
    directoryOnceRef.current = true;
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    clientRef.current?.setAgc(agcEnabled);
  }, [agcEnabled]);

  useEffect(() => {
    clientRef.current?.setSquelch(squelchLevel);
  }, [squelchLevel]);

  useEffect(() => {
    morseRef.current.setAlphabet(morseAlphabet);
  }, [morseAlphabet]);

  // Zoom and pan are receiver-side: the span is re-requested rather than
  // cropped locally, so a narrow span arrives at full bin resolution. Dragging
  // the display emits a stream of centres, hence the short debounce.
  useEffect(() => {
    const client = clientRef.current;
    if (!client || connectionStatus !== 'connected') return;

    const startKhz = Math.max(0, centerKhz - spanForZoom(maxFreqKhz, zoom) / 2);
    const key = `${zoom}:${startKhz.toFixed(3)}`;
    if (key === lastZoomSentRef.current) return;

    const id = window.setTimeout(() => {
      lastZoomSentRef.current = key;
      client.setZoom(zoom, startKhz);
    }, 70);
    return () => window.clearTimeout(id);
  }, [zoom, centerKhz, maxFreqKhz, connectionStatus]);

  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    clientRef.current?.setWfSpeed(waterfallSpeed);
  }, [waterfallSpeed, connectionStatus]);

  // CW decoding runs off the played-back audio, so it works regardless of
  // whether the receiver supplies broadband waterfall data.
  useEffect(() => {
    if (!morseEnabled) {
      morseRef.current.reset();
      return;
    }

    let raf = 0;
    const buf = new Uint8Array(audioEngine.spectrumSize);

    const tick = () => {
      if (audioEngine.getSpectrum(buf)) {
        morseRef.current.process(buf, audioEngine.sampleRate, buf.length * 2, performance.now());
        setMorseText(morseRef.current.text);
        setMorseWpm(morseRef.current.wpm);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [morseEnabled, setMorseText, setMorseWpm]);

  // When the receiver sends no broadband waterfall, synthesise spectrum rows
  // from the demodulated audio so the display still reflects live signal.
  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    let raf = 0;
    let lastPushAt = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastPushAt < 60) return;
      lastPushAt = now;

      if (clientRef.current?.hasWaterfall) return;
      if (spectrumBufRef.current.length !== audioEngine.spectrumSize) {
        spectrumBufRef.current = new Uint8Array(audioEngine.spectrumSize);
      }
      if (!audioEngine.getSpectrum(spectrumBufRef.current)) return;

      const { frequency: freq, mode: m } = useStore.getState();
      setSpanSource('audio');
      spectrumFeed.push(buildAudioFrame(spectrumBufRef.current, audioEngine.sampleRate, freq, m));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [connectionStatus, setSpanSource]);

  const disconnect = useCallback(() => {
    clientRef.current?.close();
    clientRef.current = null;
    audioEngine.flush();
    spectrumFeed.clear();
    lastZoomSentRef.current = '';
    setConnectionStatus('disconnected');
    setActiveReceiver(null);
    setSignalDbm(-130);
  }, [setConnectionStatus, setActiveReceiver, setSignalDbm]);

  const connect = useCallback(
    async (receiver: Receiver) => {
      if (receiver.type !== 'kiwisdr') {
        setExternalReceiver(receiver);
        return;
      }

      clientRef.current?.close();
      clientRef.current = null;
      spectrumFeed.clear();
      lastZoomSentRef.current = '';
      morseRef.current.reset();
      setSignalDbm(-130);
      setActiveReceiver(receiver);
      setConnectionStatus('connecting');

      try {
        await audioEngine.init();
      } catch {
        setConnectionStatus('error', 'Could not start audio output');
        return;
      }

      const client = new KiwiSdrClient({
        onAudio: (samples, rate) => audioEngine.push(samples, rate),
        onWaterfall: (bins) => {
          const span = spanForZoom(client.spanMaxKhz, client.currentZoom);
          setSpanSource('receiver');
          spectrumFeed.push({
            bins,
            startKhz: client.currentStartKhz,
            endKhz: client.currentStartKhz + span,
            source: 'receiver',
          });
        },
        onSignal: (dbm) => setSignalDbm(dbm),
        onSpan: (maxKhz) => setMaxFreqKhz(maxKhz),
        onZoomLimit: (limit) => setMaxZoom(limit),
        onError: (message) => {
          setConnectionStatus('error', message);
          showToast(message);
        },
        onStatus: (status) => {
          if (status === 'disconnected') {
            setConnectionStatus('disconnected');
            setActiveReceiver(null);
          }
        },
      });

      clientRef.current = client;

      const { zoom: z, centerKhz: center, maxFreqKhz: maxKhz, waterfallSpeed: speed } =
        useStore.getState();
      const startKhz = Math.max(0, center - spanForZoom(maxKhz, z) / 2);
      lastZoomSentRef.current = `${z}:${startKhz.toFixed(3)}`;

      try {
        await client.connect({
          receiver,
          frequency,
          mode,
          callsign,
          outputRate: audioEngine.sampleRate,
          zoom: z,
          startKhz,
          wfSpeed: speed,
        });
        setConnectionStatus('connected');
        client.setAgc(agcEnabled);
        showToast(`Connected to ${receiver.name}`);
      } catch (err) {
        // Tauri rejects commands with the plain string from Err(String), not an Error.
        const message =
          err instanceof Error ? err.message : typeof err === 'string' ? err : 'Connection failed';
        setConnectionStatus('error', message);
        setActiveReceiver(null);
        showToast(message);
        clientRef.current = null;
      }
    },
    [
      frequency,
      mode,
      callsign,
      agcEnabled,
      setActiveReceiver,
      setConnectionStatus,
      setSignalDbm,
      setMaxFreqKhz,
      setMaxZoom,
      setSpanSource,
      showToast,
    ]
  );

  const tune = useCallback(
    (nextFreq: number, nextMode?: DemodMode) => {
      const m = nextMode ?? mode;
      setFrequency(nextFreq);
      if (nextMode) setMode(nextMode);
      audioEngine.flush();
      morseRef.current.reset();
      clientRef.current?.tune(nextFreq, m);
    },
    [mode, setFrequency, setMode]
  );

  const changeMode = useCallback(
    (nextMode: DemodMode) => {
      setMode(nextMode);
      audioEngine.flush();
      morseRef.current.reset();
      clientRef.current?.tune(frequency, nextMode);
    },
    [frequency, setMode]
  );

  const toggleRecording = useCallback(async () => {
    if (recording) {
      const blob = await audioEngine.stopRecording();
      setRecording(false);
      if (blob) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const name = `mkradio_${frequency.toFixed(2)}kHz_${mode}_${stamp}.webm`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        showToast(`Saved ${name}`);
      }
    } else if (audioEngine.startRecording()) {
      setRecording(true);
    }
  }, [recording, frequency, mode, setRecording, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      clientRef.current?.close();
      void audioEngine.close();
    };
  }, []);

  return (
    <div className="app">
      <Header />

      <div className="app-body">
        <aside className="sidebar">
          <div className="tab-bar">
            {(['receivers', 'stations', 'bookmarks'] as const).map((t) => (
              <button
                key={t}
                className={`tab ${tab === t ? 'active' : ''}`}
                onClick={() => setTab(t)}
              >
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>

          <button className="map-open-btn" onClick={() => setMapOpen(true)}>
            🌍 Open receiver map
          </button>

          {tab === 'receivers' && (
            <ReceiverBrowser
              onConnect={connect}
              onDisconnect={disconnect}
              onRefresh={loadDirectory}
            />
          )}
          {tab === 'stations' && <StationBrowser onTune={(f, m) => tune(f, m)} />}
          {tab === 'bookmarks' && <BookmarkPanel onTune={(f, m) => tune(f, m)} />}

          <div className="callsign-box">
            <label className="control-label">Your callsign / name</label>
            <input
              className="search-input"
              placeholder="Optional — sent to receiver"
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
            />
          </div>
        </aside>

        <main className="main-area">
          <WaterfallDisplay onTune={(f) => tune(f)} />

          {connectionError && (
            <div className="error-banner">
              <span>
                <strong>Connection problem:</strong> {connectionError}
              </span>
              {activeReceiver && (
                <button
                  className="rx-btn"
                  onClick={() => {
                    const scheme = activeReceiver.port === 443 ? 'https' : 'http';
                    void openUrl(`${scheme}://${activeReceiver.url}:${activeReceiver.port}/`).catch(
                      () => showToast('Could not open the receiver page')
                    );
                  }}
                >
                  Open its own page
                </button>
              )}
            </div>
          )}

          {morseEnabled && (
            <div className="morse-panel">
              <div className="morse-head">
                <span>CW decoder</span>
                <div className="morse-head-right">
                  <label className="toggle compact" title="Write decoded Morse as Cyrillic letters">
                    <input
                      type="checkbox"
                      checked={morseAlphabet === 'cyrillic'}
                      onChange={(e) => setMorseAlphabet(e.target.checked ? 'cyrillic' : 'latin')}
                    />
                    <span>Cyrillic</span>
                  </label>
                  <span className="morse-wpm">~{morseWpm} WPM</span>
                </div>
              </div>
              <div className="morse-text">{morseText || 'Listening for Morse…'}</div>
            </div>
          )}

          {translatorOpen && <TranslatorPanel />}

          <div className="bottom-bar">
            <ControlPanel onTune={(f) => tune(f)} onModeChange={changeMode} />
            <SignalMeter />
            <AudioControls onToggleRecording={toggleRecording} />
          </div>
        </main>
      </div>

      <footer className="status-bar">
        <span>
          {activeReceiver
            ? `${activeReceiver.name} · ${activeReceiver.url}:${activeReceiver.port}`
            : 'No receiver connected'}
        </span>
        <span>
          {frequency.toFixed(2)} kHz · {mode.toUpperCase()}
        </span>
        <span className="status-bar-right">MK Radio v0.2.0</span>
      </footer>

      {mapOpen && <WorldMap onConnect={connect} onClose={() => setMapOpen(false)} />}

      {externalReceiver && (
        <div className="map-overlay" onClick={() => setExternalReceiver(null)}>
          <div className="external-modal" onClick={(e) => e.stopPropagation()}>
            <div className="map-header">
              <h2>{externalReceiver.name}</h2>
              <button className="map-close" onClick={() => setExternalReceiver(null)}>×</button>
            </div>
            <div className="external-body">
              <p>
                <strong>{externalReceiver.type === 'websdr' ? 'WebSDR' : 'OpenWebRX'}</strong> receivers
                serve audio through their own in-page player rather than a documented streaming API,
                so MK Radio cannot decode their audio directly.
              </p>
              <p>
                Opening the receiver's own interface keeps you within the operator's intended access
                method and connection limits.
              </p>
              <div className="external-meta">
                <span>{externalReceiver.location}, {externalReceiver.country}</span>
                <span>{externalReceiver.bands}</span>
              </div>
              <button
                className="rx-btn primary wide"
                onClick={() => {
                  const scheme = externalReceiver.port === 443 ? 'https' : 'http';
                  const url = `${scheme}://${externalReceiver.url}:${externalReceiver.port}/`;
                  void openUrl(url).catch(() => showToast('Could not open the receiver page'));
                  setExternalReceiver(null);
                }}
              >
                Open {externalReceiver.url} in browser
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
