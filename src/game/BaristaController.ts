import { BaristaAudio } from '../audio/BaristaAudio';
import type { DrinkRecipe } from '../data/gameCatalog';
import { CafeScene, type BaristaStage } from '../engine/CafeScene';
import { HapticsService } from '../services/HapticsService';
import { SaveManager, type DailyContract } from '../state/SaveManager';

export interface OrderTicketItem {
  uid: number;
  drink: DrinkRecipe;
  isVipGold: boolean;
  expiresAt: number; // 0 if standard order, timestamp ms if timed VIP Gold Order
  totalDurationMs: number;
}

export interface CupServedEvent {
  drink: DrinkRecipe;
  coinsEarned: number;
  aromaXp: number;
  qualityTier: 'velvet' | 'artisan' | 'good';
  comboMult: number;
  silkyGlide: boolean;
  wasVipGold: boolean;
  leveledUp: boolean;
  shiftCompleted: boolean;
  completedContract: DailyContract | null;
}

export interface ControllerCallbacks {
  onQueueChanged: (queue: OrderTicketItem[], activeIndex: number, shiftCup: number) => void;
  onStageChanged: (stage: BaristaStage, drink: DrinkRecipe, iceDroppedCount: number) => void;
  onProgressTick: (stage: BaristaStage, normValue: number, pressureBar: number, sweetMin: number, sweetMax: number) => void;
  onCallout: (badge: 'velvet_crema' | 'perfect_pour' | 'golden_flow' | 'vip_rush') => void;
  onComboChanged: (streak: number, mult: number, aromaSurgeRemainSec: number) => void;
  onCupServed: (ev: CupServedEvent) => void;
  onStatusToast: (msg: string) => void;
}

/**
 * Tactile 1-Finger Barista Gameplay Controller (v1.1.0)
 * - 3-Ticket Hanging Brass Order Rail + Timed 2x VIP Gold Orders
 * - Category-Aware Craft Mechanics:
 *     * Espresso/Signature -> Hold Grind (+ Tamper Click!) -> 9-Bar Brass Lever -> Botanical Latte Art Pour
 *     * Ceremonial Matcha  -> Hold Sift -> Bamboo Chasen Jade Microfoam Whisk -> Layered Pour
 *     * Arabic Qahwa / V60 -> Hold Prep -> Dallah / Gooseneck Spiral Bloom -> Layered Pour
 *     * Iced Beverages     -> Interactive Tap-to-Drop Crystal Ice (3 cubes with physical splash!)
 * - Tactile Swipe-to-Serve on Wooden Tray (+15% Silky Glide Bonus!) + 1-Tap accessibility
 * - Golden Crema Flow 5x Aroma Surge (20s Fever Mode)
 */
export class BaristaController {
  private scene: CafeScene;
  private save: SaveManager;
  private audio: BaristaAudio;
  private cb: ControllerCallbacks;

  private orderQueue: OrderTicketItem[] = [];
  private activeOrderIndex = 0;
  private nextTicketUid = 1;
  private ticketsSpawned = 0;

  private stage: BaristaStage = 'grind';
  private held = false;
  private tamperDelayActive = false;

  // Stage state metrics
  private grindProgress = 0;
  private pressureBar = 0; // 0..12 bar (or whisk/bloom meter mapped onto 0..12 scale)
  private pressureDir = 1;
  private iceDroppedCount = 0;
  private iceAutoHoldTimer = 0;
  private pourProgress = 0;
  private extractScore = 0;
  private pourScore = 0;

  // Flow Streak & 5x Aroma Surge Fever
  private flowStreak = 0;
  private aromaSurgeEndsAt = 0;
  private shiftCupIndex = 0;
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
    this.fillOrderQueue();
    this.loadActiveOrder(0);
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
    if (paused) this.setHold(false);
  }

  public getActiveOrder(): OrderTicketItem {
    return this.orderQueue[this.activeOrderIndex] ?? this.orderQueue[0];
  }

  public getActiveDrink(): DrinkRecipe {
    return this.getActiveOrder().drink;
  }

  public getStage(): BaristaStage {
    return this.stage;
  }

  public isAromaSurgeActive(): boolean {
    return this.aromaSurgeEndsAt > Date.now();
  }

  public getAromaSurgeRemainSec(): number {
    return Math.max(0, Math.ceil((this.aromaSurgeEndsAt - Date.now()) / 1000));
  }

  public getFlowMultiplier(): number {
    if (this.flowStreak >= 8) return 5;
    if (this.flowStreak >= 5) return 4;
    if (this.flowStreak >= 3) return 3;
    if (this.flowStreak >= 1) return 2;
    return 1;
  }

  public getSweetSpotBars(): [number, number] {
    const emLv = this.save.data.equipmentLevels['espresso_machine'] ?? 0;
    const surgeBonus = this.isAromaSurgeActive() ? 0.35 : 0;
    const halfWidth = Math.min(1.85, 0.78 + emLv * 0.06 + surgeBonus);
    const center = 9.0;
    return [center - halfWidth, center + halfWidth];
  }

  private createOrderTicket(forceDrink?: DrinkRecipe, forceVip = false): OrderTicketItem {
    const unlocked = this.save.getUnlockedDrinks();
    const existingIds = new Set(this.orderQueue.map((o) => o.drink.id));
    let drink = forceDrink;
    if (!drink) {
      const fresh = unlocked.filter((d) => !existingIds.has(d.id));
      const pool = fresh.length > 0 ? fresh : unlocked;
      drink = pool[Math.floor(Math.random() * pool.length)];
    }
    this.ticketsSpawned += 1;
    const alreadyHasVip = this.orderQueue.some((o) => o.isVipGold);
    const isVipGold = forceVip || (!alreadyHasVip && this.ticketsSpawned >= 3 && this.ticketsSpawned % 3 === 0);
    const dur = 38_000;
    return {
      uid: this.nextTicketUid++,
      drink,
      isVipGold,
      expiresAt: isVipGold ? Date.now() + dur : 0,
      totalDurationMs: isVipGold ? dur : 0,
    };
  }

  private fillOrderQueue(): void {
    while (this.orderQueue.length < 3) {
      this.orderQueue.push(this.createOrderTicket());
    }
  }

  public selectOrderTicket(index: number): void {
    if (this.stage === 'sliding' || this.tamperDelayActive) return;
    if (index < 0 || index >= this.orderQueue.length) return;
    if (index === this.activeOrderIndex) return;
    this.audio.unlock();
    this.audio.playCeramicClink(0.75);
    this.loadActiveOrder(index);
  }

  public pickNextOrder(specificDrink?: DrinkRecipe): void {
    if (specificDrink) {
      this.orderQueue[this.activeOrderIndex] = this.createOrderTicket(specificDrink, false);
    } else {
      this.orderQueue[this.activeOrderIndex] = this.createOrderTicket();
    }
    this.fillOrderQueue();
    this.loadActiveOrder(this.activeOrderIndex);
  }

  private loadActiveOrder(index: number): void {
    this.activeOrderIndex = Math.max(0, Math.min(this.orderQueue.length - 1, index));
    const drink = this.getActiveDrink();
    this.stage = 'grind';
    this.held = false;
    this.tamperDelayActive = false;
    this.grindProgress = 0;
    this.pressureBar = 0;
    this.pressureDir = 1;
    this.iceDroppedCount = 0;
    this.iceAutoHoldTimer = 0;
    this.pourProgress = 0;
    this.extractScore = 0;
    this.pourScore = 0;

    this.scene.loadDrinkOrder(drink);
    this.scene.setStage('grind');
    this.audio.playCeramicClink(0.8);
    this.cb.onQueueChanged(this.orderQueue, this.activeOrderIndex, this.shiftCupIndex + 1);
    this.cb.onStageChanged('grind', drink, 0);
    this.emitProgress();
  }

  public setHold(isDown: boolean): void {
    if (this.paused || this.stage === 'sliding' || this.tamperDelayActive) return;
    this.audio.unlock();

    if (isDown && !this.held) {
      this.held = true;
      HapticsService.light();

      if (this.stage === 'ice') {
        this.dropOneIceCubeStep();
        return;
      }
      if (this.stage === 'garnish') {
        // 1-tap accessibility fallback (swipe-to-serve gives +15% Silky Glide Bonus!)
        this.completeGarnishAndSlide(false, 1.0);
        return;
      }
    } else if (!isDown && this.held) {
      this.held = false;
      this.audio.setGrindActive(false);
      this.audio.setExtractActive(false);
      this.audio.setPourActive(false);

      if (this.stage === 'extract' && this.pressureBar > 2.0) {
        this.finishExtraction();
      } else if (this.stage === 'pour' && this.pourProgress > 0.40) {
        this.finishPouring();
      }
    }
  }

  /** Called by AppUI when player swipes rightward across the hinoki serving tray during Stage 4! */
  public triggerSwipeServe(velocityPxPerSec: number): boolean {
    if (this.paused || this.stage !== 'garnish') return false;
    this.audio.unlock();
    // Sweet velvety glide speed (220 .. 1800 px/s) earns +15% Silky Glide Bonus!
    const silky = velocityPxPerSec >= 220;
    const speedNorm = Math.max(0.85, Math.min(1.65, velocityPxPerSec / 650));
    this.completeGarnishAndSlide(silky, speedNorm);
    return true;
  }

  private dropOneIceCubeStep(): void {
    if (this.stage !== 'ice') return;
    this.scene.dropSingleIceCube(this.iceDroppedCount);
    this.audio.playIceClink();
    HapticsService.light();
    this.iceDroppedCount += 1;
    this.iceAutoHoldTimer = 0;
    this.cb.onStageChanged('ice', this.getActiveDrink(), this.iceDroppedCount);
    this.emitProgress();

    if (this.iceDroppedCount >= 3) {
      this.scene.dropAllRemainingIceCubes();
      this.held = false;
      HapticsService.medium();
      window.setTimeout(() => {
        if (this.stage === 'ice') {
          this.advanceToPour();
        }
      }, 220);
    }
  }

  private tick(dt: number): void {
    // Sync Aroma Surge 5x Fever state
    const surgeNow = this.isAromaSurgeActive();
    this.scene.setAromaSurge(surgeNow);

    // Check timed VIP Gold Orders expiration on inactive rail tickets
    const now = Date.now();
    let queueDirty = false;
    for (let i = 0; i < this.orderQueue.length; i++) {
      const item = this.orderQueue[i];
      if (item.isVipGold && item.expiresAt > 0 && now >= item.expiresAt) {
        if (i !== this.activeOrderIndex) {
          this.orderQueue[i] = this.createOrderTicket(undefined, false);
          queueDirty = true;
        } else {
          // Demote expired active VIP gently into standard order without resetting brew
          item.isVipGold = false;
          item.expiresAt = 0;
          queueDirty = true;
        }
      }
    }
    if (queueDirty) {
      this.cb.onQueueChanged(this.orderQueue, this.activeOrderIndex, this.shiftCupIndex + 1);
    }

    // Online passive income ticker
    this.passiveAccumSec += dt;
    if (this.passiveAccumSec >= 5.0) {
      const ratePerMin = this.save.getPassiveCoinsPerMinute();
      if (ratePerMin > 0) {
        const earned = Math.max(1, Math.round((ratePerMin / 60) * this.passiveAccumSec));
        this.save.addCoins(earned);
      }
      this.passiveAccumSec = 0;
    }

    const surgeSpeedMult = surgeNow ? 1.25 : 1.0;
    const drink = this.getActiveDrink();

    if (this.stage === 'grind') {
      const grindLv = this.save.data.equipmentLevels['burr_grinder'] ?? 0;
      const speed = 0.82 * (1 + grindLv * 0.14) * surgeSpeedMult;
      if (this.held && !this.tamperDelayActive) {
        this.grindProgress = Math.min(1, this.grindProgress + dt * speed);
        this.audio.setGrindActive(true, this.grindProgress);
        if (this.grindProgress >= 1) {
          this.held = false;
          this.tamperDelayActive = true;
          this.audio.setGrindActive(false);
          // Physical Brushed-Brass Tamper press + Portafilter Fly & Lock-In choreography!
          this.scene.triggerTamperPress();
          this.audio.playTamperClick();
          HapticsService.medium();
          window.setTimeout(() => {
            this.audio.playCeramicClink(0.95); // Metallic bayonet lock-in click!
          }, 560);
          window.setTimeout(() => {
            this.tamperDelayActive = false;
            this.advanceToExtract();
          }, 760);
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
        const barSpeed = (drink.category === 'matcha_tea' ? 5.8 : 5.3) * surgeSpeedMult;
        this.pressureBar += dt * barSpeed * this.pressureDir;
        if (this.pressureBar >= 11.8) {
          this.pressureBar = 11.8;
          this.pressureDir = -1;
        } else if (this.pressureBar <= 1.2 && this.pressureDir < 0) {
          this.pressureBar = 1.2;
          this.pressureDir = 1;
        }
        const fillFromBase = Math.min(0.46, (this.pressureBar / 10.5) * 0.44);

        if (drink.category === 'matcha_tea') {
          this.audio.playBambooWhiskTick();
        } else if (drink.category === 'arabic_spiced' || drink.category === 'cold_brew') {
          this.audio.setPourActive(true, fillFromBase);
        } else {
          this.audio.setExtractActive(true, this.pressureBar / 12);
        }

        this.scene.updateBaristaAction({
          held: true,
          pressure: this.pressureBar,
          fillLevel: Math.max(0.14, fillFromBase),
          swirlProgress: drink.category === 'matcha_tea' ? Math.min(0.75, this.pressureBar / 11) : 0.14,
          latteArtProgress: drink.category === 'matcha_tea' ? Math.min(0.65, this.pressureBar / 12) : 0.05,
        });
      } else {
        this.scene.updateBaristaAction({ held: false, pressure: this.pressureBar });
      }
      this.emitProgress();
    } else if (this.stage === 'ice') {
      // Holding smoothly drops remaining ice cubes every 240ms so 1-finger play stays effortless!
      if (this.held) {
        this.iceAutoHoldTimer += dt;
        if (this.iceAutoHoldTimer >= 0.24) {
          this.dropOneIceCubeStep();
        }
      }
    } else if (this.stage === 'pour') {
      const milkLv = this.save.data.equipmentLevels['milk_matcha_station'] ?? 0;
      const pourSpeed = 0.58 * (1 + milkLv * 0.08) * surgeSpeedMult;
      if (this.held) {
        this.pourProgress = Math.min(1.06, this.pourProgress + dt * pourSpeed);
        const totalFill = Math.min(0.98, 0.42 + this.pourProgress * 0.56);
        this.audio.setPourActive(true, totalFill);
        this.scene.updateBaristaAction({
          held: true,
          fillLevel: totalFill,
          swirlProgress: Math.min(1, this.pourProgress * 1.15),
          // Real-time Botanical Latte Art blooms smoothly across the top microfoam!
          latteArtProgress: Math.min(1, Math.max(0.12, this.pourProgress * 1.12)),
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
    this.cb.onStageChanged('extract', this.getActiveDrink(), this.iceDroppedCount);
    this.emitProgress();
  }

  private finishExtraction(): void {
    const [sweetMin, sweetMax] = this.getSweetSpotBars();
    const inVelvetZone = this.pressureBar >= sweetMin && this.pressureBar <= sweetMax;
    const dist = Math.abs(this.pressureBar - 9.0);
    this.extractScore = inVelvetZone ? 1.0 : Math.max(0.45, 1.0 - dist / 6.5);

    this.audio.setPourActive(false);
    this.audio.setExtractActive(false);
    this.audio.playSteamPuff();

    if (inVelvetZone) {
      this.save.data.stats.perfectExtractions += 1;
      this.save.advanceContract('perfectExtract', 1);
      HapticsService.success();
      this.cb.onCallout('velvet_crema');
    } else {
      HapticsService.medium();
    }

    // Iced drinks get tactile Tap-to-Drop Crystal Ice step before layered pour!
    if (this.getActiveDrink().isIced) {
      this.stage = 'ice';
      this.iceDroppedCount = 0;
      this.scene.setStage('ice');
      this.scene.updateBaristaAction({ held: false, fillLevel: 0.42, swirlProgress: 0.15 });
      this.cb.onStageChanged('ice', this.getActiveDrink(), 0);
      this.emitProgress();
    } else {
      this.advanceToPour();
    }
  }

  private advanceToPour(): void {
    this.stage = 'pour';
    this.pourProgress = 0;
    this.scene.setStage('pour');
    this.scene.updateBaristaAction({
      held: false,
      fillLevel: 0.42,
      swirlProgress: 0.18,
    });
    this.cb.onStageChanged('pour', this.getActiveDrink(), this.iceDroppedCount);
    this.emitProgress();
  }

  private finishPouring(): void {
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
    this.cb.onStageChanged('garnish', this.getActiveDrink(), this.iceDroppedCount);
    this.emitProgress();

    const convLv = this.save.data.equipmentLevels['ice_conveyor'] ?? 0;
    if (convLv >= 3) {
      window.setTimeout(() => {
        if (this.stage === 'garnish' && !this.paused) {
          this.completeGarnishAndSlide(true, 1.35);
        }
      }, 550);
    }
  }

  private completeGarnishAndSlide(silkyGlide: boolean, slideSpeedNorm: number): void {
    const activeOrder = this.getActiveOrder();
    const drink = activeOrder.drink;
    const wasVipGold = activeOrder.isVipGold;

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

    // Ignite 20s Golden Crema Flow 5x Aroma Surge Fever!
    if (comboMult === 5 && !this.isAromaSurgeActive()) {
      this.aromaSurgeEndsAt = Date.now() + 20_000;
      this.cb.onStatusToast('GOLDEN AROMA SURGE! +25% Speed & Wide Sweet Spot (20s)');
    }

    this.cb.onComboChanged(this.flowStreak, comboMult, this.getAromaSurgeRemainSec());
    if (comboMult >= 3 && qualityTier === 'velvet') {
      window.setTimeout(() => this.cb.onCallout('golden_flow'), 250);
    } else if (wasVipGold) {
      window.setTimeout(() => this.cb.onCallout('vip_rush'), 250);
    }

    window.setTimeout(() => {
      this.scene.startTraySlide(slideSpeedNorm);
      this.audio.playTraySlide(silkyGlide);
    }, 540);

    window.setTimeout(() => {
      const glideBonus = silkyGlide ? 1.15 : 1.0;
      const vipOrderMult = wasVipGold ? 2.0 : 1.0;
      const coinsEarned = this.save.computeCupPayout(
        drink.basePrice,
        drink.roast,
        qualityMult,
        comboMult,
        glideBonus * vipOrderMult,
      );
      this.save.addCoins(coinsEarned);
      this.save.data.stats.cupsServed += 1;
      if (drink.isIced) this.save.data.stats.icedServed += 1;
      if (silkyGlide) this.save.data.stats.silkyGlides += 1;
      if (wasVipGold) this.save.data.stats.vipOrdersServed += 1;

      const xpEarned = Math.round(drink.aromaXp * vipOrderMult);
      const leveledUp = this.save.addAromaXp(xpEarned);

      // Advance Daily Barista Contracts
      let completedContract = this.save.advanceContract('cups', 1);
      if (drink.isIced) completedContract = this.save.advanceContract('iced', 1) ?? completedContract;
      if (drink.category === 'matcha_tea') completedContract = this.save.advanceContract('matcha', 1) ?? completedContract;
      if (silkyGlide) completedContract = this.save.advanceContract('silkyGlide', 1) ?? completedContract;
      if (wasVipGold) completedContract = this.save.advanceContract('vipOrder', 1) ?? completedContract;

      this.shiftCupIndex += 1;
      this.shiftCoinsEarned += coinsEarned;
      const shiftCompleted = this.shiftCupIndex >= 5;
      if (shiftCompleted) {
        this.save.data.stats.shiftsCompleted += 1;
      }

      this.scene.triggerCoinBurst(Math.min(16, 6 + comboMult * 2 + (wasVipGold ? 4 : 0)));
      this.audio.playCoinTap(3 + Math.min(2, comboMult));
      HapticsService.success();

      this.cb.onCupServed({
        drink,
        coinsEarned,
        aromaXp: xpEarned,
        qualityTier,
        comboMult,
        silkyGlide,
        wasVipGold,
        leveledUp,
        shiftCompleted,
        completedContract,
      });

      if (shiftCompleted) {
        this.shiftCupIndex = 0;
        this.shiftCoinsEarned = 0;
      }

      window.setTimeout(() => {
        this.pickNextOrder();
      }, 620);
    }, 660);
  }

  private emitProgress(): void {
    const [sweetMin, sweetMax] = this.getSweetSpotBars();
    let norm = 0;
    if (this.stage === 'grind') norm = this.grindProgress;
    else if (this.stage === 'extract') norm = this.pressureBar / 12;
    else if (this.stage === 'ice') norm = this.iceDroppedCount / 3;
    else if (this.stage === 'pour') norm = Math.min(1, this.pourProgress);
    else if (this.stage === 'garnish' || this.stage === 'sliding') norm = 1;
    this.cb.onProgressTick(this.stage, norm, this.pressureBar, sweetMin / 12, sweetMax / 12);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}
