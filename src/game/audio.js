class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.started = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started && this.ctx) {
      this.started = true;
      this.startCrowdBed();
    }
  }

  setMuted(flag) {
    this.muted = flag;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(flag ? 0 : 0.032, this.ctx.currentTime, 0.1);
    }
  }

  startCrowdBed() {
    if (!this.ctx) return;
    const dur = 2;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.03 * w) / 1.03;
      data[i] = last * 2.6;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.7;

    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = this.muted ? 0 : 0.032;

    src.connect(filter).connect(this.crowdGain).connect(this.ctx.destination);
    src.start();
  }

  swellCrowd(level = 0.14, dur = 1.4) {
    if (this.muted || !this.crowdGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(t);
    this.crowdGain.gain.linearRampToValueAtTime(level, t + 0.16);
    this.crowdGain.gain.exponentialRampToValueAtTime(0.032, t + dur);
  }

  playKick(power = 0.7) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + power * 80, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    gain.gain.setValueAtTime(0.28 + power * 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);

    // crisp leather snap noise
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.06), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
    const ns = this.ctx.createBufferSource();
    ns.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1200 + power * 900;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.18 + power * 0.18;
    ns.connect(filt).connect(ng).connect(this.ctx.destination);
    ns.start(t);
  }

  playWhistle(long = false) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = long ? 0.65 : 0.24;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2880, t);
    lfo.frequency.value = 34;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
    gain.gain.setValueAtTime(0.1, t + dur - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    lfo.start(t);
    osc.start(t);
    lfo.stop(t + dur + 0.02);
    osc.stop(t + dur + 0.02);
  }

  playEgoAwaken() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Deep anime bass drop
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(160, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.65);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(110, t + 0.65);
    sg.gain.setValueAtTime(0.32, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    sub.connect(lp).connect(sg).connect(this.ctx.destination);
    sub.start(t);
    sub.stop(t + 0.74);

    // Electric rising crystalline chord
    [523.25, 659.25, 987.77, 1318.5].forEach((freq, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq * 0.75, t + i * 0.03);
      o.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 0.55);
      g.gain.setValueAtTime(0.001, t + i * 0.03);
      g.gain.linearRampToValueAtTime(0.09, t + 0.08 + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      o.connect(g).connect(this.ctx.destination);
      o.start(t + i * 0.03);
      o.stop(t + 0.78);
    });
    this.swellCrowd(0.11, 1.2);
  }

  playSuperShot() {
    if (this.muted || !this.ctx) return;
    this.playKick(1.0);
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.42);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(220, t + 0.4);
    o.connect(f).connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.46);
  }

  playGoal(isPlayer = true) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = isPlayer ? [523.25, 659.25, 783.99, 1046.5] : [311.13, 277.18, 233.08];
    notes.forEach((freq, idx) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const start = t + idx * 0.08;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
      o.connect(lp).connect(g).connect(this.ctx.destination);
      o.start(start);
      o.stop(start + 0.68);
    });
    this.swellCrowd(isPlayer ? 0.22 : 0.14, 2.4);
  }

  playPostClang() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    [820, 1460, 2190].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.16 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      o.connect(g).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  }

  playSteal() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.09);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.12);
  }

  playUI() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(760, t);
    o.frequency.exponentialRampToValueAtTime(1120, t + 0.06);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.08);
  }
}

export const sound = new SoundEngine();
