/**
 * Serene generative ambient music, synthesised live with the Web Audio API:
 * slow evolving pad chords + random pentatonic chimes + soft wind.
 * No audio files, so it never loops or repeats exactly.
 */
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

const CHORDS = [
  [50, 57, 61, 64, 66], // Dmaj9
  [47, 54, 57, 61, 62], // Bm9
  [43, 50, 54, 57, 59], // Gmaj9
  [40, 47, 50, 54, 55], // Em9
];
const PENTA = [74, 76, 78, 81, 83, 86, 88, 90, 93];

export class AmbientMusic {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.7;
    this.timers = [];
  }

  start(volume = this.volume) {
    if (this.ctx) return;
    this.volume = volume;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC());

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.applyVolume(5);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(6, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.9;
    this.reverb.connect(wet).connect(this.master);

    // pad bus: warm lowpass, half dry / half reverb
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 1100;
    this.padFilter.Q.value = 0.4;
    const padDry = ctx.createGain();
    padDry.gain.value = 0.55;
    this.padFilter.connect(padDry).connect(this.master);
    this.padFilter.connect(this.reverb);
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(this.padFilter.frequency);
    lfo.start();

    this.chimeBus = ctx.createGain();
    this.chimeBus.gain.value = 0.35;
    this.chimeBus.connect(this.master);
    this.chimeBus.connect(this.reverb);

    this.startWind();
    if (this.night) this.setNight(true);
    this.chordIndex = 0;
    this.nextChordAt = ctx.currentTime + 0.1;
    this.loop();
    this.chimeLoop(3);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend(); else ctx.resume();
    });
  }

  impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  startWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.11;
    const l1 = ctx.createOscillator(), l1g = ctx.createGain();
    l1.frequency.value = 0.07; l1g.gain.value = 220;
    l1.connect(l1g).connect(bp.frequency);
    const l2 = ctx.createOscillator(), l2g = ctx.createGain();
    l2.frequency.value = 0.043; l2g.gain.value = 0.06;
    l2.connect(l2g).connect(g.gain);
    src.connect(bp).connect(g).connect(this.master);
    src.start(); l1.start(); l2.start();
  }

  loop() {
    const ctx = this.ctx;
    const CHORD_LEN = 11;
    while (this.nextChordAt < ctx.currentTime + 1.5) {
      this.playChord(CHORDS[this.chordIndex % CHORDS.length], this.nextChordAt, CHORD_LEN);
      this.chordIndex++;
      this.nextChordAt += CHORD_LEN;
    }
    this.timers.push(setTimeout(() => this.loop(), 500));
  }

  playChord(notes, at, len) {
    const ctx = this.ctx;
    const peak = 0.085 / notes.length;
    notes.forEach((n, idx) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak * (idx === 0 ? 1.3 : 1), at + 4 + idx * 0.4);
      g.gain.setValueAtTime(peak * (idx === 0 ? 1.3 : 1), at + len);
      g.gain.linearRampToValueAtTime(0, at + len + 5);
      g.connect(this.padFilter);
      for (const [type, detune] of [['sine', -5], ['triangle', 6]]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = midi(n);
        o.detune.value = detune;
        o.connect(g);
        o.start(at);
        o.stop(at + len + 5.2);
      }
    });
  }

  bell(note, at, vel = 1, dest = this.chimeBus) {
    const ctx = this.ctx;
    const f = midi(note);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (pan.pan) pan.pan.value = Math.random() * 1.4 - 0.7;
    pan.connect(dest);
    [[1, 1], [2.01, 0.28], [3.98, 0.08]].forEach(([mult, amp]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.09 * vel * amp, at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 3.8 / mult);
      o.connect(g).connect(pan);
      o.start(at);
      o.stop(at + 4);
    });
  }

  chimeLoop(delay) {
    this.timers.push(setTimeout(() => {
      const t = this.ctx.currentTime + 0.05;
      const n = PENTA[(Math.random() * PENTA.length) | 0];
      this.bell(n, t, 0.5 + Math.random() * 0.5);
      if (Math.random() < 0.3) this.bell(PENTA[(Math.random() * PENTA.length) | 0], t + 0.25 + Math.random() * 0.4, 0.4);
      this.chimeLoop(1.6 + Math.random() * 4.5);
    }, delay * 1000));
  }

  /** Little sparkle for easter eggs. */
  sparkle(big = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    const start = (Math.random() * 3) | 0;
    const count = big ? 7 : 4;
    for (let i = 0; i < count; i++) this.bell(PENTA[Math.min(start + i, PENTA.length - 1)], t + i * (big ? 0.11 : 0.13), 0.55);
  }

  applyVolume(fade = 0.6) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.volume;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(target, now + fade);
  }

  setNight(night) {
    this.night = night;
    if (!this.ctx) return;
    this.padFilter.frequency.setTargetAtTime(night ? 650 : 1100, this.ctx.currentTime, 2);
    this.chimeBus.gain.setTargetAtTime(night ? 0.22 : 0.35, this.ctx.currentTime, 2);
  }

  setVolume(v) { this.volume = v; this.applyVolume(); }
  setMuted(m) { this.muted = m; this.applyVolume(); }
}
