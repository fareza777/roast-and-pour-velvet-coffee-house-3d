import { BaristaAudio } from '../audio/BaristaAudio';
import {
  ACHIEVEMENTS_CATALOG,
  BAR_DECOR_CATALOG,
  DAILY_REWARDS_CATALOG,
  DRINKS_CATALOG,
  EQUIPMENT_CATALOG,
  ROAST_LAB_CATALOG,
  VENUES_CATALOG,
  type DrinkCategory,
  type DrinkRecipe,
  getEquipmentCost,
} from '../data/gameCatalog';
import { CafeScene, type BaristaStage, type LattePatternId } from '../engine/CafeScene';
import {
  BaristaController,
  CUSTOM_NOTE_LABELS,
  type CupServedEvent,
  type CustomOrderNote,
  type OrderTicketItem,
  type ShiftCraftSummary,
} from '../game/BaristaController';
import { AdMobService } from '../services/AdMobService';
import { BillingService, REMOVE_ADS_PRODUCT } from '../services/BillingService';
import { HapticsService } from '../services/HapticsService';
import {
  APP_META,
  shareCafeProgress,
  syncNativeStatusBar,
  triggerInAppReview,
} from '../services/NativeBridge';
import { SaveManager, type ThemeMode } from '../state/SaveManager';

export type ModalId = 'upgrades' | 'menu' | 'venues' | 'rewards' | 'settings' | 'about' | 'privacy' | 'onboarding' | 'offline' | 'shift';

function formatNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.floor(n).toLocaleString('en-US');
}

function formatMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export class AppUI {
  private save: SaveManager;
  private scene: CafeScene;
  private audio: BaristaAudio;
  private controller: BaristaController;

  // Cached HUD Elements
  private hudRoot = document.getElementById('app-hud')!;
  private coinsVal = document.getElementById('hud-coins-val')!;
  private passiveRate = document.getElementById('hud-passive-rate')!;
  private venueIcon = document.getElementById('hud-venue-icon') as HTMLImageElement;
  private venueName = document.getElementById('hud-venue-name')!;
  private xpFill = document.getElementById('hud-xp-fill')!;
  private levelBadge = document.getElementById('hud-level-badge')!;
  private themeGlyph = document.getElementById('theme-glyph')!;

  private orderTicket = document.getElementById('order-ticket-card')!;
  private orderVipRibbon = document.getElementById('order-vip-ribbon')!;
  private orderVipTrack = document.getElementById('order-vip-timer-track')!;
  private orderVipFill = document.getElementById('order-vip-timer-fill')!;
  private queuedTicketsCol = document.getElementById('queued-tickets-col')!;
  private orderDrinkIcon = document.getElementById('order-drink-icon') as HTMLImageElement;
  private orderTagTemp = document.getElementById('order-tag-temp')!;
  private orderTagRoast = document.getElementById('order-tag-roast')!;
  private orderDrinkName = document.getElementById('order-drink-name')!;
  private orderCustomNote = document.getElementById('order-custom-note')!;
  private orderPriceEst = document.getElementById('order-price-est')!;
  private orderShiftCount = document.getElementById('order-shift-count')!;

  private flowBadge = document.getElementById('flow-badge')!;
  private flowLabel = document.getElementById('flow-label')!;
  private flowMultVal = document.getElementById('flow-mult-val')!;
  private flowDots = document.getElementById('flow-dots')!;
  private vipBtn = document.getElementById('btn-vip-rush')!;
  private vipLabel = document.getElementById('vip-rush-label')!;
  private roastLabPill = document.getElementById('btn-roast-lab-pill')!;
  private roastLabPillLabel = document.getElementById('roast-lab-pill-label')!;
  private morningRushBanner = document.getElementById('morning-rush-banner')!;
  private morningRushText = document.getElementById('morning-rush-text')!;

  private calloutStage = document.getElementById('callout-stage')!;
  private floatNumbers = document.getElementById('float-numbers-layer')!;
  private swipeCue = document.getElementById('swipe-serve-cue')!;
  private lattePatternPicker = document.getElementById('latte-pattern-picker')!;
  private showcaseFab = document.getElementById('btn-open-showcase')!;
  private sceneRootEl = document.getElementById('scene-root')!;
  private pressureWrap = document.getElementById('pressure-gauge-wrap')!;
  private pressureNeedle = document.getElementById('pressure-needle')!;
  private pressureNum = document.getElementById('pressure-bar-num')!;

  private steamThermoWrap = document.getElementById('steam-thermo-wrap')!;
  private steamThermoSweet = document.getElementById('steam-thermo-sweet')!;
  private steamThermoFill = document.getElementById('steam-thermo-fill')!;
  private steamTempNum = document.getElementById('steam-temp-num')!;

  private showcaseOverlay = document.getElementById('showcase-overlay')!;
  private showcaseDrinkTitle = document.getElementById('showcase-drink-title')!;
  private showcaseDrinkSub = document.getElementById('showcase-drink-sub')!;

  private stageSteps = document.getElementById('stage-steps')!;
  private stageSweetZone = document.getElementById('stage-sweet-zone')!;
  private stageMeterFill = document.getElementById('stage-meter-fill')!;
  private actionBtn = document.getElementById('btn-barista-action')!;
  private actionTitle = document.getElementById('barista-action-title')!;
  private actionHint = document.getElementById('barista-action-hint')!;
  private adBannerSlot = document.getElementById('ad-banner-slot')!;

  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalTitle = document.getElementById('modal-title')!;
  private modalBody = document.getElementById('modal-body')!;
  private toastStack = document.getElementById('toast-stack')!;

  private activeModal: ModalId | null = null;
  private upgradesTab: 'gear' | 'roast_lab' | 'decor' = 'gear';
  private menuCategoryFilter: DrinkCategory | 'all' = 'all';
  private onboardingStep = 0;

  // 360° Showcase Mode State (Interactive 1-Finger Free Orbit + Clean Photo Mode)
  private showcaseActive = false;
  private showcaseWasPreview = false;
  private showcaseOrbiting = false;
  private showcaseLastX = 0;
  private showcaseLastY = 0;
  private showcasePhotoClean = false;

  // Swipe-to-Serve, W-Whisk, Spiral Bloom & Interactive Pitcher Wiggle Tracking
  private swipeStartX = 0;
  private swipeStartT = 0;
  private swipeTracking = false;
  private pourTouchStartX = 0;
  private pourTouchStartY = 0;
  private gestureTracking = false;

  constructor(save: SaveManager, scene: CafeScene, audio: BaristaAudio, controller: BaristaController) {
    this.save = save;
    this.scene = scene;
    this.audio = audio;
    this.controller = controller;
    this.bindEvents();
    this.save.subscribe(() => this.refreshHud());
    window.setInterval(() => this.tickTimers(), 250);
  }

  public showHud(): void {
    this.hudRoot.classList.remove('hud-hidden');
    this.applyTheme(this.save.data.settings.theme);
    this.refreshHud();
  }

  public applyTheme(theme: ThemeMode): void {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#181310' : '#F6EFE6');
    this.themeGlyph.textContent = theme === 'dark' ? '☾' : '☀';
    this.scene.setTheme(theme);
    this.audio.setConfig(
      this.save.data.settings.sfxEnabled,
      this.save.data.settings.ambientEnabled,
      theme === 'dark',
    );
    void syncNativeStatusBar(theme);
  }

  private bindEvents(): void {
    const sceneRoot = document.getElementById('scene-root')!;

    // Hold Button (1-finger press & release + live W-Whisk / Spiral Bloom / Latte Art wiggle!)
    this.actionBtn.addEventListener('pointerdown', (e) => {
      if (this.activeModal || this.showcaseActive) return;
      e.preventDefault();
      this.actionBtn.classList.add('pressed');
      const st = this.controller.getStage();
      if (st === 'pour' || st === 'extract') {
        this.gestureTracking = true;
        this.pourTouchStartX = e.clientX;
        this.pourTouchStartY = e.clientY;
      }
      this.controller.setHold(true);
    });

    // Direct 3D Counter Interaction: Orbit in 360° Showcase OR Hold/Gesture/Swipe in Gameplay!
    sceneRoot.addEventListener('pointerdown', (e) => {
      if (this.activeModal) return;
      if (this.showcaseActive) {
        this.showcaseOrbiting = true;
        this.showcaseLastX = e.clientX;
        this.showcaseLastY = e.clientY;
        return;
      }
      e.preventDefault();
      if (this.controller.getStage() === 'garnish') {
        this.swipeTracking = true;
        this.swipeStartX = e.clientX;
        this.swipeStartT = performance.now();
      } else {
        this.actionBtn.classList.add('pressed');
        const st = this.controller.getStage();
        if (st === 'pour' || st === 'extract') {
          this.gestureTracking = true;
          this.pourTouchStartX = e.clientX;
          this.pourTouchStartY = e.clientY;
        }
        this.controller.setHold(true);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.activeModal) return;
      if (this.showcaseActive && this.showcaseOrbiting) {
        const dx = e.clientX - this.showcaseLastX;
        const dy = e.clientY - this.showcaseLastY;
        this.showcaseLastX = e.clientX;
        this.showcaseLastY = e.clientY;
        this.scene.rotateShowcase(-dx * 0.011, dy * 0.0012);
        return;
      }
      if (this.showcaseActive) return;
      const st = this.controller.getStage();
      if (this.gestureTracking) {
        const normX = Math.max(-1, Math.min(1, (e.clientX - this.pourTouchStartX) / 80));
        const normY = Math.max(-1, Math.min(1, (e.clientY - this.pourTouchStartY) / 80));
        if (st === 'pour') {
          this.controller.setPourWiggle(normX);
        } else if (st === 'extract') {
          const cat = this.controller.getActiveDrink().category;
          if (cat === 'matcha_tea') this.controller.setMatchaWhiskGesture(normX);
          else if (cat === 'arabic_spiced' || cat === 'cold_brew') this.controller.setSpiralBloomGesture(normX, normY);
        }
      }
      if (this.swipeTracking && st === 'garnish') {
        const dx = e.clientX - this.swipeStartX;
        if (dx > 52) {
          this.swipeTracking = false;
          const dtSec = Math.max(0.06, (performance.now() - this.swipeStartT) / 1000);
          const vel = dx / dtSec;
          this.controller.triggerSwipeServe(vel);
        }
      }
    });

    const releaseHold = (e?: PointerEvent) => {
      this.showcaseOrbiting = false;
      this.gestureTracking = false;
      if (this.swipeTracking && this.controller.getStage() === 'garnish') {
        const dx = e ? e.clientX - this.swipeStartX : 0;
        this.swipeTracking = false;
        if (dx > 28) {
          const dtSec = Math.max(0.08, (performance.now() - this.swipeStartT) / 1000);
          this.controller.triggerSwipeServe(dx / dtSec);
        } else {
          this.controller.setHold(true);
        }
      }
      this.actionBtn.classList.remove('pressed');
      this.controller.setHold(false);
    };
    window.addEventListener('pointerup', releaseHold);
    window.addEventListener('pointercancel', () => releaseHold());

    // Halal Botanical Latte Art Pattern Selector (Stage 3 Pour)
    this.lattePatternPicker.querySelectorAll<HTMLButtonElement>('[data-pattern]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pat = btn.dataset.pattern as LattePatternId;
        this.save.data.selectedLattePattern = pat;
        this.save.scheduleSave();
        this.scene.setLatteArtPattern(pat);
        this.audio.unlock();
        this.audio.playCeramicClink(0.6);
        this.syncLattePatternChips();
      });
    });
    this.syncLattePatternChips();

    // Quick Header Actions
    document.getElementById('btn-quick-theme')!.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playCeramicClink(0.7);
      const next: ThemeMode = this.save.data.settings.theme === 'light' ? 'dark' : 'light';
      this.save.data.settings.theme = next;
      this.save.scheduleSave();
      this.applyTheme(next);
      this.toast(next === 'dark' ? 'Evening Rainy Coffee Bar mode' : 'Sunlit Hinoki Morning mode');
    });

    document.getElementById('btn-open-settings')!.addEventListener('click', () => this.openModal('settings'));
    document.getElementById('btn-open-venues')!.addEventListener('click', () => this.openModal('venues'));

    this.roastLabPill.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playCeramicClink(0.65);
      this.upgradesTab = 'roast_lab';
      this.openModal('upgrades');
    });

    // 360° Barista Showcase Mode Triggers
    this.showcaseFab.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playCeramicClink(0.8);
      this.enterShowcaseMode();
    });

    document.getElementById('btn-showcase-exit')!.addEventListener('click', () => {
      this.audio.playCeramicClink(0.7);
      this.exitShowcaseMode();
    });

    document.getElementById('btn-showcase-photo')!.addEventListener('click', () => {
      this.audio.playCeramicClink(0.6);
      this.showcasePhotoClean = !this.showcasePhotoClean;
      this.showcaseOverlay.classList.toggle('photo-clean', this.showcasePhotoClean);
      document.getElementById('btn-showcase-photo')!.textContent = this.showcasePhotoClean ? 'Show UI' : 'Hide UI';
    });

    document.getElementById('btn-showcase-share')!.addEventListener('click', async () => {
      this.audio.playCeramicClink(0.8);
      const msg = await shareCafeProgress(
        this.save.data.stats.cupsServed,
        this.save.getCurrentVenue().name,
        Math.max(1, this.save.data.stats.maxCombo),
      );
      this.toast(msg);
    });

    document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playCeramicClink(0.65);
        const target = btn.dataset.modal as ModalId;
        if (target) this.openModal(target);
      });
    });

    this.vipBtn.addEventListener('click', async () => {
      this.audio.unlock();
      this.audio.playCeramicClink(0.7);
      if (this.save.isVipRushActive()) {
        this.toast('VIP Morning Rush (2x Tips) is active!');
        return;
      }
      this.controller.setPaused(true);
      const earned = await AdMobService.showRewardedAd('VIP Morning Rush · 2x Tips for 3 min');
      this.controller.setPaused(false);
      if (earned) {
        this.save.activateVipRush(3);
        this.showCallout('vip_rush');
        this.toast('VIP Morning Rush activated: 2x Tips for 3 minutes!');
        this.refreshVipButton();
      }
    });

    document.getElementById('btn-close-modal')!.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop && this.activeModal !== 'onboarding') {
        this.closeModal();
      }
    });
  }

  private syncLattePatternChips(): void {
    const cur = this.save.data.selectedLattePattern;
    this.lattePatternPicker.querySelectorAll<HTMLButtonElement>('[data-pattern]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pattern === cur);
    });
  }

  // ---- 360° Barista Showcase Mode ----
  public enterShowcaseMode(previewDrink?: DrinkRecipe): void {
    const drink = previewDrink ?? this.controller.getActiveDrink();
    this.showcaseActive = true;
    this.showcaseWasPreview = Boolean(previewDrink);
    this.activeModal = null;
    this.modalBackdrop.classList.add('hidden');
    this.controller.setPaused(true);
    this.hudRoot.classList.add('hud-hidden');
    this.sceneRootEl.classList.add('focus-bokeh');
    this.showcaseOverlay.classList.remove('hidden');
    this.showcaseDrinkTitle.textContent = drink.name;
    this.showcaseDrinkSub.textContent = `${this.save.getCurrentVenue().name} · ${drink.isIced ? 'Crystal Iced' : 'Velvet Microfoam'} · ${drink.garnishLabel}`;
    this.scene.setShowcaseMode(true, previewDrink);
  }

  public exitShowcaseMode(): void {
    if (!this.showcaseActive) return;
    this.showcaseActive = false;
    this.showcaseOrbiting = false;
    this.showcasePhotoClean = false;
    this.showcaseOverlay.classList.remove('photo-clean');
    document.getElementById('btn-showcase-photo')!.textContent = 'Hide UI';
    this.showcaseOverlay.classList.add('hidden');
    this.sceneRootEl.classList.remove('focus-bokeh');
    this.hudRoot.classList.remove('hud-hidden');
    this.scene.setShowcaseMode(false);
    if (this.showcaseWasPreview) {
      this.controller.resyncScene();
    }
    this.showcaseWasPreview = false;
    this.controller.setPaused(false);
  }

  // ---- Gameplay HUD Callbacks ----

  public onQueueChanged(queue: OrderTicketItem[], activeIndex: number, shiftCup: number): void {
    const active = queue[activeIndex] ?? queue[0];
    if (!active) return;
    const drink = active.drink;

    this.orderDrinkIcon.src = drink.iconPath;
    this.orderDrinkName.textContent = drink.name;
    this.orderTagTemp.textContent = drink.isIced ? 'ICED' : 'HOT';
    this.orderTagTemp.className = `order-chip ${drink.isIced ? 'iced' : ''}`;
    this.orderTagRoast.textContent = drink.roast.toUpperCase();

    if (active.customNote) {
      this.orderCustomNote.textContent = `★ ${CUSTOM_NOTE_LABELS[active.customNote].short}`;
      this.orderCustomNote.classList.remove('hidden');
    } else {
      this.orderCustomNote.classList.add('hidden');
    }

    const eventMult = active.isMasterSeal ? 2.25 : active.isVipGold ? 1.75 : 1.0;
    const roastLab = this.save.getRoastLabBonusFor(drink.category, drink.roast);
    const est = this.save.computeCupPayout(
      drink.basePrice,
      drink.roast,
      1.20,
      this.controller.getFlowMultiplier(),
      eventMult * roastLab.profitMult,
      drink.id,
    );
    this.orderPriceEst.textContent = formatNum(est);
    this.orderShiftCount.textContent = `Cup ${shiftCup}/5`;

    this.orderTicket.classList.toggle('vip-gold', active.isVipGold);
    this.orderTicket.classList.toggle('master-seal', active.isMasterSeal);
    this.orderVipRibbon.classList.toggle('hidden', !active.isVipGold && !active.isMasterSeal);
    this.orderVipRibbon.classList.toggle('seal-ribbon', active.isMasterSeal);
    this.orderVipRibbon.textContent = active.isMasterSeal ? 'MASTER SEAL ★★★' : 'VIP GOLD';
    this.orderVipTrack.classList.toggle('hidden', !active.isVipGold);

    this.orderTicket.classList.remove('pop');
    void this.orderTicket.offsetWidth;
    this.orderTicket.classList.add('pop');

    this.queuedTicketsCol.innerHTML = queue
      .map((item, idx) => {
        if (idx === activeIndex) return '';
        const isChain = this.controller.isTicketDialInSynergy(item.drink);
        const tag = item.isMasterSeal
          ? 'SEAL ★'
          : item.isVipGold
            ? 'VIP'
            : isChain
              ? '⚡ CHAIN'
              : item.customNote
                ? '★ NOTE'
                : item.drink.isIced
                  ? 'ICED'
                  : 'NEXT';
        const cls = `${item.isMasterSeal ? 'master-seal' : item.isVipGold ? 'vip-gold' : ''} ${isChain ? 'dial-in' : ''}`;
        return `
          <button type="button" class="mini-ticket-btn ${cls}" data-ticket-idx="${idx}" title="Switch to ${item.drink.name}">
            <img src="${item.drink.iconPath}" alt="${item.drink.name}" />
            <span class="mini-ticket-tag">${tag}</span>
          </button>
        `;
      })
      .join('');

    this.queuedTicketsCol.querySelectorAll<HTMLButtonElement>('[data-ticket-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.ticketIdx);
        this.controller.selectOrderTicket(idx);
      });
    });
  }

  public onStageChanged(
    stage: BaristaStage,
    drink: DrinkRecipe,
    iceDroppedCount: number,
    iceTargetCount: number,
    customNote: CustomOrderNote,
    garnishTaps: number,
  ): void {
    const order: BaristaStage[] = ['grind', 'extract', 'pour', 'garnish'];
    const mapped = stage === 'ice' || stage === 'steam' ? 'pour' : stage === 'sliding' ? 'garnish' : stage;
    const curIdx = order.indexOf(mapped);
    this.stageSteps.querySelectorAll<HTMLElement>('.step-dot').forEach((el, idx) => {
      el.classList.toggle('active', idx === curIdx);
      el.classList.toggle('done', idx < curIdx);
    });

    const showGauge = stage === 'extract' && (drink.category === 'espresso' || drink.category === 'signature');
    const isHotLattePour = stage === 'pour' && !drink.isIced && (drink.category === 'espresso' || drink.category === 'signature');
    this.pressureWrap.classList.toggle('hidden', !showGauge);
    this.steamThermoWrap.classList.toggle('hidden', stage !== 'steam');
    this.stageSweetZone.classList.toggle('hidden', stage !== 'extract' && stage !== 'steam' && stage !== 'pour');
    this.swipeCue.classList.toggle('hidden', stage !== 'garnish');
    this.showcaseFab.classList.toggle('hidden', stage !== 'garnish');
    this.lattePatternPicker.classList.toggle('hidden', !isHotLattePour);
    this.sceneRootEl.classList.toggle('focus-bokeh', stage === 'pour' || stage === 'garnish' || this.showcaseActive);

    this.actionBtn.classList.remove('style-brass', 'style-ceramic', 'style-matcha');
    if (stage === 'grind') {
      this.actionBtn.classList.add('style-ceramic');
      if (drink.category === 'matcha_tea') {
        this.actionTitle.textContent = 'HOLD TO SIFT MATCHA';
        this.actionHint.textContent = 'Sift shade-grown Uji ceremonial matcha into stoneware bowl';
      } else if (drink.category === 'arabic_spiced') {
        this.actionTitle.textContent = 'HOLD TO PREPARE QAHWA';
        this.actionHint.textContent = `Measure aromatic ${drink.roast} cardamom beans for brass dallah`;
      } else if (drink.category === 'cold_brew') {
        this.actionTitle.textContent = 'HOLD TO GRIND COARSE';
        this.actionHint.textContent = `Coarse-grind ${drink.roast} single-origin beans for glass carafe`;
      } else {
        this.actionTitle.textContent = 'HOLD TO GRIND & TAMP';
        this.actionHint.textContent = `Fresh ${drink.roast} roast into brass portafilter`;
      }
    } else if (stage === 'extract') {
      if (drink.category === 'matcha_tea') {
        this.actionBtn.classList.add('style-matcha');
        this.actionTitle.textContent = 'HOLD & SWIPE ←→ TO W-WHISK!';
        this.actionHint.textContent = 'Whip bamboo chasen left-right into emerald jade microfoam';
      } else if (drink.category === 'arabic_spiced' || drink.category === 'cold_brew') {
        this.actionBtn.classList.add('style-brass');
        this.actionTitle.textContent = 'HOLD & SWIRL ○ SPIRAL BLOOM';
        this.actionHint.textContent = 'Trace slow circles & release in golden bloom zone (+12%)';
      } else {
        this.actionBtn.classList.add('style-brass');
        this.actionTitle.textContent = customNote === 'bullseye_9bar' ? '★ TARGET 9.0 BAR BULLSEYE!' : 'HOLD LEVER · RELEASE AT 9 BAR';
        this.actionHint.textContent = '8.8–9.2 bar triggers Bullseye Zoom (avoid >11 bar!)';
      }
    } else if (stage === 'steam') {
      this.actionBtn.classList.add('style-ceramic');
      this.actionTitle.textContent = 'HOLD TO STEAM MILK (60–65°C)';
      this.actionHint.textContent = 'Release in emerald zone (+14% Silk · avoid >74°C scald!)';
    } else if (stage === 'ice') {
      this.actionBtn.classList.add('style-ceramic');
      if (drink.id.toLowerCase().includes('affogato')) {
        this.actionTitle.textContent = 'TAP TO SCOOP HALAL GELATO';
        this.actionHint.textContent = 'Drop velvety artisan gelato scoop into crystal coupe';
      } else {
        const noteTag = customNote === 'light_ice' ? '★ LIGHT ICE' : customNote === 'extra_ice' ? '★ EXTRA ICE' : 'CRYSTAL ICE';
        this.actionTitle.textContent = `TAP TO DROP ${noteTag} (${iceDroppedCount}/${iceTargetCount})`;
        this.actionHint.textContent = `Drop ${iceTargetCount} crystal cube${iceTargetCount > 1 ? 's' : ''} with physical splash`;
      }
    } else if (stage === 'pour') {
      this.actionBtn.classList.add(drink.category === 'matcha_tea' ? 'style-matcha' : drink.category === 'arabic_spiced' ? 'style-brass' : 'style-ceramic');
      if (drink.isIced) {
        this.actionTitle.textContent = 'HOLD TO LAYER OVER ICE';
        this.actionHint.textContent = 'Release inside golden rim zone for crisp borosilicate strata';
      } else if (drink.category === 'arabic_spiced') {
        this.actionTitle.textContent = 'HOLD TO POUR GOLDEN QAHWA';
        this.actionHint.textContent = 'Pour spiced Arabic coffee smoothly from hammered dallah';
      } else if (drink.category === 'cold_brew') {
        this.actionTitle.textContent = 'HOLD TO POUR RESERVE BREW';
        this.actionHint.textContent = 'Release inside golden zone for clean clarity';
      } else if (drink.category === 'matcha_tea') {
        this.actionTitle.textContent = 'HOLD TO LAYER CEREMONIAL MILK';
        this.actionHint.textContent = 'Fold silky microfoam smoothly into whisked jade matcha';
      } else {
        this.actionTitle.textContent = 'HOLD & WIGGLE ←→ FOR LATTE ART';
        this.actionHint.textContent = 'Pick botanical motif above & sway left-right (+12% Craft!)';
      }
    } else if (stage === 'garnish') {
      this.actionBtn.classList.add('style-matcha');
      if (customNote === 'double_garnish' && garnishTaps === 0) {
        this.actionTitle.textContent = '★ TAP FOR 1st SPICE LAYER';
        this.actionHint.textContent = `Pre-dust ${drink.garnishLabel}, then swipe right (+20%!)`;
      } else {
        this.actionTitle.textContent = 'SWIPE TRAY → OR DUST GARNISH';
        this.actionHint.textContent = `${drink.garnishLabel} · Swipe right (+14%) or 📷 360° Showcase`;
      }
    } else {
      this.actionBtn.classList.add('style-brass');
      this.actionTitle.textContent = 'GLIDING ON HINOKI TRAY...';
      this.actionHint.textContent = 'Delivering cleanly down the brass express rail';
    }
  }

  public onProgressTick(
    stage: BaristaStage,
    norm: number,
    pressureBar: number,
    sweetMin: number,
    sweetMax: number,
    steamTempC: number,
  ): void {
    this.stageMeterFill.style.width = `${Math.round(Math.min(1, Math.max(0, norm)) * 100)}%`;
    if (stage === 'extract') {
      this.stageSweetZone.style.left = `${(sweetMin * 100).toFixed(1)}%`;
      this.stageSweetZone.style.width = `${((sweetMax - sweetMin) * 100).toFixed(1)}%`;
      const deg = -135 + (pressureBar / 12) * 270;
      this.pressureNeedle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      this.pressureNum.textContent = pressureBar.toFixed(1);
      const inBullseye = Math.abs(pressureBar - 9.0) <= 0.25;
      const inSweet = pressureBar >= sweetMin * 12 && pressureBar <= sweetMax * 12;
      this.pressureWrap.classList.toggle('in-bullseye', inBullseye);
      this.pressureWrap.classList.toggle('in-sweet', inSweet && !inBullseye);
    } else if (stage === 'steam') {
      this.pressureWrap.classList.remove('in-sweet', 'in-bullseye');
      this.stageSweetZone.style.left = `${(sweetMin * 100).toFixed(1)}%`;
      this.stageSweetZone.style.width = `${((sweetMax - sweetMin) * 100).toFixed(1)}%`;
      this.steamThermoSweet.style.bottom = `${(sweetMin * 100).toFixed(1)}%`;
      this.steamThermoSweet.style.height = `${((sweetMax - sweetMin) * 100).toFixed(1)}%`;
      this.steamThermoFill.style.height = `${Math.round(Math.min(1, Math.max(0, norm)) * 100)}%`;
      this.steamTempNum.textContent = `${Math.round(steamTempC)}`;
    } else if (stage === 'pour') {
      this.pressureWrap.classList.remove('in-sweet', 'in-bullseye');
      this.stageSweetZone.style.left = '74%';
      this.stageSweetZone.style.width = '20%';
    } else {
      this.pressureWrap.classList.remove('in-sweet', 'in-bullseye');
    }
  }

  public showCallout(badge: 'velvet_crema' | 'perfect_pour' | 'golden_flow' | 'vip_rush'): void {
    const img = document.createElement('img');
    img.src = `./assets/gui/badge_${badge}.png`;
    img.className = 'callout-banner-img';
    img.alt = badge.replace('_', ' ');
    this.calloutStage.innerHTML = '';
    this.calloutStage.appendChild(img);
    window.setTimeout(() => img.remove(), 1400);
  }

  public onComboChanged(streak: number, mult: number, surgeSec: number): void {
    this.flowMultVal.textContent = `${mult}x`;
    this.flowBadge.classList.toggle('golden', mult >= 2 && surgeSec <= 0);
    this.flowBadge.classList.toggle('surge', surgeSec > 0);
    this.flowLabel.textContent = surgeSec > 0 ? `SURGE ${surgeSec}s` : 'FLOW';
    const dots = this.flowDots.querySelectorAll('span');
    dots.forEach((d, idx) => d.classList.toggle('lit', idx < Math.min(4, streak)));
  }

  public onCupServed(ev: CupServedEvent): void {
    const tag = document.createElement('div');
    tag.className = 'float-coin-tag';
    const starStr = '★'.repeat(ev.stars) + '☆'.repeat(3 - ev.stars);
    const pills: string[] = [];
    if (ev.masterSealWon) pills.push('MASTER SEAL ★★★');
    else if (ev.morningRushBonusCoins > 0) pills.push('RUSH CHAMPION!');
    else if (ev.wasVipGold) pills.push('VIP');
    if (ev.bullseyeHit) pills.push('9.0 BAR ✓');
    if (ev.dialInChain) pills.push('CHAIN +15%');
    if (ev.noteFulfilled) pills.push('NOTE ✓');
    if (ev.artisanRosetta) pills.push('ART ✓');
    if (ev.spiralBloomBonus) pills.push('SPIRAL ✓');
    if (ev.silkySteam) pills.push('SILK ✓');
    if (ev.silkyGlide) pills.push('GLIDE ✓');
    const subLine = pills.slice(0, 3).join(' · ') || (ev.stars === 3 ? 'MASTER CRAFT' : 'FRESH BREW');
    tag.innerHTML = `
      <div class="float-coin-stars">${starStr}</div>
      <div class="float-coin-main"><img src="./assets/icons/gear_12.png" alt="" /><span>+${formatNum(ev.coinsEarned)}</span></div>
      <div class="float-coin-sub">${subLine}</div>
    `;
    this.floatNumbers.appendChild(tag);
    window.setTimeout(() => tag.remove(), 1800);

    if (ev.masterSealWon) {
      this.toast(`Master Taster Seal Earned! (${this.save.data.masterSealsEarned} Total · 2x Recipe Mastery)`);
    } else if (ev.masteryPromoted) {
      this.toast(`${ev.drink.name} reached ${ev.masteryPromoted} Mastery!`);
    } else if (ev.completedContract) {
      this.toast(`Daily Contract Complete: ${ev.completedContract.title}! Claim in Rewards.`);
    } else if (ev.leveledUp) {
      this.toast(`Barista Level ${this.save.data.baristaLevel}! New specialty recipes unlocked!`);
    } else if (ev.noteFulfilled) {
      this.toast('Custom Barista Order Note fulfilled! +20% Tip & +1 Flow Streak');
    }

    const claimables = this.save.getClaimableAchievements();
    if (claimables.length > 0 && !ev.completedContract) {
      this.toast(`Achievement ready: ${claimables[0].title}! Open Rewards to claim.`);
    }

    if (ev.shiftCompleted) {
      window.setTimeout(() => {
        if (!this.activeModal && !this.showcaseActive) this.openShiftCompleteModal(ev.shiftSummary);
      }, 950);
    }
  }

  private tickTimers(): void {
    this.refreshVipButton();
    this.refreshRoastLabPill();
    const rush = this.controller.getMorningRushState();
    this.morningRushBanner.classList.toggle('hidden', !rush.active);
    if (rush.active) {
      this.morningRushText.textContent = `☀ MORNING RUSH · +35% TIPS · ${rush.cups}/${rush.goal} CUPS · ${rush.remainSec}s`;
    }
    const surgeSec = this.controller.getAromaSurgeRemainSec();
    const mult = this.controller.getFlowMultiplier();
    this.flowBadge.classList.toggle('surge', surgeSec > 0);
    this.flowBadge.classList.toggle('golden', mult >= 2 && surgeSec <= 0);
    this.flowLabel.textContent = surgeSec > 0 ? `SURGE ${surgeSec}s` : 'FLOW';

    const active = this.controller.getActiveOrder();
    if (active?.isVipGold && active.expiresAt > 0) {
      const pct = Math.max(0, Math.min(100, ((active.expiresAt - Date.now()) / active.totalDurationMs) * 100));
      this.orderVipFill.style.width = `${pct.toFixed(1)}%`;
    }
  }

  public refreshHud(): void {
    const d = this.save.data;
    const venue = this.save.getCurrentVenue();
    const shortVenueNames = ['Corner Kiosk', 'Hinoki Tea House', 'Glasshouse Bar', 'Coastal Terrace', 'Grand Flagship'];
    this.coinsVal.textContent = formatNum(d.coins);
    this.passiveRate.textContent = `+${formatNum(this.save.getPassiveCoinsPerMinute())}/m passive`;
    this.venueIcon.src = venue.iconPath;
    this.venueName.textContent = shortVenueNames[venue.index] ?? venue.name;
    this.levelBadge.textContent = `Lv.${d.baristaLevel}`;
    const xpPct = Math.min(100, Math.round((d.aromaXp / Math.max(1, this.save.getXpForNextLevel())) * 100));
    this.xpFill.style.width = `${xpPct}%`;

    this.adBannerSlot.classList.toggle('removed', d.adsRemoved);
    this.scene.syncEquipmentVisuals(d.equipmentLevels);

    const canAffordUpgrade = EQUIPMENT_CATALOG.some((eq) => {
      const lv = d.equipmentLevels[eq.id] ?? 0;
      return lv < eq.maxLevel && d.coins >= getEquipmentCost(eq, lv);
    });
    document.getElementById('badge-upgrades')!.classList.toggle('hidden', !canAffordUpgrade);

    const nextVenue = VENUES_CATALOG[d.unlockedVenueIndex + 1];
    const canUnlockVenue = Boolean(nextVenue && d.coins >= nextVenue.unlockCoins);
    document.getElementById('badge-venues')!.classList.toggle('hidden', !canUnlockVenue);

    const hasRewards =
      this.save.canClaimDailyReward() ||
      this.save.getClaimableContracts().length > 0 ||
      this.save.getClaimableAchievements().length > 0;
    document.getElementById('badge-rewards')!.classList.toggle('hidden', !hasRewards);

    this.refreshVipButton();
    this.refreshRoastLabPill();
  }

  private refreshVipButton(): void {
    const remainMs = this.save.data.vipRushEndsAt - Date.now();
    if (remainMs > 0) {
      const sec = Math.ceil(remainMs / 1000);
      this.vipBtn.classList.add('active');
      this.vipLabel.textContent = `VIP 2x · ${formatMMSS(sec)}`;
    } else {
      this.vipBtn.classList.remove('active');
      this.vipLabel.textContent = 'VIP 2x Rush';
    }
  }

  private refreshRoastLabPill(): void {
    const activeLot = this.save.getActiveRoastLabBean();
    if (activeLot) {
      const sec = this.save.getRoastLabRemainSec();
      const shortName = activeLot.name.split(' ')[0];
      this.roastLabPill.classList.remove('hidden');
      this.roastLabPillLabel.textContent = `☕ ${shortName} ${formatMMSS(sec)}`;
    } else {
      this.roastLabPill.classList.add('hidden');
    }
  }

  public toast(message: string): void {
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = message;
    this.toastStack.appendChild(el);
    window.setTimeout(() => el.remove(), 2900);
  }

  // ==========================================================================
  // MODAL RENDERERS (100% NANO BANANA CERAMIC & KRAFT PLAQUES)
  // ==========================================================================
  public openModal(id: ModalId): void {
    this.activeModal = id;
    this.toastStack.innerHTML = '';
    this.toastStack.classList.add('in-modal');
    this.controller.setPaused(true);
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('btn-close-modal')!.classList.toggle('hidden', id === 'onboarding');

    switch (id) {
      case 'upgrades': this.renderUpgradesModal(); break;
      case 'menu': this.renderMenu52Modal(); break;
      case 'venues': this.renderVenuesModal(); break;
      case 'rewards': this.renderRewardsModal(); break;
      case 'settings': this.renderSettingsModal(); break;
      case 'about': this.renderAboutModal(); break;
      case 'privacy': this.renderPrivacyModal(); break;
      case 'onboarding': this.renderOnboardingModal(); break;
      default: break;
    }
  }

  public closeModal(): void {
    this.activeModal = null;
    this.toastStack.classList.remove('in-modal');
    this.modalBackdrop.classList.add('hidden');
    this.controller.setPaused(false);
    this.refreshHud();
  }

  private renderUpgradesModal(): void {
    this.modalTitle.textContent =
      this.upgradesTab === 'gear'
        ? 'Barista Gear & Upgrades'
        : this.upgradesTab === 'roast_lab'
          ? 'Single-Origin Roast Lab'
          : 'Bar Architecture & Decor';
    const d = this.save.data;

    const tabBar = `
      <div class="modal-seg-tabs cols-3">
        <button type="button" class="modal-seg-btn ${this.upgradesTab === 'gear' ? 'active' : ''}" data-utab="gear">Gear</button>
        <button type="button" class="modal-seg-btn ${this.upgradesTab === 'roast_lab' ? 'active' : ''}" data-utab="roast_lab">Roast Lab</button>
        <button type="button" class="modal-seg-btn ${this.upgradesTab === 'decor' ? 'active' : ''}" data-utab="decor">Bar Decor</button>
      </div>
    `;

    if (this.upgradesTab === 'gear') {
      const rows = EQUIPMENT_CATALOG.map((eq) => {
        const lv = d.equipmentLevels[eq.id] ?? 0;
        const isMax = lv >= eq.maxLevel;
        const cost = getEquipmentCost(eq, lv);
        const affordable = !isMax && d.coins >= cost;
        return `
          <div class="kraft-card">
            <img class="kraft-card-icon" src="${eq.iconPath}" alt="${eq.name}" />
            <div class="kraft-card-info">
              <div class="kraft-card-title">${eq.name} · Lv.${lv}</div>
              <div class="kraft-card-desc">${eq.summary}</div>
              <div class="kraft-card-stat">${eq.effectLabel(lv + (isMax ? 0 : 1))}</div>
            </div>
            <button class="pill-btn ${affordable ? 'brass' : 'ceramic'}" data-upgrade-id="${eq.id}" ${!affordable ? 'disabled' : ''}>
              ${isMax ? 'MAX' : `${formatNum(cost)}`}
            </button>
          </div>
        `;
      }).join('');

      this.modalBody.innerHTML = `
        ${tabBar}
        <div class="kraft-card">
          <img class="kraft-card-icon" src="./assets/icons/gear_02.png" alt="Instant Boost" />
          <div class="kraft-card-info">
            <div class="kraft-card-title">Instant Roaster Upgrade</div>
            <div class="kraft-card-desc">Watch a short opt-in video for 1 free upgrade level on your 3D bar equipment.</div>
          </div>
          <button class="pill-btn matcha" id="btn-free-upgrade">FREE +1</button>
        </div>
        ${rows}
      `;

      this.modalBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.upgradeId!;
          if (this.save.upgradeEquipment(id)) {
            this.scene.syncEquipmentVisuals(this.save.data.equipmentLevels);
            this.audio.playCoinTap(3);
            HapticsService.success();
            this.renderUpgradesModal();
          }
        });
      });

      document.getElementById('btn-free-upgrade')?.addEventListener('click', async () => {
        const ok = await AdMobService.showRewardedAd('Instant Equipment Upgrade (+1 Level)');
        if (ok) {
          const upgraded = this.save.freeInstantEquipmentUpgrade();
          if (upgraded) {
            this.scene.syncEquipmentVisuals(this.save.data.equipmentLevels);
            this.audio.playCoinTap(4);
            this.toast(`Upgraded ${upgraded} +1 Level!`);
            this.renderUpgradesModal();
          } else {
            this.toast('All barista equipment is already at MAX level!');
          }
        }
      });
    } else if (this.upgradesTab === 'roast_lab') {
      // Single-Origin Halal Roast Lab Tab
      const activeLot = this.save.getActiveRoastLabBean();
      const remainSec = this.save.getRoastLabRemainSec();
      const activeBanner = activeLot
        ? `<div class="roast-lab-banner">
            <span>Active House Special: ${activeLot.name}</span>
            <strong>${formatMMSS(remainSec)}</strong>
          </div>`
        : '';

      const lotCards = ROAST_LAB_CATALOG.map((lot) => {
        const isCurrent = activeLot?.id === lot.id;
        const canBuy = d.coins >= lot.costCoins;
        const pctProfit = Math.round((lot.profitMult - 1) * 100);
        const pctXp = Math.round((lot.xpMult - 1) * 100);
        return `
          <div class="kraft-card" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div style="display:flex;align-items:center;gap:10px;padding-right:44px;">
              <img class="kraft-card-icon" src="${lot.iconPath}" alt="${lot.name}" />
              <div class="kraft-card-info">
                <div class="kraft-card-title">${lot.name}</div>
                <div class="kraft-card-desc">${lot.origin}</div>
                <div class="kraft-card-stat">+${pctProfit}% Profit · +${pctXp}% Aroma XP · ${lot.durationMins} min</div>
              </div>
            </div>
            <p class="justified-text" style="font-size:11.5px;opacity:0.88;">${lot.tastingProfile}</p>
            <div style="display:flex;gap:8px;">
              <button class="pill-btn ${isCurrent ? 'matcha' : canBuy ? 'brass' : 'ceramic'}" style="flex:1;" data-roast-coin="${lot.id}" ${!canBuy && !isCurrent ? 'disabled' : ''}>
                ${isCurrent ? 'ACTIVE LOT' : `Roast · ${formatNum(lot.costCoins)}`}
              </button>
              <button class="pill-btn matcha" style="flex:1;" data-roast-ad="${lot.id}">Free Roast (Ad)</button>
            </div>
          </div>
        `;
      }).join('');

      this.modalBody.innerHTML = `
        ${tabBar}
        <p class="justified-text" style="font-size:12.5px;">
          Select a single-origin 100% halal coffee or ceremonial tea micro-lot to feature as your House Bean Special for ten minutes, elevating cup profit and Aroma XP on matching specialty recipes.
        </p>
        ${activeBanner}
        ${lotCards}
      `;

      this.modalBody.querySelectorAll<HTMLButtonElement>('[data-roast-coin]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.roastCoin!;
          if (this.save.startRoastLabBatch(id, false)) {
            this.audio.playCoinTap(4);
            HapticsService.success();
            this.toast('Single-Origin House Bean Special now roasting on bar!');
            this.renderUpgradesModal();
          }
        });
      });

      this.modalBody.querySelectorAll<HTMLButtonElement>('[data-roast-ad]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.roastAd!;
          const lot = ROAST_LAB_CATALOG.find((x) => x.id === id);
          const ok = await AdMobService.showRewardedAd(`Free 10-min Roast: ${lot?.name ?? 'Single-Origin'}`);
          if (ok && this.save.startRoastLabBatch(id, true)) {
            this.audio.playCoinTap(4);
            HapticsService.success();
            this.toast(`${lot?.name ?? 'House Special'} activated for 10 minutes!`);
            this.renderUpgradesModal();
          }
        });
      });
    } else {
      // AAA v2.0.0 Bar Decor Customization Shop (Real-time 3D Countertop & Ceramic Glaze!)
      const renderDecorSection = (slot: 'counter' | 'ceramic', heading: string) => {
        const items = BAR_DECOR_CATALOG.filter((x) => x.slot === slot);
        const equippedId = slot === 'counter' ? d.equippedCounterDecor : d.equippedCeramicDecor;
        return `
          <h3 style="font-family:Georgia,serif;font-size:14px;margin-top:2px;">${heading}</h3>
          ${items.map((item) => {
            const owned = d.ownedDecorIds.includes(item.id);
            const active = equippedId === item.id;
            const canBuy = !owned && d.coins >= item.costCoins;
            const btnLabel = active ? 'ACTIVE' : owned ? 'EQUIP' : formatNum(item.costCoins);
            const btnCls = active ? 'matcha' : owned ? 'ceramic' : canBuy ? 'brass' : 'ceramic';
            return `
              <div class="kraft-card">
                <img class="kraft-card-icon" src="${item.iconPath}" alt="${item.name}" />
                <div class="kraft-card-info">
                  <div class="kraft-card-title"><span class="decor-swatch" style="background:${item.hexColor};"></span>${item.name}</div>
                  <div class="kraft-card-desc">${item.subtitle}</div>
                </div>
                <button class="pill-btn ${btnCls}" data-decor-id="${item.id}" ${active || (!owned && !canBuy) ? 'disabled' : ''}>${btnLabel}</button>
              </div>
            `;
          }).join('')}
        `;
      };

      this.modalBody.innerHTML = `
        ${tabBar}
        <p class="justified-text" style="font-size:12.5px;">
          Personalize your 3D specialty coffee bar with architectural timber or stone counters and handmade Japanese kiln glazes. Changes apply live to your counter and shelf vessels immediately.
        </p>
        ${renderDecorSection('counter', 'Countertop Finishes')}
        ${renderDecorSection('ceramic', 'Ceramic Kiln Glazes')}
      `;

      this.modalBody.querySelectorAll<HTMLButtonElement>('[data-decor-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = this.save.buyOrEquipDecor(btn.dataset.decorId!);
          if (res.ok) {
            const dec = this.save.getEquippedDecorHexes();
            this.scene.applyBarDecor(dec.counterHex, dec.ceramicHex);
            this.scene.applyVenueStyle(this.save.getCurrentVenue());
            this.audio.playCoinTap(res.bought ? 4 : 1);
            HapticsService.success();
            this.toast(res.bought ? `Unlocked & applied ${res.name}!` : `Applied ${res.name} to bar!`);
            this.renderUpgradesModal();
          }
        });
      });
    }

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-utab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playCeramicClink(0.65);
        this.upgradesTab = btn.dataset.utab as 'gear' | 'roast_lab' | 'decor';
        this.renderUpgradesModal();
      });
    });
  }

  private renderMenu52Modal(): void {
    const unlockedSet = new Set(this.save.getUnlockedDrinks().map((x) => x.id));
    this.modalTitle.textContent = `Specialty Menu (${unlockedSet.size}/${DRINKS_CATALOG.length})`;

    const filters: Array<[DrinkCategory | 'all', string]> = [
      ['all', 'All 52'],
      ['espresso', 'Espresso'],
      ['matcha_tea', 'Matcha & Tea'],
      ['arabic_spiced', 'Arabic & Spiced'],
      ['cold_brew', 'Cold Brew'],
      ['signature', 'Signature'],
    ];

    const list = this.menuCategoryFilter === 'all'
      ? DRINKS_CATALOG
      : DRINKS_CATALOG.filter((dr) => dr.category === this.menuCategoryFilter);

    this.modalBody.innerHTML = `
      <p class="justified-text">
        Every recipe in Velvet Coffee House is 100% halal specialty coffee, ceremonial matcha, single-origin pour-over, or botanical milk tea served in its own sculpted ceramic or borosilicate glass vessel with tailored brewing craft. Tap any unlocked drink to brew or inspect it in 360° Showcase.
      </p>
      <div class="tab-strip">
        ${filters.map(([k, label]) => `<button class="tab-chip ${this.menuCategoryFilter === k ? 'active' : ''}" data-cat="${k}">${label}</button>`).join('')}
      </div>
      <div class="drinks-grid">
        ${list.map((dr) => {
          const isUnlocked = unlockedSet.has(dr.id);
          const m = this.save.getRecipeMastery(dr.id);
          const mCls = m.rank === 'Velvet Master' ? 'velvet' : m.rank.toLowerCase();
          const masteryBadge = isUnlocked && m.rank !== 'None'
            ? `<div class="mastery-pill ${mCls}">${m.rank} · ${m.count}</div>`
            : '';
          return `
            <div class="drink-tile ${isUnlocked ? '' : 'locked'}" data-drink-id="${dr.id}">
              <img src="${dr.iconPath}" alt="${dr.name}" loading="lazy" />
              <div class="drink-tile-name">${dr.name}</div>
              <div class="drink-tile-meta">
                ${isUnlocked ? `${dr.isIced ? 'Iced' : 'Hot'} · Base ${dr.basePrice}` : `Lv.${dr.unlockLevel} · Venue ${dr.unlockVenue + 1}`}
              </div>
              ${masteryBadge}
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.menuCategoryFilter = btn.dataset.cat as DrinkCategory | 'all';
        this.renderMenu52Modal();
      });
    });

    this.modalBody.querySelectorAll<HTMLElement>('[data-drink-id]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const dr = DRINKS_CATALOG.find((x) => x.id === tile.dataset.drinkId);
        if (!dr) return;
        if (!unlockedSet.has(dr.id)) {
          this.toast(`Unlocks at Barista Lv.${dr.unlockLevel} & ${VENUES_CATALOG[dr.unlockVenue].name}`);
          return;
        }
        this.renderDrinkDetailCard(dr);
      });
    });
  }

  private renderDrinkDetailCard(dr: DrinkRecipe): void {
    this.modalTitle.textContent = dr.name;
    const craftMethod =
      dr.category === 'matcha_tea'
        ? 'Bamboo Chasen Whisk'
        : dr.category === 'arabic_spiced'
          ? 'Brass Dallah Pour'
          : dr.category === 'cold_brew'
            ? 'Gooseneck Spiral Bloom'
            : this.controller.requiresMilkSteaming(dr)
              ? '9-Bar Espresso + 62°C Steam'
              : '9-Bar Brass Espresso';
    this.modalBody.innerHTML = `
      <div style="text-align:center;">
        <img src="${dr.iconPath}" alt="${dr.name}" style="width:116px;height:116px;object-fit:contain;" />
        <div style="font-size:11.5px;font-weight:700;opacity:0.78;margin-top:4px;">
          ${craftMethod} · ${dr.isIced ? 'Crystal Ice' : 'Steaming Hot'} · ${dr.garnishLabel}
        </div>
      </div>
      <p class="justified-text">${dr.tastingNote}</p>
      <div style="display:flex;gap:8px;margin-top:4px;">
        <button class="pill-btn ceramic" id="btn-back-menu" style="flex:0.8;">Back</button>
        <button class="pill-btn matcha" id="btn-showcase-selected" style="flex:1.1;">📷 360°</button>
        <button class="pill-btn brass" id="btn-brew-selected" style="flex:1.4;">Brew Order</button>
      </div>
    `;
    document.getElementById('btn-back-menu')!.addEventListener('click', () => this.renderMenu52Modal());
    document.getElementById('btn-showcase-selected')!.addEventListener('click', () => {
      this.audio.playCeramicClink(0.8);
      this.enterShowcaseMode(dr);
    });
    document.getElementById('btn-brew-selected')!.addEventListener('click', () => {
      this.closeModal();
      this.controller.pickNextOrder(dr);
      this.toast(`Preparing ${dr.name}!`);
    });
  }

  private renderVenuesModal(): void {
    this.modalTitle.textContent = '5 Iconic Cafe Venues';
    const d = this.save.data;
    this.modalBody.innerHTML = `
      <p class="justified-text">
        Expand your specialty craft across five distinct 3D architectural spaces — from bamboo shoji screens and botanical glasshouse arches to travertine coastal pergolas and a monumental brushed-brass flagship chandelier.
      </p>
      ${VENUES_CATALOG.map((v) => {
        const isCurrent = d.currentVenueIndex === v.index;
        const isUnlocked = v.index <= d.unlockedVenueIndex;
        const isNext = v.index === d.unlockedVenueIndex + 1;
        const canBuy = isNext && d.coins >= v.unlockCoins;
        let btnText = 'Locked';
        let btnClass = 'ceramic';
        let disabled = true;
        if (isCurrent) {
          btnText = 'ACTIVE';
          btnClass = 'matcha';
        } else if (isUnlocked) {
          btnText = 'VISIT';
          btnClass = 'ceramic';
          disabled = false;
        } else if (isNext) {
          btnText = `${formatNum(v.unlockCoins)}`;
          btnClass = canBuy ? 'brass' : 'ceramic';
          disabled = !canBuy;
        }
        return `
          <div class="kraft-card">
            <img class="kraft-card-icon" src="${v.iconPath}" alt="${v.name}" />
            <div class="kraft-card-info">
              <div class="kraft-card-title">${v.name}</div>
              <div class="kraft-card-desc">${v.description}</div>
              <div class="kraft-card-stat">${v.incomeMultiplier}x Cup Income · ${v.passiveBonus}x Offline Rate</div>
            </div>
            <button class="pill-btn ${btnClass}" data-venue-idx="${v.index}" ${disabled ? 'disabled' : ''}>${btnText}</button>
          </div>
        `;
      }).join('')}
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-venue-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.venueIdx);
        const res = this.save.unlockOrSelectVenue(idx);
        if (res.changed) {
          const venue = VENUES_CATALOG[idx];
          this.scene.applyVenueStyle(venue);
          this.audio.setVenueAmbience(idx);
          this.audio.playCoinTap(4);
          HapticsService.success();
          this.closeModal();
          this.scene.triggerVenueTour();
          this.toast(res.newlyUnlocked ? `Expanded to ${venue.name} (${venue.incomeMultiplier}x)!` : `Switched bar to ${venue.name}`);
          if (res.newlyUnlocked) {
            window.setTimeout(() => void AdMobService.tryShowInterstitial(false), 2100);
          }
        }
      });
    });
  }

  private renderRewardsModal(): void {
    this.modalTitle.textContent = 'Rewards & Daily Contracts';
    const canClaim = this.save.canClaimDailyReward();
    const todayIdx = this.save.data.dailyStreakDay % 7;

    const contractsHtml = this.save.data.dailyContracts
      .map((c) => {
        const ready = !c.claimed && c.progress >= c.target;
        return `
          <div class="kraft-card">
            <img class="kraft-card-icon" src="${c.iconPath}" alt="${c.title}" />
            <div class="kraft-card-info">
              <div class="kraft-card-title">${c.title}</div>
              <div class="kraft-card-desc">${c.description}</div>
              <div class="kraft-card-stat">${c.progress}/${c.target} · +${formatNum(c.rewardCoins)} Coins · +${c.rewardXp} XP</div>
            </div>
            <button class="pill-btn ${ready ? 'matcha' : 'ceramic'}" data-contract-id="${c.id}" ${!ready ? 'disabled' : ''}>
              ${c.claimed ? 'DONE' : ready ? 'CLAIM' : `${Math.round((c.progress / c.target) * 100)}%`}
            </button>
          </div>
        `;
      })
      .join('');

    const dailyHtml = DAILY_REWARDS_CATALOG.map((item, idx) => {
      const isToday = idx === todayIdx && canClaim;
      const isPast = idx < todayIdx;
      return `
        <div class="daily-cell ${item.day === 7 ? 'day7' : ''} ${isToday ? 'today' : ''} ${isPast ? 'claimed' : ''}">
          <strong>Day ${item.day}</strong>
          <img src="${item.iconPath}" alt="${item.title}" />
          <span>+${formatNum(item.coins)}</span>
        </div>
      `;
    }).join('');

    const achHtml = ACHIEVEMENTS_CATALOG.map((a) => {
      const prog = Math.min(a.target, this.save.getAchievementProgress(a.metric));
      const claimed = this.save.data.claimedAchievements.includes(a.id);
      const ready = !claimed && prog >= a.target;
      return `
        <div class="kraft-card">
          <img class="kraft-card-icon" src="${a.iconPath}" alt="${a.title}" />
          <div class="kraft-card-info">
            <div class="kraft-card-title">${a.title}</div>
            <div class="kraft-card-desc">${a.description}</div>
            <div class="kraft-card-stat">${prog}/${a.target} · Reward +${formatNum(a.rewardCoins)}</div>
          </div>
          <button class="pill-btn ${ready ? 'brass' : 'ceramic'}" data-ach-id="${a.id}" ${!ready ? 'disabled' : ''}>
            ${claimed ? 'DONE' : ready ? 'CLAIM' : `${Math.round((prog / a.target) * 100)}%`}
          </button>
        </div>
      `;
    }).join('');

    this.modalBody.innerHTML = `
      <h3 style="font-family:Georgia,serif;font-size:15px;">Daily Barista Contracts</h3>
      ${contractsHtml}
      <h3 style="font-family:Georgia,serif;font-size:15px;margin-top:4px;">7-Day Daily Rewards</h3>
      <div class="daily-grid">${dailyHtml}</div>
      ${
        canClaim
          ? `<div style="display:flex;gap:8px;">
              <button class="pill-btn ceramic" id="btn-claim-daily-1x" style="flex:1;">Claim 1x</button>
              <button class="pill-btn brass" id="btn-claim-daily-2x" style="flex:1.4;">Claim 2x (Ad)</button>
            </div>`
          : `<div style="text-align:center;font-size:12px;opacity:0.78;padding:4px 0;">Today's Daily Reward claimed! Return tomorrow to advance your streak.</div>`
      }
      <h3 style="font-family:Georgia,serif;font-size:15px;margin-top:4px;">Barista Achievements</h3>
      ${achHtml}
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-contract-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.save.claimContract(btn.dataset.contractId!);
        if (res) {
          this.audio.playCoinTap(4);
          HapticsService.success();
          this.toast(`Contract claimed: +${formatNum(res.coins)} coins & +${res.xp} XP!`);
          this.renderRewardsModal();
        }
      });
    });

    document.getElementById('btn-claim-daily-1x')?.addEventListener('click', () => {
      const r = this.save.claimDailyReward(1);
      this.audio.playCoinTap(4);
      HapticsService.success();
      this.toast(`Claimed +${formatNum(r.coins)} coins!`);
      this.renderRewardsModal();
    });

    document.getElementById('btn-claim-daily-2x')?.addEventListener('click', async () => {
      const ok = await AdMobService.showRewardedAd('Double Daily Reward (2x Coins)');
      if (ok) {
        const r = this.save.claimDailyReward(2);
        this.audio.playCoinTap(5);
        HapticsService.success();
        this.toast(`Doubled Daily Reward: +${formatNum(r.coins)} coins!`);
        this.renderRewardsModal();
      }
    });

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-ach-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const reward = this.save.claimAchievement(btn.dataset.achId!);
        if (reward > 0) {
          this.audio.playCoinTap(4);
          HapticsService.success();
          this.toast(`Achievement claimed: +${formatNum(reward)} coins!`);
          this.renderRewardsModal();
        }
      });
    });
  }

  private renderSettingsModal(): void {
    this.modalTitle.textContent = 'Velvet Studio & Settings';
    const s = this.save.data.settings;
    const adsRemoved = this.save.data.adsRemoved;

    this.modalBody.innerHTML = `
      <div class="setting-row">
        <div class="setting-row-label">
          <strong>Theme Appearance</strong>
          <span>${s.theme === 'light' ? 'Light Mode · Sunlit Hinoki Morning' : 'Dark Mode · Rainy Evening Pendant Bar'}</span>
        </div>
        <button class="pill-btn ceramic" id="btn-setting-theme">${s.theme === 'light' ? 'Switch Dark' : 'Switch Light'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-row-label">
          <strong>Barista ASMR Foley SFX</strong>
          <span>Burr grinder, tamper, bayonet lock, 9-bar steam wand, bamboo whisk &amp; porcelain/glass clinks (Zero Music)</span>
        </div>
        <button class="toggle-switch ${s.sfxEnabled ? 'on' : ''}" id="tgl-sfx" aria-label="Toggle Foley SFX"></button>
      </div>

      <div class="setting-row">
        <div class="setting-row-label">
          <strong>Cafe Nature Ambient</strong>
          <span>Morning breeze &amp; slow cold-brew drip (Light) or gentle rain (Dark)</span>
        </div>
        <button class="toggle-switch ${s.ambientEnabled ? 'on' : ''}" id="tgl-ambient" aria-label="Toggle Ambient"></button>
      </div>

      <div class="setting-row">
        <div class="setting-row-label">
          <strong>Tactile Haptics</strong>
          <span>Subtle pulse feedback on tamp, 9.0 Bar Bullseye, microfoam &amp; tray glide</span>
        </div>
        <button class="toggle-switch ${s.hapticsEnabled ? 'on' : ''}" id="tgl-haptics" aria-label="Toggle Haptics"></button>
      </div>

      <div class="kraft-card">
        <span class="kraft-seal-tag">${adsRemoved ? 'PRO ✓' : 'NO ADS'}</span>
        <img class="kraft-card-icon" src="./assets/icons/gear_12.png" alt="Remove Ads" />
        <div class="kraft-card-info">
          <div class="kraft-card-title">${REMOVE_ADS_PRODUCT.title} · ${REMOVE_ADS_PRODUCT.priceLabel}</div>
          <div class="kraft-card-desc">${REMOVE_ADS_PRODUCT.description}</div>
        </div>
        <button class="pill-btn ${adsRemoved ? 'matcha' : 'brass'}" id="btn-buy-remove-ads" ${adsRemoved ? 'disabled' : ''}>
          ${adsRemoved ? 'OWNED' : REMOVE_ADS_PRODUCT.priceLabel}
        </button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button class="pill-btn ceramic" id="btn-restore-iap">Restore Purchases</button>
        <button class="pill-btn ceramic" id="btn-rate-app">Rate on Play</button>
        <button class="pill-btn ceramic" id="btn-share-app">Share Cafe</button>
        <button class="pill-btn ceramic" id="btn-replay-onboard">How to Brew</button>
        <button class="pill-btn ceramic" id="btn-open-about">About F7</button>
        <button class="pill-btn ceramic" id="btn-open-privacy">Privacy Policy</button>
      </div>
    `;

    document.getElementById('btn-setting-theme')!.addEventListener('click', () => {
      const next: ThemeMode = this.save.data.settings.theme === 'light' ? 'dark' : 'light';
      this.save.data.settings.theme = next;
      this.save.scheduleSave();
      this.applyTheme(next);
      this.renderSettingsModal();
    });

    document.getElementById('tgl-sfx')!.addEventListener('click', () => {
      this.save.data.settings.sfxEnabled = !this.save.data.settings.sfxEnabled;
      this.save.scheduleSave();
      this.applyTheme(this.save.data.settings.theme);
      this.renderSettingsModal();
    });

    document.getElementById('tgl-ambient')!.addEventListener('click', () => {
      this.save.data.settings.ambientEnabled = !this.save.data.settings.ambientEnabled;
      this.save.scheduleSave();
      this.applyTheme(this.save.data.settings.theme);
      this.renderSettingsModal();
    });

    document.getElementById('tgl-haptics')!.addEventListener('click', () => {
      this.save.data.settings.hapticsEnabled = !this.save.data.settings.hapticsEnabled;
      HapticsService.setEnabled(this.save.data.settings.hapticsEnabled);
      this.save.scheduleSave();
      this.renderSettingsModal();
    });

    document.getElementById('btn-buy-remove-ads')!.addEventListener('click', async () => {
      const res = await BillingService.purchaseRemoveAds();
      if (res.success) {
        this.save.data.adsRemoved = true;
        await this.save.saveNow();
        await AdMobService.setAdsRemoved(true);
        HapticsService.success();
      }
      this.toast(res.message);
      this.renderSettingsModal();
    });

    document.getElementById('btn-restore-iap')!.addEventListener('click', async () => {
      const res = await BillingService.restorePurchases();
      if (res.owned) {
        this.save.data.adsRemoved = true;
        await this.save.saveNow();
        await AdMobService.setAdsRemoved(true);
      }
      this.toast(res.message);
      this.renderSettingsModal();
    });

    document.getElementById('btn-rate-app')!.addEventListener('click', async () => {
      const msg = await triggerInAppReview();
      this.save.data.hasRatedApp = true;
      this.save.scheduleSave();
      this.toast(msg);
    });

    document.getElementById('btn-share-app')!.addEventListener('click', async () => {
      const msg = await shareCafeProgress(
        this.save.data.stats.cupsServed,
        this.save.getCurrentVenue().name,
        Math.max(1, this.save.data.stats.maxCombo),
      );
      this.toast(msg);
    });

    document.getElementById('btn-replay-onboard')!.addEventListener('click', () => {
      this.onboardingStep = 0;
      this.openModal('onboarding');
    });

    document.getElementById('btn-open-about')!.addEventListener('click', () => this.openModal('about'));
    document.getElementById('btn-open-privacy')!.addEventListener('click', () => this.openModal('privacy'));
  }

  private renderAboutModal(): void {
    this.modalTitle.textContent = 'About F7 Developer';
    this.modalBody.innerHTML = `
      <img src="./assets/brand/f7_mark.svg" alt="F7 Developer Mark" class="f7-about-mark" />
      <div style="text-align:center;font-family:Georgia,serif;font-weight:700;font-size:15px;">
        ${APP_META.appName}
      </div>
      <div style="text-align:center;font-size:11.5px;opacity:0.75;margin-bottom:4px;">
        Version ${APP_META.version} · Engineered by ${APP_META.developer}
      </div>
      <p class="justified-text">
        Roast &amp; Pour: Velvet Coffee House 3D is crafted by F7 Developer as a serene, tactile specialty coffee, Arabic qahwa, and ceremonial matcha simulation. Every espresso machine, sculpted barista tool, borosilicate carafe, pale hinoki wood counter, and collection of fifty-two ceramic and glass vessels is modeled and lightmap-baked in Blender and rendered in real time at sixty frames per second with botanical latte art shaders.
      </p>
      <p class="justified-text">
        In accordance with our studio values, this experience celebrates pure halal specialty beverages, artisanal architecture, and crisp acoustic barista foley without musical instruments, gambling mechanics, or intrusive interruptions. Your progress is automatically protected with crash-safe local storage and offline Cold-Brew earnings.
      </p>
      <button class="pill-btn ceramic full" id="btn-about-back">Back to Studio Settings</button>
    `;
    document.getElementById('btn-about-back')!.addEventListener('click', () => this.openModal('settings'));
  }

  private renderPrivacyModal(): void {
    this.modalTitle.textContent = 'Privacy Policy';
    this.modalBody.innerHTML = `
      <p class="justified-text">
        F7 Developer respects your privacy. Roast &amp; Pour: Velvet Coffee House 3D stores your café progress, unlocked recipes, upgrades, and preferences locally on your device using secure application storage. We do not collect, sell, or share personal identity records, photos, or contacts.
      </p>
      <p class="justified-text">
        On Android builds distributed via Google Play, Google AdMob may process standard advertising identifiers to serve policy-compliant banner, natural-break interstitial, and strictly opt-in rewarded advertisements, and Google Play Billing handles the optional Remove Ads ($4.99) one-time purchase. You may permanently disable banner and interstitial advertisements at any time via Remove Ads in Studio Settings.
      </p>
      <button class="pill-btn ceramic full" id="btn-privacy-back">Back to Studio Settings</button>
    `;
    document.getElementById('btn-privacy-back')!.addEventListener('click', () => this.openModal('settings'));
  }

  public openOnboarding(): void {
    this.onboardingStep = 0;
    this.openModal('onboarding');
  }

  private renderOnboardingModal(): void {
    const pages = [
      {
        title: 'Welcome to Velvet Coffee House',
        icons: ['./assets/icons/gear_05.png', './assets/icons/drink_05.png', './assets/icons/drink_20.png'],
        text: 'Step behind a sunlit Japanese-Nordic hinoki wood counter and craft fifty-two specialty halal coffee, Arabic cardamom qahwa, ceremonial matcha, and cold brew creations. Pick any ticket from your three-order brass rail — including timed 2x VIP Gold Orders and Custom Order Notes.',
      },
      {
        title: '9.0 Bar, Steam Wand & Rosetta Wiggle',
        icons: ['./assets/icons/gear_06.png', './assets/icons/gear_07.png', './assets/icons/gear_10.png'],
        text: 'Grind and tamp aromatic beans, pull the 9-bar lever right onto 9.0 bar for Bullseye Mastery, steam silky microfoam to 60–65°C beneath the chrome steam wand, and gently wiggle your finger left-right while pouring to bloom multi-leaf Botanical Rosetta latte art.',
      },
      {
        title: 'Roast Lab, 360° Showcase & Venues',
        icons: ['./assets/icons/gear_09.png', './assets/icons/venue_03.png', './assets/icons/gear_12.png'],
        text: 'Roast single-origin Ethiopian, Yemeni, Sumatra, and Uji lots in the Roast Lab for bonus tips, admire any handcrafted cup in 360° Barista Showcase mode, chain 5x Golden Aroma Surge streaks, and expand across five architectural venues.',
      },
    ];

    const page = pages[this.onboardingStep];
    this.modalTitle.textContent = page.title;
    this.modalBody.innerHTML = `
      <div class="onboarding-card">
        <div class="onboarding-art-row">
          ${page.icons.map((src) => `<img src="${src}" alt="" />`).join('')}
        </div>
        <p class="justified-text">${page.text}</p>
        <div style="font-size:11px;font-weight:700;opacity:0.65;">Step ${this.onboardingStep + 1} of ${pages.length}</div>
        <div class="onboarding-actions">
          <button class="pill-btn ceramic" id="btn-onboard-skip" style="flex:1;">Skip</button>
          <button class="pill-btn brass" id="btn-onboard-next" style="flex:1.8;">
            ${this.onboardingStep === pages.length - 1 ? 'Start Brewing' : 'Next'}
          </button>
        </div>
      </div>
    `;

    const finish = () => {
      this.save.data.onboardingCompleted = true;
      this.save.scheduleSave();
      this.audio.unlock();
      this.audio.playCeramicClink(0.9);
      this.closeModal();
    };

    document.getElementById('btn-onboard-skip')!.addEventListener('click', finish);
    document.getElementById('btn-onboard-next')!.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playCeramicClink(0.65);
      if (this.onboardingStep < pages.length - 1) {
        this.onboardingStep += 1;
        this.renderOnboardingModal();
      } else {
        finish();
      }
    });
  }

  public openOfflineRewardsModal(offlineCoins: number, offlineSeconds: number): void {
    this.activeModal = 'offline';
    this.controller.setPaused(true);
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('btn-close-modal')!.classList.remove('hidden');
    this.modalTitle.textContent = 'Offline Cold-Brew Earnings';

    const mins = Math.max(1, Math.round(offlineSeconds / 60));
    const timeLabel = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`;

    this.modalBody.innerHTML = `
      <div style="text-align:center;">
        <img src="./assets/icons/gear_09.png" alt="Cold Brew Tower" style="width:88px;height:88px;object-fit:contain;" />
        <div style="font-family:Georgia,serif;font-size:26px;font-weight:800;margin:6px 0;">+${formatNum(offlineCoins)} Coins</div>
      </div>
      <p class="justified-text">
        While you were away for ${timeLabel}, your Automated Multi-Drip Cold Brew Tower and Express Bean Counter kept serving specialty reserve cups at ${this.save.getCurrentVenue().name}.
      </p>
      <div style="display:flex;gap:8px;">
        <button class="pill-btn ceramic" id="btn-offline-1x" style="flex:1;">Collect 1x</button>
        <button class="pill-btn brass" id="btn-offline-2x" style="flex:1.5;">Double 2x (Ad)</button>
      </div>
    `;

    document.getElementById('btn-offline-1x')!.addEventListener('click', () => {
      this.save.addCoins(offlineCoins);
      this.audio.playCoinTap(4);
      this.toast(`Collected +${formatNum(offlineCoins)} offline coins!`);
      this.closeModal();
    });

    document.getElementById('btn-offline-2x')!.addEventListener('click', async () => {
      const ok = await AdMobService.showRewardedAd('2x Offline Cold-Brew Earnings');
      const mult = ok ? 2 : 1;
      this.save.addCoins(offlineCoins * mult);
      this.audio.playCoinTap(5);
      this.toast(`Collected +${formatNum(offlineCoins * mult)} offline coins!`);
      this.closeModal();
    });
  }

  private openShiftCompleteModal(summary: ShiftCraftSummary | null = null): void {
    this.activeModal = 'shift';
    this.toastStack.innerHTML = '';
    this.toastStack.classList.add('in-modal');
    this.controller.setPaused(true);
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('btn-close-modal')!.classList.remove('hidden');
    this.modalTitle.textContent = `Shift #${this.save.data.stats.shiftsCompleted} Complete!`;

    const bonus = Math.round(35 * this.save.getCurrentVenue().incomeMultiplier);
    this.save.addCoins(bonus);

    const breakdownHtml = summary
      ? `
      <div class="shift-breakdown-grid">
        <div class="shift-stat-chip"><strong>${summary.bullseyes}</strong><span>9.0 Bar</span></div>
        <div class="shift-stat-chip"><strong>${summary.silkySteams}</strong><span>Silky 62°C</span></div>
        <div class="shift-stat-chip"><strong>${summary.botanicalArt}</strong><span>Latte Art</span></div>
        <div class="shift-stat-chip"><strong>${summary.silkyGlides}</strong><span>Silky Glide</span></div>
      </div>`
      : '';

    this.modalBody.innerHTML = `
      <div style="text-align:center;">
        <img src="./assets/icons/gear_11.png" alt="Serving Tray" style="width:76px;height:76px;object-fit:contain;" />
        <div style="font-family:Georgia,serif;font-size:18px;font-weight:700;margin-top:4px;">Shift Bonus: +${formatNum(bonus)} Coins</div>
        ${summary ? `<div style="font-size:11.5px;opacity:0.78;margin-top:2px;">Shift Total Earned: ${formatNum(summary.totalCoins + bonus)} Coins</div>` : ''}
      </div>
      ${breakdownHtml}
      <p class="justified-text">
        Five handcrafted specialty orders smoothly glided down your pale hinoki counter! Keep your Velvet Crema streak burning or ignite an optional VIP Morning Rush for double tips on every cup.
      </p>
      <div style="display:flex;gap:8px;">
        <button class="pill-btn ceramic" id="btn-shift-next" style="flex:1;">Next Shift</button>
        <button class="pill-btn matcha" id="btn-shift-vip" style="flex:1.4;">VIP 2x Rush (Ad)</button>
      </div>
    `;

    const isFirstShift = this.save.data.stats.shiftsCompleted <= 1;

    document.getElementById('btn-shift-next')!.addEventListener('click', async () => {
      this.closeModal();
      await AdMobService.tryShowInterstitial(isFirstShift);
    });

    document.getElementById('btn-shift-vip')!.addEventListener('click', async () => {
      const ok = await AdMobService.showRewardedAd('VIP Morning Rush · 2x Tips for 3 min');
      if (ok) {
        this.save.activateVipRush(3);
        this.showCallout('vip_rush');
        this.toast('VIP Morning Rush active for 3 minutes!');
      }
      this.closeModal();
    });
  }
}
