import { Preferences } from '@capacitor/preferences';
import {
  ACHIEVEMENTS_CATALOG,
  DAILY_REWARDS_CATALOG,
  DRINKS_CATALOG,
  EQUIPMENT_CATALOG,
  VENUES_CATALOG,
  getEquipmentCost,
} from '../data/gameCatalog';

export type ThemeMode = 'light' | 'dark';

export interface SaveStats {
  cupsServed: number;
  perfectExtractions: number;
  perfectPours: number;
  icedServed: number;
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
  dailyStreakDay: number; // 0..6 index for next claim
  lastDailyClaimDate: string; // YYYY-MM-DD
  adsRemoved: boolean;
  onboardingCompleted: boolean;
  hasRatedApp: boolean;
  vipRushEndsAt: number; // timestamp ms
  stats: SaveStats;
  settings: SaveSettings;
}

const SAVE_KEY = 'velvet_coffee_house_save_v1';
const BACKUP_KEY = 'velvet_coffee_house_save_backup_v1';
const CURRENT_SCHEMA = 1;
const MAX_OFFLINE_SECONDS = 12 * 3600; // 12 hours generous cap

export function createDefaultSave(): GameSaveData {
  const equipmentLevels: Record<string, number> = {};
  for (const eq of EQUIPMENT_CATALOG) {
    equipmentLevels[eq.id] = 0;
  }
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
    adsRemoved: false,
    onboardingCompleted: false,
    hasRatedApp: false,
    vipRushEndsAt: 0,
    stats: {
      cupsServed: 0,
      perfectExtractions: 0,
      perfectPours: 0,
      icedServed: 0,
      maxCombo: 0,
      totalCoinsEarned: 45,
      totalUpgrades: 0,
      shiftsCompleted: 0,
    },
    settings: {
      theme: 'light', // F7 Standard: Default Light Mode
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

  const unlockedVenue = Math.min(
    VENUES_CATALOG.length - 1,
    Math.floor(safeNum(r.unlockedVenueIndex, 0, 0)),
  );
  const currentVenue = Math.min(
    unlockedVenue,
    Math.floor(safeNum(r.currentVenueIndex, 0, 0)),
  );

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
    adsRemoved: Boolean(r.adsRemoved),
    onboardingCompleted: Boolean(r.onboardingCompleted),
    hasRatedApp: Boolean(r.hasRatedApp),
    vipRushEndsAt: safeNum(r.vipRushEndsAt, 0, 0),
    stats: {
      cupsServed: Math.floor(safeNum(r.stats?.cupsServed, 0)),
      perfectExtractions: Math.floor(safeNum(r.stats?.perfectExtractions, 0)),
      perfectPours: Math.floor(safeNum(r.stats?.perfectPours, 0)),
      icedServed: Math.floor(safeNum(r.stats?.icedServed, 0)),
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

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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

    // 1. Try Capacitor native Preferences first
    try {
      const res = await Preferences.get({ key: SAVE_KEY });
      if (res.value) {
        loaded = sanitizeSave(JSON.parse(res.value));
      }
    } catch {
      // Fall back to localStorage below
    }

    // 2. Fallback to localStorage primary or backup slot
    if (!loaded) {
      for (const k of [SAVE_KEY, BACKUP_KEY]) {
        try {
          const raw = localStorage.getItem(k);
          if (raw) {
            loaded = sanitizeSave(JSON.parse(raw));
            break;
          }
        } catch {
          // Corrupt slot ignored, try backup
        }
      }
    }

    this.data = loaded ?? createDefaultSave();

    // Compute Offline Rewards from Cold Brew Tower + Express Bean Counter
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
      // Storage quota ignored gracefully
    }
    try {
      await Preferences.set({ key: SAVE_KEY, value: payload });
    } catch {
      // Web fallback already written
    }
  }

  // ---- Progression & Economy Helpers ----

  public getCurrentVenue() {
    return VENUES_CATALOG[this.data.currentVenueIndex] ?? VENUES_CATALOG[0];
  }

  public getPassiveCoinsPerMinute(): number {
    const towerLv = this.data.equipmentLevels['cold_brew_tower'] ?? 0;
    const convLv = this.data.equipmentLevels['ice_conveyor'] ?? 0;
    const venueBonus = this.getCurrentVenue().passiveBonus;
    // Even at level 0 after serving 1 cup, small bean counter drip keeps returning players delighted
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

  public computeCupPayout(basePrice: number, roast: 'light' | 'medium' | 'dark', qualityMult: number, comboMult: number): number {
    const venueMult = this.getCurrentVenue().incomeMultiplier;
    const emLv = this.data.equipmentLevels['espresso_machine'] ?? 0;
    const milkLv = this.data.equipmentLevels['milk_matcha_station'] ?? 0;
    const roastLv = this.data.equipmentLevels[`roast_${roast}`] ?? 0;
    const roastMult = 1 + roastLv * (roast === 'dark' ? 0.28 : 0.25);
    const equipMult = (1 + emLv * 0.18) * (1 + milkLv * 0.12);
    const vipMult = this.isVipRushActive() ? 2.0 : 1.0;
    return Math.max(5, Math.round(basePrice * venueMult * equipMult * roastMult * qualityMult * comboMult * vipMult));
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
    // Rewarded Ad: Instant Roaster/Station Upgrade on cheapest available upgrade!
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
