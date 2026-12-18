const MAX_LEAD = 0.75; // drop incoming audio past this to stop unbounded drift

export class AudioEngine {
  private ctx: AudioContext | null = null;
  /** Pre-volume tap. Everything that measures or records the signal hangs off
   *  this, so muting or pulling the volume down does not blind the decoders. */
  private tap: GainNode | null = null;
  private gain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private scheduled = new Set<AudioBufferSourceNode>();
  private nextTime = 0;
  private volume = 0.7;
  private muted = false;

  async init(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }

    const ctx = new AudioContext({ latencyHint: 'playback' });
    const tap = ctx.createGain();
    const gain = ctx.createGain();
    const analyser = ctx.createAnalyser();

    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.6;
    tap.gain.value = 1;
    gain.gain.value = this.muted ? 0 : this.volume;

    // source -> tap -> analyser -> gain -> speakers.
    // The analyser is a pass-through, so the spectrum it reports is the
    // demodulated signal at full scale regardless of the volume slider.
    tap.connect(analyser);
    analyser.connect(gain);
    gain.connect(ctx.destination);

    this.ctx = ctx;
    this.tap = tap;
    this.gain = gain;
    this.analyser = analyser;
    this.nextTime = 0;

    if (ctx.state === 'suspended') await ctx.resume();
  }

  get ready(): boolean {
    return this.ctx !== null;
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  /** Queue a block of PCM for playback. Samples are Int16 at `inputRate` Hz. */
  push(samples: Int16Array, inputRate: number): void {
    const ctx = this.ctx;
    const tap = this.tap;
    if (!ctx || !tap || samples.length === 0) return;

    const now = ctx.currentTime;
    if (this.nextTime < now) this.nextTime = now + 0.08;
    if (this.nextTime - now > MAX_LEAD) return;

    const buffer = ctx.createBuffer(1, samples.length, inputRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(tap);
    source.onended = () => {
      this.scheduled.delete(source);
    };
    this.scheduled.add(source);
    source.start(this.nextTime);

    this.nextTime += samples.length / inputRate;
  }

  /** Seconds of audio currently scheduled ahead of the playback clock. */
  get bufferLead(): number {
    if (!this.ctx) return 0;
    return Math.max(0, this.nextTime - this.ctx.currentTime);
  }

  get healthy(): boolean {
    const lead = this.bufferLead;
    return lead > 0.02 && lead < MAX_LEAD;
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.gain && this.ctx && !this.muted) {
      this.gain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  getSpectrum(out: Uint8Array): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(out as Uint8Array<ArrayBuffer>);
    return true;
  }

  get spectrumSize(): number {
    return this.analyser?.frequencyBinCount ?? 1024;
  }

  startRecording(): boolean {
    if (!this.ctx || !this.tap || this.recorder) return false;

    this.recordDest = this.ctx.createMediaStreamDestination();
    // Recorded from the pre-volume tap: what is captured is what the receiver
    // sent, not what the speakers happened to be set to.
    this.tap.connect(this.recordDest);

    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    this.chunks = [];
    try {
      this.recorder = new MediaRecorder(this.recordDest.stream, { mimeType: mime });
    } catch {
      this.tap.disconnect(this.recordDest);
      this.recordDest = null;
      return false;
    }
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start(1000);
    return true;
  }

  async stopRecording(): Promise<Blob | null> {
    const recorder = this.recorder;
    if (!recorder) return null;

    const blob =
      recorder.state === 'inactive'
        ? new Blob(this.chunks, { type: recorder.mimeType })
        : await new Promise<Blob>((resolve) => {
            recorder.onstop = () => resolve(new Blob(this.chunks, { type: recorder.mimeType }));
            recorder.stop();
          });

    if (this.recordDest && this.tap) {
      try {
        this.tap.disconnect(this.recordDest);
      } catch {
        /* already torn down */
      }
    }
    this.recorder = null;
    this.recordDest = null;
    this.chunks = [];
    return blob;
  }

  get isRecording(): boolean {
    return this.recorder !== null;
  }

  /** Drop queued audio so playback restarts cleanly after a retune. */
  flush(): void {
    // Buffers already handed to the graph keep playing unless they are stopped,
    // so a retune would otherwise be followed by a tail of the old frequency.
    for (const source of this.scheduled) {
      try {
        source.stop();
      } catch {
        /* already finished */
      }
    }
    this.scheduled.clear();
    this.nextTime = this.ctx ? this.ctx.currentTime : 0;
  }

  async close(): Promise<void> {
    if (this.recorder) await this.stopRecording();
    this.flush();
    await this.ctx?.close();
    this.ctx = null;
    this.tap = null;
    this.gain = null;
    this.analyser = null;
    this.nextTime = 0;
  }
}

export const audioEngine = new AudioEngine();
