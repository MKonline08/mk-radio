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
import { KiwiSdrClient } from './services/kiwisdr';
import { audioEngine } from './services/audio-engine';
import { MorseDecoder } from './services/morse';
import { fetchLiveReceivers } from './services/directory';
import { staticReceivers } from './data/receivers';
import { useStore } from './store';
import type { DemodMode, Receiver } from './types';
import './App.css';

type SidebarTab = 'receivers' | 'stations' | 'bookmarks';

export default function App() {
  const clientRef = useRef<KiwiSdrClient | null>(null);
  const morseRef = useRef(new MorseDecoder());
  const spectrumBufRef = useRef<Uint8Array>(new Uint8Array(1024));

  const [tab, setTab] = useState<SidebarTab>('receivers');
  const [mapOpen, setMapOpen] = useState(false);
  const [waterfallBins, setWaterfallBins] = useState<Uint8Array | null>(null);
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
  const callsign = useStore((s) => s.callsign);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const connectionError = useStore((s) => s.connectionError);
  const activeReceiver = useStore((s) => s.activeReceiver);
  const recording = useStore((s) => s.recording);

  const setFrequency = useStore((s) => s.setFrequency);
  const setMode = useStore((s) => s.setMode);
  const setSignalDbm = useStore((s) => s.setSignalDbm);
  const setConnectionStatus = useStore((s) => s.setConnectionStatus);
  const setActiveReceiver = useStore((s) => s.setActiveReceiver);
  const setRecording = useStore((s) => s.setRecording);
  const setMorseText = useStore((s) => s.setMorseText);
  const setCallsign = useStore((s) => s.setCallsign);
  const setReceivers = useStore((s) => s.setReceivers);
  const setDirectoryStatus = useStore((s) => s.setDirectoryStatus);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 4000);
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
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [morseEnabled, setMorseText]);

  // When the receiver sends no broadband waterfall, synthesise spectrum rows
  // from the demodulated audio so the display still reflects live signal.
  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    let raf = 0;
    let lastWaterfallAt = 0;

    const tick = (now: number) => {
      if (now - lastWaterfallAt > 60) {
        lastWaterfallAt = now;
        const buf = spectrumBufRef.current;
        if (buf.length !== audioEngine.spectrumSize) {
          spectrumBufRef.current = new Uint8Array(audioEngine.spectrumSize);
        }
        if (audioEngine.getSpectrum(spectrumBufRef.current)) {
          setWaterfallBins((prev) => {
            // A real waterfall feed overrides this; only fill in when absent.
            if (prev && (prev as Uint8Array & { fromReceiver?: boolean }).fromReceiver) return prev;
            const src = spectrumBufRef.current;
            const out = new Uint8Array(src.length);
            // AnalyserNode bytes are 0..255 over the dynamic range; shift into
            // the dB-encoded form the display expects (value - 255 = dBm).
            for (let i = 0; i < src.length; i++) {
              out[i] = Math.max(0, Math.min(255, 125 + Math.round(src[i] * 0.5)));
            }
            return out;
          });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [connectionStatus]);

  const disconnect = useCallback(() => {
    clientRef.current?.close();
    clientRef.current = null;
    audioEngine.flush();
    setConnectionStatus('disconnected');
    setActiveReceiver(null);
    setWaterfallBins(null);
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
      setWaterfallBins(null);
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
          const tagged = bins.slice() as Uint8Array & { fromReceiver?: boolean };
          tagged.fromReceiver = true;
          setWaterfallBins(tagged);
        },
        onSignal: (dbm) => setSignalDbm(dbm),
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

      try {
        await client.connect({ receiver, frequency, mode, callsign });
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
    [frequency, mode, callsign, agcEnabled, setActiveReceiver, setConnectionStatus, setSignalDbm, showToast]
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
      clientRef.current?.close();
      void audioEngine.close();
    };
  }, []);

  const spanStart = 0;
  const spanEnd = 30000;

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
          <WaterfallDisplay
            latestBins={waterfallBins}
            spanStartKhz={spanStart}
            spanEndKhz={spanEnd}
            onTune={(f) => tune(f)}
          />

          {connectionError && (
            <div className="error-banner">
              <strong>Connection problem:</strong> {connectionError}
            </div>
          )}

          {morseEnabled && (
            <div className="morse-panel">
              <div className="morse-head">
                <span>CW decoder</span>
                <span className="morse-wpm">~{morseRef.current.wpm} WPM</span>
              </div>
              <div className="morse-text">{morseText || 'Listening for Morse…'}</div>
            </div>
          )}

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
        <span className="status-bar-right">MK Radio v0.1.0</span>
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
