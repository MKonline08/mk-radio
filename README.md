# MK Radio

A desktop software-defined radio client for publicly accessible internet receivers. No radio hardware, no self-hosted server — MK Radio connects directly to receivers that volunteers and institutions already operate and make open to the public.

Built with Tauri 2, React 19 and TypeScript. Ships as a Windows installer for x64 and ARM64.

---

## What it does

- **Live reception from public KiwiSDR receivers** — real audio, decoded from the receiver's own stream.
- **Spectrum and waterfall display** — live, click-to-tune, drag to pan, mouse wheel to zoom, with three colour palettes. The waterfall scrolls upward by default, newest row at the bottom.
- **Receiver-side zoom** — fifteen steps from the receiver's whole span down to a few hundred hertz, re-requested from the receiver so a narrow span arrives at full resolution rather than being magnified from the wide one.
- **Automatic contrast** — the display tracks the noise floor and the strongest signal in view, or you can set the two levels by hand.
- **Demodulation modes** — AM, AM-narrow, LSB, USB, CW, CW-narrow and narrowband FM.
- **Live receiver directory** — fetches the public KiwiSDR index at startup (~830 receivers, ~770 with free slots at time of writing), showing occupancy and reported SNR per receiver.
- **Receiver map** — a world map of known receivers; click a marker to connect.
- **Station database** — roughly 80 catalogued entries covering numbers stations, international broadcasters, standard-time stations, aeronautical VOLMET, and amateur band segments.
- **Bookmarks** — save any frequency/mode/receiver combination; stored locally between sessions.
- **Recording** — capture what you are listening to as a `.webm` audio file.
- **CW decoder** — adaptive Morse decoding with automatic speed estimation, in Latin or Cyrillic (Russian Morse assigns the same patterns to Cyrillic letters).
- **Russian / Ukrainian translator** — an offline glossary for text: word-by-word glosses, set phrases, transliteration, spoken-digit groups, both spelling alphabets and the Cyrillic Morse table. It reads the CW decoder's output directly.
- **UTC/Zulu and local clocks** — both always visible, as shortwave schedules are published in UTC.
- **S-meter** — live signal strength in dBm and S-units, with peak hold.

---

## How receiver support actually works

This is the part worth reading carefully, because the three supported receiver types are **not** equally integrated.

### KiwiSDR — full native integration

KiwiSDR exposes a WebSocket protocol that a third-party client can speak directly. MK Radio implements it:

- Opens the `/SND` (audio) and `/W/F` (waterfall) channels.
- Decodes the IMA ADPCM audio stream into PCM and plays it through the Web Audio API.
- Reads the S-meter value embedded in each audio frame.
- Sends tuning, mode, filter, AGC and squelch commands.
- Sends keepalives on the interval the server expects.

This is genuine live reception. Audio you hear is audio the receiver is hearing.

### WebSDR and OpenWebRX — launch the operator's own interface

These two do **not** publish a documented streaming API for third-party clients. Their audio is delivered through their own in-page player using an undocumented, version-specific mechanism.

MK Radio therefore does not attempt to decode them. Selecting a WebSDR or OpenWebRX receiver opens that receiver's own web interface in your browser. That keeps you inside the operator's intended access path, their connection accounting, and their stated limits.

The University of Twente WebSDR (`websdr.ewi.utwente.nl:8901`) is included on this basis — listed, mapped, and one click from opening, but served by its own interface rather than reverse-engineered.

**Why not just reverse-engineer it?** It would break whenever the operator updates, it bypasses the connection accounting those operators rely on to keep their service usable, and several of them ask explicitly that clients use the provided interface. The feature would be fragile and discourteous in equal measure.

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│  React + TypeScript frontend                    │
│  waterfall · controls · map · audio · decoders  │
└───────────────────────┬─────────────────────────┘
                        │ Tauri IPC (binary channel)
┌───────────────────────┴─────────────────────────┐
│  Rust backend                                   │
│  WebSocket relay (tokio-tungstenite)            │
└───────────────────────┬─────────────────────────┘
                        │ ws://
                  Public receiver
```

**Why the Rust relay exists.** The webview runs from a secure-context origin, which makes browsers refuse plain `ws://` connections as mixed content. Nearly every public KiwiSDR is HTTP-only. Rather than weaken the webview's security policy, the WebSocket lives in the Rust process and frames are relayed over a Tauri binary channel. The frontend sees a `WebSocket`-shaped object (`RelaySocket`) and does not care.

### Source layout

| Path | Role |
|---|---|
| `src/services/kiwisdr.ts` | KiwiSDR protocol — framing, commands, message parsing |
| `src/services/adpcm.ts` | IMA ADPCM decoder, state persists across frames |
| `src/services/audio-engine.ts` | Web Audio playback, scheduling, recording, FFT |
| `src/services/morse.ts` | Adaptive CW decoder |
| `src/services/relay-socket.ts` | Frontend half of the Rust WebSocket relay |
| `src-tauri/src/relay.rs` | Rust half — connection registry and bidirectional pump |
| `src/components/WaterfallDisplay.tsx` | Canvas spectrum + waterfall, zoom, pan, click-to-tune |
| `src/services/spectrum-feed.ts` | Out-of-band path for waterfall rows |
| `src/services/translate.ts` | Russian/Ukrainian glossing, transliteration, detection |
| `src/data/translate-ru-uk.ts` | The vocabulary, phrases and alphabets |
| `src/components/TranslatorPanel.tsx` | Translator and reference tables |
| `src/data/stations.ts` | Station and schedule database |
| `src/data/receivers.ts` | Receiver directory with coordinates |

---

## Limitations

Stated plainly, because several of these are structural rather than unfinished work.

### Reception

1. **WebSDR and OpenWebRX audio is not decoded in-app.** See above. They open externally.
2. **Waterfall span depends on the receiver.** At zoom 0 a KiwiSDR sends the whole span it covers, which it reports on connecting. When a receiver supplies no waterfall channel, the display falls back to an FFT of the demodulated audio — that is only the passband you are tuned to, and its levels are relative rather than calibrated in dBm. The badge at the right of the display toolbar reads **RX span** or **Audio passband** so the two are never confused, and the frequency scale follows whichever is in use.
3. **Public receivers are shared and finite.** Most accept 4–8 simultaneous listeners. "Receiver is full" is normal, not a bug. Some enforce session time limits; some are only switched on part of the day.
4. **The directory is a third-party index.** KiwiSDR entries come from `rx.linkfanel.net`, refreshed on demand. If that index is unreachable the app falls back to the three built-in WebSDR entries. Occupancy counts are as of the last directory refresh, not live, so a receiver showing free slots may still refuse a connection.
5. **Reception quality is the receiver's, not yours.** Antenna, local noise, time of day and propagation all belong to the receiver's location.

### Features not implemented

6. **Speech transcription is not in this build, and the translator is a glossary.** Turning voice into text needs a local Whisper model — several hundred MB to a few GB — which would multiply the installer size; the audio pipeline exposes the PCM stream a transcriber would need, so the hook point exists.

   What ships instead is an offline Russian/Ukrainian translator that works on *text*: paste what you heard spelled out, or feed it the CW decoder's output. It gives a word-by-word gloss, matches set phrases heard in radio traffic, transliterates, and pulls out number groups read as single digits. It is a dictionary of a few hundred entries weighted towards shortwave vocabulary — radio procedure, military and operational terms, weather, time, geography, everyday words — not a translation model, so it will not produce fluent prose and it will not know specialist words outside that range. Each glossed word is shown beside its source so you can judge it. Nothing is sent anywhere: no network call, no API key.
7. **Digital mode decoding is limited to CW.** FT8, PSK31, RTTY, SSTV and similar each need their own synchronisation and forward-error-correction implementation. Only Morse is implemented.
8. **"Signal detection" is visual.** The waterfall and S-meter show you where energy is. There is no automatic band scanner that hunts for active frequencies — deliberately, since aggressive automated retuning is exactly the behaviour that gets clients blocked from shared receivers.

### Technical

9. **CW decoding degrades in poor conditions.** It follows the audio envelope, so interference, fading and overlapping signals break it. Clean, steady signals decode well; weak or crowded ones do not.
10. **Recordings are `.webm`/Opus**, not WAV — that is what the browser's `MediaRecorder` provides. Convert with `ffmpeg` if you need WAV. Recording is taken ahead of the volume control, so muting the speakers does not silence the recording or the decoders.
11. **Audio glitches on an unstable network.** The engine keeps roughly 250 ms buffered and drops audio beyond 750 ms to avoid unbounded latency drift. The buffer meter in the audio panel shows the current margin.
12. **Bookmarks and settings live in browser local storage**, scoped to the app. Uninstalling clears them. There is no export yet.

---

## Lawful and courteous use

MK Radio is for listening to public broadcasts and open radio services, which is lawful in most jurisdictions. Some things are not, and vary by where you are:

- Several countries restrict acting on, recording, or retransmitting non-broadcast transmissions even when receiving them is permitted.
- Receiver operators set their own terms. Honour connection limits and session limits.
- The receivers are donated infrastructure. Disconnect when you are finished.

You are responsible for your own jurisdiction's rules.

---

## Building

Requires Node.js 18+, Rust (MSVC toolchain) and Visual Studio Build Tools with the C++ workload.

```powershell
npm install
npm run tauri dev      # development
npm run tauri build    # Windows installer
```

Cross-compiling for ARM64 from x64:

```powershell
rustup target add aarch64-pc-windows-msvc
npm run tauri build -- --target aarch64-pc-windows-msvc
```

Installers land in `src-tauri/target/release/bundle/`.

---

## Getting started

1. Launch MK Radio.
2. Pick a KiwiSDR from the sidebar, or open the map and click a marker.
3. Press **Connect**. Audio starts within a few seconds.
4. Tune: type a frequency, scroll the frequency box, use the step buttons, or click the waterfall.
5. Zoom in. The whole 0–30 MHz across one screen is about 30 kHz per pixel, which is why a wide view looks like a smear — roll the mouse wheel over the display to zoom towards the cursor, drag to pan, and press **Full** to come back out. **Centred** keeps the view locked to the tuned frequency; turn it off to look somewhere else while listening.
6. Pick a mode. AM for shortwave broadcast, LSB below 10 MHz and USB above for amateur voice, USB for most utility stations, CW for Morse.

Something to try first: **4625 kHz USB**, the Russian transmitter known as UVB-76 or "The Buzzer" — a continuous tone that has run for decades. It is in the station list under Numbers. **WWV on 5000, 10000 or 15000 kHz AM** gives you standard time signals, and is a quick way to confirm a receiver is working properly.

Reception is best at night for frequencies below 10 MHz, and during the day above 15 MHz.
