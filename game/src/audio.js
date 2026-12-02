// audio.js — every sound is synthesised with WebAudio. No audio files.
// Engine hum follows speed, tyres screech while drifting, the countdown
// beeps, and the finish plays a short fanfare.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidSource = null;
    this.skidGain = null;
    this.skidFilter = null;
  }

  // Must be called from a user gesture at least once; afterwards it is safe
  // to call update() every frame.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      // Engine: two detuned saws through a low-pass filter.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 700;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Skid: looped white noise through a band-pass.
      const length = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = buffer;
      this.skidSource.loop = true;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 900;
      this.skidFilter.Q.value = 1.2;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSource.connect(this.skidFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSource.start();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.ctx.destination) {
      // Mute by pulling the master path down; nodes stay running.
      this.engineGain.gain.value = 0;
      this.skidGain.gain.value = 0;
    }
  }

  // Called every frame while racing: speedRatio 0..1, throttle 0..1,
  // drift 0..1, offTrack true on grass.
  update(speedRatio, throttle, drift, offTrack) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 0.25 + speedRatio * 0.75;
    const freq = 55 + rpm * 165 + throttle * 22;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.494, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + rpm * 1500, t, 0.08);
    const target = 0.05 + throttle * 0.05 + speedRatio * 0.03;
    this.engineGain.gain.setTargetAtTime(target, t, 0.09);
    const skidTarget = drift > 0.15 ? Math.min(0.12, drift * 0.16) : 0;
    this.skidGain.gain.setTargetAtTime(offTrack ? skidTarget * 0.4 : skidTarget, t, 0.05);
  }

  idle() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(0, t, 0.1);
  }

  beep(frequency, duration, when = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    } catch {
      // Audio is decoration; never break the game for it.
    }
  }

  countdownBeep(final) {
    this.beep(final ? 1318 : 880, final ? 0.5 : 0.16);
  }

  thud() {
    this.beep(140, 0.12);
  }

  fanfare() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((freq, i) => this.beep(freq, 0.22, i * 0.13));
  }
}
