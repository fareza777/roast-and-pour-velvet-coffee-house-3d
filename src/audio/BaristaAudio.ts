/**
 * Roast & Pour: Velvet Coffee House 3D — AAA v2.0.0 3D Binaural Barista ASMR Foley Engine.
 *
 * STRICT SALAF COMPLIANCE (NON-NEGOTIABLE):
 * - ZERO musical instruments, ZERO melodies, ZERO chords, ZERO BGM music.
 * - 100% pure acoustic barista foley & natural ambient atmospheres:
 *   * Spatial 3D Stereo Panning (Grinder left -0.40, Espresso center 0.0, Tray slide 0.0 -> +0.68, Cold-Brew left -0.58)
 *   * Master DynamicsCompressorNode Limiter (zero clipping under dense overlapping ASMR triggers!)
 *   * Multi-mode inharmonic physical ceramic & crystal borosilicate glass resonance (authentic clink!)
 *   * Organic water-droplet liquid pour texture rising naturally in resonance pitch as vessel fills
 *   * Tactile espresso knock-box thud, brass tamper latch, bayonet twist, chasen whisking, scalding warning hiss
 *   * 5 Unique Venue Natural Ambiences (morning courtyard breeze, Kyoto bamboo fountain trickle,
 *     botanical conservatory glass rain, coastal distant ocean surf, warm grand roastery room tone)
 */

export class BaristaAudio {
  private ctx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxEnabled = true;
  private ambientEnabled = true;
  private isDarkTheme = false;
  private venueIndex = 0;
  private lastWhiskAt = 0;
  private lastPourBubbleAt = 0;
  private lastVenueAmbientTick = 0;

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
  private ambientLfoGain: GainNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -8;
      this.masterLimiter.knee.value = 12;
      this.masterLimiter.ratio.value = 8;
      this.masterLimiter.attack.value = 0.003;
      this.masterLimiter.release.value = 0.14;
      this.masterLimiter.connect(this.ctx.destination);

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

  public setVenueAmbience(venueIndex: number): void {
    this.venueIndex = Math.max(0, Math.min(4, venueIndex));
    this.syncAmbient();
  }

  private getOutput(): AudioNode {
    return this.masterLimiter ?? this.ctx!.destination;
  }

  private createPanner(pan: number): AudioNode {
    if (!this.ctx) return this.getOutput();
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.getOutput());
      return p;
    }
    return this.getOutput();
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

    const makeLoop = (filterType: BiquadFilterType, freq: number, q: number, pan: number) => {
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
      gain.connect(this.createPanner(pan));
      src.start();
      return { filter, gain };
    };

    // Spatialized Bar Stations!
    const g = makeLoop('bandpass', 420, 1.8, -0.42); // Burr Grinder sits left on counter
    this.grindFilter = g.filter;
    this.grindGain = g.gain;

    const e = makeLoop('bandpass', 2400, 1.2, -0.10); // Espresso left grouphead
    this.extractFilter = e.filter;
    this.extractGain = e.gain;

    const st = makeLoop('bandpass', 1150, 2.8, -0.26); // Left steam wand
    this.steamFilter = st.filter;
    this.steamGain = st.gain;

    const p = makeLoop('bandpass', 1050, 2.4, 0.02); // Center serving tray
    this.pourFilter = p.filter;
    this.pourGain = p.gain;

    const a = makeLoop('lowpass', 580, 0.7, 0.0); // Natural Venue Ambient Bed
    this.ambientFilter = a.filter;
    this.ambientGain = a.gain;

    // Ultra-slow natural ocean-surf / breeze swell modulation (0.14 Hz sub-audio envelope, non-musical!)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.0;
    lfo.connect(lfoGain);
    lfoGain.connect(this.ambientGain.gain);
    lfo.start();
    this.ambientLfoGain = lfoGain;
  }

  private syncAmbient(): void {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    // 5 Venue-Specific Natural Acoustics:
    // 0: Courtyard morning breeze | 1: Bamboo garden gentle air | 2: Botanical glass rain mist
    // 3: Coastal Terrace soft distant ocean surf swell | 4: Grand Flagship warm quiet room air
    const venueFreqs = [460, 560, 920, 380, 340];
    const venueGains = [0.020, 0.024, 0.032, 0.030, 0.018];
    const targetGain = this.ambientEnabled ? (this.isDarkTheme ? 0.044 : venueGains[this.venueIndex]) : 0.0001;
    const targetFreq = this.isDarkTheme ? 1150 : venueFreqs[this.venueIndex];

    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.35);
    this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.4);
    if (this.ambientLfoGain) {
      // Gentle rhythmic ocean-wave breath ONLY on Venue 3 (Coastal Terrace) when ambient is active!
      const swell = this.ambientEnabled && !this.isDarkTheme && this.venueIndex === 3 ? 0.014 : 0.0;
      this.ambientLfoGain.gain.setTargetAtTime(swell, now, 0.5);
    }
  }

  /**
   * Physical Acoustic Impact Helper: short broadband noise transient + inharmonic damped air-cavity modes
   * (sounds like real stoneware ceramics / borosilicate glass tapping — zero musical pitch or melody!)
   */
  private playModalImpact(freqs: number[], decaySec: number, gainAmp: number, pan = 0): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.createPanner(pan);

    // 1. Short physical contact impulse click
    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = freqs[0] * 1.15;
    hp.Q.value = 3.5;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(gainAmp * 0.65, now);
    cg.gain.exponentialRampToValueAtTime(0.0004, now + 0.018);
    click.connect(hp);
    hp.connect(cg);
    cg.connect(dest);
    click.start(now, Math.random() * 2.0, 0.024);

    // 2. High-Q resonant noise modes (pure acoustic object body resonance, strictly non-musical!)
    for (let i = 0; i < freqs.length; i++) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freqs[i] * (0.97 + Math.random() * 0.06);
      bp.Q.value = 26 + i * 10;
      const g = ctx.createGain();
      const amp = gainAmp * (i === 0 ? 0.9 : 0.45);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0004, now + decaySec * (1 - i * 0.22));
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(now, Math.random() * 2.2, decaySec + 0.02);
    }
  }

  public setGrindActive(active: boolean, progress = 0): void {
    if (!this.ctx || !this.grindGain || !this.grindFilter) return;
    const now = this.ctx.currentTime;
    const vol = active && this.sfxEnabled ? 0.16 : 0.0001;
    this.grindGain.gain.setTargetAtTime(vol, now, 0.05);
    if (active) {
      this.grindFilter.frequency.setTargetAtTime(340 + progress * 250 + Math.random() * 60, now, 0.04);
      if (Math.random() < 0.36) this.playBeanCrackle();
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
    flt.frequency.value = 1750 + Math.random() * 1600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.025);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.createPanner(-0.42));
    src.start(now, Math.random() * 2.2, 0.030);
  }

  /** Calibrated brass tamper press thud + spring latch click (panned left at grinder). */
  public playTamperClick(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.createPanner(-0.38);
    const thudSrc = ctx.createBufferSource();
    thudSrc.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.24, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.08);
    thudSrc.connect(lp);
    lp.connect(thudGain);
    thudGain.connect(dest);
    thudSrc.start(now, Math.random() * 1.5, 0.085);

    window.setTimeout(() => this.playModalImpact([3850, 5600], 0.042, 0.14, -0.35), 35);
  }

  /** Crisp barista knock-box wooden puck tap when clearing spent grounds between cups. */
  public playKnockBoxThud(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 210;
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.095);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.createPanner(-0.52));
    src.start(now, Math.random() * 1.5, 0.10);
  }

  /** Gentle brisk bamboo-chasen whisking froth swish against ceramic chawan bowl. */
  public playBambooWhiskTick(vigor = 1.0): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWhiskAt < 85) return;
    this.lastWhiskAt = nowMs;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850 + vigor * 420 + Math.random() * 480;
    bp.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.14, 0.075 + vigor * 0.045), now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.070);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.createPanner(0.02));
    src.start(now, Math.random() * 2.0, 0.075);
  }

  public setSteamFrothingActive(active: boolean, tempNorm = 0.5): void {
    if (!this.ctx || !this.steamGain || !this.steamFilter) return;
    const now = this.ctx.currentTime;
    const isScalding = tempNorm > 0.86;
    const vol = active && this.sfxEnabled ? (isScalding ? 0.19 : 0.09 + tempNorm * 0.08) : 0.0001;
    this.steamGain.gain.setTargetAtTime(vol, now, 0.05);
    if (active) {
      // Smooth microfoam purr drops lower in tone at 60–65°C, then rises into harsh sputtering hiss if scalded >74°C!
      const freq = isScalding ? 2900 + Math.random() * 450 : 1680 - tempNorm * 720 + Math.random() * 80;
      this.steamFilter.frequency.setTargetAtTime(freq, now, 0.06);
    }
  }

  public playBayonetLock(): void {
    this.playModalImpact([1820, 3140], 0.052, 0.16, -0.14);
    window.setTimeout(() => this.playModalImpact([2780, 4420], 0.048, 0.19, -0.12), 48);
  }

  /** Authentic multi-mode stoneware ceramic vs crystal borosilicate glass clink! */
  public playVesselSettle(isGlass: boolean, strength = 1.0): void {
    if (isGlass) {
      this.playModalImpact([4180, 6240, 7850], 0.072, 0.15 * strength, 0.0);
    } else {
      this.playModalImpact([2140, 3380, 4890], 0.064, 0.18 * strength, 0.0);
    }
  }

  public setExtractActive(active: boolean, pressureNorm = 0.5): void {
    if (!this.ctx || !this.extractGain || !this.extractFilter) return;
    const now = this.ctx.currentTime;
    const overPress = pressureNorm > 0.92;
    const vol = active && this.sfxEnabled ? (overPress ? 0.18 : 0.07 + pressureNorm * 0.10) : 0.0001;
    this.extractGain.gain.setTargetAtTime(vol, now, 0.05);
    if (active) {
      this.extractFilter.frequency.setTargetAtTime(overPress ? 3800 : 1550 + pressureNorm * 2000, now, 0.06);
    }
  }

  public setPourActive(active: boolean, fillProgress = 0.5): void {
    if (!this.ctx || !this.pourGain || !this.pourFilter) return;
    const now = this.ctx.currentTime;
    const vol = active && this.sfxEnabled ? 0.13 : 0.0001;
    this.pourGain.gain.setTargetAtTime(vol, now, 0.06);
    if (active) {
      this.pourFilter.frequency.setTargetAtTime(680 + fillProgress * 1350 + Math.random() * 85, now, 0.05);
      // Organic rising-pitch liquid bubble droplets as cup fills!
      const nowMs = performance.now();
      if (nowMs - this.lastPourBubbleAt > 62) {
        this.lastPourBubbleAt = nowMs;
        this.playLiquidBubbleDrop(fillProgress);
      }
    }
  }

  private playLiquidBubbleDrop(fillProgress: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const baseF = 720 + fillProgress * 1180 + Math.random() * 240;
    bp.frequency.setValueAtTime(baseF, now);
    bp.frequency.exponentialRampToValueAtTime(baseF * 1.38, now + 0.026);
    bp.Q.value = 16;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.048, now);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.032);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.createPanner(0.02));
    src.start(now, Math.random() * 2.0, 0.036);
  }

  public playCeramicClink(strength = 1.0): void {
    this.playModalImpact([2840, 4410], 0.055, 0.15 * strength, 0.0);
  }

  public playIceClink(): void {
    // Authentic crystal ice cube splashing + double-tapping borosilicate glass wall!
    this.playModalImpact([4450, 6820, 8400], 0.058, 0.14, 0.02);
    window.setTimeout(() => this.playModalImpact([5120, 7480], 0.045, 0.10, -0.02), 52);
  }

  public playGarnishShake(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.createPanner(0.04);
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
      gain.connect(dest);
      src.start(t, Math.random() * 2.0, 0.055);
    }
  }

  /** Spatial stereo-sweeping hinoki wooden tray slide (center 0.0 -> right pickup chute +0.72)! */
  public playTraySlide(silkyGlide = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(480, now);
    flt.frequency.exponentialRampToValueAtTime(silkyGlide ? 1240 : 940, now + 0.38);
    flt.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.44);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(0.0, now);
      panner.pan.linearRampToValueAtTime(0.72, now + 0.40);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(panner);
      panner.connect(this.getOutput());
    } else {
      src.connect(flt);
      flt.connect(gain);
      gain.connect(this.getOutput());
    }
    src.start(now, Math.random() * 1.5, 0.46);
    window.setTimeout(() => this.playModalImpact([2760, 4280], 0.06, silkyGlide ? 0.16 : 0.12, 0.68), 340);
  }

  public playSteamPuff(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 2500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.24);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.createPanner(-0.22));
    src.start(now, Math.random() * 2.0, 0.26);
  }

  /** Gentle spatial cold-brew droplet (left -0.58) + venue-specific natural water/wood ambient accents! */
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
    gain.connect(this.createPanner(-0.58));
    src.start(now, Math.random() * 2.0, 0.04);

    // Venue 1 (Hinoki Tea House): occasional gentle wooden bamboo water-fountain (shishi-odoshi) knock!
    const nowMs = performance.now();
    if (this.venueIndex === 1 && !this.isDarkTheme && nowMs - this.lastVenueAmbientTick > 7500) {
      this.lastVenueAmbientTick = nowMs;
      this.playModalImpact([640, 1280], 0.075, 0.045, 0.55);
    }
  }

  /** Crisp brass coin counter clink (non-musical metallic chatter on right tray). */
  public playCoinTap(count = 3): void {
    if (!this.ctx || !this.sfxEnabled) return;
    const n = Math.min(5, count);
    for (let i = 0; i < n; i++) {
      window.setTimeout(() => {
        this.playModalImpact([5150 + i * 280, 7650], 0.038, 0.095, 0.42);
      }, i * 48);
    }
  }
}
