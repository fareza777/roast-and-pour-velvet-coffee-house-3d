import { BaristaAudio } from '../audio/BaristaAudio';
import type { DrinkRecipe } from '../data/gameCatalog';
import { CafeScene, type BaristaStage } from '../engine/CafeScene';
import { HapticsService } from '../services/HapticsService';
import { SaveManager, type DailyContract } from '../state/SaveManager';

export type CustomOrderNote = 'light_ice' | 'extra_ice' | 'bullseye_9bar' | 'double_garnish' | null;

export const CUSTOM_NOTE_LABELS: Record<Exclude<CustomOrderNote, null>, { short: string; detail: string }> = {
  light_ice: { short: 'LIGHT ICE ×1', detail: 'Drop exactly 1 crystal ice cube (+20% Note Bonus)' },
  extra_ice: { short: 'EXTRA ICE ×4', detail: 'Drop 4 crystal ice cubes (+20% Note Bonus)' },
  bullseye_9bar: { short: '9.0 BAR EXACT', detail: 'Release lever right at 8.8–9.2 bar (+20% Note Bonus)' },
  double_garnish: { short: '2× GARNISH', detail: 'Tap once to pre-dust, then swipe/tap to serve (+20%)' },
};

export interface OrderTicketItem {
  uid: number;
  drink: DrinkRecipe;
  isVipGold: boolean;
  isMasterSeal: boolean; // AAA Wax-Sealed Master Taster Boss Ticket (100% Halal!)
  customNote: CustomOrderNote;
  expiresAt: number;
  totalDurationMs: number;
}

export interface ShiftCraftSummary {
  totalCoins: number;
  bullseyes: number;
  silkySteams: number;
  botanicalArt: number;
  silkyGlides: number;
}

export interface CupServedEvent {
  drink: DrinkRecipe;
  coinsEarned: number;
  aromaXp: number;
  stars: 1 | 2 | 3;
  qualityTier: 'velvet' | 'artisan' | 'good';
  comboMult: number;
  silkyGlide: boolean;
  wasVipGold: boolean;
  wasMasterSeal: boolean;
  masterSealWon: boolean;
  bullseyeHit: boolean;
  silkySteam: boolean;
  artisanRosetta: boolean;
  spiralBloomBonus: boolean;
  dialInChain: boolean;
  noteFulfilled: boolean;
  roastLabActive: boolean;
  morningRushActive: boolean;
  morningRushBonusCoins: number;
  masteryPromoted: string | null;
  leveledUp: boolean;
  shiftCompleted: boolean;
  shiftSummary: ShiftCraftSummary | null;
  completedContract: DailyContract | null;
}

export interface ControllerCallbacks {
  onQueueChanged: (queue: OrderTicketItem[], activeIndex: number, shiftCup: number) => void;
  onStageChanged: (
    stage: BaristaStage,
    drink: DrinkRecipe,
    iceDroppedCount: number,
    iceTargetCount: number,
    customNote: CustomOrderNote,
    garnishTaps: number,
  ) => void;
  onProgressTick: (
    stage: BaristaStage,
    normValue: number,
    pressureBar: number,
    sweetMin: number,
    sweetMax: number,
    steamTempC: number,
  ) => void;
  onCallout: (badge: 'velvet_crema' | 'perfect_pour' | 'golden_flow' | 'vip_rush') => void;
  onComboChanged: (streak: number, mult: number, aromaSurgeRemainSec: number) => void;
  onCupServed: (ev: CupServedEvent) => void;
  onStatusToast: (msg: string) => void;
}

/**
 * Tactile 1-Finger Barista Gameplay Controller (v1.3.0 Flagship)
 * - 3-Ticket Hanging Brass Order Rail + Timed 2x VIP Gold Orders + Custom Barista Order Notes (+25%)
 * - Category-Aware Craft Mechanics:
 *     * Espresso/Signature -> Hold Grind (+ Tamper Click & Bayonet Lock) -> 9-Bar Brass Lever (+9.0 Bar Bullseye Zoom & Hit-Stop!)
 *                          -> Stage 2.5 Steam Wand Microfoam (60–65°C) for hot milk lattes -> Interactive Wiggle Botanical Latte Art Pour
 *     * Ceremonial Matcha  -> Hold Sift -> Bamboo Chasen 32-Tine Jade Microfoam Whisk -> Layered Pour
 *     * Arabic Qahwa / V60 -> Hold Prep -> Hammered Dallah / Gooseneck Spiral Bloom -> Layered Pour
 *     * Iced Beverages     -> Interactive Tap-to-Drop Crystal Ice (1/3/4 cubes per order note!)
 * - Tactile Swipe-to-Serve on Wooden Tray (+15% Silky Glide) + Double-Garnish Support + Roast Lab Multipliers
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
  private steamTempC = 20; // 20..82 °C
  private iceDroppedCount = 0;
  private iceAutoHoldTimer = 0;
  private pourProgress = 0;
  private garnishTaps = 0;

  // Craft quality & v2.0.0 AAA tactile mastery flags
  private extractScore = 0;
  private steamScore = 1.0;
  private pourScore = 0;
  private hitBullseye = false;
  private hitSilkySteam = false;
  private lastWiggleX = 0;
  private wiggleCraft = 0;
  private hitArtisanRosetta = false;
  private lastWhiskX = 0;
  private whiskGestureBoost = 0;
  private lastSpiralX = 0;
  private lastSpiralY = 0;
  private spiralCraft = 0;
  private hitSpiralBloom = false;
  private qualityFault = 0;
  private lastPressureDetent = 0;

  // Chain Dial-In Synergy (tactical ticket selection on the 3-ticket rail!)
  private lastServedRoast: string | null = null;
  private lastServedCategory: string | null = null;
  private dialInChainActive = false;

  // Flow Streak, 5x Aroma Surge Fever & Dynamic Morning Rush Wave!
  private flowStreak = 0;
  private aromaSurgeEndsAt = 0;
  private morningRushEndsAt = 0;
  private morningRushCups = 0;
  private shiftCupIndex = 0;
  private shiftCoinsEarned = 0;
  private shiftBullseyes = 0;
  private shiftSilkySteams = 0;
  private shiftBotanicalArt = 0;
  private shiftSilkyGlides = 0;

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

  /** Re-synchronizes 3D scene visuals with the current active order after exiting a Menu 52 360° Preview. */
  public resyncScene(): void {
    const drink = this.getActiveDrink();
    this.scene.loadDrinkOrder(drink);
    this.scene.setStage(this.stage);
    const fill =
      this.stage === 'grind' ? 0.001
        : this.stage === 'extract' ? Math.max(0.14, Math.min(0.46, (this.pressureBar / 10.5) * 0.44))
        : this.stage === 'steam' || this.stage === 'ice' ? 0.42
        : this.stage === 'pour' ? Math.min(0.98, 0.42 + this.pourProgress * 0.56)
        : 0.96;
    this.scene.updateBaristaAction({
      held: false,
      grindProgress: this.grindProgress,
      pressure: this.pressureBar,
      steamTempNorm: (this.steamTempC - 20) / 62,
      fillLevel: fill,
      swirlProgress: this.stage === 'garnish' ? 1.0 : Math.min(1, this.pourProgress),
      latteArtProgress: this.stage === 'garnish' ? 1.0 : Math.min(1, this.pourProgress),
      garnishAmount: this.garnishTaps > 0 ? 0.55 : 0,
      goldenFlow: this.getFlowMultiplier() >= 2,
    });
    if (drink.isIced) {
      for (let i = 0; i < this.iceDroppedCount; i++) {
        this.scene.dropSingleIceCube(i);
      }
    }
  }

  public getIceTargetCount(): number {
    if (this.getActiveDrink().id.toLowerCase().includes('affogato')) return 1;
    const note = this.getActiveOrder().customNote;
    if (note === 'light_ice') return 1;
    if (note === 'extra_ice') return 4;
    return 3;
  }

  public requiresMilkSteaming(drink: DrinkRecipe): boolean {
    // Hot steamed-milk espresso & signature lattes (Cortado, Flat White, Oat Latte, Macchiato, etc.)
    // Black pure espressos (index 0, 1, 2: Single Espresso, Double Ristretto, Velvet Americano) skip milk steaming.
    return !drink.isIced && (drink.category === 'espresso' || drink.category === 'signature') && drink.index >= 3;
  }

  public isAromaSurgeActive(): boolean {
    return this.aromaSurgeEndsAt > Date.now();
  }

  public getAromaSurgeRemainSec(): number {
    return Math.max(0, Math.ceil((this.aromaSurgeEndsAt - Date.now()) / 1000));
  }

  public isMorningRushActive(): boolean {
    return this.morningRushEndsAt > Date.now();
  }

  public getMorningRushState(): { active: boolean; remainSec: number; cups: number; goal: number } {
    const active = this.isMorningRushActive();
    return {
      active,
      remainSec: active ? Math.max(0, Math.ceil((this.morningRushEndsAt - Date.now()) / 1000)) : 0,
      cups: this.morningRushCups,
      goal: 3,
    };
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

  public getSteamSweetSpotC(): [number, number] {
    const milkLv = this.save.data.equipmentLevels['milk_matcha_station'] ?? 0;
    const bonus = Math.min(3.0, milkLv * 0.35) + (this.isAromaSurgeActive() ? 1.5 : 0);
    return [60 - bonus, 65 + bonus];
  }

  private pickCustomOrderNote(drink: DrinkRecipe): CustomOrderNote {
    // Keep the very first 2 cups gentle & pure; introduce Custom Barista Order Notes starting ticket 3+
    if (this.save.data.stats.cupsServed < 1 && this.ticketsSpawned <= 2) return null;
    if (Math.random() > 0.62) return null;

    if (drink.isIced && !drink.id.toLowerCase().includes('affogato')) {
      return Math.random() < 0.5 ? 'light_ice' : 'extra_ice';
    }
    if (drink.category === 'espresso' || drink.category === 'signature') {
      return Math.random() < 0.58 ? 'bullseye_9bar' : 'double_garnish';
    }
    return 'double_garnish';
  }

  public isTicketDialInSynergy(drink: DrinkRecipe): boolean {
    return Boolean(
      (this.lastServedRoast && drink.roast === this.lastServedRoast) ||
      (this.lastServedCategory && drink.category === this.lastServedCategory),
    );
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
    const alreadyHasSeal = this.orderQueue.some((o) => o.isMasterSeal);
    const isMasterSeal = !forceDrink && !alreadyHasSeal && this.ticketsSpawned >= 5 && this.ticketsSpawned % 5 === 0;
    const alreadyHasVip = this.orderQueue.some((o) => o.isVipGold);
    const isVipGold = !isMasterSeal && (forceVip || (!alreadyHasVip && this.ticketsSpawned >= 3 && this.ticketsSpawned % 3 === 0));
    const dur = 42_000;
    const note = isMasterSeal
      ? (drink.isIced ? 'extra_ice' : (drink.category === 'espresso' || drink.category === 'signature') ? 'bullseye_9bar' : 'double_garnish')
      : this.pickCustomOrderNote(drink);
    return {
      uid: this.nextTicketUid++,
      drink,
      isVipGold,
      isMasterSeal,
      customNote: note,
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
    const order = this.getActiveOrder();
    const drink = order.drink;
    this.stage = 'grind';
    this.held = false;
    this.tamperDelayActive = false;
    this.grindProgress = 0;
    this.pressureBar = 0;
    this.pressureDir = 1;
    this.steamTempC = 20;
    this.iceDroppedCount = 0;
    this.iceAutoHoldTimer = 0;
    this.pourProgress = 0;
    this.garnishTaps = 0;
    this.extractScore = 0;
    this.steamScore = 1.0;
    this.pourScore = 0;
    this.hitBullseye = false;
    this.hitSilkySteam = false;
    this.lastWiggleX = 0;
    this.wiggleCraft = 0;
    this.hitArtisanRosetta = false;
    this.lastWhiskX = 0;
    this.whiskGestureBoost = 0;
    this.lastSpiralX = 0;
    this.lastSpiralY = 0;
    this.spiralCraft = 0;
    this.hitSpiralBloom = false;
    this.qualityFault = 0;
    this.lastPressureDetent = 0;
    this.dialInChainActive = this.isTicketDialInSynergy(drink);

    this.scene.setLatteArtPattern(this.save.data.selectedLattePattern);
    this.scene.loadDrinkOrder(drink);
    this.scene.setStage('grind');
    this.audio.playVesselSettle(this.scene.isCurrentVesselGlass(), 0.9);
    if (this.dialInChainActive) {
      this.cb.onStatusToast('DIAL-IN CHAIN! Matching roast/station (+18% Grind Speed & +15% Tip)');
    }
    this.cb.onQueueChanged(this.orderQueue, this.activeOrderIndex, this.shiftCupIndex + 1);
    this.emitStageChanged();
    this.emitProgress();
  }

  /** Interactive horizontal pitcher wiggle (-1..+1) during Stage 3 Pour blooms multi-leaf Botanical Art! */
  public setPourWiggle(normX: number): void {
    if (this.stage !== 'pour' || !this.held) return;
    const clamped = Math.max(-1, Math.min(1, normX));
    const delta = Math.abs(clamped - this.lastWiggleX);
    this.lastWiggleX = clamped;
    if (delta > 0.015) {
      this.wiggleCraft = Math.min(1, this.wiggleCraft + delta * 0.42);
    }
    this.scene.setPourWiggle(clamped, this.wiggleCraft);
  }

  /** Tactile 1-finger W-Whisk gesture during Matcha Stage 2 (drives 3D bamboo chasen 1:1 & speeds foam!) */
  public setMatchaWhiskGesture(normX: number): void {
    if (this.stage !== 'extract' || !this.held || this.getActiveDrink().category !== 'matcha_tea') return;
    const clamped = Math.max(-1, Math.min(1, normX));
    const delta = Math.abs(clamped - this.lastWhiskX);
    this.lastWhiskX = clamped;
    if (delta > 0.02) {
      this.whiskGestureBoost = Math.min(1.0, this.whiskGestureBoost + delta * 0.85);
      this.audio.playBambooWhiskTick(1.4);
    }
    this.scene.setChasenGestureMotion(clamped);
  }

  /** Tactile 1-finger Spiral Bloom gesture during V60 Pour-Over & Arabic Qahwa Stage 2! */
  public setSpiralBloomGesture(normX: number, normY: number): void {
    if (this.stage !== 'extract' || !this.held) return;
    const cat = this.getActiveDrink().category;
    if (cat !== 'arabic_spiced' && cat !== 'cold_brew') return;
    const cx = Math.max(-1, Math.min(1, normX));
    const cy = Math.max(-1, Math.min(1, normY));
    const dist = Math.hypot(cx - this.lastSpiralX, cy - this.lastSpiralY);
    this.lastSpiralX = cx;
    this.lastSpiralY = cy;
    if (dist > 0.02) {
      this.spiralCraft = Math.min(1.0, this.spiralCraft + dist * 0.35);
    }
    this.scene.setSpiralBloomMotion(cx, cy);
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
        const note = this.getActiveOrder().customNote;
        if (note === 'double_garnish' && this.garnishTaps === 0) {
          this.garnishTaps = 1;
          this.held = false;
          this.scene.updateBaristaAction({ held: false, garnishAmount: 0.55 });
          this.scene.triggerGarnishSparkle();
          this.audio.playGarnishShake();
          HapticsService.medium();
          this.emitStageChanged();
          this.cb.onStatusToast('1st Spice Layer dusted! Swipe right or tap again for 2x Garnish (+25%)');
          return;
        }
        // 1-tap accessibility fallback (swipe-to-serve gives +15% Silky Glide Bonus!)
        this.completeGarnishAndSlide(false, 1.0);
        return;
      }
    } else if (!isDown && this.held) {
      this.held = false;
      this.audio.setGrindActive(false);
      this.audio.setExtractActive(false);
      this.audio.setSteamFrothingActive(false);
      this.audio.setPourActive(false);
      this.scene.setBullseyeZoom(false);

      if (this.stage === 'extract' && this.pressureBar > 2.0) {
        this.finishExtraction();
      } else if (this.stage === 'steam' && this.steamTempC > 30) {
        this.finishSteaming();
      } else if (this.stage === 'pour' && this.pourProgress > 0.40) {
        this.finishPouring();
      }
    }
  }

  /** Called by AppUI when player swipes rightward across the hinoki serving tray during Stage 4! */
  public triggerSwipeServe(velocityPxPerSec: number): boolean {
    if (this.paused || this.stage !== 'garnish') return false;
    this.audio.unlock();
    const silky = velocityPxPerSec >= 220;
    const speedNorm = Math.max(0.85, Math.min(1.65, velocityPxPerSec / 650));
    this.completeGarnishAndSlide(silky, speedNorm);
    return true;
  }

  private dropOneIceCubeStep(): void {
    if (this.stage !== 'ice') return;
    const target = this.getIceTargetCount();
    this.scene.dropSingleIceCube(this.iceDroppedCount);
    this.audio.playIceClink();
    HapticsService.light();
    this.iceDroppedCount += 1;
    this.iceAutoHoldTimer = 0;
    this.emitStageChanged();
    this.emitProgress();

    if (this.iceDroppedCount >= target) {
      this.held = false;
      HapticsService.medium();
      window.setTimeout(() => {
        if (this.stage === 'ice') {
          this.advanceToPour();
        }
      }, 240);
    }
  }

  private tick(dt: number): void {
    const surgeNow = this.isAromaSurgeActive();
    this.scene.setAromaSurge(surgeNow);

    // Check timed VIP Gold Orders expiration on rail tickets
    const now = Date.now();
    let queueDirty = false;
    for (let i = 0; i < this.orderQueue.length; i++) {
      const item = this.orderQueue[i];
      if (item.isVipGold && item.expiresAt > 0 && now >= item.expiresAt) {
        if (i !== this.activeOrderIndex) {
          this.orderQueue[i] = this.createOrderTicket(undefined, false);
          queueDirty = true;
        } else {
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
      const chainBoost = this.dialInChainActive ? 1.18 : 1.0;
      const speed = 0.82 * (1 + grindLv * 0.14) * surgeSpeedMult * chainBoost;
      if (this.held && !this.tamperDelayActive) {
        this.grindProgress = Math.min(1, this.grindProgress + dt * speed);
        this.audio.setGrindActive(true, this.grindProgress);
        if (this.grindProgress >= 1) {
          this.held = false;
          this.tamperDelayActive = true;
          this.audio.setGrindActive(false);
          this.scene.triggerTamperPress();
          this.audio.playTamperClick();
          HapticsService.medium();
          window.setTimeout(() => {
            this.audio.playBayonetLock();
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
        const whiskAccel = drink.category === 'matcha_tea' ? 1.0 + this.whiskGestureBoost * 0.65 : 1.0;
        const barSpeed = (drink.category === 'matcha_tea' ? 5.2 : 5.2) * surgeSpeedMult * whiskAccel;
        this.whiskGestureBoost = Math.max(0, this.whiskGestureBoost - dt * 1.4);
        this.pressureBar += dt * barSpeed * this.pressureDir;
        if (this.pressureBar >= 11.8) {
          this.pressureBar = 11.8;
          this.pressureDir = -1;
        } else if (this.pressureBar <= 1.2 && this.pressureDir < 0) {
          this.pressureBar = 1.2;
          this.pressureDir = 1;
        }
        const fillFromBase = Math.min(0.45, (this.pressureBar / 10.5) * 0.43);
        const [sMin, sMax] = this.getSweetSpotBars();
        const isEspresso = drink.category === 'espresso' || drink.category === 'signature';
        const inZone = this.pressureBar >= sMin && this.pressureBar <= sMax;
        const inBullseye = isEspresso && Math.abs(this.pressureBar - 9.0) <= 0.25;
        // Progressive tactile haptic detents climbing 6 -> 8 -> 9.0 bar!
        if (isEspresso) {
          const detent = this.pressureBar >= 8.85 ? 3 : this.pressureBar >= 7.8 ? 2 : this.pressureBar >= 5.8 ? 1 : 0;
          if (detent > this.lastPressureDetent) {
            this.lastPressureDetent = detent;
            if (detent === 3) HapticsService.medium();
            else HapticsService.light();
          }
        }
        // Real Over-Extraction / Channeling consequence above 11.1 bar!
        if (isEspresso && this.pressureBar > 11.1) {
          this.qualityFault = Math.min(1.0, this.qualityFault + dt * 1.1);
          this.scene.setQualityFault(this.qualityFault);
        }
        this.scene.setBullseyeZoom(isEspresso && inZone);
        this.scene.setPrecisionSignal(inBullseye ? 'bullseye' : inZone ? 'sweet' : this.isMorningRushActive() ? 'rush' : 'idle');

        if (drink.category === 'matcha_tea') {
          this.audio.playBambooWhiskTick(0.8 + this.whiskGestureBoost);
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
        this.scene.setBullseyeZoom(false);
        this.scene.setPrecisionSignal(this.isMorningRushActive() ? 'rush' : 'idle');
        this.scene.updateBaristaAction({ held: false, pressure: this.pressureBar });
      }
      this.emitProgress();
    } else if (this.stage === 'steam') {
      const milkLv = this.save.data.equipmentLevels['milk_matcha_station'] ?? 0;
      const heatRate = 30.0 * (1 + milkLv * 0.07) * surgeSpeedMult;
      if (this.held) {
        this.steamTempC = Math.min(82, this.steamTempC + dt * heatRate);
        const tempNorm = Math.max(0, Math.min(1, (this.steamTempC - 20) / 62));
        const [tMin, tMax] = this.getSteamSweetSpotC();
        // Real Scalded Milk consequence above 74°C -> coarse bubbles & sputtering steam hiss!
        if (this.steamTempC > 74) {
          this.qualityFault = Math.min(1.0, this.qualityFault + dt * 0.9);
          this.scene.setQualityFault(this.qualityFault);
        }
        this.scene.setPrecisionSignal(this.steamTempC >= tMin && this.steamTempC <= tMax ? 'sweet' : 'idle');
        this.audio.setSteamFrothingActive(true, tempNorm);
        this.scene.updateBaristaAction({ held: true, steamTempNorm: tempNorm });
        if (this.steamTempC >= 82) {
          this.held = false;
          this.audio.setSteamFrothingActive(false);
          this.finishSteaming();
        }
      } else {
        this.scene.setPrecisionSignal(this.isMorningRushActive() ? 'rush' : 'idle');
        this.scene.updateBaristaAction({ held: false, steamTempNorm: (this.steamTempC - 20) / 62 });
      }
      this.emitProgress();
    } else if (this.stage === 'ice') {
      if (this.held) {
        this.iceAutoHoldTimer += dt;
        if (this.iceAutoHoldTimer >= 0.24) {
          this.dropOneIceCubeStep();
        }
      }
    } else if (this.stage === 'pour') {
      const milkLv = this.save.data.equipmentLevels['milk_matcha_station'] ?? 0;
      const pourSpeed = 0.56 * (1 + milkLv * 0.08) * surgeSpeedMult;
      if (this.held) {
        this.pourProgress = Math.min(1.02, this.pourProgress + dt * pourSpeed);
        // No-Spill Rim Guard: smoothly caps visual liquid inside vessel at 91.5% (zero ugly overflow/tumpah!)
        const totalFill = Math.min(0.915, 0.42 + this.pourProgress * 0.50);
        this.scene.setPrecisionSignal(this.pourProgress >= 0.74 && this.pourProgress <= 0.94 ? 'sweet' : 'idle');
        this.audio.setPourActive(true, totalFill);
        this.scene.updateBaristaAction({
          held: true,
          fillLevel: totalFill,
          swirlProgress: Math.min(1, this.pourProgress * 1.15),
          latteArtProgress: Math.min(1, Math.max(0.12, this.pourProgress * 1.14)),
        });
        if (this.pourProgress >= 1.00) {
          this.held = false;
          this.audio.setPourActive(false);
          this.cb.onStatusToast('Rim Guard engaged! Release inside the golden zone for +15% Perfect Pour');
          this.finishPouring();
        }
      } else {
        this.scene.setPrecisionSignal(this.isMorningRushActive() ? 'rush' : 'idle');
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
    this.emitStageChanged();
    this.emitProgress();
  }

  private finishExtraction(): void {
    const [sweetMin, sweetMax] = this.getSweetSpotBars();
    const inVelvetZone = this.pressureBar >= sweetMin && this.pressureBar <= sweetMax;
    const dist = Math.abs(this.pressureBar - 9.0);
    const cat = this.getActiveDrink().category;
    const isEspresso = cat === 'espresso' || cat === 'signature';
    this.hitBullseye = isEspresso && dist <= 0.25;
    this.hitSpiralBloom = (cat === 'arabic_spiced' || cat === 'cold_brew') && this.spiralCraft >= 0.35;
    const faultPenalty = this.qualityFault * 0.22;
    this.extractScore = Math.max(0.40, (inVelvetZone ? 1.0 : Math.max(0.45, 1.0 - dist / 6.5)) - faultPenalty);
    if (isEspresso && this.pressureBar > 11.1) {
      this.cb.onStatusToast('Over-Extracted (>11 bar)! Release near 9.0 bar for silky crema.');
    } else if (this.hitSpiralBloom) {
      this.cb.onStatusToast('Artisan Spiral Bloom! +12% Aromatic Extraction');
    }

    this.scene.setBullseyeZoom(false);
    this.audio.setPourActive(false);
    this.audio.setExtractActive(false);
    this.audio.playSteamPuff();

    if (this.hitBullseye) {
      this.scene.triggerMicroHitStop(0.075);
      this.save.data.stats.perfectExtractions += 1;
      this.save.advanceContract('perfectExtract', 1);
      HapticsService.success();
      this.cb.onCallout('velvet_crema');
      this.cb.onStatusToast('9.0 BAR BULLSEYE! +20% Crema Mastery');
    } else if (inVelvetZone) {
      this.save.data.stats.perfectExtractions += 1;
      this.save.advanceContract('perfectExtract', 1);
      HapticsService.success();
      this.cb.onCallout('velvet_crema');
    } else {
      HapticsService.medium();
    }

    const drink = this.getActiveDrink();
    if (drink.isIced) {
      this.stage = 'ice';
      this.iceDroppedCount = 0;
      this.scene.setStage('ice');
      this.scene.updateBaristaAction({ held: false, fillLevel: 0.42, swirlProgress: 0.15 });
      this.emitStageChanged();
      this.emitProgress();
    } else if (this.requiresMilkSteaming(drink)) {
      this.stage = 'steam';
      this.steamTempC = 20;
      this.scene.setStage('steam');
      this.scene.updateBaristaAction({ held: false, fillLevel: 0.42, steamTempNorm: 0 });
      this.emitStageChanged();
      this.emitProgress();
    } else {
      this.advanceToPour();
    }
  }

  private finishSteaming(): void {
    const [tMin, tMax] = this.getSteamSweetSpotC();
    const inSilkyZone = this.steamTempC >= tMin && this.steamTempC <= tMax;
    this.hitSilkySteam = inSilkyZone;
    this.steamScore = inSilkyZone ? 1.0 : Math.max(0.65, 1 - Math.abs(this.steamTempC - 62.5) / 40);

    this.audio.setSteamFrothingActive(false);
    this.audio.playSteamPuff();

    if (inSilkyZone) {
      HapticsService.success();
      this.cb.onStatusToast(`Silky Microfoam ${Math.round(this.steamTempC)}°C! +15% Velvet Texture`);
    } else if (this.steamTempC > 74) {
      this.steamScore = Math.max(0.55, this.steamScore - 0.18);
      HapticsService.medium();
      this.cb.onStatusToast(`Milk Scalded (${Math.round(this.steamTempC)}°C)! Release at 60–65°C for silk.`);
    } else {
      HapticsService.medium();
    }
    this.advanceToPour();
  }

  private advanceToPour(): void {
    this.stage = 'pour';
    this.pourProgress = 0;
    this.wiggleCraft = 0;
    this.lastWiggleX = 0;
    this.scene.setStage('pour');
    this.scene.setPourWiggle(0, 0);
    this.scene.updateBaristaAction({
      held: false,
      fillLevel: 0.42,
      swirlProgress: 0.18,
    });
    this.emitStageChanged();
    this.emitProgress();
  }

  private finishPouring(): void {
    const inPerfectPour = this.pourProgress >= 0.74 && this.pourProgress <= 0.98;
    this.pourScore = inPerfectPour ? 1.0 : Math.max(0.55, 1 - Math.abs(this.pourProgress - 0.88) * 1.4);
    this.hitArtisanRosetta = this.wiggleCraft >= 0.40 && !this.getActiveDrink().isIced;

    if (inPerfectPour) {
      this.save.data.stats.perfectPours += 1;
      HapticsService.success();
      this.cb.onCallout('perfect_pour');
      if (this.hitArtisanRosetta) {
        const pName = this.save.data.selectedLattePattern === 'tulip'
          ? 'Tulip'
          : this.save.data.selectedLattePattern === 'swirl_leaf'
            ? 'Swirl Leaf'
            : 'Rosetta';
        this.cb.onStatusToast(`Artisan Botanical ${pName} Wiggle! +10% Craft Bonus`);
      }
    } else {
      HapticsService.medium();
    }

    this.stage = 'garnish';
    this.garnishTaps = 0;
    this.scene.setStage('garnish');
    this.emitStageChanged();
    this.emitProgress();

    const convLv = this.save.data.equipmentLevels['ice_conveyor'] ?? 0;
    if (convLv >= 3 && this.getActiveOrder().customNote !== 'double_garnish') {
      window.setTimeout(() => {
        if (this.stage === 'garnish' && !this.paused) {
          this.completeGarnishAndSlide(true, 1.35);
        }
      }, 650);
    }
  }

  private evaluateCustomNoteFulfilled(note: CustomOrderNote): boolean {
    if (!note) return false;
    if (note === 'light_ice') return this.iceDroppedCount === 1;
    if (note === 'extra_ice') return this.iceDroppedCount >= 4;
    if (note === 'bullseye_9bar') return this.hitBullseye;
    if (note === 'double_garnish') return this.garnishTaps >= 1;
    return false;
  }

  private completeGarnishAndSlide(silkyGlide: boolean, slideSpeedNorm: number): void {
    const activeOrder = this.getActiveOrder();
    const drink = activeOrder.drink;
    const wasVipGold = activeOrder.isVipGold;
    const wasMasterSeal = activeOrder.isMasterSeal;
    const noteFulfilled = this.evaluateCustomNoteFulfilled(activeOrder.customNote);

    this.held = false;
    this.stage = 'sliding';
    this.emitStageChanged();
    this.scene.updateBaristaAction({ held: false, garnishAmount: noteFulfilled && activeOrder.customNote === 'double_garnish' ? 1.25 : 1.0 });
    this.scene.triggerGarnishSparkle();
    this.audio.playGarnishShake();
    HapticsService.medium();

    const combined = (this.extractScore + this.pourScore + this.steamScore) / 3;
    let qualityTier: 'velvet' | 'artisan' | 'good' = 'good';
    let qualityMult = 1.0;
    let stars: 1 | 2 | 3 = 1;

    if ((combined >= 0.88 || (this.hitBullseye && combined >= 0.78)) && this.qualityFault < 0.45) {
      qualityTier = 'velvet';
      qualityMult = 1.38;
      stars = 3;
      this.flowStreak += noteFulfilled ? 2 : 1;
    } else if (combined >= 0.72) {
      qualityTier = 'artisan';
      qualityMult = 1.18;
      stars = noteFulfilled && this.qualityFault < 0.35 ? 3 : 2;
      this.flowStreak += noteFulfilled ? 2 : 1;
    } else {
      stars = 1;
      this.flowStreak = 0;
    }

    const masterSealWon = wasMasterSeal && stars === 3;
    if (masterSealWon) {
      this.save.data.masterSealsEarned += 1;
    }

    const comboMult = this.getFlowMultiplier();
    if (comboMult > this.save.data.stats.maxCombo) {
      this.save.data.stats.maxCombo = comboMult;
    }

    if (comboMult === 5 && !this.isAromaSurgeActive()) {
      this.aromaSurgeEndsAt = Date.now() + 20_000;
      this.cb.onStatusToast('GOLDEN AROMA SURGE! +25% Speed & Wide Sweet Spot (20s)');
    }

    this.cb.onComboChanged(this.flowStreak, comboMult, this.getAromaSurgeRemainSec());
    if (comboMult >= 3 && qualityTier === 'velvet') {
      window.setTimeout(() => this.cb.onCallout('golden_flow'), 250);
    } else if (wasVipGold || masterSealWon) {
      window.setTimeout(() => this.cb.onCallout('vip_rush'), 250);
    }

    window.setTimeout(() => {
      this.scene.startTraySlide(slideSpeedNorm);
      this.audio.playTraySlide(silkyGlide);
    }, 540);

    window.setTimeout(() => {
      const morningRushActive = this.isMorningRushActive();
      const roastLab = this.save.getRoastLabBonusFor(drink.category, drink.roast);

      // Calibrated v2.0.0 Additive Craft Bonus Stack (rewarding & deep, ZERO runaway coin inflation!)
      let additiveCraftBonus = 0;
      if (silkyGlide) additiveCraftBonus += 0.14;
      if (this.hitBullseye) additiveCraftBonus += 0.18;
      if (this.hitSilkySteam) additiveCraftBonus += 0.14;
      if (this.hitArtisanRosetta) additiveCraftBonus += 0.12;
      if (this.hitSpiralBloom) additiveCraftBonus += 0.12;
      if (noteFulfilled) additiveCraftBonus += 0.20;
      if (this.dialInChainActive) additiveCraftBonus += 0.15;
      if (morningRushActive) additiveCraftBonus += 0.35;

      const eventMult = (wasVipGold ? 1.75 : 1.0) * (masterSealWon ? 2.25 : 1.0) * roastLab.profitMult;
      const totalExtraMult = (1.0 + additiveCraftBonus) * eventMult;

      const coinsEarned = this.save.computeCupPayout(
        drink.basePrice,
        drink.roast,
        qualityMult,
        comboMult,
        totalExtraMult,
        drink.id,
      );
      this.save.addCoins(coinsEarned);
      this.save.data.stats.cupsServed += 1;
      if (drink.isIced) this.save.data.stats.icedServed += 1;
      if (silkyGlide) this.save.data.stats.silkyGlides += 1;
      if (wasVipGold || masterSealWon) this.save.data.stats.vipOrdersServed += 1;

      const masteryRes = this.save.recordDrinkCrafted(drink.id, masterSealWon ? 2 : 1);
      this.lastServedRoast = drink.roast;
      this.lastServedCategory = drink.category;

      // Dynamic Morning Rush Wave progression & Champion Chest bonus!
      let morningRushBonusCoins = 0;
      if (morningRushActive) {
        this.morningRushCups += 1;
        if (this.morningRushCups >= 3) {
          morningRushBonusCoins = Math.round(95 * this.save.getCurrentVenue().incomeMultiplier);
          this.save.addCoins(morningRushBonusCoins);
          this.morningRushEndsAt = 0;
          this.morningRushCups = 0;
          this.cb.onStatusToast(`☀ MORNING RUSH CHAMPION! +${morningRushBonusCoins} Bonus Coins!`);
        }
      } else if (this.save.data.stats.cupsServed > 0 && this.save.data.stats.cupsServed % 6 === 0) {
        this.morningRushEndsAt = Date.now() + 35_000;
        this.morningRushCups = 0;
        this.scene.setPrecisionSignal('rush');
        this.cb.onStatusToast('☀ MORNING RUSH WAVE! Serve 3 cups in 35s for +35% Tips & Champion Chest!');
      }

      const xpEarned = Math.round(
        drink.aromaXp * (wasVipGold ? 1.6 : 1.0) * (masterSealWon ? 2.0 : 1.0) * roastLab.xpMult * (noteFulfilled ? 1.2 : 1.0) +
        (morningRushBonusCoins > 0 ? 40 : 0),
      );
      const leveledUp = this.save.addAromaXp(xpEarned);

      let completedContract = this.save.advanceContract('cups', 1);
      if (drink.isIced) completedContract = this.save.advanceContract('iced', 1) ?? completedContract;
      if (drink.category === 'matcha_tea') completedContract = this.save.advanceContract('matcha', 1) ?? completedContract;
      if (silkyGlide) completedContract = this.save.advanceContract('silkyGlide', 1) ?? completedContract;
      if (wasVipGold || masterSealWon) completedContract = this.save.advanceContract('vipOrder', 1) ?? completedContract;

      this.shiftCupIndex += 1;
      this.shiftCoinsEarned += coinsEarned + morningRushBonusCoins;
      if (this.hitBullseye) this.shiftBullseyes += 1;
      if (this.hitSilkySteam) this.shiftSilkySteams += 1;
      if (this.hitArtisanRosetta) this.shiftBotanicalArt += 1;
      if (silkyGlide) this.shiftSilkyGlides += 1;
      const shiftCompleted = this.shiftCupIndex >= 5;
      const shiftSummary: ShiftCraftSummary | null = shiftCompleted
        ? {
            totalCoins: this.shiftCoinsEarned,
            bullseyes: this.shiftBullseyes,
            silkySteams: this.shiftSilkySteams,
            botanicalArt: this.shiftBotanicalArt,
            silkyGlides: this.shiftSilkyGlides,
          }
        : null;
      if (shiftCompleted) {
        this.save.data.stats.shiftsCompleted += 1;
      }

      this.scene.triggerCoinBurst(Math.min(18, 6 + comboMult * 2 + (wasVipGold || masterSealWon ? 4 : 0) + (this.hitBullseye ? 3 : 0)));
      this.audio.playCoinTap(3 + Math.min(2, comboMult));
      HapticsService.success();

      this.cb.onCupServed({
        drink,
        coinsEarned: coinsEarned + morningRushBonusCoins,
        aromaXp: xpEarned,
        stars,
        qualityTier,
        comboMult,
        silkyGlide,
        wasVipGold,
        wasMasterSeal,
        masterSealWon,
        bullseyeHit: this.hitBullseye,
        silkySteam: this.hitSilkySteam,
        artisanRosetta: this.hitArtisanRosetta,
        spiralBloomBonus: this.hitSpiralBloom,
        dialInChain: this.dialInChainActive,
        noteFulfilled,
        roastLabActive: roastLab.profitMult > 1,
        morningRushActive,
        morningRushBonusCoins,
        masteryPromoted: masteryRes.promoted ? masteryRes.rank : null,
        leveledUp,
        shiftCompleted,
        shiftSummary,
        completedContract,
      });

      if (shiftCompleted) {
        this.shiftCupIndex = 0;
        this.shiftCoinsEarned = 0;
        this.shiftBullseyes = 0;
        this.shiftSilkySteams = 0;
        this.shiftBotanicalArt = 0;
        this.shiftSilkyGlides = 0;
      }

      window.setTimeout(() => {
        if (drink.category === 'espresso' || drink.category === 'signature') {
          this.audio.playKnockBoxThud();
        }
        this.pickNextOrder();
      }, 680);
    }, 660);
  }

  private emitStageChanged(): void {
    this.cb.onStageChanged(
      this.stage,
      this.getActiveDrink(),
      this.iceDroppedCount,
      this.getIceTargetCount(),
      this.getActiveOrder().customNote,
      this.garnishTaps,
    );
  }

  private emitProgress(): void {
    const [sweetMin, sweetMax] = this.getSweetSpotBars();
    const [steamMin, steamMax] = this.getSteamSweetSpotC();
    let norm = 0;
    let sMinNorm = sweetMin / 12;
    let sMaxNorm = sweetMax / 12;

    if (this.stage === 'grind') norm = this.grindProgress;
    else if (this.stage === 'extract') norm = this.pressureBar / 12;
    else if (this.stage === 'steam') {
      norm = (this.steamTempC - 20) / 62;
      sMinNorm = (steamMin - 20) / 62;
      sMaxNorm = (steamMax - 20) / 62;
    } else if (this.stage === 'ice') norm = this.iceDroppedCount / Math.max(1, this.getIceTargetCount());
    else if (this.stage === 'pour') norm = Math.min(1, this.pourProgress);
    else if (this.stage === 'garnish' || this.stage === 'sliding') norm = 1;

    this.cb.onProgressTick(this.stage, norm, this.pressureBar, sMinNorm, sMaxNorm, this.steamTempC);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}
