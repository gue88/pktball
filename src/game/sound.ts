class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.16,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, filterFreq: number, gainPeak = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  public playHit(multiplier = 1, isPerfect = false) {
    const pitchBoost = Math.min(1.45, 0.95 + (multiplier - 1) * 0.25);
    if (isPerfect) {
      this.playTone(320 * pitchBoost, 110, 0.14, 'sawtooth', 0.14);
      this.playTone(620 * pitchBoost, 240, 0.11, 'triangle', 0.16);
      this.playNoiseBurst(0.09, 1400, 0.16);
    } else {
      this.playTone(280 * pitchBoost, 130, 0.09, 'triangle', 0.15);
      this.playNoiseBurst(0.05, 1100, 0.09);
    }
  }

  public playSwoosh() {
    this.playNoiseBurst(0.08, 700, 0.06);
  }

  public playBounce() {
    this.playTone(135, 65, 0.06, 'sine', 0.08);
  }

  public playWallHit() {
    this.playTone(420, 210, 0.055, 'square', 0.07);
  }

  public playShieldBounce() {
    this.playTone(540, 880, 0.1, 'sine', 0.12);
  }

  public playShieldsUp() {
    this.playTone(340, 680, 0.14, 'sine', 0.12, 0);
    this.playTone(510, 960, 0.14, 'triangle', 0.11, 0.05);
  }

  public playShieldsDown() {
    this.playTone(620, 220, 0.18, 'sawtooth', 0.09, 0);
    this.playTone(420, 140, 0.2, 'triangle', 0.1, 0.06);
  }

  public playGoal(scoreMultiplier = 1) {
    const base = 440 + (scoreMultiplier - 1) * 55;
    this.playTone(base, base * 1.02, 0.09, 'triangle', 0.15, 0);
    this.playTone(base * 1.25, base * 1.28, 0.09, 'triangle', 0.15, 0.07);
    this.playTone(base * 1.5, base * 1.54, 0.18, 'triangle', 0.18, 0.14);
    this.playNoiseBurst(0.22, 1800, 0.08);
  }

  public playLoseLife() {
    this.playTone(320, 140, 0.16, 'sawtooth', 0.13, 0);
    this.playTone(220, 90, 0.24, 'sawtooth', 0.14, 0.12);
  }

  public playPowerUp() {
    this.playTone(523.25, 659.25, 0.08, 'sine', 0.14, 0);
    this.playTone(659.25, 783.99, 0.08, 'sine', 0.14, 0.06);
    this.playTone(783.99, 1046.5, 0.16, 'triangle', 0.16, 0.12);
  }

  public playNewHighScore() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.14, 'triangle', 0.16, idx * 0.08);
    });
  }

  public playVoiceChirp(positive: boolean) {
    if (positive) {
      this.playTone(520, 740, 0.09, 'sine', 0.08, 0.03);
    } else {
      this.playTone(310, 210, 0.12, 'triangle', 0.08, 0.03);
    }
  }

  public playClick() {
    this.playTone(520, 380, 0.045, 'triangle', 0.1);
  }
}

export const sound = new SoundEngine();
