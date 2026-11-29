// audio.js — tiny synthesised sound effects for DAWN SPAN, built with the
// Web Audio API only. No audio files, no network. Silent until the player
// first interacts, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.12;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  blip(freq, dur, type = 'sine', slide = 0) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(1, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  place() { this.blip(520, 0.09, 'triangle', 180); }
  snap() { this.blip(880, 0.07, 'square', -220); }
  breakWood() {
    this.blip(180, 0.16, 'sawtooth', -120);
    this.blip(90, 0.22, 'triangle', -40);
  }
  splash() { this.blip(300, 0.3, 'sine', -220); }
  gust() { this.blip(140, 0.5, 'sawtooth', 320); }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.22, 'triangle'), i * 110);
    });
  }
  fail() {
    [392, 330, 262].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.25, 'sawtooth'), i * 130);
    });
  }
}
