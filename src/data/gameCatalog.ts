/**
 * Roast & Pour: Velvet Coffee House 3D — Complete Game Catalog
 * 52 Specialty 100% Halal Drinks (mapped 1:1 to Blender vessels vessel_01..vessel_52 & Nano Banana icons),
 * 6 Equipment & Automation Upgrades + 3 Roast Profiles, 5 Iconic Cafe Venues, 16 Achievements, 7-Day Daily Rewards.
 */

export type DrinkCategory = 'espresso' | 'matcha_tea' | 'arabic_spiced' | 'cold_brew' | 'signature';
export type GarnishType = 'cocoa' | 'cardamom' | 'pistachio' | 'saffron' | 'cinnamon' | 'rose' | 'matcha_dust' | 'sesame';
export type RoastProfileId = 'light' | 'medium' | 'dark';

export interface DrinkRecipe {
  id: string;
  index: number; // 1..52
  name: string;
  category: DrinkCategory;
  vesselId: string; // vessel_01 .. vessel_52
  iconPath: string;
  unlockVenue: number; // 0..4
  unlockLevel: number; // barista level required
  basePrice: number;
  aromaXp: number;
  isIced: boolean;
  roast: RoastProfileId;
  // 3-strata liquid shader palette (hex strings)
  baseColor: string;   // bottom syrup / tea / coffee base
  midColor: string;    // espresso extraction / matcha swirl
  foamColor: string;   // microfoam / cream / velvet crema cap
  swirlIntensity: number; // 0.2..1.0
  garnish: GarnishType;
  garnishLabel: string;
  tastingNote: string;
}

export interface EquipmentDef {
  id: string;
  name: string;
  iconPath: string;
  category: 'station' | 'automation' | 'roast';
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  summary: string;
  effectLabel: (level: number) => string;
}

export interface VenueDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  iconPath: string;
  unlockCoins: number;
  incomeMultiplier: number;
  passiveBonus: number;
  description: string;
  // Visual 3D architecture accents
  counterTint: string;
  wallTint: string;
  accentBrass: string;
  sunWarmth: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  iconPath: string;
  rewardCoins: number;
  metric: 'cupsServed' | 'perfectExtractions' | 'maxCombo' | 'drinksUnlocked' | 'venuesUnlocked' | 'totalUpgrades' | 'totalCoinsEarned' | 'icedServed';
  target: number;
}

export interface DailyRewardDef {
  day: number; // 1..7
  title: string;
  coins: number;
  aromaBoostMins: number;
  iconPath: string;
}

export interface RoastLabBeanDef {
  id: string;
  name: string;
  origin: string;
  iconPath: string;
  costCoins: number;
  durationMins: number;
  profitMult: number;
  xpMult: number;
  targetCategories: DrinkCategory[];
  targetRoasts: RoastProfileId[];
  tastingProfile: string;
}

export const ROAST_LAB_CATALOG: RoastLabBeanDef[] = [
  {
    id: 'ethiopian_yirgacheffe',
    name: 'Ethiopian Yirgacheffe Lot',
    origin: 'Gedeb Highlands · Washed Light Roast',
    iconPath: './assets/icons/gear_01.png',
    costCoins: 140,
    durationMins: 10,
    profitMult: 1.30,
    xpMult: 1.30,
    targetCategories: ['cold_brew', 'espresso'],
    targetRoasts: ['light'],
    tastingProfile: 'Floral jasmine blossom, bergamot citrus clarity, and white peach honey elevating all Light Roast and Pour-Over cups by +30% profit & Aroma XP.',
  },
  {
    id: 'yemeni_matari',
    name: 'Yemeni Bani Matar Reserve',
    origin: 'Terraced Highlands · Natural Medium',
    iconPath: './assets/icons/gear_02.png',
    costCoins: 185,
    durationMins: 10,
    profitMult: 1.30,
    xpMult: 1.30,
    targetCategories: ['arabic_spiced', 'espresso'],
    targetRoasts: ['medium'],
    tastingProfile: 'Heirloom sun-dried Arabica with green cardamom spice, Medjool date sweetness, and dark cacao lifting Medium Roast & Arabic Qahwa orders by +30%.',
  },
  {
    id: 'sumatra_mandheling',
    name: 'Sumatra Mandheling Atelier',
    origin: 'Aceh Gayo · Velvet Dark Espresso',
    iconPath: './assets/icons/gear_03.png',
    costCoins: 220,
    durationMins: 10,
    profitMult: 1.35,
    xpMult: 1.30,
    targetCategories: ['espresso', 'signature'],
    targetRoasts: ['dark'],
    tastingProfile: 'Syrupy full-bodied Indonesian dark roast boasting cedar spice, glossy tiger crema, and roasted hazelnut lifting Dark Roast & Signature brews by +35%.',
  },
  {
    id: 'uji_ceremonial_matcha',
    name: 'Uji First-Harvest Tencha',
    origin: 'Kyoto Shade-Grown · Stone-Milled',
    iconPath: './assets/icons/gear_04.png',
    costCoins: 200,
    durationMins: 10,
    profitMult: 1.35,
    xpMult: 1.35,
    targetCategories: ['matcha_tea'],
    targetRoasts: ['light', 'medium'],
    tastingProfile: 'Vibrant emerald spring-harvest stone-milled ceremonial matcha with creamy umami sweetness boosting all Matcha & Botanical Tea earnings by +35%.',
  },
];

const RAW_DRINKS: Array<Omit<DrinkRecipe, 'index' | 'vesselId' | 'iconPath'>> = [
  // === 1-16: ESPRESSO & CLASSIC MILK COFFEES ===
  {
    id: 'single_espresso', name: 'Velvet Single Espresso', category: 'espresso',
    unlockVenue: 0, unlockLevel: 1, basePrice: 14, aromaXp: 12, isIced: false, roast: 'dark',
    baseColor: '#2B1409', midColor: '#5C2C14', foamColor: '#C88D48', swirlIntensity: 0.35,
    garnish: 'cocoa', garnishLabel: 'Cocoa Dust',
    tastingNote: 'Pure tiger-striped crema extracted at 9 bar with roasted hazelnut clarity and a lingering dark chocolate finish.'
  },
  {
    id: 'double_ristretto', name: 'Double Ristretto', category: 'espresso',
    unlockVenue: 0, unlockLevel: 1, basePrice: 18, aromaXp: 15, isIced: false, roast: 'dark',
    baseColor: '#1E0D05', midColor: '#4D220D', foamColor: '#BE7E3A', swirlIntensity: 0.4,
    garnish: 'cocoa', garnishLabel: 'Dark Cacao',
    tastingNote: 'Short, syrupy double pull concentrating caramel sweetness and toasted almond aromatics in warm stoneware.'
  },
  {
    id: 'fluted_cortado', name: 'Hinoki Cortado', category: 'espresso',
    unlockVenue: 0, unlockLevel: 1, basePrice: 22, aromaXp: 18, isIced: false, roast: 'medium',
    baseColor: '#4E2410', midColor: '#A66D42', foamColor: '#F3E5D0', swirlIntensity: 0.55,
    garnish: 'cinnamon', garnishLabel: 'Cinnamon Mist',
    tastingNote: 'Equal parts rich medium-roast espresso and silky warm milk poured cleanly into a fluted borosilicate glass.'
  },
  {
    id: 'flat_white', name: 'Nordic Flat White', category: 'espresso',
    unlockVenue: 0, unlockLevel: 1, basePrice: 25, aromaXp: 20, isIced: false, roast: 'medium',
    baseColor: '#562913', midColor: '#B88355', foamColor: '#FBF4E8', swirlIntensity: 0.72,
    garnish: 'cocoa', garnishLabel: 'Velvet Cocoa',
    tastingNote: 'Glossy microfoam folded seamlessly into double espresso for a supple, velvety texture from first sip to last.'
  },
  {
    id: 'velvet_latte', name: 'Velvet House Latte', category: 'espresso',
    unlockVenue: 0, unlockLevel: 1, basePrice: 28, aromaXp: 22, isIced: false, roast: 'medium',
    baseColor: '#7A4826', midColor: '#D4A87B', foamColor: '#FFF8EE', swirlIntensity: 0.80,
    garnish: 'cinnamon', garnishLabel: 'Ceylon Dust',
    tastingNote: 'Our signature sunlit morning latte layered with sweet steamed milk and golden caramel crema.'
  },
  {
    id: 'classic_cappuccino', name: 'Artisan Cappuccino', category: 'espresso',
    unlockVenue: 0, unlockLevel: 2, basePrice: 30, aromaXp: 24, isIced: false, roast: 'medium',
    baseColor: '#4B220F', midColor: '#B57B4C', foamColor: '#FFF9F0', swirlIntensity: 0.65,
    garnish: 'cocoa', garnishLabel: 'Dutch Cocoa',
    tastingNote: 'A domed cloud of airy steamed microfoam over vibrant espresso, crowned with fine Dutch cocoa.'
  },
  {
    id: 'honey_oat_latte', name: 'Honey Oat Latte', category: 'espresso',
    unlockVenue: 0, unlockLevel: 2, basePrice: 34, aromaXp: 28, isIced: false, roast: 'light',
    baseColor: '#D69A2D', midColor: '#8B5024', foamColor: '#F7EBD6', swirlIntensity: 0.78,
    garnish: 'cinnamon', garnishLabel: 'Raw Blossom',
    tastingNote: 'Golden raw wildflower honey folded under creamy barista oat milk and bright Ethiopian espresso.'
  },
  {
    id: 'caramel_macchiato', name: 'Caramel Macchiato', category: 'espresso',
    unlockVenue: 0, unlockLevel: 3, basePrice: 38, aromaXp: 30, isIced: false, roast: 'medium',
    baseColor: '#C97B29', midColor: '#F5E8D5', foamColor: '#85461E', swirlIntensity: 0.85,
    garnish: 'cocoa', garnishLabel: 'Caramel Crumb',
    tastingNote: 'Distinct strata of amber caramel, velvety milk, and freshly pulled espresso poured gracefully through the foam.'
  },
  {
    id: 'velvet_mocha', name: 'Velvet Dark Mocha', category: 'espresso',
    unlockVenue: 0, unlockLevel: 3, basePrice: 40, aromaXp: 32, isIced: false, roast: 'dark',
    baseColor: '#2E140B', midColor: '#69341D', foamColor: '#D9B699', swirlIntensity: 0.76,
    garnish: 'cocoa', garnishLabel: 'Cacao Nib Dust',
    tastingNote: 'Single-origin 72% dark cacao melted directly into hot espresso and crowned with silky chocolate microfoam.'
  },
  {
    id: 'hazelnut_praline', name: 'Hazelnut Praline Latte', category: 'espresso',
    unlockVenue: 0, unlockLevel: 4, basePrice: 42, aromaXp: 34, isIced: false, roast: 'medium',
    baseColor: '#8F5726', midColor: '#C99665', foamColor: '#FBF1E3', swirlIntensity: 0.74,
    garnish: 'pistachio', garnishLabel: 'Roasted Nut',
    tastingNote: 'Slow-caramelized Piedmont hazelnut praline swirled with glossy espresso and toasted oat cream.'
  },
  {
    id: 'vanilla_bean_breve', name: 'Vanilla Bean Breve', category: 'espresso',
    unlockVenue: 1, unlockLevel: 4, basePrice: 45, aromaXp: 36, isIced: false, roast: 'light',
    baseColor: '#DFC496', midColor: '#995E31', foamColor: '#FFF9EC', swirlIntensity: 0.70,
    garnish: 'cinnamon', garnishLabel: 'Vanilla Speck',
    tastingNote: 'Real Madagascar vanilla bean caviar infused into lush steamed cream and honeyed espresso.'
  },
  {
    id: 'cinnamon_dolce', name: 'Cinnamon Dolce Cup', category: 'espresso',
    unlockVenue: 1, unlockLevel: 5, basePrice: 46, aromaXp: 38, isIced: false, roast: 'medium',
    baseColor: '#8B4A1E', midColor: '#CC9462', foamColor: '#FAF0E0', swirlIntensity: 0.68,
    garnish: 'cinnamon', garnishLabel: 'Ceylon Bark',
    tastingNote: 'Warm brown-butter cinnamon reduction steeped with bright espresso and dusted with Ceylon spice.'
  },
  {
    id: 'brown_sugar_shaken', name: 'Brown Sugar Shaken Espresso', category: 'espresso',
    unlockVenue: 1, unlockLevel: 5, basePrice: 50, aromaXp: 42, isIced: true, roast: 'medium',
    baseColor: '#5C2C0F', midColor: '#BA7E43', foamColor: '#F6E7D1', swirlIntensity: 0.90,
    garnish: 'cinnamon', garnishLabel: 'Muscovado Mist',
    tastingNote: 'Double espresso vigorously chilled with dark Okinawa brown sugar over crystal ice and oat cream.'
  },
  {
    id: 'maple_pecan_latte', name: 'Maple Pecan Latte', category: 'espresso',
    unlockVenue: 1, unlockLevel: 6, basePrice: 52, aromaXp: 44, isIced: false, roast: 'medium',
    baseColor: '#9C5519', midColor: '#CE9B69', foamColor: '#FBF2E4', swirlIntensity: 0.72,
    garnish: 'cinnamon', garnishLabel: 'Pecan Spice',
    tastingNote: 'Pure amber maple reduction married with toasted pecan cream and velvety espresso crema.'
  },
  {
    id: 'classic_affogato', name: 'Velvet Vanilla Affogato', category: 'espresso',
    unlockVenue: 1, unlockLevel: 6, basePrice: 56, aromaXp: 48, isIced: true, roast: 'dark',
    baseColor: '#361708', midColor: '#8A4B22', foamColor: '#FFF7E2', swirlIntensity: 0.85,
    garnish: 'cocoa', garnishLabel: 'Espresso Cacao',
    tastingNote: 'Chilled artisanal vanilla bean cream slowly bathed in piping-hot dark espresso inside a fluted glass coupe.'
  },
  {
    id: 'pistachio_affogato', name: 'Pistachio Affogato', category: 'espresso',
    unlockVenue: 1, unlockLevel: 7, basePrice: 64, aromaXp: 54, isIced: true, roast: 'dark',
    baseColor: '#361708', midColor: '#789E54', foamColor: '#C5DC9C', swirlIntensity: 0.88,
    garnish: 'pistachio', garnishLabel: 'Crushed Pistachio',
    tastingNote: 'Roasted emerald Sicilian pistachio cream drenched in fresh tiger-striped espresso with nutty crunch.'
  },

  // === 17-32: ARABIC QAHWA, CEREMONIAL MATCHA & SPICED TEAS ===
  {
    id: 'cardamom_arabic_qahwa', name: 'Cardamom Arabic Coffee', category: 'arabic_spiced',
    unlockVenue: 0, unlockLevel: 2, basePrice: 36, aromaXp: 30, isIced: false, roast: 'light',
    baseColor: '#A67824', midColor: '#C79B3A', foamColor: '#E8CD78', swirlIntensity: 0.45,
    garnish: 'cardamom', garnishLabel: 'Green Cardamom',
    tastingNote: 'Lightly roasted golden Arabica simmered gently with crushed green cardamom pods, served warm in a porcelain finjan.'
  },
  {
    id: 'saffron_royal_qahwa', name: 'Saffron Royal Qahwa', category: 'arabic_spiced',
    unlockVenue: 1, unlockLevel: 5, basePrice: 54, aromaXp: 46, isIced: false, roast: 'light',
    baseColor: '#B87E16', midColor: '#DFA82E', foamColor: '#F5DA82', swirlIntensity: 0.50,
    garnish: 'saffron', garnishLabel: 'Crimson Saffron',
    tastingNote: 'Aromatic blonde Arabic coffee steeped with heirloom crimson saffron strands and highland cardamom.'
  },
  {
    id: 'ceremonial_hot_matcha', name: 'Ceremonial Hot Matcha', category: 'matcha_tea',
    unlockVenue: 0, unlockLevel: 2, basePrice: 38, aromaXp: 32, isIced: false, roast: 'light',
    baseColor: '#1E5222', midColor: '#3A8234', foamColor: '#6EB856', swirlIntensity: 0.82,
    garnish: 'matcha_dust', garnishLabel: 'Uji Matcha',
    tastingNote: 'First-harvest shade-grown Uji ceremonial matcha hand-whisked with bamboo chasen into jade microfoam.'
  },
  {
    id: 'ceremonial_iced_matcha', name: 'Ceremonial Iced Matcha', category: 'matcha_tea',
    unlockVenue: 0, unlockLevel: 3, basePrice: 44, aromaXp: 38, isIced: true, roast: 'light',
    baseColor: '#F5EFE1', midColor: '#4A963E', foamColor: '#2B6E2A', swirlIntensity: 0.92,
    garnish: 'matcha_dust', garnishLabel: 'Emerald Dust',
    tastingNote: 'Vibrant emerald ceremonial matcha floating delicately over chilled oat milk and glistening ice cubes.'
  },
  {
    id: 'strawberry_cream_matcha', name: 'Strawberry Cloud Matcha', category: 'matcha_tea',
    unlockVenue: 1, unlockLevel: 6, basePrice: 58, aromaXp: 48, isIced: true, roast: 'light',
    baseColor: '#D95D70', midColor: '#F6EEDF', foamColor: '#3E8A36', swirlIntensity: 0.90,
    garnish: 'matcha_dust', garnishLabel: 'Matcha Mist',
    tastingNote: 'Three vivid layers of house-macerated red berry compote, creamy milk, and hand-whisked ceremonial matcha.'
  },
  {
    id: 'coconut_cloud_matcha', name: 'Coconut Cloud Matcha', category: 'matcha_tea',
    unlockVenue: 1, unlockLevel: 7, basePrice: 60, aromaXp: 52, isIced: true, roast: 'light',
    baseColor: '#2D6E2D', midColor: '#56A448', foamColor: '#FCFAF5', swirlIntensity: 0.86,
    garnish: 'matcha_dust', garnishLabel: 'Toasted Matcha',
    tastingNote: 'Chilled ceremonial matcha poured over clear ice and crowned with a pillowy cloud of whipped coconut cream.'
  },
  {
    id: 'hojicha_roasted_latte', name: 'Hojicha Roasted Latte', category: 'matcha_tea',
    unlockVenue: 1, unlockLevel: 7, basePrice: 56, aromaXp: 48, isIced: false, roast: 'medium',
    baseColor: '#694225', midColor: '#A87A50', foamColor: '#EFE1CC', swirlIntensity: 0.74,
    garnish: 'cinnamon', garnishLabel: 'Roasted Leaf',
    tastingNote: 'Charcoal-roasted Kyoto green tea whisked into silky oat milk with warm notes of toasted chestnut and caramel.'
  },
  {
    id: 'genmaicha_honey_tea', name: 'Genmaicha Honey Infusion', category: 'matcha_tea',
    unlockVenue: 1, unlockLevel: 8, basePrice: 52, aromaXp: 44, isIced: false, roast: 'light',
    baseColor: '#9AA840', midColor: '#C4CE63', foamColor: '#E5EA9E', swirlIntensity: 0.40,
    garnish: 'cardamom', garnishLabel: 'Toasted Rice',
    tastingNote: 'Luminous Japanese green tea steeped with toasted brown rice kernels and a ribbon of blossom honey.'
  },
  {
    id: 'spiced_masala_chai', name: 'Spiced Artisanal Chai', category: 'arabic_spiced',
    unlockVenue: 0, unlockLevel: 3, basePrice: 36, aromaXp: 30, isIced: false, roast: 'medium',
    baseColor: '#7A421D', midColor: '#BD8454', foamColor: '#F6E7D3', swirlIntensity: 0.72,
    garnish: 'cardamom', garnishLabel: 'Chai Spice',
    tastingNote: 'Whole black Assam leaves brewed slowly with crushed green cardamom, ginger root, clove, and cinnamon bark.'
  },
  {
    id: 'dirty_chai_velvet', name: 'Dirty Chai Velvet', category: 'arabic_spiced',
    unlockVenue: 1, unlockLevel: 8, basePrice: 62, aromaXp: 54, isIced: false, roast: 'dark',
    baseColor: '#542611', midColor: '#B57948', foamColor: '#F5E4CD', swirlIntensity: 0.84,
    garnish: 'cinnamon', garnishLabel: 'Spiced Cacao',
    tastingNote: 'Our house spiced masala chai electrified by a freshly pulled velvet shot of dark-roast espresso.'
  },
  {
    id: 'saffron_milk_tea', name: 'Saffron Milk Tea', category: 'arabic_spiced',
    unlockVenue: 1, unlockLevel: 8, basePrice: 66, aromaXp: 56, isIced: false, roast: 'light',
    baseColor: '#C28222', midColor: '#E2B459', foamColor: '#FBF0CC', swirlIntensity: 0.76,
    garnish: 'saffron', garnishLabel: 'Saffron Threads',
    tastingNote: 'Silky simmered milk tea perfumed with golden Persian saffron strands and gentle cardamom warmth.'
  },
  {
    id: 'karak_cardamom_tea', name: 'Karak Cardamom Tea', category: 'arabic_spiced',
    unlockVenue: 1, unlockLevel: 9, basePrice: 58, aromaXp: 50, isIced: false, roast: 'medium',
    baseColor: '#8C4E1C', midColor: '#C98A49', foamColor: '#F2D8B3', swirlIntensity: 0.68,
    garnish: 'cardamom', garnishLabel: 'Crushed Cardamom',
    tastingNote: 'Rich caramelized black tea reduced with velvety evaporated milk and aromatic green cardamom.'
  },
  {
    id: 'rose_pistachio_milk', name: 'Rose Pistachio Velvet', category: 'arabic_spiced',
    unlockVenue: 2, unlockLevel: 10, basePrice: 74, aromaXp: 64, isIced: true, roast: 'light',
    baseColor: '#E092A4', midColor: '#F4C6CF', foamColor: '#FFF5F6', swirlIntensity: 0.80,
    garnish: 'pistachio', garnishLabel: 'Pistachio & Rose',
    tastingNote: 'Chilled Damascus rose-petal milk lightly sweetened and crowned with crushed emerald pistachios.'
  },
  {
    id: 'turkish_cezve_coffee', name: 'Copper Cezve Coffee', category: 'arabic_spiced',
    unlockVenue: 2, unlockLevel: 10, basePrice: 72, aromaXp: 62, isIced: false, roast: 'dark',
    baseColor: '#1F0D05', midColor: '#4A2411', foamColor: '#9C6A3E', swirlIntensity: 0.42,
    garnish: 'cardamom', garnishLabel: 'Fine Cardamom',
    tastingNote: 'Extra-finely ground Arabica raised slowly in a hammered copper cezve until thick velvety foam rises.'
  },
  {
    id: 'moroccan_mint_tea', name: 'Moroccan Mint Glass', category: 'matcha_tea',
    unlockVenue: 2, unlockLevel: 11, basePrice: 68, aromaXp: 58, isIced: false, roast: 'light',
    baseColor: '#A68824', midColor: '#C9B244', foamColor: '#EFE4A8', swirlIntensity: 0.35,
    garnish: 'matcha_dust', garnishLabel: 'Fresh Mint',
    tastingNote: 'High-poured gunpowder green tea bright with fresh garden spearmint leaves and delicate frothy crown.'
  },
  {
    id: 'hibiscus_berry_infusion', name: 'Ruby Hibiscus Cooler', category: 'matcha_tea',
    unlockVenue: 2, unlockLevel: 11, basePrice: 70, aromaXp: 60, isIced: true, roast: 'light',
    baseColor: '#7A0E24', midColor: '#B81F3D', foamColor: '#E86B82', swirlIntensity: 0.60,
    garnish: 'rose', garnishLabel: 'Hibiscus Petal',
    tastingNote: 'Jewel-toned steeped crimson hibiscus calyxes shaken over clear ice with tart orchard berries.'
  },

  // === 33-48: COLD BREW, POUR-OVER & SIGNATURE CREATIONS ===
  {
    id: 'rose_vanilla_cold_brew', name: 'Rose-Vanilla Cold Brew', category: 'cold_brew',
    unlockVenue: 1, unlockLevel: 6, basePrice: 64, aromaXp: 54, isIced: true, roast: 'medium',
    baseColor: '#2B140A', midColor: '#753E24', foamColor: '#F7DFDF', swirlIntensity: 0.88,
    garnish: 'rose', garnishLabel: 'Rose Petal',
    tastingNote: '18-hour slow-steeped cold brew kissed with organic Damascus rosewater and billowing vanilla bean cold foam.'
  },
  {
    id: 'kyoto_slow_drip', name: 'Kyoto Slow-Drip Reserve', category: 'cold_brew',
    unlockVenue: 2, unlockLevel: 12, basePrice: 84, aromaXp: 72, isIced: true, roast: 'light',
    baseColor: '#240E06', midColor: '#662A14', foamColor: '#A85F36', swirlIntensity: 0.45,
    garnish: 'cocoa', garnishLabel: 'Single Origin',
    tastingNote: 'Ice-water drop-by-drop tower extraction yielding winey stone-fruit clarity without a hint of bitterness.'
  },
  {
    id: 'citrus_espresso_tonic', name: 'Citrus Espresso Tonic', category: 'cold_brew',
    unlockVenue: 2, unlockLevel: 12, basePrice: 80, aromaXp: 68, isIced: true, roast: 'light',
    baseColor: '#E6D690', midColor: '#9C5824', foamColor: '#4A200C', swirlIntensity: 0.85,
    garnish: 'cinnamon', garnishLabel: 'Citrus Zest',
    tastingNote: 'Effervescent botanical tonic water chilled over crystal ice and topped with a bright single-origin espresso float.'
  },
  {
    id: 'salted_caramel_cold_foam', name: 'Salted Caramel Cold Foam', category: 'cold_brew',
    unlockVenue: 2, unlockLevel: 13, basePrice: 82, aromaXp: 70, isIced: true, roast: 'dark',
    baseColor: '#261107', midColor: '#6B381B', foamColor: '#E8BC84', swirlIntensity: 0.86,
    garnish: 'cocoa', garnishLabel: 'Sea Salt Caramel',
    tastingNote: 'Velvety dark cold brew crowned by a thick cascade of fleur-de-sel caramel cream.'
  },
  {
    id: 'coconut_cold_brew', name: 'Coconut Cream Cold Brew', category: 'cold_brew',
    unlockVenue: 2, unlockLevel: 13, basePrice: 78, aromaXp: 66, isIced: true, roast: 'medium',
    baseColor: '#2A1409', midColor: '#7A4C30', foamColor: '#FAF5EB', swirlIntensity: 0.90,
    garnish: 'cocoa', garnishLabel: 'Coconut Mist',
    tastingNote: 'Silky pressed coconut cream cascading in ribbons through dark chocolatey cold-drip coffee.'
  },
  {
    id: 'iced_white_mocha', name: 'Iced Ivory Velvet Mocha', category: 'cold_brew',
    unlockVenue: 2, unlockLevel: 14, basePrice: 86, aromaXp: 74, isIced: true, roast: 'medium',
    baseColor: '#F5E9D3', midColor: '#A66D3E', foamColor: '#FFFBF2', swirlIntensity: 0.88,
    garnish: 'cocoa', garnishLabel: 'Ivory Cocoa',
    tastingNote: 'Pure halal cocoa-butter white ganache swirled over chilled milk, ice cubes, and double espresso.'
  },
  {
    id: 'ethiopian_v60', name: 'Ethiopian Yirgacheffe V60', category: 'cold_brew',
    unlockVenue: 2, unlockLevel: 14, basePrice: 90, aromaXp: 78, isIced: false, roast: 'light',
    baseColor: '#4A1E0B', midColor: '#8C431C', foamColor: '#C47B46', swirlIntensity: 0.35,
    garnish: 'rose', garnishLabel: 'Jasmine Bloom',
    tastingNote: 'Hand-poured spiral bloom revealing jasmine blossom, bergamot tea clarity, and white peach sweetness.'
  },
  {
    id: 'geisha_floral_chemex', name: 'Geisha Floral Chemex', category: 'cold_brew',
    unlockVenue: 3, unlockLevel: 15, basePrice: 112, aromaXp: 95, isIced: false, roast: 'light',
    baseColor: '#59270D', midColor: '#A85B27', foamColor: '#D69658', swirlIntensity: 0.38,
    garnish: 'rose', garnishLabel: 'Floral Bloom',
    tastingNote: 'Rare high-elevation Geisha microlot filtered cleanly through bonded paper for honeyed orange-blossom purity.'
  },
  {
    id: 'yemeni_mocha_pourover', name: 'Yemeni Matari Pour-Over', category: 'signature',
    unlockVenue: 3, unlockLevel: 16, basePrice: 118, aromaXp: 100, isIced: false, roast: 'medium',
    baseColor: '#361507', midColor: '#753314', foamColor: '#BA7642', swirlIntensity: 0.42,
    garnish: 'cardamom', garnishLabel: 'Mocha Spice',
    tastingNote: 'Ancient terraced Yemeni heirloom beans hand-poured for wild dried-fig richness and warm cardamom cocoa notes.'
  },
  {
    id: 'sumatra_mandheling', name: 'Sumatra Mandheling Press', category: 'signature',
    unlockVenue: 3, unlockLevel: 16, basePrice: 104, aromaXp: 88, isIced: false, roast: 'dark',
    baseColor: '#240E05', midColor: '#592912', foamColor: '#A66B3E', swirlIntensity: 0.48,
    garnish: 'cocoa', garnishLabel: 'Cedar Cacao',
    tastingNote: 'Full-bodied Indonesian immersion brew boasting velvety cedar spice, dark cacao, and plush syrupy crema.'
  },
  {
    id: 'almond_fig_latte', name: 'Almond & Fig Velvet Latte', category: 'signature',
    unlockVenue: 3, unlockLevel: 17, basePrice: 114, aromaXp: 96, isIced: false, roast: 'medium',
    baseColor: '#7E4638', midColor: '#C49576', foamColor: '#F7EBDC', swirlIntensity: 0.78,
    garnish: 'pistachio', garnishLabel: 'Fig & Almond',
    tastingNote: 'Slow-roasted orchard fig reduction paired with house-pressed almond milk and smooth espresso.'
  },
  {
    id: 'date_syrup_qahwa_latte', name: 'Medjool Date Qahwa Latte', category: 'signature',
    unlockVenue: 3, unlockLevel: 17, basePrice: 120, aromaXp: 104, isIced: true, roast: 'medium',
    baseColor: '#6E3512', midColor: '#C28A4E', foamColor: '#F7E7CE', swirlIntensity: 0.88,
    garnish: 'cardamom', garnishLabel: 'Date & Cardamom',
    tastingNote: 'Lustrous amber Medjool date nectar layered with chilled milk, aromatic cardamom, and velvety espresso.'
  },
  {
    id: 'black_sesame_velvet', name: 'Black Sesame Velvet Latte', category: 'signature',
    unlockVenue: 3, unlockLevel: 18, basePrice: 126, aromaXp: 110, isIced: false, roast: 'dark',
    baseColor: '#2E2B29', midColor: '#6E6863', foamColor: '#D6D0C9', swirlIntensity: 0.92,
    garnish: 'sesame', garnishLabel: 'Roasted Sesame',
    tastingNote: 'Stone-ground roasted Japanese kuro-goma paste whisked into dramatic silver-charcoal latte microfoam.'
  },
  {
    id: 'halal_tiramisu_latte', name: 'Artisan Tiramisu Cream Latte', category: 'signature',
    unlockVenue: 3, unlockLevel: 19, basePrice: 134, aromaXp: 118, isIced: true, roast: 'dark',
    baseColor: '#36180A', midColor: '#A8744B', foamColor: '#FFF6E3', swirlIntensity: 0.86,
    garnish: 'cocoa', garnishLabel: 'Mascarpone Cocoa',
    tastingNote: '100% alcohol-free whipped mascarpone vanilla cloud floating atop chilled double espresso and Dutch cocoa.'
  },
  {
    id: 'tahini_honey_latte', name: 'Tahini Blossom Latte', category: 'signature',
    unlockVenue: 4, unlockLevel: 20, basePrice: 145, aromaXp: 126, isIced: false, roast: 'medium',
    baseColor: '#B88B44', midColor: '#D4AF72', foamColor: '#FAF0DC', swirlIntensity: 0.80,
    garnish: 'sesame', garnishLabel: 'Golden Sesame',
    tastingNote: 'Silky roasted Levantine sesame tahini harmonized with raw acacia honey and golden espresso.'
  },
  {
    id: 'orange_blossom_cold_brew', name: 'Orange Blossom Cold Brew', category: 'signature',
    unlockVenue: 4, unlockLevel: 21, basePrice: 152, aromaXp: 134, isIced: true, roast: 'light',
    baseColor: '#38190A', midColor: '#995221', foamColor: '#F5DEC0', swirlIntensity: 0.84,
    garnish: 'rose', garnishLabel: 'Neroli Mist',
    tastingNote: 'Luminous cold-extracted citrus-note roast perfumed with distilled orange blossom water over crystal ice.'
  },

  // === 49-52: FLAGSHIP BONUS SIGNATURES ===
  {
    id: 'lavender_oat_latte', name: 'Lavender Oat Velvet', category: 'signature',
    unlockVenue: 4, unlockLevel: 22, basePrice: 162, aromaXp: 142, isIced: false, roast: 'light',
    baseColor: '#8E78A8', midColor: '#C4B3D6', foamColor: '#F5EFFA', swirlIntensity: 0.82,
    garnish: 'rose', garnishLabel: 'Culinary Lavender',
    tastingNote: 'Gentle floral culinary lavender steeped into creamy steamed oat milk and delicate blonde espresso.'
  },
  {
    id: 'pandan_coconut_espresso', name: 'Pandan Coconut Espresso', category: 'signature',
    unlockVenue: 4, unlockLevel: 23, basePrice: 175, aromaXp: 155, isIced: true, roast: 'medium',
    baseColor: '#3A8F4A', midColor: '#F4F0E1', foamColor: '#4F2410', swirlIntensity: 0.94,
    garnish: 'pistachio', garnishLabel: 'Pandan Leaf',
    tastingNote: 'Fragrant emerald pandan nectar layered with cold coconut milk and topped with rich velvet espresso.'
  },
  {
    id: 'ginger_turmeric_golden', name: 'Golden Turmeric Ginger Cup', category: 'arabic_spiced',
    unlockVenue: 4, unlockLevel: 24, basePrice: 185, aromaXp: 165, isIced: false, roast: 'light',
    baseColor: '#C97B12', midColor: '#E8A829', foamColor: '#FCE08A', swirlIntensity: 0.78,
    garnish: 'saffron', garnishLabel: 'Golden Spice',
    tastingNote: 'Radiant heirloom turmeric root, fresh ginger juice, and cracked black pepper steamed into oat cream.'
  },
  {
    id: 'smoked_cinnamon_cold_brew', name: 'Flagship Smoked Cinnamon Brew', category: 'signature',
    unlockVenue: 4, unlockLevel: 25, basePrice: 210, aromaXp: 190, isIced: true, roast: 'dark',
    baseColor: '#261006', midColor: '#8A461C', foamColor: '#DFB687', swirlIntensity: 0.90,
    garnish: 'cinnamon', garnishLabel: 'Smoked Bark',
    tastingNote: 'Our grand flagship reserve cold brew infused with toasted Ceylon cinnamon smoke and velvet caramel foam.'
  },
];

function pickAuthenticVesselId(d: Omit<DrinkRecipe, 'index' | 'vesselId' | 'iconPath'>, i: number): string {
  const idLower = d.id.toLowerCase();
  // Guaranteed transparent borosilicate glass for EVERY iced beverage so crystal ice & layers gleam cleanly!
  if (d.isIced) {
    if (idLower.includes('affogato')) return ['vessel_14', 'vessel_32', 'vessel_50'][i % 3];
    if (d.category === 'matcha_tea') return ['vessel_11', 'vessel_29', 'vessel_47', 'vessel_12'][i % 4];
    if (d.category === 'cold_brew') return ['vessel_15', 'vessel_33', 'vessel_18', 'vessel_36', 'vessel_30'][i % 5];
    return ['vessel_07', 'vessel_08', 'vessel_12', 'vessel_25', 'vessel_26', 'vessel_43', 'vessel_44', 'vessel_48'][i % 8];
  }
  // Authentic cultural vessels for hot specialty brews
  if (idLower.includes('qahwa')) return ['vessel_09', 'vessel_27', 'vessel_45'][i % 3];
  if (idLower.includes('matcha')) return ['vessel_10', 'vessel_28', 'vessel_46'][i % 3];
  if (d.category === 'matcha_tea' || d.category === 'arabic_spiced') return ['vessel_13', 'vessel_31', 'vessel_49', 'vessel_17', 'vessel_35'][i % 5];
  if (d.category === 'cold_brew') return ['vessel_16', 'vessel_34', 'vessel_52'][i % 3];
  // Espresso & Hot Lattes (exact 1:1 authentic vessel match to ticket icons!)
  if (i === 0) return 'vessel_01'; // Velvet Single Espresso -> demitasse + saucer
  if (i === 1) return 'vessel_02'; // Double Ristretto -> ristretto stoneware + saucer
  if (i === 2) return 'vessel_03'; // Hinoki Cortado -> fluted borosilicate cortado glass
  if (i === 3) return 'vessel_04'; // Nordic Flat White -> wide ceramic flat white cup + saucer
  if (i === 4) return 'vessel_05'; // Velvet House Latte -> velvet latte ceramic mug
  if (i === 5) return 'vessel_06'; // Artisan Cappuccino -> tulip ceramic cappuccino cup + saucer
  return ['vessel_04', 'vessel_05', 'vessel_06', 'vessel_07', 'vessel_22', 'vessel_23', 'vessel_24', 'vessel_40', 'vessel_41', 'vessel_42'][i % 10];
}

export const DRINKS_CATALOG: DrinkRecipe[] = RAW_DRINKS.map((d, i) => ({
  ...d,
  index: i + 1,
  vesselId: pickAuthenticVesselId(d, i),
  iconPath: `./assets/icons/drink_${String(i + 1).padStart(2, '0')}.png`,
}));

export interface BarDecorDef {
  id: string;
  slot: 'counter' | 'ceramic';
  name: string;
  subtitle: string;
  hexColor: string;
  costCoins: number;
  iconPath: string;
}

export const BAR_DECOR_CATALOG: BarDecorDef[] = [
  { id: 'counter_hinoki', slot: 'counter', name: 'Sunlit Hinoki Cypress', subtitle: 'Signature Japanese natural pale timber', hexColor: '#F5EFE6', costCoins: 0, iconPath: './assets/icons/venue_01.png' },
  { id: 'counter_cedar', slot: 'counter', name: 'Smoked Kyoto Cedar', subtitle: 'Warm roasted cedar architectural finish', hexColor: '#BFA07E', costCoins: 650, iconPath: './assets/icons/venue_02.png' },
  { id: 'counter_travertine', slot: 'counter', name: 'Coastal Travertine', subtitle: 'Honed Mediterranean limestone bar slab', hexColor: '#EAE4D8', costCoins: 2400, iconPath: './assets/icons/venue_04.png' },
  { id: 'counter_marble', slot: 'counter', name: 'Velvet Cream Marble', subtitle: 'Gallery-grade polished roastery stone', hexColor: '#F7F3EC', costCoins: 6800, iconPath: './assets/icons/venue_05.png' },
  { id: 'ceramic_ivory', slot: 'ceramic', name: 'Speckled Ivory', subtitle: 'Classic matte handmade stoneware glaze', hexColor: '#FFFFFF', costCoins: 0, iconPath: './assets/icons/drink_01.png' },
  { id: 'ceramic_sage', slot: 'ceramic', name: 'Uji Ceremonial Sage', subtitle: 'Muted celadon green Kyoto kiln glaze', hexColor: '#B2C4A8', costCoins: 550, iconPath: './assets/icons/drink_19.png' },
  { id: 'ceramic_terracotta', slot: 'ceramic', name: 'Kiln Terracotta Clay', subtitle: 'Warm unglazed mineral clay finish', hexColor: '#C98A6B', costCoins: 1850, iconPath: './assets/icons/drink_17.png' },
  { id: 'ceramic_obsidian', slot: 'ceramic', name: 'Matte Slate Stoneware', subtitle: 'Minimalist dark Nordic porcelain glaze', hexColor: '#4B4642', costCoins: 4600, iconPath: './assets/icons/drink_02.png' },
];

export const EQUIPMENT_CATALOG: EquipmentDef[] = [
  {
    id: 'espresso_machine',
    name: 'Dual-Boiler Brass Machine',
    iconPath: './assets/icons/gear_05.png',
    category: 'station',
    baseCost: 110,
    costGrowth: 1.72,
    maxLevel: 12,
    summary: 'Precision PID pressure control widens the Velvet Crema Zone and boosts cup tips.',
    effectLabel: (lv) => `+${lv * 16}% Cup Value · +${Math.min(45, lv * 4)}% Zone`,
  },
  {
    id: 'burr_grinder',
    name: 'Precision Burr Grinder',
    iconPath: './assets/icons/gear_06.png',
    category: 'station',
    baseCost: 85,
    costGrowth: 1.68,
    maxLevel: 12,
    summary: 'Titanium conical burrs accelerate bean grinding and unlock richer aroma XP.',
    effectLabel: (lv) => `+${lv * 14}% Grind Speed · +${lv * 15}% Aroma XP`,
  },
  {
    id: 'milk_matcha_station',
    name: 'Auto Frother & Matcha Whisk',
    iconPath: './assets/icons/gear_07.png',
    category: 'station',
    baseCost: 145,
    costGrowth: 1.74,
    maxLevel: 12,
    summary: 'Silky microfoam precision increases layered pour speed and Golden Flow combo gain.',
    effectLabel: (lv) => `+${lv * 14}% Pour Smoothness · +${lv * 11}% Tips`,
  },
  {
    id: 'cold_brew_tower',
    name: 'Multi-Drip Cold Brew Tower',
    iconPath: './assets/icons/gear_09.png',
    category: 'automation',
    baseCost: 195,
    costGrowth: 1.78,
    maxLevel: 15,
    summary: 'Drips specialty Kyoto reserve continuously for passive online & Offline Rewards.',
    effectLabel: (lv) => `+${Math.round(lv * 16)} Coins / min (Offline Active)`,
  },
  {
    id: 'ice_conveyor',
    name: 'Ice Crusher & Express Conveyor',
    iconPath: './assets/icons/gear_10.png',
    category: 'automation',
    baseCost: 270,
    costGrowth: 1.82,
    maxLevel: 12,
    summary: 'Rapid crystal ice dispenser and brass counter conveyor for automated Bean Counter sales.',
    effectLabel: (lv) => `+${Math.round(lv * 24)} Passive / min · Auto-Slide`,
  },
  {
    id: 'roast_light',
    name: 'Light Roast Floral Profile',
    iconPath: './assets/icons/gear_01.png',
    category: 'roast',
    baseCost: 160,
    costGrowth: 1.76,
    maxLevel: 10,
    summary: 'Elevates Ethiopian, Arabic Qahwa, Ceremonial Matcha, and floral pour-over earnings.',
    effectLabel: (lv) => `+${lv * 20}% Light Roast & Tea Profit`,
  },
  {
    id: 'roast_medium',
    name: 'Medium Velvet Roast Profile',
    iconPath: './assets/icons/gear_02.png',
    category: 'roast',
    baseCost: 185,
    costGrowth: 1.76,
    maxLevel: 10,
    summary: 'Perfects honey, caramel, oat latte, and spiced chai caramelized sweetness.',
    effectLabel: (lv) => `+${lv * 20}% Medium Roast Profit`,
  },
  {
    id: 'roast_dark',
    name: 'Dark Espresso Roast Profile',
    iconPath: './assets/icons/gear_03.png',
    category: 'roast',
    baseCost: 215,
    costGrowth: 1.78,
    maxLevel: 10,
    summary: 'Deepens tiger crema intensity for ristretto, mocha, affogato, and signature dark brews.',
    effectLabel: (lv) => `+${lv * 22}% Dark Roast Profit`,
  },
];

export const VENUES_CATALOG: VenueDef[] = [
  {
    id: 'corner_kiosk',
    index: 0,
    name: 'Minimalist Corner Kiosk',
    subtitle: 'Sunlit Hinoki Street Bar',
    iconPath: './assets/icons/venue_01.png',
    unlockCoins: 0,
    incomeMultiplier: 1.0,
    passiveBonus: 1.0,
    description: 'An intimate sunlit pale-hinoki coffee counter where single-origin espresso and matcha craft begin.',
    counterTint: '#E5CFAF',
    wallTint: '#F4EDE1',
    accentBrass: '#D8A64A',
    sunWarmth: 1.0,
  },
  {
    id: 'hinoki_tea_house',
    index: 1,
    name: 'Sunlit Hinoki Tea House',
    subtitle: 'Kyoto Bamboo & Matcha Sanctuary',
    iconPath: './assets/icons/venue_02.png',
    unlockCoins: 1250,
    incomeMultiplier: 2.0,
    passiveBonus: 1.9,
    description: 'Warm cypress slatted screens filter tranquil morning sunbeams across hand-thrown chawan bowls and brass kettles.',
    counterTint: '#DFC39B',
    wallTint: '#EFE7D8',
    accentBrass: '#CFA045',
    sunWarmth: 1.12,
  },
  {
    id: 'botanical_glasshouse',
    index: 2,
    name: 'Botanical Glasshouse Roastery',
    subtitle: 'Arched Conservatory & Cold-Drip Lab',
    iconPath: './assets/icons/venue_03.png',
    unlockCoins: 5200,
    incomeMultiplier: 4.0,
    passiveBonus: 3.6,
    description: 'An airy architectural glass conservatory lined with verdant foliage, multi-drip cold brew towers, and pour-over bars.',
    counterTint: '#D8C2A2',
    wallTint: '#E8EEE6',
    accentBrass: '#DDA944',
    sunWarmth: 1.05,
  },
  {
    id: 'coastal_terrace',
    index: 3,
    name: 'Coastal Terrace Bar',
    subtitle: 'Travertine Stone & Sea-Breeze Louvers',
    iconPath: './assets/icons/venue_04.png',
    unlockCoins: 18500,
    incomeMultiplier: 7.5,
    passiveBonus: 7.0,
    description: 'Sun-bleached travertine stone counters and breezy coastal slats framing rare Geisha and Yemeni heirloom pours.',
    counterTint: '#EAE0D0',
    wallTint: '#F3F2EC',
    accentBrass: '#E2B452',
    sunWarmth: 1.18,
  },
  {
    id: 'grand_flagship',
    index: 4,
    name: 'Grand 3-Floor Flagship Roastery',
    subtitle: 'Velvet Coffee House Atelier',
    iconPath: './assets/icons/venue_05.png',
    unlockCoins: 68000,
    incomeMultiplier: 15.0,
    passiveBonus: 14.0,
    description: 'The pinnacle three-level architectural roastery gleaming with brushed brass chandeliers, marble accents, and bespoke vessels.',
    counterTint: '#EADCC6',
    wallTint: '#F6F0E4',
    accentBrass: '#F0BD52',
    sunWarmth: 1.24,
  },
];

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  { id: 'first_pour', title: 'First Velvet Pour', description: 'Craft and serve your very first specialty cup.', iconPath: './assets/icons/drink_01.png', rewardCoins: 50, metric: 'cupsServed', target: 1 },
  { id: 'morning_shift', title: 'Morning Regulars', description: 'Serve 10 handcrafted cups at the bar.', iconPath: './assets/icons/drink_05.png', rewardCoins: 140, metric: 'cupsServed', target: 10 },
  { id: 'artisan_barista', title: 'Artisan Barista', description: 'Serve 35 handcrafted specialty beverages.', iconPath: './assets/icons/drink_20.png', rewardCoins: 420, metric: 'cupsServed', target: 35 },
  { id: 'master_roaster', title: 'Master of the Bar', description: 'Serve 100 specialty cups across all venues.', iconPath: './assets/icons/drink_52.png', rewardCoins: 1500, metric: 'cupsServed', target: 100 },
  { id: 'crema_initiate', title: 'Velvet Crema Touch', description: 'Hit 5 precision Velvet Crema extractions.', iconPath: './assets/icons/gear_05.png', rewardCoins: 120, metric: 'perfectExtractions', target: 5 },
  { id: 'crema_virtuoso', title: '9-Bar Virtuoso', description: 'Nail 25 precision Velvet Crema extractions.', iconPath: './assets/icons/gear_02.png', rewardCoins: 550, metric: 'perfectExtractions', target: 25 },
  { id: 'golden_flow_3', title: 'Golden Flow Spark', description: 'Reach a 3x Barista Flow combo streak.', iconPath: './assets/icons/gear_12.png', rewardCoins: 180, metric: 'maxCombo', target: 3 },
  { id: 'golden_flow_5', title: 'Golden Crema Flow', description: 'Reach the maximum 5x Barista Flow multiplier.', iconPath: './assets/icons/gear_14.png', rewardCoins: 650, metric: 'maxCombo', target: 5 },
  { id: 'iced_craft', title: 'Crystal Ice Crafter', description: 'Serve 8 iced lattes, matchas, or cold brews.', iconPath: './assets/icons/gear_10.png', rewardCoins: 240, metric: 'icedServed', target: 8 },
  { id: 'gear_collector', title: 'Brass & Hinoki Workshop', description: 'Complete 5 equipment or roast upgrades.', iconPath: './assets/icons/gear_06.png', rewardCoins: 250, metric: 'totalUpgrades', target: 5 },
  { id: 'gear_master', title: 'Flagship Automation', description: 'Complete 20 equipment or roast upgrades.', iconPath: './assets/icons/gear_09.png', rewardCoins: 1100, metric: 'totalUpgrades', target: 20 },
  { id: 'tea_house', title: 'Hinoki Tea House', description: 'Expand to the Sunlit Hinoki Tea House venue.', iconPath: './assets/icons/venue_02.png', rewardCoins: 350, metric: 'venuesUnlocked', target: 2 },
  { id: 'glasshouse', title: 'Botanical Conservatory', description: 'Expand to the Botanical Glasshouse Roastery.', iconPath: './assets/icons/venue_03.png', rewardCoins: 900, metric: 'venuesUnlocked', target: 3 },
  { id: 'flagship_owner', title: 'Velvet Flagship Atelier', description: 'Unlock the Grand 3-Floor Flagship Roastery.', iconPath: './assets/icons/venue_05.png', rewardCoins: 5000, metric: 'venuesUnlocked', target: 5 },
  { id: 'coin_1k', title: 'Thriving Counter', description: 'Earn 1,000 cumulative café coins.', iconPath: './assets/icons/gear_12.png', rewardCoins: 200, metric: 'totalCoinsEarned', target: 1000 },
  { id: 'coin_25k', title: 'Specialty Empire', description: 'Earn 25,000 cumulative café coins.', iconPath: './assets/icons/gear_15.png', rewardCoins: 2500, metric: 'totalCoinsEarned', target: 25000 },
];

export const DAILY_REWARDS_CATALOG: DailyRewardDef[] = [
  { day: 1, title: 'Morning Beans', coins: 120, aromaBoostMins: 0, iconPath: './assets/icons/gear_01.png' },
  { day: 2, title: 'Cardamom Reserve', coins: 220, aromaBoostMins: 0, iconPath: './assets/icons/gear_13.png' },
  { day: 3, title: 'Ceremonial Tin', coins: 380, aromaBoostMins: 5, iconPath: './assets/icons/gear_04.png' },
  { day: 4, title: 'Wildflower Honey', coins: 560, aromaBoostMins: 0, iconPath: './assets/icons/gear_15.png' },
  { day: 5, title: 'Crimson Saffron', coins: 850, aromaBoostMins: 10, iconPath: './assets/icons/gear_14.png' },
  { day: 6, title: 'Brass Medallion', coins: 1250, aromaBoostMins: 0, iconPath: './assets/icons/gear_12.png' },
  { day: 7, title: 'Flagship Golden Chest', coins: 2400, aromaBoostMins: 20, iconPath: './assets/icons/venue_05.png' },
];

export function getEquipmentCost(def: EquipmentDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(def.costGrowth, currentLevel));
}
