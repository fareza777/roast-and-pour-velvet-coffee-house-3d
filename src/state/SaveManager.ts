import { Preferences } from '@capacitor/preferences';
import {
  ACHIEVEMENTS_CATALOG,
  BAR_DECOR_CATALOG,
  DAILY_REWARDS_CATALOG,
  DRINKS_CATALOG,
  EQUIPMENT_CATALOG,
  ROAST_LAB_CATALOG,
  VENUES_CATALOG,
  type DrinkCategory,
  type RoastLabBeanDef,
  getEquipmentCost,
} from '../data/gameCatalog';

export type ThemeMode = 'light' | 'dark';
export type DailyContractMetric = 'cups' | 'perfectExtract' | 'iced' | 'matcha' | 'silkyGlide' | 'vipOrder';
export type RecipeMasteryRank = 'None' | 'Bronze' | 'Silver' | 'Gold' | 'Velvet Master';

export interface DailyContract {
  id: string;
  title: string;
  description: string;
  metric: DailyContractMetric;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardXp: number;
  iconPath: string;
  claimed: boolean;
}

export interface SaveStats {
  cupsServed: number;
  perfectExtractions: number;
  perfectPours: number;
  icedServed: number;
  silkyGlides: number;
  vipOrdersServed: number;
  maxCombo: number;
  totalCoinsEarned: number;
  totalUpgrades: number;
  shiftsCompleted: number;
}

export interface SaveSettings {
  theme: ThemeMode;
  sfxEnabled: boolean;
  ambientEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface GameSaveData {
  schemaVersion: number;
  lastSavedAt: number;
  coins: number;
  aromaXp: number;
  baristaLevel: number;
  currentVenueIndex: number;
  unlockedVenueIndex: number;
  equipmentLevels: Record<string, number>;
  claimedAchievements: string[];
  dailyStreakDay: number;
  lastDailyClaimDate: string;
  dailyContractsDate: string;
  dailyContracts: DailyContract[];
  adsRemoved: boolean;
  onboardingCompleted: boolean;
  hasRatedApp: boolean;
  vipRushEndsAt: number;
  activeRoastLabId: string;
  roastLabEndsAt: number;
  // AAA v2.0.0 Deep Retention: Recipe Mastery, Bar Customization & Master Taster Seals
  drinkMastery: Record<string, number>;
  ownedDecorIds: string[];
  equippedCounterDecor: string;
  equippedCeramicDecor: string;
  selectedLattePattern: 'rosetta' | 'tulip' | 'swirl_leaf';
  masterSealsEarned: number;
  stats: SaveStats;
  settings: SaveSettings;
}

const SAVE_KEY = 'velvet_coffee_house_save_v1';
const BACKUP_KEY = 'velvet_coffee_house_save_backup_v1';
const CURRENT_SCHEMA = 3;
const MAX_OFFLINE_SECONDS = 12 * 3600;

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateDailyContracts(dateKey: string, venueMult = 1): DailyContract[] {
  // Deterministic daily rotation seeded by dateKey
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) seed = (seed * 31 + dateKey.charCodeAt(i)) % 9973;
  const scale = Math.max(1, Math.round(venueMult));

  const pool: Array<Omit<DailyContract, 'progress' | 'claimed'>> = [
    {
      id: `dc_cups_${dateKey}`,
      title: 'Morning Craft Quota',
      description: 'Handcraft and serve 5 specialty orders.',
      metric: 'cups',
      target: 5,
      rewardCoins: 140 * scale,
      rewardXp: 45,
      iconPath: './assets/icons/drink_05.png',
    },
    {
      id: `dc_prec_${dateKey}`,
      title: '9-Bar Precision Hand',
      description: 'Nail 3 Velvet Crema, Jade Whisk, or Spiral Bloom hits.',
      metric: 'perfectExtract',
      target: 3,
      rewardCoins: 185 * scale,
      rewardXp: 60,
      iconPath: './assets/icons/gear_05.png',
    },
    {
      id: `dc_glide_${dateKey}`,
      title: 'Silky Hinoki Glide',
      description: 'Deliver 2 cups with a smooth tray swipe.',
      metric: 'silkyGlide',
      target: 2,
      rewardCoins: 160 * scale,
      rewardXp: 50,
      iconPath: './assets/icons/gear_11.png',
    },
    {
      id: `dc_iced_${dateKey}`,
      title: 'Crystal Ice Specialist',
      description: 'Serve 2 iced lattes, matchas, or cold brews.',
      metric: 'iced',
      target: 2,
      rewardCoins: 175 * scale,
      rewardXp: 55,
      iconPath: './assets/icons/gear_10.png',
    },
    {
      id: `dc_vip_${dateKey}`,
      title: 'Gold Ticket Express',
      description: 'Complete 1 timed VIP Gold Order from the order rail.',
      metric: 'vipOrder',
      target: 1,
      rewardCoins: 240 * scale,
      rewardXp: 75,
      iconPath: './assets/icons/gear_12.png',
    },
  ];

  // Always pick 3 distinct rotating contracts (first always accessible immediately)
  const picks: DailyContract[] = [
    { ...pool[0], progress: 0, claimed: false },
    { ...pool[1 + (seed % 2)], progress: 0, claimed: false },
    { ...pool[3 + ((seed >> 2) % 2)], progress: 0, claimed: false },
  ];
  return picks;
}

export function createDefaultSave(): GameSaveData {
  const equipmentLevels: Record<string, number> = {};
  for (const eq of EQUIPMENT_CATALOG) {
    equipmentLevels[eq.id] = 0;
  }
  const today = getTodayDateKey();
  return {
    schemaVersion: CURRENT_SCHEMA,
    lastSavedAt: Date.now(),
    coins: 45,
    aromaXp: 0,
    baristaLevel: 1,
    currentVenueIndex: 0,
    unlockedVenueIndex: 0,
    equipmentLevels,
    claimedAchievements: [],
    dailyStreakDay: 0,
    lastDailyClaimDate: '',
    dailyContractsDate: today,
    dailyContracts: generateDailyContracts(today, 1),
    adsRemoved: false,
    onboardingCompleted: false,
    hasRatedApp: false,
    vipRushEndsAt: 0,
    activeRoastLabId: '',
    roastLabEndsAt: 0,
    drinkMastery: {},
    ownedDecorIds: ['counter_hinoki', 'ceramic_ivory'],
    equippedCounterDecor: 'counter_hinoki',
    equippedCeramicDecor: 'ceramic_ivory',
    selectedLattePattern: 'rosetta',
    masterSealsEarned: 0,
    stats: {
      cupsServed: 0,
      perfectExtractions: 0,
      perfectPours: 0,
      icedServed: 0,
      silkyGlides: 0,
      vipOrdersServed: 0,
      maxCombo: 0,
      totalCoinsEarned: 45,
      totalUpgrades: 0,
      shiftsCompleted: 0,
    },
    settings: {
      theme: 'light',
      sfxEnabled: true,
      ambientEnabled: true,
      hapticsEnabled: true,
    },
  };
}

function sanitizeSave(raw: unknown): GameSaveData {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<GameSaveData>;
  const safeNum = (v: unknown, fallback: number, min = 0) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, v) : fallback;

  const eqLevels: Record<string, number> = { ...def.equipmentLevels };
  if (r.equipmentLevels && typeof r.equipmentLevels === 'object') {
    for (const eq of EQUIPMENT_CATALOG) {
      const lv = safeNum(r.equipmentLevels[eq.id], 0, 0);
      eqLevels[eq.id] = Math.min(eq.maxLevel, Math.floor(lv));
    }
  }

  const unlockedVenue = Math.min(VENUES_CATALOG.length - 1, Math.floor(safeNum(r.unlockedVenueIndex, 0, 0)));
  const currentVenue = Math.min(unlockedVenue, Math.floor(safeNum(r.currentVenueIndex, 0, 0)));
  const today = getTodayDateKey();
  const venueMult = VENUES_CATALOG[currentVenue]?.incomeMultiplier ?? 1;

  let contracts: DailyContract[];
  if (r.dailyContractsDate === today && Array.isArray(r.dailyContracts) && r.dailyContracts.length === 3) {
    contracts = r.dailyContracts;
  } else {
    contracts = generateDailyContracts(today, venueMult);
  }

  return {
    schemaVersion: CURRENT_SCHEMA,
    lastSavedAt: safeNum(r.lastSavedAt, Date.now(), 0),
    coins: Math.floor(safeNum(r.coins, def.coins, 0)),
    aromaXp: Math.floor(safeNum(r.aromaXp, 0, 0)),
    baristaLevel: Math.max(1, Math.floor(safeNum(r.baristaLevel, 1, 1))),
    currentVenueIndex: currentVenue,
    unlockedVenueIndex: unlockedVenue,
    equipmentLevels: eqLevels,
    claimedAchievements: Array.isArray(r.claimedAchievements)
      ? r.claimedAchievements.filter((x): x is string => typeof x === 'string')
      : [],
    dailyStreakDay: Math.floor(safeNum(r.dailyStreakDay, 0, 0)) % 7,
    lastDailyClaimDate: typeof r.lastDailyClaimDate === 'string' ? r.lastDailyClaimDate : '',
    dailyContractsDate: today,
    dailyContracts: contracts,
    adsRemoved: Boolean(r.adsRemoved),
    onboardingCompleted: Boolean(r.onboardingCompleted),
    hasRatedApp: Boolean(r.hasRatedApp),
    vipRushEndsAt: safeNum(r.vipRushEndsAt, 0, 0),
    activeRoastLabId: typeof r.activeRoastLabId === 'string' ? r.activeRoastLabId : '',
    roastLabEndsAt: safeNum(r.roastLabEndsAt, 0, 0),
    drinkMastery: r.drinkMastery && typeof r.drinkMastery === 'object' ? { ...r.drinkMastery } : {},
    ownedDecorIds: Array.isArray(r.ownedDecorIds)
      ? Array.from(new Set(['counter_hinoki', 'ceramic_ivory', ...r.ownedDecorIds.filter((x): x is string => typeof x === 'string')]))
      : ['counter_hinoki', 'ceramic_ivory'],
    equippedCounterDecor: typeof r.equippedCounterDecor === 'string' ? r.equippedCounterDecor : 'counter_hinoki',
    equippedCeramicDecor: typeof r.equippedCeramicDecor === 'string' ? r.equippedCeramicDecor : 'ceramic_ivory',
    selectedLattePattern:
      r.selectedLattePattern === 'tulip' || r.selectedLattePattern === 'swirl_leaf'
        ? r.selectedLattePattern
        : 'rosetta',
    masterSealsEarned: Math.floor(safeNum(r.masterSealsEarned, 0, 0)),
    stats: {
      cupsServed: Math.floor(safeNum(r.stats?.cupsServed, 0)),
      perfectExtractions: Math.floor(safeNum(r.stats?.perfectExtractions, 0)),
      perfectPours: Math.floor(safeNum(r.stats?.perfectPours, 0)),
      icedServed: Math.floor(safeNum(r.stats?.icedServed, 0)),
      silkyGlides: Math.floor(safeNum(r.stats?.silkyGlides, 0)),
      vipOrdersServed: Math.floor(safeNum(r.stats?.vipOrdersServed, 0)),
      maxCombo: Math.floor(safeNum(r.stats?.maxCombo, 0)),
      totalCoinsEarned: Math.floor(safeNum(r.stats?.totalCoinsEarned, def.coins)),
      totalUpgrades: Math.floor(safeNum(r.stats?.totalUpgrades, 0)),
      shiftsCompleted: Math.floor(safeNum(r.stats?.shiftsCompleted, 0)),
    },
    settings: {
      theme: r.settings?.theme === 'dark' ? 'dark' : 'light',
      sfxEnabled: r.settings?.sfxEnabled !== false,
      ambientEnabled: r.settings?.ambientEnabled !== false,
      hapticsEnabled: r.settings?.hapticsEnabled !== false,
    },
  };
}

export class SaveManager {
  public data: GameSaveData = createDefaultSave();
  private saveTimer: number | null = null;
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  public async load(): Promise<{ offlineCoins: number; offlineSeconds: number }> {
    let loaded: GameSaveData | null = null;
    try {
      const res = await Preferences.get({ key: SAVE_KEY });
      if (res.value) loaded = sanitizeSave(JSON.parse(res.value));
    } catch {
      // fallback
    }
    if (!loaded) {
      for (const k of [SAVE_KEY, BACKUP_KEY]) {
        try {
          const raw = localStorage.getItem(k);
          if (raw) {
            loaded = sanitizeSave(JSON.parse(raw));
            break;
          }
        } catch {
          // ignore
        }
      }
    }

    this.data = loaded ?? createDefaultSave();

    const now = Date.now();
    const elapsedSec = Math.max(0, Math.min(MAX_OFFLINE_SECONDS, Math.floor((now - this.data.lastSavedAt) / 1000)));
    const ratePerMin = this.getPassiveCoinsPerMinute();
    const offlineCoins = elapsedSec >= 90 && ratePerMin > 0
      ? Math.max(1, Math.round((elapsedSec / 60) * ratePerMin))
      : 0;

    this.data.lastSavedAt = now;
    await this.saveNow();
    this.notify();
    return { offlineCoins, offlineSeconds: elapsedSec };
  }

  public scheduleSave(): void {
    this.notify();
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.saveNow();
    }, 350);
  }

  public async saveNow(): Promise<void> {
    this.data.lastSavedAt = Date.now();
    const payload = JSON.stringify(this.data);
    try {
      const prev = localStorage.getItem(SAVE_KEY);
      if (prev) localStorage.setItem(BACKUP_KEY, prev);
      localStorage.setItem(SAVE_KEY, payload);
    } catch {
      // ignore
    }
    try {
      await Preferences.set({ key: SAVE_KEY, value: payload });
    } catch {
      // ignore
    }
  }

  public getCurrentVenue() {
    return VENUES_CATALOG[this.data.currentVenueIndex] ?? VENUES_CATALOG[0];
  }

  public getPassiveCoinsPerMinute(): number {
    const towerLv = this.data.equipmentLevels['cold_brew_tower'] ?? 0;
    const convLv = this.data.equipmentLevels['ice_conveyor'] ?? 0;
    const venueBonus = this.getCurrentVenue().passiveBonus;
    const baseBeanCounter = this.data.stats.cupsServed > 0 ? 6 : 0;
    return Math.round((baseBeanCounter + towerLv * 18 + convLv * 26) * venueBonus);
  }

  public isVipRushActive(): boolean {
    return this.data.vipRushEndsAt > Date.now();
  }

  public activateVipRush(minutes: number): void {
    const now = Date.now();
    const base = Math.max(now, this.data.vipRushEndsAt);
    this.data.vipRushEndsAt = base + minutes * 60 * 1000;
    this.scheduleSave();
  }

  // ---- Roast Lab Single-Origin House Bean Special ----
  public getActiveRoastLabBean(): RoastLabBeanDef | null {
    if (!this.data.activeRoastLabId || this.data.roastLabEndsAt <= Date.now()) return null;
    return ROAST_LAB_CATALOG.find((b) => b.id === this.data.activeRoastLabId) ?? null;
  }

  public getRoastLabRemainSec(): number {
    return Math.max(0, Math.ceil((this.data.roastLabEndsAt - Date.now()) / 1000));
  }

  public startRoastLabBatch(beanId: string, freeViaAd = false): boolean {
    const bean = ROAST_LAB_CATALOG.find((b) => b.id === beanId);
    if (!bean) return false;
    if (!freeViaAd && !this.spendCoins(bean.costCoins)) return false;
    this.data.activeRoastLabId = bean.id;
    this.data.roastLabEndsAt = Date.now() + bean.durationMins * 60 * 1000;
    this.scheduleSave();
    return true;
  }

  public getRoastLabBonusFor(category: DrinkCategory, roast: 'light' | 'medium' | 'dark'): { profitMult: number; xpMult: number } {
    const active = this.getActiveRoastLabBean();
    if (!active) return { profitMult: 1, xpMult: 1 };
    const matches = active.targetCategories.includes(category) || active.targetRoasts.includes(roast);
    return matches ? { profitMult: active.profitMult, xpMult: active.xpMult } : { profitMult: 1, xpMult: 1 };
  }

  public getXpForNextLevel(level = this.data.baristaLevel): number {
    return Math.round(75 * Math.pow(1.32, level - 1));
  }

  public addCoins(amount: number): void {
    const whole = Math.max(0, Math.round(amount));
    if (whole <= 0) return;
    this.data.coins += whole;
    this.data.stats.totalCoinsEarned += whole;
    this.scheduleSave();
  }

  public spendCoins(amount: number): boolean {
    if (this.data.coins < amount) return false;
    this.data.coins -= amount;
    this.scheduleSave();
    return true;
  }

  public addAromaXp(amount: number): boolean {
    const grindLv = this.data.equipmentLevels['burr_grinder'] ?? 0;
    const boosted = Math.round(amount * (1 + grindLv * 0.15));
    this.data.aromaXp += boosted;
    let leveledUp = false;
    while (this.data.aromaXp >= this.getXpForNextLevel(this.data.baristaLevel)) {
      this.data.aromaXp -= this.getXpForNextLevel(this.data.baristaLevel);
      this.data.baristaLevel += 1;
      leveledUp = true;
    }
    this.scheduleSave();
    return leveledUp;
  }

  public getUnlockedDrinks() {
    const lv = this.data.baristaLevel;
    const v = this.data.unlockedVenueIndex;
    const unlocked = DRINKS_CATALOG.filter((d) => d.unlockVenue <= v && d.unlockLevel <= lv);
    return unlocked.length > 0 ? unlocked : [DRINKS_CATALOG[0]];
  }

  public getRecipeMastery(drinkId: string): { count: number; rank: RecipeMasteryRank; bonusMult: number; nextTarget: number } {
    const count = this.data.drinkMastery[drinkId] ?? 0;
    if (count >= 15) return { count, rank: 'Velvet Master', bonusMult: 1.24, nextTarget: 15 };
    if (count >= 7) return { count, rank: 'Gold', bonusMult: 1.15, nextTarget: 15 };
    if (count >= 3) return { count, rank: 'Silver', bonusMult: 1.08, nextTarget: 7 };
    if (count >= 1) return { count, rank: 'Bronze', bonusMult: 1.03, nextTarget: 3 };
    return { count: 0, rank: 'None', bonusMult: 1.0, nextTarget: 1 };
  }

  public recordDrinkCrafted(drinkId: string, amount = 1): { promoted: boolean; rank: RecipeMasteryRank } {
    const prev = this.getRecipeMastery(drinkId).rank;
    this.data.drinkMastery[drinkId] = (this.data.drinkMastery[drinkId] ?? 0) + amount;
    const next = this.getRecipeMastery(drinkId).rank;
    this.scheduleSave();
    return { promoted: next !== prev, rank: next };
  }

  public buyOrEquipDecor(decorId: string): { ok: boolean; bought: boolean; name: string } {
    const item = BAR_DECOR_CATALOG.find((x) => x.id === decorId);
    if (!item) return { ok: false, bought: false, name: '' };
    const owned = this.data.ownedDecorIds.includes(decorId);
    let bought = false;
    if (!owned) {
      if (!this.spendCoins(item.costCoins)) return { ok: false, bought: false, name: item.name };
      this.data.ownedDecorIds.push(decorId);
      bought = true;
    }
    if (item.slot === 'counter') this.data.equippedCounterDecor = item.id;
    else this.data.equippedCeramicDecor = item.id;
    this.scheduleSave();
    return { ok: true, bought, name: item.name };
  }

  public getEquippedDecorHexes(): { counterHex: string | null; ceramicHex: string | null } {
    const c = BAR_DECOR_CATALOG.find((x) => x.id === this.data.equippedCounterDecor);
    const k = BAR_DECOR_CATALOG.find((x) => x.id === this.data.equippedCeramicDecor);
    return {
      counterHex: c && c.id !== 'counter_hinoki' ? c.hexColor : null,
      ceramicHex: k && k.id !== 'ceramic_ivory' ? k.hexColor : null,
    };
  }

  /**
   * Calibrated v2.0.0 AAA Economy Formula:
   * - Smooth combo curve (1.0x -> 2.4x) & additive craft bonus stack prevent runaway 45x inflation
   * - Keeps 1st gear upgrade reachable in ~1-2 min and Venue 2 rewarding in ~6-8 min active craft!
   */
  public computeCupPayout(
    basePrice: number,
    roast: 'light' | 'medium' | 'dark',
    qualityMult: number,
    comboMult: number,
    extraMult = 1.0,
    drinkId?: string,
  ): number {
    const venueMult = this.getCurrentVenue().incomeMultiplier;
    const emLv = this.data.equipmentLevels['espresso_machine'] ?? 0;
    const milkLv = this.data.equipmentLevels['milk_matcha_station'] ?? 0;
    const roastLv = this.data.equipmentLevels[`roast_${roast}`] ?? 0;
    const roastMult = 1 + roastLv * (roast === 'dark' ? 0.22 : 0.20);
    const equipMult = 1 + emLv * 0.16 + milkLv * 0.11;
    const masteryMult = drinkId ? this.getRecipeMastery(drinkId).bonusMult : 1.0;
    const vipMult = this.isVipRushActive() ? 1.8 : 1.0;
    // Calibrated smooth flow curve: 1x -> 1.0, 2x -> 1.25, 3x -> 1.55, 4x -> 1.90, 5x -> 2.35
    const smoothCombo = comboMult <= 1 ? 1.0 : 1.0 + (comboMult - 1) * 0.34;
    return Math.max(5, Math.round(basePrice * venueMult * equipMult * roastMult * masteryMult * qualityMult * smoothCombo * vipMult * extraMult));
  }

  public upgradeEquipment(id: string): boolean {
    const def = EQUIPMENT_CATALOG.find((e) => e.id === id);
    if (!def) return false;
    const cur = this.data.equipmentLevels[id] ?? 0;
    if (cur >= def.maxLevel) return false;
    const cost = getEquipmentCost(def, cur);
    if (!this.spendCoins(cost)) return false;
    this.data.equipmentLevels[id] = cur + 1;
    this.data.stats.totalUpgrades += 1;
    this.scheduleSave();
    return true;
  }

  public freeInstantEquipmentUpgrade(): string | null {
    const candidates = EQUIPMENT_CATALOG
      .filter((e) => (this.data.equipmentLevels[e.id] ?? 0) < e.maxLevel)
      .sort((a, b) => getEquipmentCost(a, this.data.equipmentLevels[a.id] ?? 0) - getEquipmentCost(b, this.data.equipmentLevels[b.id] ?? 0));
    if (candidates.length === 0) return null;
    const pick = candidates[0];
    this.data.equipmentLevels[pick.id] = (this.data.equipmentLevels[pick.id] ?? 0) + 1;
    this.data.stats.totalUpgrades += 1;
    this.scheduleSave();
    return pick.name;
  }

  public unlockOrSelectVenue(index: number): { changed: boolean; newlyUnlocked: boolean } {
    const venue = VENUES_CATALOG[index];
    if (!venue) return { changed: false, newlyUnlocked: false };
    if (index <= this.data.unlockedVenueIndex) {
      if (this.data.currentVenueIndex !== index) {
        this.data.currentVenueIndex = index;
        this.scheduleSave();
        return { changed: true, newlyUnlocked: false };
      }
      return { changed: false, newlyUnlocked: false };
    }
    if (index === this.data.unlockedVenueIndex + 1 && this.spendCoins(venue.unlockCoins)) {
      this.data.unlockedVenueIndex = index;
      this.data.currentVenueIndex = index;
      this.scheduleSave();
      return { changed: true, newlyUnlocked: true };
    }
    return { changed: false, newlyUnlocked: false };
  }

  // ---- Daily Barista Contracts (3 rotating micro-missions) ----
  public advanceContract(metric: DailyContractMetric, delta = 1): DailyContract | null {
    const today = getTodayDateKey();
    if (this.data.dailyContractsDate !== today) {
      this.data.dailyContractsDate = today;
      this.data.dailyContracts = generateDailyContracts(today, this.getCurrentVenue().incomeMultiplier);
    }
    let newlyCompleted: DailyContract | null = null;
    for (const c of this.data.dailyContracts) {
      if (c.metric === metric && !c.claimed && c.progress < c.target) {
        c.progress = Math.min(c.target, c.progress + delta);
        if (c.progress >= c.target) {
          newlyCompleted = c;
        }
      }
    }
    this.scheduleSave();
    return newlyCompleted;
  }

  public getClaimableContracts(): DailyContract[] {
    return this.data.dailyContracts.filter((c) => !c.claimed && c.progress >= c.target);
  }

  public claimContract(id: string): { coins: number; xp: number } | null {
    const c = this.data.dailyContracts.find((x) => x.id === id);
    if (!c || c.claimed || c.progress < c.target) return null;
    c.claimed = true;
    this.addCoins(c.rewardCoins);
    this.addAromaXp(c.rewardXp);
    this.scheduleSave();
    return { coins: c.rewardCoins, xp: c.rewardXp };
  }

  // ---- Daily Rewards ----
  public canClaimDailyReward(): boolean {
    return this.data.lastDailyClaimDate !== getTodayDateKey();
  }

  public getCurrentDailyReward() {
    return DAILY_REWARDS_CATALOG[this.data.dailyStreakDay % 7];
  }

  public claimDailyReward(multiplier = 1): { coins: number; aromaBoostMins: number } {
    const reward = this.getCurrentDailyReward();
    const venueScale = Math.max(1, Math.round(this.getCurrentVenue().incomeMultiplier));
    const coins = Math.round(reward.coins * venueScale * multiplier);
    this.addCoins(coins);
    if (reward.aromaBoostMins > 0) {
      this.activateVipRush(reward.aromaBoostMins * multiplier);
    }
    this.data.lastDailyClaimDate = getTodayDateKey();
    this.data.dailyStreakDay = (this.data.dailyStreakDay + 1) % 7;
    this.scheduleSave();
    return { coins, aromaBoostMins: reward.aromaBoostMins * multiplier };
  }

  // ---- Achievements ----
  public getAchievementProgress(metric: string): number {
    switch (metric) {
      case 'cupsServed': return this.data.stats.cupsServed;
      case 'perfectExtractions': return this.data.stats.perfectExtractions;
      case 'maxCombo': return this.data.stats.maxCombo;
      case 'drinksUnlocked': return this.getUnlockedDrinks().length;
      case 'venuesUnlocked': return this.data.unlockedVenueIndex + 1;
      case 'totalUpgrades': return this.data.stats.totalUpgrades;
      case 'totalCoinsEarned': return this.data.stats.totalCoinsEarned;
      case 'icedServed': return this.data.stats.icedServed;
      default: return 0;
    }
  }

  public getClaimableAchievements() {
    return ACHIEVEMENTS_CATALOG.filter(
      (a) => !this.data.claimedAchievements.includes(a.id) && this.getAchievementProgress(a.metric) >= a.target,
    );
  }

  public claimAchievement(id: string): number {
    const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
    if (!def || this.data.claimedAchievements.includes(id)) return 0;
    if (this.getAchievementProgress(def.metric) < def.target) return 0;
    this.data.claimedAchievements.push(id);
    this.addCoins(def.rewardCoins);
    this.scheduleSave();
    return def.rewardCoins;
  }
}
