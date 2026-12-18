export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      // Shared white noise buffer for cannon blasts & explosions
      const sampleRate = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sampleRate * 1.2, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Subtle low engine purr
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 46;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 140;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
    } catch {
      // Audio unavailable in headless environment
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted() {
    return this.muted;
  }

  public updateEngine(speedRatio: number, turning: boolean, active: boolean) {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const effort = Math.min(1.2, Math.abs(speedRatio) + (turning ? 0.25 : 0));
    this.engineOsc.frequency.setTargetAtTime(44 + effort * 54, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(125 + effort * 210, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.032 + effort * 0.045, now, 0.1);
  }

  public playSmoky(volume = 0.85) {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Punchy low sub drop
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    og.gain.setValueAtTime(0.55 * volume, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.3);

    // Filtered noise crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(780, now);
    flt.frequency.exponentialRampToValueAtTime(160, now + 0.32);
    flt.Q.value = 0.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55 * volume, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.master);
    src.start(now);
    src.stop(now + 0.38);
  }

  public playRailgunCharge() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc2.type = "sine";
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.44);
    osc2.frequency.setValueAtTime(420, now);
    osc2.frequency.exponentialRampToValueAtTime(1760, now + 0.44);

    const flt = this.ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(600, now);
    flt.frequency.exponentialRampToValueAtTime(2600, now + 0.44);
    flt.Q.value = 2.4;

    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.38);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(flt);
    osc2.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.48);
    osc2.stop(now + 0.48);
  }

  public playRailgunFire() {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Electric whip sweep
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    og.gain.setValueAtTime(0.5, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.5);

    // Thunder crack noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(3600, now);
    flt.frequency.exponentialRampToValueAtTime(220, now + 0.52);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.65, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.master);
    src.start(now);
    src.stop(now + 0.6);
  }

  public playExplosion(scale = 1) {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(520 * scale, now);
    flt.frequency.exponentialRampToValueAtTime(75, now + 0.48 * scale);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.75, 0.45 * scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55 * scale);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.6 * scale);
  }

  public playPickup(isGold = false) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isGold ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = isGold ? "triangle" : "sine";
      const t = now + i * (isGold ? 0.08 : 0.065);
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playGoldSiren() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.72;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.linearRampToValueAtTime(760, t + 0.34);
      osc.frequency.linearRampToValueAtTime(420, t + 0.68);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.7);
    }
  }

  public playFlag(captured: boolean) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = captured ? [440, 554.37, 659.25, 880] : [392, 523.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = "triangle";
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public dispose() {
    try {
      this.engineOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
