/**
 * Zero-dependency Web Audio API 16-bit Chiptune & Music-Box Synthesizer
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmVolume = 0.7;
  private sfxVolume = 0.8;
  private bgmTimer: number | null = null;
  private bgmMode: 'none' | 'lobby' | 'battle' = 'none';
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopBgm();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setBgmVolume(pct: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, pct / 100));
  }

  public setSfxVolume(pct: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, pct / 100));
  }

  public startBgm(mode: 'lobby' | 'battle'): void {
    if (this.bgmMode === mode && this.bgmTimer !== null) return;
    this.stopBgm();
    this.bgmMode = mode;
    if (this.muted) return;
    this.step = 0;

    // Classic gentle music-box notes for Lobby (C major / A minor)
    const lobbyNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46, 440.0, 523.25, 659.25, 523.25, 493.88, 587.33, 783.99, 659.25];
    // Driving 16-bit battle chiptune melody
    const battleNotes = [220, 261.63, 329.63, 261.63, 246.94, 293.66, 392.0, 329.63, 196.0, 246.94, 293.66, 349.23, 329.63, 293.66, 261.63, 246.94];
    const battleBass = [110, 110, 110, 110, 98, 98, 98, 98, 87.31, 87.31, 87.31, 87.31, 82.41, 82.41, 98, 110];

    const intervalMs = mode === 'lobby' ? 380 : 190;
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (mode === 'lobby') {
        const freq = lobbyNotes[this.step % lobbyNotes.length];
        this.toneAt(now, freq, 'triangle', 0.28, 0.032, undefined, 'bgm');
        if (this.step % 4 === 0) {
          this.toneAt(now, freq / 2, 'sine', 0.55, 0.025, undefined, 'bgm');
        }
      } else {
        const freq = battleNotes[this.step % battleNotes.length];
        const bass = battleBass[this.step % battleBass.length];
        this.toneAt(now, freq, 'square', 0.12, 0.018, undefined, 'bgm');
        if (this.step % 2 === 0) {
          this.toneAt(now, bass, 'sawtooth', 0.15, 0.022, undefined, 'bgm');
        }
      }
      this.step++;
    }, intervalMs);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmMode = 'none';
  }

  private toneAt(
    start: number,
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    slideTo?: number,
    channel: 'sfx' | 'bgm' = 'sfx'
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const scale = channel === 'bgm' ? this.bgmVolume : this.sfxVolume;
    const scaledVol = volume * scale;
    if (scaledVol <= 0.0005) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    }
    gain.gain.setValueAtTime(scaledVol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  public playHit(crit = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (crit) {
      this.toneAt(now, 640, 'square', 0.09, 0.07, 1280);
      this.toneAt(now + 0.03, 960, 'triangle', 0.11, 0.06);
    } else {
      this.toneAt(now, 220, 'square', 0.055, 0.035, 95);
    }
  }

  public playCoin(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 987.77, 'square', 0.06, 0.04);
    this.toneAt(now + 0.05, 1318.5, 'square', 0.11, 0.045);
  }

  public playXp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 587 + Math.random() * 140, 'triangle', 0.06, 0.035, 920);
  }

  public playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.toneAt(now + i * 0.07, n, 'square', 0.16, 0.055);
    });
  }

  public playEvolution(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
      this.toneAt(now + i * 0.08, n, 'triangle', 0.25, 0.08);
      this.toneAt(now + i * 0.08, n / 2, 'square', 0.22, 0.035);
    });
  }

  public playBarrier(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 440, 'sine', 0.25, 0.07, 880);
    this.toneAt(now + 0.05, 660, 'triangle', 0.28, 0.05, 1320);
  }

  public playLaser(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 880, 'sawtooth', 0.06, 0.025, 220);
  }

  public playExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 140, 'sawtooth', 0.22, 0.075, 38);
    this.toneAt(now + 0.03, 95, 'square', 0.18, 0.05, 32);
  }

  public playBossWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.22, 0.44].forEach((t) => {
      this.toneAt(now + t, 196, 'sawtooth', 0.18, 0.07, 130);
    });
  }

  public playPlayerHurt(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 210, 'sawtooth', 0.16, 0.07, 70);
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.toneAt(now + i * 0.11, n, 'square', 0.22, 0.06);
    });
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 520, 'square', 0.045, 0.035, 680);
  }

  public playJackpot(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [784, 988, 1175, 1568, 1976].forEach((n, i) => {
      this.toneAt(now + i * 0.055, n, 'square', 0.14, 0.06);
    });
  }

  public playMirror(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 1480, 'triangle', 0.14, 0.065, 2200);
    this.toneAt(now + 0.04, 1040, 'sine', 0.18, 0.05);
  }

  public playSlimeHop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = 148 + Math.random() * 26;
    this.toneAt(now, base, 'sine', 0.055, 0.022, 86);
    this.toneAt(now + 0.015, base * 1.45, 'triangle', 0.032, 0.01, base * 0.9);
  }

  public playJellyShot(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.toneAt(now, 290, 'sine', 0.075, 0.036, 560);
    this.toneAt(now + 0.045, 760, 'triangle', 0.05, 0.025, 980);
  }

  public playGoblinDagger(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Metallic blade whoosh-ting
    this.toneAt(now, 520, 'sawtooth', 0.06, 0.022, 160);
    this.toneAt(now + 0.03, 1680, 'triangle', 0.09, 0.03, 2120);
  }

  public playGamblerShot(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Rapid card-flick flutter / dice clatter
    this.toneAt(now, 920, 'square', 0.024, 0.018, 640);
    this.toneAt(now + 0.028, 1280, 'square', 0.022, 0.016, 860);
    this.toneAt(now + 0.055, 1080, 'triangle', 0.03, 0.02, 740);
  }

  public playFlaskShatter(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Glass bottle shatter + fizz
    this.toneAt(now, 1980, 'triangle', 0.05, 0.03, 980);
    this.toneAt(now + 0.02, 2420, 'square', 0.04, 0.018, 1340);
    this.toneAt(now + 0.04, 1520, 'sawtooth', 0.11, 0.014, 420);
  }

  public playGolemQuake(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep boulder thud-rumble
    this.toneAt(now, 118, 'sine', 0.18, 0.07, 38);
    this.toneAt(now + 0.02, 82, 'sawtooth', 0.2, 0.035, 32);
  }

  public playMirrorBeam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crystalline high-harmonic shimmer-zap
    this.toneAt(now, 1420, 'triangle', 0.09, 0.032, 2240);
    this.toneAt(now + 0.015, 2130, 'sine', 0.08, 0.024, 1680);
  }

  public playNecroSkull(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Eerie hollow spectral whoosh
    this.toneAt(now, 410, 'triangle', 0.15, 0.034, 195);
    this.toneAt(now + 0.04, 520, 'sine', 0.13, 0.022, 260);
  }

  public playMechaLaser(heatPct: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Punchy retro pew-pew rising in pitch with Heat!
    const pitchBoost = Math.min(1, Math.max(0, heatPct) / 100) * 520;
    const startFreq = 640 + pitchBoost;
    this.toneAt(now, startFreq, 'sawtooth', 0.06, 0.024, Math.max(180, startFreq * 0.34));
    this.toneAt(now, startFreq * 1.25, 'square', 0.035, 0.012, startFreq * 0.65);
  }

  public playFireballCast(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crackle + fiery ignition whoosh
    this.toneAt(now, 240, 'sawtooth', 0.13, 0.028, 92);
    this.toneAt(now + 0.02, 1180, 'square', 0.028, 0.012, 620);
  }

  public playCrossbowTwang(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Bowstring twang + dart zip
    this.toneAt(now, 210, 'sawtooth', 0.08, 0.025, 130);
    this.toneAt(now + 0.025, 920, 'triangle', 0.055, 0.018, 1520);
  }

  public playBossImpact(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Heavy ground-shaking bass boom
    this.toneAt(now, 96, 'sine', 0.34, 0.1, 26);
    this.toneAt(now + 0.02, 72, 'sawtooth', 0.28, 0.05, 28);
  }

  public playMagnet(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Harmonic ascending magnetic resonance chime
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, i) => {
      this.toneAt(now + i * 0.045, n, 'triangle', 0.24, 0.06, n * 1.04);
      this.toneAt(now + i * 0.045, n * 0.5, 'sine', 0.22, 0.035);
    });
  }

  public playPunchImpact(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Elastic rubber stretch whoosh + heavy thwack punch impact!
    this.toneAt(now, 185, 'sine', 0.14, 0.095, 48);
    this.toneAt(now, 320, 'square', 0.055, 0.055, 82);
    this.toneAt(now + 0.015, 110, 'sawtooth', 0.12, 0.05, 36);
  }
}

export const soundEngine = new SoundEngine();
