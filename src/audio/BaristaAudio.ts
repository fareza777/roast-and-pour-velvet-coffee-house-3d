/**
 * Roast & Pour: Velvet Coffee House 3D — Pure Barista ASMR Foley & Cafe Ambient Audio Engine (v1.1.0).
 *
 * STRICT SALAF COMPLIANCE:
 * - ZERO musical instruments, ZERO melodies, ZERO BGM chords or musical notes.
 * - 100% pure acoustic barista foley: ceramic clinks, burr grinder whir, solid brass tamper click,
 *   9-bar espresso hiss, steam wand purge, bamboo chasen whisking, liquid pour trickle, crystal ice
 *   clinks, cocoa shaker rustle, hinoki wood tray slide, slow Kyoto cold-brew droplet plink, and
 *   optional morning courtyard breeze / gentle evening rain ambient.
 */

export class BaristaAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxEnabled = true;
  private ambientEnabled = true;
  private isDarkTheme = false;
  private lastWhiskAt = 0;

  private grindGain: GainNode | null = null;
  private grindFilter: BiquadFilterNode | null = null;
  private extractGain: GainNode | null = null;
  private extractFilter: BiquadFilterNode | null = null;
  private steamGain: GainNode | null = null;
  private steamFilter: BiquadFilterNode | null = null;
  private pourGain: GainNode | null = null;
  private pourFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.setupContinuousBeds();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncAmbient();
  }

  public setConfig(sfxEnabled: boolean, ambientEnabled: boolean, isDarkTheme: boolean): void {
    this.sfxEnabled = sfxEnabled;
    this.ambientEnabled = ambientEnabled;
    this.isDarkTheme = isDarkTheme;
    if (!sfxEnabled) {
      this.setGrindActive(false);
      this.setExtractActive(false);
      this.setSteamFrothingActive(false);
      this.setPourActive(false);
    }
    this.syncAmbient();
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    return buf;
  }

  private setupContinuousBeds(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;

    const makeLoop = (filterType: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return { filter, gain };
    };

    const g = makeLoop('bandpass', 420, 1.8);
    this.grindFilter = g.filter;
    this.grindGain = g.gain;

    const e = makeLoop('bandpass', 2400, 1.2);
    this.extractFilter = e.filter;
    this.extractGain = e.gain;

    // Silky microfoam steam wand vortex purr (low-mid airy swirling hiss)
    const st = makeLoop('bandpass', 1150, 2.8);
    this.steamFilter = st.filter;
    this.steamGain = st.gain;

    const p = makeLoop('bandpass', 1050, 2.4);
    this.pourFilter = p.filter;
    this.pourGain = p.gain;

    const a = makeLoop('lowpass', 620, 0.7);
    this.ambientFilter = a.filter;
    this.ambientGain = a.gain;
  }

  private syncAmbient(): void {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    const targetGain = this.ambientEnabled ? (this.isDarkTheme ? 0.045 : 0.022) : 0.0001;
    const targetFreq = this.isDarkTheme ? 1150 : 480;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.35);
    this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.4);
  }

  public setGrindActive(active: boolean, progress = 0): void {
    if (!this.ctx || !this.grindGain || !this.grindFilter) return;
    const now = this.ctx.currentTime;
    const vol = active && this.sfxEnabled ? 0.16 : 0.0001;
    this.grindGain.gain.setTargetAtTime(vol, now, 0.05);
    if (active) {
      this.grindFilter.frequency.setTargetAtTime(360 + progress * 240 + Math.random() * 55, now, 0.04);
      if (Math.random() < 0.32) this.playBeanCrackle();
    }
  }

  private playBeanCrackle(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 1800 + Math.random() * 1400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 2.2, 0.032);
  }

  /** Solid brushed-brass calibrated tamper press thud + crisp mechanical latch click! */
  public playTamperClick(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Low dry wooden-basket tamp thump
    const thudSrc = ctx.createBufferSource();
    thudSrc.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.22, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.075);
    thudSrc.connect(lp);
    lp.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudSrc.start(now, Math.random() * 1.5, 0.08);

    // Crisp spring-calibrated tamper click 35ms later
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3900;
    bp.Q.value = 16;
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.14, now + 0.035);
    clickGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.075);
    clickSrc.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickSrc.start(now + 0.035, Math.random() * 1.8, 0.045);
  }

  /** Gentle brisk bamboo-chasen whisking froth swish against ceramic chawan bowl. */
  public playBambooWhiskTick(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWhiskAt < 95) return;
    this.lastWhiskAt = nowMs;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1950 + Math.random() * 550;
    bp.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.075);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 2.0, 0.08);
  }

  public setSteamFrothingActive(active: boolean, tempNorm = 0.5): void {
    if (!this.ctx || !this.steamGain || !this.steamFilter) return;
    const now = this.ctx.currentTime;
    const vol = active && this.sfxEnabled ? 0.09 + tempNorm * 0.08 : 0.0001;
    this.steamGain.gain.setTargetAtTime(vol, now, 0.06);
    if (active) {
      // Acoustic microfoam vortex lowers slightly in airy hiss pitch as milk turns velvety thick at 60-65°C!
      this.steamFilter.frequency.setTargetAtTime(1650 - tempNorm * 680 + Math.random() * 80, now, 0.06);
    }
  }

  /** Metallic bayonet lock-in snap when portafilter twists 55° into the group head. */
  public playBayonetLock(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.045;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = i === 0 ? 1850 : 3200;
      bp.Q.value = 14;
      const g = ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.16 : 0.20, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.055);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(t, Math.random() * 1.6, 0.06);
    }
  }

  /** Material-specific settle clink: resonant thick ceramic porcelain vs crisp borosilicate glass! */
  public playVesselSettle(isGlass: boolean, strength = 1.0): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = isGlass ? (4800 + Math.random() * 500) : (2650 + Math.random() * 320);
    flt.Q.value = isGlass ? 20.0 : 10.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime((isGlass ? 0.14 : 0.19) * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + (isGlass ? 0.048 : 0.068));
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 2.0, 0.075);
  }

  public setExtractActive(active: boolean, pressureNorm = 0.5): void {
    if (!this.ctx || !this.extractGain || !this.extractFilter) return;
    const now = this.ctx.currentTime;
    const vol = active && this.sfxEnabled ? 0.07 + pressureNorm * 0.11 : 0.0001;
    this.extractGain.gain.setTargetAtTime(vol, now, 0.06);
    if (active) {
      this.extractFilter.frequency.setTargetAtTime(1600 + pressureNorm * 2200, now, 0.06);
    }
  }

  public setPourActive(active: boolean, fillProgress = 0.5): void {
    if (!this.ctx || !this.pourGain || !this.pourFilter) return;
    const now = this.ctx.currentTime;
    const vol = active && this.sfxEnabled ? 0.14 : 0.0001;
    this.pourGain.gain.setTargetAtTime(vol, now, 0.06);
    if (active) {
      this.pourFilter.frequency.setTargetAtTime(720 + fillProgress * 1250 + Math.random() * 90, now, 0.05);
    }
  }

  public playCeramicClink(strength = 1.0): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 3400 + Math.random() * 450;
    flt.Q.value = 14.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 2.0, 0.06);
  }

  public playIceClink(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.05;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 4600 + i * 700 + Math.random() * 400;
      flt.Q.value = 18.0;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.15 - i * 0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 2.0, 0.05);
    }
  }

  public playGarnishShake(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.065;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 4200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 2.0, 0.055);
    }
  }

  public playTraySlide(silkyGlide = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(520, now);
    flt.frequency.exponentialRampToValueAtTime(silkyGlide ? 1280 : 980, now + 0.34);
    flt.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.42);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 1.5, 0.45);
    window.setTimeout(() => this.playCeramicClink(silkyGlide ? 1.05 : 0.85), 320);
  }

  public playSteamPuff(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 2600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.24);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 2.0, 0.26);
  }

  /** Ultra-gentle distant cold-brew tower droplet plink (pure acoustic water drip). */
  public playColdBrewDrip(): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambientEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.032);
    bp.Q.value = 18;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0003, now + 0.038);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 2.0, 0.04);
  }

  public playCoinTap(count = 3): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < Math.min(5, count); i++) {
      const t = now + i * 0.048;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 5200 + Math.random() * 900;
      flt.Q.value = 22;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.038);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 2.0, 0.042);
    }
  }
}
