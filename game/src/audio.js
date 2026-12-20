// WebAudio only — engine hum tied to throttle, wind tied to speed, and
// small chimes for rings, drops and landings. No audio files anywhere.
export class TidelineAudio {
  constructor() {
    this.ctx = null; this.muted = false;
    this.engineOsc = null; this.engineGain = null; this.windGain = null;
  }
  ensureStarted() {
    if (this.ctx || typeof window === "undefined" || !window.AudioContext) return;
    try {
      this.ctx = new window.AudioContext();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = 420;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
      const noise = this.ctx.createBufferSource();
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer; noise.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = "bandpass"; band.frequency.value = 900;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
      noise.connect(band).connect(this.windGain).connect(this.ctx.destination);
      noise.start();
    } catch { this.ctx = null; }
  }
  updateEngine(throttle, speedKt, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = this.muted || !flying ? 0 : 0.016 + throttle * 0.05;
    this.engineGain.gain.setTargetAtTime(level, t, 0.12);
    this.engineOsc.frequency.setTargetAtTime(58 + throttle * 96 + speedKt * 0.12, t, 0.1);
    this.windGain.gain.setTargetAtTime(
      this.muted || !flying ? 0 : Math.min(0.045, speedKt / 4200), t, 0.2);
  }
  tone(freq, seconds, type = "sine", gain = 0.08, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }
  ringChime(bullseye = false) {
    this.tone(bullseye ? 1180 : 880, 0.28, "sine", 0.09);
    this.tone(bullseye ? 1760 : 1320, 0.34, "sine", 0.07, 0.07);
  }
  dropWhistle() { this.tone(720, 0.5, "triangle", 0.05); }
  splash() { this.tone(220, 0.3, "triangle", 0.09); this.tone(330, 0.22, "sine", 0.06, 0.08); }
  thud(hard = false) { this.tone(hard ? 70 : 105, 0.32, "sine", 0.16); }
  stallBuzzer() { this.tone(1240, 0.14, "square", 0.028); }
  medalFanfare() { [660, 880, 1108, 1320].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.09, i * 0.13)); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
