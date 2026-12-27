# Roast & Pour: Velvet Coffee House 3D

**Flagship Android Portrait 3D Hypercasual Specialty Coffee, Arabic Qahwa & Ceremonial Matcha Barista Simulation** — engineered by **F7 Developer** using **Blender 5.3 Cycles PBR/AO Bake**, **Three.js (WebGL2)**, **Nano Banana 3 Custom Artisanal GUI**, and **Capacitor Android** (APK + Google Play AAB).

---

## Visual #1 Craft Pipeline

- **Default Light Mode (Sunlit Japanese–Nordic Bar):** Pale hinoki cypress wood counters, handmade matte-white ceramic cups, gleaming brushed-brass dual-group espresso machine with polished copper boiler dome, borosilicate pour-over carafes, vibrant emerald ceremonial matcha swirls, and warm dappled sunlight through slatted hinoki blinds.
- **Cozy Dark Mode (Theme Settings):** Rainy evening specialty coffee bar with warm amber pendant lights, animated raindrop glass shader, and soft evening rainfall ambient.
- **Blender 5.3 Procedural Modeling & Cycles Bake (`blender/bake_cafe_assets.py`):**
  - 9 compact lightmap/AO-baked `.glb` models: dual-group espresso machine, precision burr grinder, bamboo matcha whisk station, gooseneck kettle & V60 server, multi-drip cold brew tower, tiered glass pastry cloche, handcrafted hinoki serving tray, sunlit hinoki cafe counter, and **52 bespoke glass & ceramic beverage vessels** (`vessels_52.glb` + `vessels_meta.json`).
- **Three.js Real-Time Shaders & Physics (v1.1.0):**
  - **Procedural PBR Normal & Roughness Maps (`src/engine/ProceduralTextures.ts`):** Crisp pale hinoki cypress wood grain, anisotropic brushed brass & copper, handmade speckled Japanese stoneware glaze, and warm sunlit glass caustics on the wooden tray.
  - **Dynamic Liquid Layering & Real-Time Botanical Latte Art GLSL Shader (`src/shaders/liquidShader.ts`):** Real-time multi-strata beverage layers, FBM/curl milk & matcha swirling ribbons, blooming **Botanical Rosetta, Layered Tulip, Jade Matcha Vortex & Golden Qahwa Halo** microfoam art (100% halal botanical/geometric art), live pouring ripples, tray-slide liquid slosh, and cocoa/cardamom/pistachio/saffron garnish sparkle.
  - **Physical Barista Choreography & Category Tools (`src/engine/CafeScene.ts`):** Mobile portafilter with rising coffee grounds mound & animated **calibrated brushed-brass tamper**, 4 authentic category tools (**Ceramic Milk Pitcher**, **Bamboo Chasen Whisk**, **Hammered Brass Arabic Dallah**, **Gooseneck Spiral Bloom Kettle**), buoyant 3D ice cube physics, unique **3D architectural props for all 5 venues**, and **live 3D equipment evolution** per upgrade level.
  - **Volumetric Steam & Rainy Window Glass (`src/shaders/steamShader.ts`):** Translucent buoyant 3D ice cubes dropping and bobbing inside iced lattes/cold brews with glistening glass condensation droplets.
- **Nano Banana 3 Zero-Template Custom GUI:**
  - Matte-glazed ceramic 9-slice modals, stitched kraft coffee-bag upgrade plaques, circular 0–12 bar brushed-brass pressure gauge, linen order ticket with brass clip, chamfered brass/ceramic/matcha pill buttons, bespoke artisanal café hand-lettered callout banners, **73 bespoke icons** (52 drinks, 16 equipment/bean/spice icons, 5 architectural venue miniatures), custom ceramic-and-brass splash artwork, and Android Adaptive App Icon.

---

## Gameplay Loop & Progression

1. **Grind:** Hold anywhere to grind light, medium, or dark roasted Arabica beans into the brass portafilter.
2. **Extract:** Pull and hold the gleaming brass lever and release inside the **8.5–9.8 bar Velvet Crema Pressure Zone**.
3. **Pour & Layer:** Hold to pour silky microfoam or emerald ceremonial matcha strata (with physical translucent ice cubes for iced orders).
4. **Garnish & Slide:** Dust cocoa, cardamom, saffron, or crushed pistachio and glide the wooden tray down the brass express rail to the pickup chute.

- **52 Specialty 100% Halal Drinks** across Espresso, Matcha & Tea, Arabic & Spiced Qahwa, Cold Brew & Pour-Over, and Signature Artisanal tiers.
- **8 Upgradable Equipment & Roast Profile Tracks** including passive online & **Offline Rewards** from the Multi-Drip Cold Brew Tower and Express Conveyor.
- **Barista Golden Crema Flow Combos** (`1x` → `5x` tip multiplier).
- **5 Iconic Cafe Venues:** *Minimalist Corner Kiosk → Sunlit Hinoki Tea House → Botanical Glasshouse Roastery → Coastal Terrace Bar → Grand 3-Floor Flagship Roastery*.

---

## Strict Salaf Principle & F7 Developer Global Standards

- **100% Halal Content & Audio:** Strictly zero humans, zero animals, zero faces/eyes, zero alcohol/liqueurs, zero magic/gambling/gacha, and **ZERO musical instruments or BGM melodies** — featuring pure Web Audio synthesized **Barista ASMR Foley** (ceramic clinks, burr grinder, 9-bar steam hiss, liquid pour trickle, ice cubes, wooden tray slide) and optional morning breeze / distant rain ambient.
- **Dual Sequential Splash Screens:** (1) Custom *Roast & Pour: Velvet Coffee House 3D* splash → (2) Official *F7 Developer* silent portrait brand ident.
- **Mandatory F7 Features:** Interactive Onboarding (justified copy), Light/Dark Theme Settings, SFX/Ambient/Haptics toggles, About F7 Developer, Privacy Policy, Rate (Google Play In-App Review), Share (Android native share sheet), 16 Achievements, 7-Day Daily Rewards, Offline Cold-Brew Rewards, and Crash-Safe Versioned Auto-Save.
- **Monetization (Policy-Compliant):**
  - Centralized AdMob config (`src/services/AdMobService.ts`) with safe-area bottom Banner (never overlaps gameplay or Android nav bar), natural-break Interstitial with 120s cooldown, and 100% opt-in Rewarded Ads.
  - Non-consumable **Remove Ads IAP ($4.99)** (`remove_ads_velvet_coffee`) via native Google Play Billing Library v7 (`F7BillingPlugin.java`) + **Restore Purchases**.

---

## Development & Build Commands

```bash
# Install dependencies
npm install

# Run local dev server
npm run dev

# Build production web bundle
npm run build

# Sync web assets into Android Capacitor project
npm run cap:sync

# Re-bake 3D GLB assets in Blender 5.3 (optional)
blender --background --python blender/bake_cafe_assets.py

# Build Android Debug APK, Release APK, and Google Play AAB
cd android
./gradlew assembleDebug assembleRelease bundleRelease
```

### Before Google Play Console Upload
1. Replace the Google Test AdMob App ID in `android/app/src/main/AndroidManifest.xml` and set `AD_CONFIG.USE_TEST_IDS = false` with your production Ad Unit IDs in `src/services/AdMobService.ts`.
2. Create in-app product SKU `remove_ads_velvet_coffee` ($4.99 non-consumable) in Google Play Console.
3. Supply your production upload keystore in `android/keystore.properties` (gitignored).

---

© **F7 Developer** — Built with craft, clarity, and calm precision.
