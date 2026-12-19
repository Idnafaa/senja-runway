// Procedural sound for Senja Runway — no audio files at all.
//
// A puttering prop engine, wind that rises with airspeed, ring
// chimes, a stall warner and touchdown thuds, all built from
// oscillators and filtered noise. The graph is created lazily on
// the first user gesture, as browsers require.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  /** Builds the graph once; safe to call on every key press. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;

    const ctx = new AudioCtor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.9;
    master.connect(ctx.destination);
    this.master = master;

    // Engine voice: two detuned oscillators (saw + square sub)
    // through a lowpass; pitch tracks the throttle in update().
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    this.engineGain = engineGain;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 520;

    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sawtooth';
    mainOsc.frequency.value = 72;
    this.engineOsc = mainOsc;

    const subOsc = ctx.createOscillator();
    subOsc.type = 'square';
    subOsc.frequency.value = 36;
    this.engineSub = subOsc;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;

    mainOsc.connect(engineFilter);
    subOsc.connect(subGain).connect(engineFilter);
    engineFilter.connect(engineGain).connect(master);
    mainOsc.start();
    subOsc.start();

    // Wind voice: two seconds of smoothed noise, looped through
    // a bandpass whose centre climbs with airspeed.
    const sampleCount = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    let smoothed = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      smoothed = smoothed * 0.72 + white * 0.28;
      samples[i] = smoothed * 1.6;
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.55;
    this.windFilter = windFilter;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    this.windGain = windGain;

    noiseSource.connect(windFilter).connect(windGain).connect(master);
    noiseSource.start();
  }

  /** Per-frame levels from throttle (0..1) and airspeed (m/s). */
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const rpm = 58 + throttle * 96;
    this.engineOsc.frequency.setTargetAtTime(rpm, now, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm / 2, now, 0.08);

    const engineLevel = flying ? 0.028 + throttle * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(engineLevel, now, 0.12);

    const windLevel = flying ? Math.min(0.16, speed / 620) : 0;
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 9, now, 0.15);
  }

  /** One short enveloped tone, optionally sliding to another pitch. */
  tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const startAt = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startAt);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, startAt + dur);
    }

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, startAt);
    envelope.gain.linearRampToValueAtTime(gain, startAt + 0.015);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

    osc.connect(envelope).connect(this.master);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.05);
  }

  ringChime(combo) {
    const baseNote = 660 + Math.min(combo, 6) * 55;
    this.tone(baseNote, 0.34, 'sine', 0.14);
    this.tone(baseNote * 1.5, 0.42, 'sine', 0.1, 0.07);
  }

  stallWarn() {
    this.tone(980, 0.13, 'square', 0.045);
  }

  gearClunk() {
    this.tone(120, 0.16, 'triangle', 0.16, 0, 62);
  }

  touchdown() {
    this.tone(84, 0.3, 'triangle', 0.22, 0, 44);
    this.tone(523, 0.5, 'sine', 0.1, 0.18);
    this.tone(784, 0.7, 'sine', 0.1, 0.34);
  }

  crash() {
    this.tone(160, 0.8, 'sawtooth', 0.18, 0, 38);
    this.tone(72, 1.0, 'triangle', 0.24, 0.02, 30);
  }

  click() {
    this.tone(880, 0.07, 'sine', 0.07);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : 0.9;
    }
    return this.muted;
  }
}
