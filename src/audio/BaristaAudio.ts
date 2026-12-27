/**
 * Roast & Pour: Velvet Coffee House 3D — Pure Barista ASMR Foley & Cafe Ambient Audio Engine.
 *
 * STRICT SALAF COMPLIANCE:
 * - ZERO musical instruments, ZERO melodies, ZERO BGM chords or musical notes.
 * - 100% pure acoustic barista foley (ceramic cup clink, burr grinder whir, pressurized
 *   espresso steam hiss, liquid pouring trickle, ice cubes clinking in glass, cocoa shaker
 *   rustle, hinoki wood tray slide) and optional soft nature ambient (morning breeze / gentle rain).
 */

export class BaristaAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxEnabled = true;
  private ambientEnabled = true;
  private isDarkTheme = false;

  // Continuous looping foley voices
  private grindGain: GainNode | null = null;
  private grindFilter: BiquadFilterNode | null = null;
  private extractGain: GainNode | null = null;
  private extractFilter: BiquadFilterNode | null = null;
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
      this.setPourActive(false);
    }
    this.syncAmbient();
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise for realistic organic foley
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

    // 1. Gravelly burr coffee grinder bed
    const g = makeLoop('bandpass', 420, 1.8);
    this.grindFilter = g.filter;
    this.grindGain = g.gain;

    // 2. Pressurized espresso extraction hiss + steam purr
    const e = makeLoop('bandpass', 2400, 1.2);
    this.extractFilter = e.filter;
    this.extractGain = e.gain;

    // 3. Liquid pour trickle & microfoam swirl
    const p = makeLoop('bandpass', 1050, 2.4);
    this.pourFilter = p.filter;
    this.pourGain = p.gain;

    // 4. Soft distant morning courtyard breeze (Light) / evening rain on glass (Dark)
    const a = makeLoop('lowpass', 620, 0.7);
    this.ambientFilter = a.filter;
    this.ambientGain = a.gain;
  }

  private syncAmbient(): void {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    const targetGain = this.ambientEnabled ? (this.isDarkTheme ? 0.045 : 0.022) : 0.0001;
    const targetFreq = this.isDarkTheme ? 1150 : 480; // Rain on glass vs gentle breeze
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
      // Subtle mechanical burr pitch-grain shift as beans crush finer
      this.grindFilter.frequency.setTargetAtTime(360 + progress * 240 + Math.random() * 55, now, 0.04);
      if (Math.random() < 0.32) {
        this.playBeanCrackle();
      }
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
      // Acoustic cup cavity resonance rises subtly as vessel fills!
      this.pourFilter.frequency.setTargetAtTime(720 + fillProgress * 1250 + Math.random() * 90, now, 0.05);
    }
  }

  /** Crisp non-melodic ceramic saucer tap (short damped physical click). */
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

  /** Crisp ice cube splash & glass clink inside iced lattes / cold brews. */
  public playIceClink(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Double short high-Q glass tick + micro splash
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.055;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 4600 + i * 700 + Math.random() * 400;
      flt.Q.value = 18.0;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14 - i * 0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 2.0, 0.05);
    }
  }

  /** Soft brass shaker rustle for cocoa/cardamom/pistachio dusting. */
  public playGarnishShake(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.07;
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

  /** Smooth hinoki wood friction slide + mechanical brass pickup chute latch. */
  public playTraySlide(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(520, now);
    flt.frequency.exponentialRampToValueAtTime(980, now + 0.34);
    flt.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.42);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 1.5, 0.45);
    // Crisp ceramic settle click at chute arrival
    window.setTimeout(() => this.playCeramicClink(0.85), 340);
  }

  /** Pressurized brass lever snap + soft steam puff when hitting Velvet Crema Zone! */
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

  /** Tactile brass coin counter clink (non-musical dry percussive metal tap). */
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
