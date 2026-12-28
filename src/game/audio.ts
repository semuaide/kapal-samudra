// 16-Bit Sea-Shanty Chiptune Web Audio Synthesizer
class SeaAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmEnabled = true;
  private bgmTimer: number | null = null;
  private step = 0;

  // Lively D-minor / Dorian sea-shanty 16-bit melody (MIDI notes, 0 = rest)
  private readonly melody = [
    62, 62, 65, 69, 67, 65, 64, 62,
    60, 62, 64, 65, 64, 0,  62, 0,
    69, 69, 72, 74, 72, 69, 67, 65,
    64, 65, 67, 64, 62, 0,  62, 0,
  ];
  private readonly bass = [
    50, 0, 57, 0, 48, 0, 55, 0,
    48, 0, 55, 0, 50, 0, 57, 0,
    53, 0, 60, 0, 50, 0, 57, 0,
    48, 0, 55, 0, 50, 0, 50, 0,
  ];

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private midiToFreq(m: number): number {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) this.stopBgm();
    else if (this.bgmEnabled) this.startBgm();
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (!this.bgmEnabled) this.stopBgm();
    else if (!this.muted) this.startBgm();
    return this.bgmEnabled;
  }

  public unlock(): void {
    this.ensure();
    if (!this.muted && this.bgmEnabled) this.startBgm();
  }

  public startBgm(): void {
    if (this.bgmTimer !== null || this.muted || !this.bgmEnabled) return;
    const tickMs = 175;
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmEnabled) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== "running") return;
      const now = ctx.currentTime;
      const idx = this.step % this.melody.length;
      const m = this.melody[idx];
      const b = this.bass[idx];
      if (m > 0) this.tone(ctx, this.midiToFreq(m), "square", 0.042, 0.14, now);
      if (b > 0) this.tone(ctx, this.midiToFreq(b), "triangle", 0.06, 0.16, now);
      if (idx % 4 === 2) this.noise(ctx, 0.018, 0.04, now, 2600);
      this.step++;
    }, tickMs);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private tone(ctx: AudioContext, freq: number, type: OscillatorType, vol: number, dur: number, start: number, endFreq?: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.01);
  }

  private noise(ctx: AudioContext, vol: number, dur: number, start: number, cutoff = 1200): void {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
  }

  public cannon(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 160, "triangle", 0.16, 0.16, now, 42);
    this.noise(ctx, 0.13, 0.15, now, 900);
  }

  public hit(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 220, "sawtooth", 0.09, 0.09, now, 80);
    this.noise(ctx, 0.09, 0.08, now, 1600);
  }

  public sink(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 190, "square", 0.11, 0.28, now, 38);
    this.noise(ctx, 0.16, 0.26, now, 750);
  }

  public splash(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    this.noise(ctx, 0.05, 0.12, ctx.currentTime, 2200);
  }

  public coin(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 784, "square", 0.07, 0.07, now);
    this.tone(ctx, 1046, "square", 0.07, 0.11, now + 0.06);
  }

  public boost(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 240, "triangle", 0.1, 0.22, now, 540);
    this.noise(ctx, 0.07, 0.18, now, 1900);
  }

  public skill(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone(ctx, f, "square", 0.075, 0.1, now + i * 0.055);
    });
  }

  public hurt(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 140, "sawtooth", 0.14, 0.2, now, 55);
    this.noise(ctx, 0.12, 0.16, now, 650);
  }

  public win(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587, 659, 740, 880, 1175].forEach((f, i) => {
      this.tone(ctx, f, "square", 0.085, 0.16, now + i * 0.09);
    });
  }

  public lose(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 349, 311, 261].forEach((f, i) => {
      this.tone(ctx, f, "triangle", 0.11, 0.22, now + i * 0.13);
    });
  }
}

export const audio = new SeaAudio();
