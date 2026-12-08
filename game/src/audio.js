// Harbor Derby sound: every noise is synthesized with WebAudio.
// Crowd bed, whistle, kicks, tackles, post clang and a goal roar — no files.

export class DerbyAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.crowdGain = null;
    this.muted = false;
    this.excitement = 0;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startCrowdBed();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  noiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // soften into a crowd-like wash
      data[i] = last * 1.6;
    }
    return buffer;
  }

  startCrowdBed() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(4);
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 640;
    filter.Q.value = 0.45;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.045;
    source.connect(filter).connect(this.crowdGain).connect(this.master);
    source.start();
  }

  setExcitement(level) {
    this.excitement = Math.max(0, Math.min(1, level));
    if (!this.crowdGain) return;
    const target = 0.04 + this.excitement * 0.11;
    this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
  }

  tone(freqA, freqB, seconds, type, gain, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  noiseHit(seconds, filterFreq, gain, type = "lowpass") {
    if (!this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(seconds + 0.05);
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const amp = this.ctx.createGain();
    const t0 = this.ctx.currentTime;
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(t0);
    source.stop(t0 + seconds + 0.05);
  }

  kick(power = 0.5) {
    this.noiseHit(0.09, 420 + power * 500, 0.16 + power * 0.22);
    this.tone(130, 55, 0.1, "sine", 0.12 + power * 0.16);
  }

  tackle() {
    this.noiseHit(0.14, 300, 0.2);
    this.tone(90, 45, 0.16, "triangle", 0.14);
  }

  bounce() {
    this.tone(210, 120, 0.06, "sine", 0.05);
  }

  post() {
    this.tone(1240, 1180, 0.55, "sine", 0.12);
    this.tone(1860, 1740, 0.4, "sine", 0.05);
  }

  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      const t0 = i * 0.34;
      this.tone(2350, 2250, 0.24, "square", 0.035, t0);
      this.tone(2900, 2800, 0.24, "square", 0.02, t0);
    }
  }

  goalRoar() {
    this.setExcitement(1);
    this.noiseHit(1.8, 900, 0.34, "bandpass");
    this.noiseHit(2.4, 520, 0.26, "bandpass");
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => this.tone(freq, freq, 0.34, "triangle", 0.07, i * 0.13));
  }

  uiClick() {
    this.tone(660, 880, 0.07, "triangle", 0.06);
  }
}
