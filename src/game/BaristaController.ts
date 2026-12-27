import { BaristaAudio } from '../audio/BaristaAudio';
import type { DrinkRecipe } from '../data/gameCatalog';
import { CafeScene, type BaristaStage } from '../engine/CafeScene';
import { HapticsService } from '../services/HapticsService';
import { SaveManager } from '../state/SaveManager';

export interface CupServedEvent {
  drink: DrinkRecipe;
  coinsEarned: number;
  aromaXp: number;
  qualityTier: 'velvet' | 'artisan' | 'good';
  comboMult: number;
  leveledUp: boolean;
  shiftCompleted: boolean;
}

export interface ControllerCallbacks {
  onOrderChanged: (drink: DrinkRecipe, shiftCup: number) => void;
  onStageChanged: (stage: BaristaStage, drink: DrinkRecipe) => void;
  onProgressTick: (stage: BaristaStage, normValue: number, pressureBar: number, sweetMin: number, sweetMax: number) => void;
  onCallout: (badge: 'velvet_crema' | 'perfect_pour' | 'golden_flow' | 'vip_rush') => void;
  onComboChanged: (streak: number, mult: number) => void;
  onCupServed: (ev: CupServedEvent) => void;
}

/**
 * Tactile 1-Finger Barista Gameplay Controller
 * Drives the 0-second addictive loop:
 *   1. GRIND (hold to grind fresh beans into portafilter)
 *   2. EXTRACT (hold brass lever to hit the 8.5–9.8 bar Velvet Crema Pressure Zone!)
 *   3. POUR & LAYER (hold to pour silky milk / emerald matcha; auto-drops physics ice cubes on iced drinks)
 *   4. GARNISH & SLIDE (tap to dust cocoa/cardamom/pistachio & slide wooden tray into pickup chute!)
 */
export class BaristaController {
  private scene: CafeScene;
  private save: SaveManager;
  private audio: BaristaAudio;
  private cb: ControllerCallbacks;

  private activeDrink!: DrinkRecipe;
  private stage: BaristaStage = 'grind';
  private held = false;

  // Stage state metrics
  private grindProgress = 0; // 0..1
  private pressureBar = 0;   // 0..12 bar
  private pressureDir = 1;
  private pourProgress = 0;  // 0..1
  private iceDropped = false;
  private extractScore = 0;  // 0..1
  private pourScore = 0;     // 0..1

  // Barista Flow Combo Streak
  private flowStreak = 0;
  private shiftCupIndex = 0; // 0..4 (5 cups per shift)
  private shiftCoinsEarned = 0;

  private rafId = 0;
  private lastTs = performance.now();
  private passiveAccumSec = 0;
  private paused = false;

  constructor(scene: CafeScene, save: SaveManager, audio: BaristaAudio, cb: ControllerCallbacks) {
    this.scene = scene;
    this.save = save;
    this.audio = audio;
    this.cb = cb;
  }

  public start(): void {
    this.pickNextOrder();
    this.lastTs = performance.now();
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;
      if (!this.paused) {
        this.tick(dt);
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.setHold(false);
    }
  }

  public getActiveDrink(): DrinkRecipe {
    return this.activeDrink;
  }

  public getStage(): BaristaStage {
    return this.stage;
  }

  public getFlowMultiplier(): number {
    if (this.flowStreak >= 8) return 5;
    if (this.flowStreak >= 5) return 4;
    if (this.flowStreak >= 3) return 3;
    if (this.flowStreak >= 1) return 2;
    return 1;
  }

  public getShiftSummaryCoins(): number {
    return this.shiftCoinsEarned;
  }

  public getSweetSpotBars(): [number, number] {
    // Dual-boiler brass machine upgrades widen the Velvet Crema Pressure Zone!
    const emLv = this.save.data.equipmentLevels['espresso_machine'] ?? 0;
    const halfWidth = Math.min(1.45, 0.72 + emLv * 0.06);
    const center = 9.0;
    return [center - halfWidth, center + halfWidth];
  }

  public pickNextOrder(specificDrink?: DrinkRecipe): void {
    const unlocked = this.save.getUnlockedDrinks();
    if (specificDrink && unlocked.some((d) => d.id === specificDrink.id)) {
      this.activeDrink = specificDrink;
    } else {
      // Bias slightly toward newly unlocked & varied drinks so player experiences all 52 vessels!
      const pool = unlocked.length > 1 && this.activeDrink
        ? unlocked.filter((d) => d.id !== this.activeDrink.id)
        : unlocked;
      this.activeDrink = pool[Math.floor(Math.random() * pool.length)];
    }

    this.stage = 'grind';
    this.held = false;
    this.grindProgress = 0;
    this.pressureBar = 0;
    this.pressureDir = 1;
    this.pourProgress = 0;
    this.iceDropped = false;
    this.extractScore = 0;
    this.pourScore = 0;

    this.scene.loadDrinkOrder(this.activeDrink);
    this.scene.setStage('grind');
    this.audio.playCeramicClink(0.8);
    this.cb.onOrderChanged(this.activeDrink, this.shiftCupIndex + 1);
    this.cb.onStageChanged('grind', this.activeDrink);
    this.emitProgress();
  }

  public setHold(isDown: boolean): void {
    if (this.paused || this.stage === 'sliding') return;
    this.audio.unlock();

    if (isDown && !this.held) {
      this.held = true;
      HapticsService.light();
      if (this.stage === 'garnish') {
        this.completeGarnishAndSlide();
        return;
      }
      if (this.stage === 'pour' && this.activeDrink.isIced && !this.iceDropped) {
        this.iceDropped = true;
        this.scene.dropIceCubes();
        this.audio.playIceClink();
      }
    } else if (!isDown && this.held) {
      this.held = false;
      this.audio.setGrindActive(false);
      this.audio.setExtractActive(false);
      this.audio.setPourActive(false);

      if (this.stage === 'extract' && this.pressureBar > 2.0) {
        this.finishExtraction();
      } else if (this.stage === 'pour' && this.pourProgress > 0.42) {
        this.finishPouring();
      }
    }
  }

  private tick(dt: number): void {
    // Online passive income ticker from Cold Brew Tower & Bean Counter
    this.passiveAccumSec += dt;
    if (this.passiveAccumSec >= 5.0) {
      const ratePerMin = this.save.getPassiveCoinsPerMinute();
      if (ratePerMin > 0) {
        const earned = Math.max(1, Math.round((ratePerMin / 60) * this.passiveAccumSec));
        this.save.addCoins(earned);
      }
      this.passiveAccumSec = 0;
    }

    if (this.stage === 'grind') {
      const grindLv = this.save.data.equipmentLevels['burr_grinder'] ?? 0;
      const speed = 0.78 * (1 + grindLv * 0.14);
      if (this.held) {
        this.grindProgress = Math.min(1, this.grindProgress + dt * speed);
        this.audio.setGrindActive(true, this.grindProgress);
        if (this.grindProgress >= 1) {
          this.held = false;
          this.audio.setGrindActive(false);
          this.audio.playCeramicClink(1.0);
          HapticsService.medium();
          this.advanceToExtract();
        }
      }
      this.scene.updateBaristaAction({
        held: this.held,
        grindProgress: this.grindProgress,
        goldenFlow: this.getFlowMultiplier() >= 2,
      });
      this.emitProgress();
    } else if (this.stage === 'extract') {
      if (this.held) {
        // Oscillating smooth espresso boiler bar climb (0 -> 12 -> bounces gently)
        const barSpeed = 5.4;
        this.pressureBar += dt * barSpeed * this.pressureDir;
        if (this.pressureBar >= 11.8) {
          this.pressureBar = 11.8;
          this.pressureDir = -1;
        } else if (this.pressureBar <= 1.2 && this.pressureDir < 0) {
          this.pressureBar = 1.2;
          this.pressureDir = 1;
        }
        const fillFromEspresso = Math.min(0.46, (this.pressureBar / 10.5) * 0.44);
        this.audio.setExtractActive(true, this.pressureBar / 12);
        this.scene.updateBaristaAction({
          held: true,
          pressure: this.pressureBar,
          fillLevel: Math.max(0.12, fillFromEspresso),
          swirlProgress: 0.12,
        });
      } else {
        this.scene.updateBaristaAction({ held: false, pressure: this.pressureBar });
      }
      this.emitProgress();
    } else if (this.stage === 'pour') {
      const milkLv = this.save.data.equipmentLevels['milk_matcha_station'] ?? 0;
      const pourSpeed = 0.56 * (1 + milkLv * 0.08);
      if (this.held) {
        this.pourProgress = Math.min(1.06, this.pourProgress + dt * pourSpeed);
        const totalFill = Math.min(0.98, 0.42 + this.pourProgress * 0.56);
        this.audio.setPourActive(true, totalFill);
        this.scene.updateBaristaAction({
          held: true,
          fillLevel: totalFill,
          swirlProgress: Math.min(1, this.pourProgress * 1.15),
        });
        if (this.pourProgress >= 1.04) {
          this.held = false;
          this.audio.setPourActive(false);
          this.finishPouring();
        }
      } else {
        this.scene.updateBaristaAction({ held: false });
      }
      this.emitProgress();
    }
  }

  private advanceToExtract(): void {
    this.stage = 'extract';
    this.pressureBar = 0;
    this.pressureDir = 1;
    this.scene.setStage('extract');
    this.cb.onStageChanged('extract', this.activeDrink);
    this.emitProgress();
  }

  private finishExtraction(): void {
    const [sweetMin, sweetMax] = this.getSweetSpotBars();
    const inVelvetZone = this.pressureBar >= sweetMin && this.pressureBar <= sweetMax;
    const dist = Math.abs(this.pressureBar - 9.0);
    this.extractScore = inVelvetZone ? 1.0 : Math.max(0.45, 1.0 - dist / 6.5);

    this.audio.playSteamPuff();
    if (inVelvetZone) {
      this.save.data.stats.perfectExtractions += 1;
      HapticsService.success();
      this.cb.onCallout('velvet_crema');
    } else {
      HapticsService.medium();
    }

    this.stage = 'pour';
    this.pourProgress = 0;
    this.scene.setStage('pour');
    this.scene.updateBaristaAction({
      held: false,
      fillLevel: 0.42,
      swirlProgress: 0.15,
    });
    this.cb.onStageChanged('pour', this.activeDrink);
    this.emitProgress();
  }

  private finishPouring(): void {
    // Sweet spot for layered pour is 0.78 .. 0.96
    const inPerfectPour = this.pourProgress >= 0.74 && this.pourProgress <= 0.98;
    this.pourScore = inPerfectPour ? 1.0 : Math.max(0.55, 1 - Math.abs(this.pourProgress - 0.88) * 1.4);

    if (inPerfectPour) {
      this.save.data.stats.perfectPours += 1;
      HapticsService.success();
      this.cb.onCallout('perfect_pour');
    } else {
      HapticsService.medium();
    }

    this.stage = 'garnish';
    this.scene.setStage('garnish');
    this.cb.onStageChanged('garnish', this.activeDrink);
    this.emitProgress();

    // Express Conveyor Lv.3+ auto-dusts & slides smoothly after brief showcase beat!
    const convLv = this.save.data.equipmentLevels['ice_conveyor'] ?? 0;
    if (convLv >= 3) {
      window.setTimeout(() => {
        if (this.stage === 'garnish' && !this.paused) {
          this.completeGarnishAndSlide();
        }
      }, 420);
    }
  }

  private completeGarnishAndSlide(): void {
    this.held = false;
    this.stage = 'sliding';
    this.scene.updateBaristaAction({ held: false, garnishAmount: 1.0 });
    this.scene.triggerGarnishSparkle();
    this.audio.playGarnishShake();
    HapticsService.medium();

    const combined = (this.extractScore + this.pourScore) * 0.5;
    let qualityTier: 'velvet' | 'artisan' | 'good' = 'good';
    let qualityMult = 1.0;

    if (combined >= 0.92) {
      qualityTier = 'velvet';
      qualityMult = 1.55;
      this.flowStreak += 1;
    } else if (combined >= 0.75) {
      qualityTier = 'artisan';
      qualityMult = 1.25;
      this.flowStreak += 1;
    } else {
      this.flowStreak = 0;
    }

    const comboMult = this.getFlowMultiplier();
    if (comboMult > this.save.data.stats.maxCombo) {
      this.save.data.stats.maxCombo = comboMult;
    }
    this.cb.onComboChanged(this.flowStreak, comboMult);
    if (comboMult >= 3 && qualityTier === 'velvet') {
      window.setTimeout(() => this.cb.onCallout('golden_flow'), 260);
    }

    // Slide handcrafted hinoki tray smoothly down the counter to pickup chute!
    window.setTimeout(() => {
      this.scene.setStage('sliding');
      this.audio.playTraySlide();
    }, 220);

    // Award coins, Aroma XP & trigger coin bursts on chute arrival
    window.setTimeout(() => {
      const coinsEarned = this.save.computeCupPayout(
        this.activeDrink.basePrice,
        this.activeDrink.roast,
        qualityMult,
        comboMult,
      );
      this.save.addCoins(coinsEarned);
      this.save.data.stats.cupsServed += 1;
      if (this.activeDrink.isIced) this.save.data.stats.icedServed += 1;
      const leveledUp = this.save.addAromaXp(this.activeDrink.aromaXp);

      this.shiftCupIndex += 1;
      this.shiftCoinsEarned += coinsEarned;
      const shiftCompleted = this.shiftCupIndex >= 5;
      if (shiftCompleted) {
        this.save.data.stats.shiftsCompleted += 1;
      }

      this.scene.triggerCoinBurst(Math.min(14, 6 + comboMult * 2));
      this.audio.playCoinTap(3 + Math.min(2, comboMult));
      HapticsService.success();

      this.cb.onCupServed({
        drink: this.activeDrink,
        coinsEarned,
        aromaXp: this.activeDrink.aromaXp,
        qualityTier,
        comboMult,
        leveledUp,
        shiftCompleted,
      });

      if (shiftCompleted) {
        this.shiftCupIndex = 0;
        this.shiftCoinsEarned = 0;
      }

      // Seamlessly serve next bespoke order!
      window.setTimeout(() => {
        this.pickNextOrder();
      }, 620);
    }, 680);
  }

  private emitProgress(): void {
    const [sweetMin, sweetMax] = this.getSweetSpotBars();
    let norm = 0;
    if (this.stage === 'grind') norm = this.grindProgress;
    else if (this.stage === 'extract') norm = this.pressureBar / 12;
    else if (this.stage === 'pour') norm = Math.min(1, this.pourProgress);
    else if (this.stage === 'garnish' || this.stage === 'sliding') norm = 1;
    this.cb.onProgressTick(this.stage, norm, this.pressureBar, sweetMin / 12, sweetMax / 12);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}
