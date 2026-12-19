// Every sound in Senja Runway is synthesized — no audio assets.
//
// The putter of the prop, wind swelling with airspeed, chimes for
// the rings, a stall warning, touchdown thuds: oscillators and
// filtered noise throughout. Browsers insist on a user gesture
// before audio may start, so the graph is built lazily, on the
// first interaction.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  /** Build the graph on first use; harmless on every key press. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const Ctor = window.AudioContext
      || window.webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    this.ctx = ctx;

    const bus = ctx.createGain();
    bus.gain.value = this.muted ? 0 : 0.9;
    bus.connect(ctx.destination);
    this.master = bus;

    // Engine: a sawtooth plus a square sub-oscillator, slightly
    // apart in character, tamed by a lowpass. update() bends the
    // pitch with the throttle.
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    this.engineGain = engGain;

    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 520;

    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.value = 72;
    this.engineOsc = saw;

    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 36;
    this.engineSub = sub;

    const subLevel = ctx.createGain();
    subLevel.gain.value = 0.5;

    saw.connect(engFilter);
    sub.connect(subLevel);
    subLevel.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(bus);
    saw.start();
    sub.start();

    // Wind: two seconds of smoothed noise on a loop, pushed
    // through a bandpass that climbs as the plane goes faster.
    const frames = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let carry = 0;
    for (let i = 0; i < frames; i++) {
      const white = Math.random() * 2 - 1;
      carry = carry * 0.72 + white * 0.28;
      channel[i] = carry * 1.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 640;
    bp.Q.value = 0.55;
    this.windFilter = bp;

    const wGain = ctx.createGain();
    wGain.gain.value = 0;
    this.windGain = wGain;

    noise.connect(bp);
    bp.connect(wGain);
    wGain.connect(bus);
    noise.start();
  }

  /** Frame-by-frame levels: throttle 0..1, airspeed in m/s. */
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const pitch = 58 + throttle * 96;
    this.engineOsc.frequency.setTargetAtTime(pitch, t, 0.08);
    this.engineSub.frequency
      .setTargetAtTime(pitch / 2, t, 0.08);

    const engLevel = flying ? 0.028 + throttle * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(engLevel, t, 0.12);

    const wLevel = flying ? Math.min(0.16, speed / 620) : 0;
    this.windGain.gain.setTargetAtTime(wLevel, t, 0.15);
    this.windFilter.frequency
      .setTargetAtTime(420 + speed * 9, t, 0.15);
  }

  /** A single enveloped note, optionally gliding to a new pitch. */
  tone(freq, dur, type = 'sine', gain = 0.12,
    delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const begins = ctx.currentTime + delay;

    const voice = ctx.createOscillator();
    voice.type = type;
    voice.frequency.setValueAtTime(freq, begins);
    if (slideTo) {
      voice.frequency
        .exponentialRampToValueAtTime(slideTo, begins + dur);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, begins);
    env.gain.linearRampToValueAtTime(gain, begins + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, begins + dur);

    voice.connect(env);
    env.connect(this.master);
    voice.start(begins);
    voice.stop(begins + dur + 0.05);
  }

  ringChime(combo) {
    const root = 660 + Math.min(combo, 6) * 55;
    this.tone(root, 0.34, 'sine', 0.14);
    this.tone(root * 1.5, 0.42, 'sine', 0.1, 0.07);
  }

  stallWarn() {
    this.tone(980, 0.13, 'square', 0.045);
  }

  gearClunk() {
    this.tone(120, 0.16, 'triangle', 0.16, 0, 62);
  }

  touchdown() {
    // A soft thud, then two notes of relief.
    const notes = [
      [84, 0.3, 'triangle', 0.22, 0, 44],
      [523, 0.5, 'sine', 0.1, 0.18],
      [784, 0.7, 'sine', 0.1, 0.34],
    ];
    for (const args of notes) this.tone(...args);
  }

  crash() {
    const notes = [
      [160, 0.8, 'sawtooth', 0.18, 0, 38],
      [72, 1.0, 'triangle', 0.24, 0.02, 30],
    ];
    for (const args of notes) this.tone(...args);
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
