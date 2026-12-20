// Tideline Post — procedural WebAudio: engine, wind, chimes, stamp, thud.
// No assets. Everything is guarded; audio stays silent until resume()
// is called from a user gesture.

function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let engineOsc = null;
  let engineSub = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windFilter = null;
  let noiseBuffer = null;

  function makeNoiseBuffer() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Slightly smoothed noise reads as wind rather than static.
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    return buf;
  }

  function startEngine() {
    if (!ctx || engineOsc) return;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineFilter.Q.value = 0.8;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 72;

    engineSub = ctx.createOscillator();
    engineSub.type = 'triangle';
    engineSub.frequency.value = 36;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    engineOsc.connect(engineFilter);
    engineSub.connect(subGain);
    subGain.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineSub.start();

    // Wind: looping filtered noise, gain follows airspeed.
    noiseBuffer = makeNoiseBuffer();
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.55;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
  }

  function resume() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.9;
        master.connect(ctx.destination);
        startEngine();
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch (err) {
      /* audio is optional decoration */
    }
  }

  function setMuted(m) {
    muted = !!m;
    try {
      if (ctx && master) {
        master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
      }
    } catch (err) { /* ignore */ }
  }

  function engine(throttle, speed) {
    try {
      if (!ctx || !engineOsc) return;
      const t = ctx.currentTime;
      const thr = clampNum(throttle || 0, 0, 1);
      const spd = clampNum(speed || 0, 0, 220);
      const freq = 52 + thr * 118 + spd * 0.16;
      engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
      engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + thr * 900 + spd * 2.2, t, 0.1);
      engineGain.gain.setTargetAtTime(0.012 + thr * 0.05, t, 0.12);
      const wind = clampNum((spd - 38) / 520, 0, 0.13);
      windGain.gain.setTargetAtTime(wind, t, 0.18);
      windFilter.frequency.setTargetAtTime(420 + spd * 6.5, t, 0.18);
    } catch (err) { /* ignore */ }
  }

  function tone(freq, start, dur, type, vol, slideTo) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function noiseBurst(start, dur, vol, filterFreq, type) {
    if (!noiseBuffer) noiseBuffer = makeNoiseBuffer();
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = 0.7 + Math.random() * 0.5;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(start, Math.random() * 1.2);
    src.stop(start + dur + 0.05);
  }

  const CHIMES = {
    ring: [[880, 0], [1318.5, 0.07]],
    bullseye: [[784, 0], [1046.5, 0.06], [1568, 0.12], [2093, 0.19]],
    postmark: [[659.3, 0], [987.8, 0.09]],
    objective: [[523.3, 0], [659.3, 0.1], [784, 0.2], [1046.5, 0.3]],
    stall: [[392, 0], [349.2, 0.13], [392, 0.26]],
    landing: [[440, 0], [659.3, 0.11], [880, 0.22]],
  };

  function chime(kind) {
    try {
      if (!ctx || muted) return;
      const notes = CHIMES[kind] || CHIMES.ring;
      const t = ctx.currentTime + 0.01;
      const type = kind === 'stall' ? 'square' : 'sine';
      const vol = kind === 'stall' ? 0.05 : 0.11;
      for (const [freq, delay] of notes) {
        tone(freq, t + delay, 0.34, type, vol);
        if (kind === 'bullseye' || kind === 'objective') {
          tone(freq * 2, t + delay, 0.2, 'sine', vol * 0.32);
        }
      }
    } catch (err) { /* ignore */ }
  }

  function thud() {
    try {
      if (!ctx || muted) return;
      const t = ctx.currentTime + 0.01;
      tone(96, t, 0.42, 'sine', 0.32, 38);
      noiseBurst(t, 0.3, 0.2, 320, 'lowpass');
    } catch (err) { /* ignore */ }
  }

  function stamp() {
    try {
      if (!ctx || muted) return;
      const t = ctx.currentTime + 0.01;
      // Rubber stamp: short papery slap plus a low wooden knock.
      noiseBurst(t, 0.09, 0.24, 2400, 'bandpass');
      tone(150, t, 0.16, 'triangle', 0.2, 74);
      noiseBurst(t + 0.02, 0.16, 0.1, 700, 'lowpass');
    } catch (err) { /* ignore */ }
  }

  return { resume, setMuted, engine, chime, thud, stamp };
}
