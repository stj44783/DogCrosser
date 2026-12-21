/**
 * 輕量 Web Audio API 8-bit 音效合成器（零外部音檔依賴）
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freqStart, freqEnd, duration, type = 'square', volume = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playDispatchA() {
    this.playTone(520, 740, 0.08, 'square', 0.06);
  }

  playDispatchB() {
    this.playTone(620, 920, 0.09, 'square', 0.065);
  }

  playSafe() {
    this.playTone(660, 660, 0.07, 'triangle', 0.09, 0);
    this.playTone(880, 990, 0.12, 'triangle', 0.09, 0.06);
  }

  playClear() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.13, 'square', 0.07, idx * 0.09);
    });
  }

  playHonk() {
    // 雙音鋸齒波模擬短促汽車喇叭
    this.playTone(311, 300, 0.22, 'sawtooth', 0.07, 0);
    this.playTone(392, 380, 0.22, 'sawtooth', 0.06, 0);
  }

  playCrash() {
    this.playTone(220, 55, 0.32, 'sawtooth', 0.12, 0);
    this.playTone(150, 42, 0.28, 'square', 0.08, 0.04);
  }
}
