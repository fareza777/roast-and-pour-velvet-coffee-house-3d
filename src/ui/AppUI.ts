import { BaristaAudio } from '../audio/BaristaAudio';
import {
  ACHIEVEMENTS_CATALOG,
  DAILY_REWARDS_CATALOG,
  DRINKS_CATALOG,
  EQUIPMENT_CATALOG,
  VENUES_CATALOG,
  type DrinkCategory,
  type DrinkRecipe,
  getEquipmentCost,
} from '../data/gameCatalog';
import { CafeScene, type BaristaStage } from '../engine/CafeScene';
import { BaristaController, type CupServedEvent } from '../game/BaristaController';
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
  private orderDrinkIcon = document.getElementById('order-drink-icon') as HTMLImageElement;
  private orderTagTemp = document.getElementById('order-tag-temp')!;
  private orderTagRoast = document.getElementById('order-tag-roast')!;
  private orderDrinkName = document.getElementById('order-drink-name')!;
  private orderPriceEst = document.getElementById('order-price-est')!;
  private orderShiftCount = document.getElementById('order-shift-count')!;

  private flowBadge = document.getElementById('flow-badge')!;
  private flowMultVal = document.getElementById('flow-mult-val')!;
  private flowDots = document.getElementById('flow-dots')!;
  private vipBtn = document.getElementById('btn-vip-rush')!;
  private vipLabel = document.getElementById('vip-rush-label')!;

  private calloutStage = document.getElementById('callout-stage')!;
  private floatNumbers = document.getElementById('float-numbers-layer')!;
  private pressureWrap = document.getElementById('pressure-gauge-wrap')!;
  private pressureNeedle = document.getElementById('pressure-needle')!;
  private pressureNum = document.getElementById('pressure-bar-num')!;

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
  private menuCategoryFilter: DrinkCategory | 'all' = 'all';
  private onboardingStep = 0;
  private vipTimerHandle = 0;

  constructor(save: SaveManager, scene: CafeScene, audio: BaristaAudio, controller: BaristaController) {
    this.save = save;
    this.scene = scene;
    this.audio = audio;
    this.controller = controller;
    this.bindEvents();
    this.save.subscribe(() => this.refreshHud());
    this.vipTimerHandle = window.setInterval(() => this.refreshVipButton(), 1000);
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
    // 1-Finger Tactile Barista Control: hold button OR hold directly anywhere on the 3D café counter!
    const sceneRoot = document.getElementById('scene-root')!;
    const bindHoldSurface = (el: HTMLElement) => {
      el.addEventListener('pointerdown', (e) => {
        if (this.activeModal) return;
        e.preventDefault();
        this.actionBtn.classList.add('pressed');
        this.controller.setHold(true);
      });
    };
    bindHoldSurface(this.actionBtn);
    bindHoldSurface(sceneRoot);

    const releaseHold = () => {
      this.actionBtn.classList.remove('pressed');
      this.controller.setHold(false);
    };
    window.addEventListener('pointerup', releaseHold);
    window.addEventListener('pointercancel', releaseHold);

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

    // Bottom Navigation Dock
    document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playCeramicClink(0.65);
        const target = btn.dataset.modal as ModalId;
        if (target) this.openModal(target);
      });
    });

    // VIP Morning Rush Opt-In Rewarded Boost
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

    // Modal Closing
    document.getElementById('btn-close-modal')!.addEventListener('click', () => this.closeModal());
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop && this.activeModal !== 'onboarding') {
        this.closeModal();
      }
    });
  }

  // ---- Gameplay HUD Callbacks ----

  public onOrderChanged(drink: DrinkRecipe, shiftCup: number): void {
    this.orderDrinkIcon.src = drink.iconPath;
    this.orderDrinkName.textContent = drink.name;
    this.orderTagTemp.textContent = drink.isIced ? 'ICED' : 'HOT';
    this.orderTagTemp.className = `order-chip ${drink.isIced ? 'iced' : ''}`;
    this.orderTagRoast.textContent = drink.roast.toUpperCase();
    const est = this.save.computeCupPayout(drink.basePrice, drink.roast, 1.25, this.controller.getFlowMultiplier());
    this.orderPriceEst.textContent = formatNum(est);
    this.orderShiftCount.textContent = `Cup ${shiftCup}/5`;

    this.orderTicket.classList.remove('pop');
    void this.orderTicket.offsetWidth;
    this.orderTicket.classList.add('pop');
  }

  public onStageChanged(stage: BaristaStage, drink: DrinkRecipe): void {
    const order: BaristaStage[] = ['grind', 'extract', 'pour', 'garnish'];
    const curIdx = order.indexOf(stage === 'sliding' ? 'garnish' : stage);
    this.stageSteps.querySelectorAll<HTMLElement>('.step-dot').forEach((el, idx) => {
      el.classList.toggle('active', idx === curIdx);
      el.classList.toggle('done', idx < curIdx);
    });

    this.pressureWrap.classList.toggle('hidden', stage !== 'extract');
    this.stageSweetZone.classList.toggle('hidden', stage !== 'extract' && stage !== 'pour');

    this.actionBtn.classList.remove('style-brass', 'style-ceramic', 'style-matcha');
    if (stage === 'grind') {
      this.actionBtn.classList.add('style-ceramic');
      this.actionTitle.textContent = 'HOLD TO GRIND BEANS';
      this.actionHint.textContent = `Fresh ${drink.roast} roast into brass portafilter`;
    } else if (stage === 'extract') {
      this.actionBtn.classList.add('style-brass');
      this.actionTitle.textContent = 'HOLD LEVER · RELEASE IN GREEN';
      this.actionHint.textContent = 'Hit 8.5–9.8 bar for Velvet Crema!';
    } else if (stage === 'pour') {
      this.actionBtn.classList.add(drink.category === 'matcha_tea' ? 'style-matcha' : 'style-ceramic');
      this.actionTitle.textContent = drink.isIced ? 'HOLD TO POUR OVER ICE' : 'HOLD TO POUR VELVET LAYER';
      this.actionHint.textContent = 'Release in the golden rim zone for Perfect Pour';
    } else if (stage === 'garnish') {
      this.actionBtn.classList.add('style-matcha');
      this.actionTitle.textContent = `TAP: ${drink.garnishLabel.toUpperCase()} & SLIDE!`;
      this.actionHint.textContent = 'Dust garnish & slide hinoki tray to pickup chute';
    } else {
      this.actionBtn.classList.add('style-brass');
      this.actionTitle.textContent = 'SERVING ON HINOKI TRAY...';
      this.actionHint.textContent = 'Gliding down the brass express rail';
    }
  }

  public onProgressTick(stage: BaristaStage, norm: number, pressureBar: number, sweetMin: number, sweetMax: number): void {
    this.stageMeterFill.style.width = `${Math.round(Math.min(1, Math.max(0, norm)) * 100)}%`;
    if (stage === 'extract') {
      this.stageSweetZone.style.left = `${(sweetMin * 100).toFixed(1)}%`;
      this.stageSweetZone.style.width = `${((sweetMax - sweetMin) * 100).toFixed(1)}%`;
      // Gauge needle rotates -135deg (0 bar) to +135deg (12 bar)
      const deg = -135 + (pressureBar / 12) * 270;
      this.pressureNeedle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      this.pressureNum.textContent = pressureBar.toFixed(1);
    } else if (stage === 'pour') {
      this.stageSweetZone.style.left = '74%';
      this.stageSweetZone.style.width = '22%';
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

  public onComboChanged(streak: number, mult: number): void {
    this.flowMultVal.textContent = `${mult}x`;
    this.flowBadge.classList.toggle('golden', mult >= 2);
    const dots = this.flowDots.querySelectorAll('span');
    dots.forEach((d, idx) => d.classList.toggle('lit', idx < Math.min(4, streak)));
  }

  public onCupServed(ev: CupServedEvent): void {
    // Floating custom-lettered coin burst tag
    const tag = document.createElement('div');
    tag.className = 'float-coin-tag';
    tag.innerHTML = `<img src="./assets/icons/gear_12.png" alt="" /><span>+${formatNum(ev.coinsEarned)}</span>`;
    this.floatNumbers.appendChild(tag);
    window.setTimeout(() => tag.remove(), 1300);

    if (ev.leveledUp) {
      this.toast(`Barista Level ${this.save.data.baristaLevel}! New specialty recipes unlocked!`);
    }

    const claimables = this.save.getClaimableAchievements();
    if (claimables.length > 0) {
      this.toast(`Achievement ready: ${claimables[0].title}! Open Rewards to claim.`);
    }

    if (ev.shiftCompleted) {
      window.setTimeout(() => {
        if (!this.activeModal) {
          this.openShiftCompleteModal();
        }
      }, 950);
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

    // Safe-area AdMob Banner slot visibility
    this.adBannerSlot.classList.toggle('removed', d.adsRemoved);

    // Notification pips on bottom nav dock
    const canAffordUpgrade = EQUIPMENT_CATALOG.some((eq) => {
      const lv = d.equipmentLevels[eq.id] ?? 0;
      return lv < eq.maxLevel && d.coins >= getEquipmentCost(eq, lv);
    });
    document.getElementById('badge-upgrades')!.classList.toggle('hidden', !canAffordUpgrade);

    const nextVenue = VENUES_CATALOG[d.unlockedVenueIndex + 1];
    const canUnlockVenue = Boolean(nextVenue && d.coins >= nextVenue.unlockCoins);
    document.getElementById('badge-venues')!.classList.toggle('hidden', !canUnlockVenue);

    const hasRewards = this.save.canClaimDailyReward() || this.save.getClaimableAchievements().length > 0;
    document.getElementById('badge-rewards')!.classList.toggle('hidden', !hasRewards);

    this.refreshVipButton();
  }

  private refreshVipButton(): void {
    const remainMs = this.save.data.vipRushEndsAt - Date.now();
    if (remainMs > 0) {
      const sec = Math.ceil(remainMs / 1000);
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, '0');
      this.vipBtn.classList.add('active');
      this.vipLabel.textContent = `VIP 2x · ${m}:${s}`;
    } else {
      this.vipBtn.classList.remove('active');
      this.vipLabel.textContent = 'VIP 2x Rush';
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
    this.modalBackdrop.classList.add('hidden');
    this.controller.setPaused(false);
    this.refreshHud();
  }

  private renderUpgradesModal(): void {
    this.modalTitle.textContent = 'Barista Gear & Roasts';
    const d = this.save.data;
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
      <div class="kraft-card">
        <img class="kraft-card-icon" src="./assets/icons/gear_02.png" alt="Instant Boost" />
        <div class="kraft-card-info">
          <div class="kraft-card-title">Instant Roaster Upgrade</div>
          <div class="kraft-card-desc">Watch a short opt-in video for 1 free upgrade level on your bar equipment.</div>
        </div>
        <button class="pill-btn matcha" id="btn-free-upgrade">FREE +1</button>
      </div>
      ${rows}
    `;

    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-upgrade-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upgradeId!;
        if (this.save.upgradeEquipment(id)) {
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
          this.audio.playCoinTap(4);
          this.toast(`Upgraded ${upgraded} +1 Level!`);
          this.renderUpgradesModal();
        } else {
          this.toast('All barista equipment is already at MAX level!');
        }
      }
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
        Every recipe in Velvet Coffee House is 100% halal specialty coffee, ceremonial matcha, single-origin pour-over, or botanical milk tea served in its own sculpted ceramic or borosilicate glass vessel. Tap any unlocked drink to brew it next.
      </p>
      <div class="tab-strip">
        ${filters.map(([k, label]) => `<button class="tab-chip ${this.menuCategoryFilter === k ? 'active' : ''}" data-cat="${k}">${label}</button>`).join('')}
      </div>
      <div class="drinks-grid">
        ${list.map((dr) => {
          const isUnlocked = unlockedSet.has(dr.id);
          return `
            <div class="drink-tile ${isUnlocked ? '' : 'locked'}" data-drink-id="${dr.id}">
              <img src="${dr.iconPath}" alt="${dr.name}" loading="lazy" />
              <div class="drink-tile-name">${dr.name}</div>
              <div class="drink-tile-meta">
                ${isUnlocked ? `${dr.isIced ? 'Iced' : 'Hot'} · Base ${dr.basePrice}` : `Lv.${dr.unlockLevel} · Venue ${dr.unlockVenue + 1}`}
              </div>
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
    this.modalBody.innerHTML = `
      <div style="text-align:center;">
        <img src="${dr.iconPath}" alt="${dr.name}" style="width:116px;height:116px;object-fit:contain;" />
        <div style="font-size:11.5px;font-weight:700;opacity:0.78;margin-top:4px;">
          ${dr.isIced ? 'Chilled Over Crystal Ice' : 'Served Steaming Hot'} · ${dr.roast.toUpperCase()} ROAST · ${dr.garnishLabel}
        </div>
      </div>
      <p class="justified-text">${dr.tastingNote}</p>
      <div style="display:flex;gap:8px;margin-top:4px;">
        <button class="pill-btn ceramic" id="btn-back-menu" style="flex:1;">Back</button>
        <button class="pill-btn brass" id="btn-brew-selected" style="flex:2;">Brew This Order</button>
      </div>
    `;
    document.getElementById('btn-back-menu')!.addEventListener('click', () => this.renderMenu52Modal());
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
        Expand your specialty craft across five architectural spaces. Each newly unlocked venue permanently multiplies both handcrafted cup tips and passive Cold-Brew offline revenue while transforming your 3D coffee bar.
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
          this.audio.playCoinTap(4);
          HapticsService.success();
          this.toast(res.newlyUnlocked ? `Expanded to ${venue.name} (${venue.incomeMultiplier}x)!` : `Switched bar to ${venue.name}`);
          this.renderVenuesModal();
          if (res.newlyUnlocked) {
            await AdMobService.tryShowInterstitial(false);
          }
        }
      });
    });
  }

  private renderRewardsModal(): void {
    this.modalTitle.textContent = 'Daily Rewards & Achievements';
    const canClaim = this.save.canClaimDailyReward();
    const todayIdx = this.save.data.dailyStreakDay % 7;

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
          <span>Grinder, espresso extraction, steam, ice &amp; ceramic clinks (Zero Music)</span>
        </div>
        <button class="toggle-switch ${s.sfxEnabled ? 'on' : ''}" id="tgl-sfx" aria-label="Toggle Foley SFX"></button>
      </div>

      <div class="setting-row">
        <div class="setting-row-label">
          <strong>Cafe Nature Ambient</strong>
          <span>Soft morning breeze (Light) or distant rain on glass (Dark)</span>
        </div>
        <button class="toggle-switch ${s.ambientEnabled ? 'on' : ''}" id="tgl-ambient" aria-label="Toggle Ambient"></button>
      </div>

      <div class="setting-row">
        <div class="setting-row-label">
          <strong>Tactile Haptics</strong>
          <span>Subtle pulse feedback on grind, Velvet Crema &amp; tray delivery</span>
        </div>
        <button class="toggle-switch ${s.hapticsEnabled ? 'on' : ''}" id="tgl-haptics" aria-label="Toggle Haptics"></button>
      </div>

      <div class="kraft-card">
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
        Roast &amp; Pour: Velvet Coffee House 3D is crafted by F7 Developer as a serene, tactile specialty coffee, Arabic qahwa, and ceremonial matcha simulation. Every espresso machine, borosilicate carafe, pale hinoki wood counter, and collection of fifty-two ceramic and glass vessels is modeled and lightmap-baked in Blender and rendered in real time at sixty frames per second with custom layered liquid shaders.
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
        text: 'Step behind a sunlit Japanese-Nordic hinoki wood counter and craft over fifty specialty halal coffee, Arabic cardamom qahwa, ceremonial matcha, and slow-drip cold brew creations. Every brew is controlled effortlessly with a single finger anywhere on screen.',
      },
      {
        title: 'Grind, Pull 9-Bar Crema & Layer',
        icons: ['./assets/icons/gear_06.png', './assets/icons/drink_08.png', './assets/icons/gear_10.png'],
        text: 'Hold to grind freshly roasted beans into the brass portafilter, pull the gleaming espresso lever and release inside the emerald Velvet Crema pressure zone, then hold to pour swirling milk or emerald matcha strata over crystal ice before sliding the serving tray to the pickup chute.',
      },
      {
        title: 'Golden Flow & Offline Craft',
        icons: ['./assets/icons/gear_09.png', './assets/icons/venue_03.png', './assets/icons/gear_12.png'],
        text: 'Chain precise extractions and layered pours to ignite Golden Crema Flow for up to five-times tips. Upgrade your Multi-Drip Cold Brew Tower and Express Conveyor to earn passive coins even while away, and expand across five iconic architectural venues.',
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

  private openShiftCompleteModal(): void {
    this.activeModal = 'shift';
    this.controller.setPaused(true);
    this.modalBackdrop.classList.remove('hidden');
    document.getElementById('btn-close-modal')!.classList.remove('hidden');
    this.modalTitle.textContent = `Shift #${this.save.data.stats.shiftsCompleted} Complete!`;

    const bonus = Math.round(35 * this.save.getCurrentVenue().incomeMultiplier);
    this.save.addCoins(bonus);

    this.modalBody.innerHTML = `
      <div style="text-align:center;">
        <img src="./assets/icons/gear_11.png" alt="Serving Tray" style="width:82px;height:82px;object-fit:contain;" />
        <div style="font-family:Georgia,serif;font-size:18px;font-weight:700;margin-top:4px;">Shift Bonus: +${formatNum(bonus)} Coins</div>
      </div>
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
