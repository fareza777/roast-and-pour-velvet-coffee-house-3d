# Roast & Pour: Velvet Coffee House 3D

**Flagship Android Portrait 3D Hypercasual Specialty Coffee, Arabic Qahwa & Ceremonial Matcha Barista Simulation** — engineered by **F7 Developer** using **Blender 5.3 Cycles PBR/AO Bake**, **Three.js (WebGL2)**, **Nano Banana 3 Custom Artisanal GUI**, and **Capacitor Android** (APK + Google Play AAB).

---

## Visual #1 Craft Pipeline (v1.5.0 Architectural Daylight Overhaul)

- **Default Light Mode (Photographic Japanese–Nordic Daylight):** Pale natural oiled hinoki wood counters, serene matte cream Japanese lime plaster back wall with fluted pale-hinoki accent slats, handmade matte-white ceramic cups, **boutique flat-top brushed-brass & matte walnut dual-group espresso machine** (zero cartoonish copper dome, zero blinding glare), borosilicate pour-over carafes, vibrant emerald ceremonial matcha swirls, and crisp architectural sunlight filtered through pale-oak louvers.
- **Cozy Dark Mode (Theme Settings):** Rainy evening specialty coffee bar with warm amber pendant lights (whisper-soft bloom strictly in Dark Mode), animated raindrop glass shader, and soft evening rainfall ambient.
- **Blender 5.3 Procedural Modeling & 1024px Cycles Soft-GI AO Bake (`blender/bake_cafe_assets.py` & `blender/bake_hero_tools.py`):**
  - 10 compact lightmap/AO-baked `.glb` models: boutique flat-top walnut & satin-brass espresso machine (`1024px` AO + real Nano Banana 0–12 bar pressure dials + machined switches + luminous precision jewel), precision burr grinder, bamboo matcha whisk station, gooseneck kettle & V60 server, multi-drip cold brew tower, tiered glass pastry cloche, handcrafted hinoki serving tray, sunlit architectural cafe counter (`1024px` AO), **7 sculpted hero barista tools** (`hero_tools.glb`: pinched-spout milk pitcher, curved Arabic dallah, 32-tine bamboo chasen, calibrated brass tamper, fluted spice shaker, sculpted gooseneck pour-over kettle, and ticking analog wall clock), and **52 bespoke glass & ceramic beverage vessels** (`vessels_52.glb` + `vessels_meta.json`).
- **Three.js `AgXToneMapping`, Zero-Glare PBR & Zero-Spill Real-Time Shaders:**
  - **`THREE.AgXToneMapping` & Zero Light-Mode Glare Bloom:** Natural filmic roll-off without ACES orange highlight distortion, studio softbox PMREM lighting, and band-limited anisotropic PBR maps (`src/engine/ProceduralTextures.ts`) eliminating surface shimmer and glare orbs.
  - **Exact-Cavity Unit-Radius Liquid & Interactive Botanical Latte Art GLSL Shader (`src/shaders/liquidShader.ts`):** Evaluates exact vessel cavity radius `r(yActual)` at every fill height (`0%..91.5%`) for zero tapered-glass bulging or overflow, paired with convex microfoam meniscus, tiger-striped crema, and **Interactive Finger-Wiggle Pitcher Pour** expanding Botanical Rosetta, Layered Tulip, Jade Matcha Vortex & Golden Qahwa Halo art in real time (100% halal botanical/geometric art).
  - **Physical Barista Choreography (`src/engine/CafeScene.ts`):** Zero-spill particle containment, forward-clearing portafilter bayonet lock-in, **Steam Wand Microfoam Frothing (60–65°C)**, **9.0 Bar Bullseye Micro-Zoom & 75ms Hit-Stop**, **Dynamic 35s Morning Rush Wave (+50% Tips)**, **3-Star Craft Breakdown (`★★★`)**, buoyant 3D ice cube physics, unique **3D architectural props for all 5 venues**, **live 3D equipment evolution**, and **360° Barista Showcase Mode** turntable inspection.
- **Nano Banana 3 Zero-Template Custom GUI (100% Complete):**
  - Matte-glazed ceramic 9-slice modals, stitched kraft coffee-bag upgrade plaques, circular 0–12 bar brushed-brass pressure gauge, linen order ticket with brass clip, chamfered brass/ceramic/matcha pill buttons, bespoke artisanal café hand-lettered callout banners, **all 73 hand-painted gouache icons** (52 drinks, 16 equipment/bean/spice icons, 5 isometric architectural venue miniatures), custom ceramic-and-brass splash artwork, and Android Adaptive App Icon.

---

## Gameplay Loop & Progression

1. **Grind & Tamp:** Hold anywhere to grind light, medium, or dark roasted Arabica beans into the brass portafilter with animated brass tamper press and metallic bayonet lock-in.
2. **Extract / Whisk / Bloom:** Pull the gleaming brass lever (nail **8.8–9.2 bar** for **9.0 Bar Bullseye** camera zoom & +20% mastery!), whisk ceremonial matcha with the 32-tine bamboo chasen, or spiral-bloom Arabic qahwa & V60 pour-over.
3. **Steam Wand Microfoam (Hot Milk Lattes) or Crystal Ice (Iced Drinks):** Froth silky milk beneath the chrome steam wand to **60–65°C** (+15% Silky Velvet) or drop crystal ice cubes matching Custom Order Notes (`LIGHT ICE` / `EXTRA ICE`).
4. **Interactive Wiggle Pour & Layer:** Hold and gently sway left-right to bloom multi-leaf Botanical Rosetta art (+10% Artisan Craft).
5. **Garnish, 360° Showcase & Swipe-to-Serve:** Dust cocoa, cardamom, saffron, or crushed pistachio (including `2x GARNISH` notes), optionally admire and share in **360° Barista Showcase Mode**, and swipe right across the wooden tray for **+15% Silky Glide**!

- **52 Specialty 100% Halal Drinks** across Espresso, Matcha & Tea, Arabic & Spiced Qahwa, Cold Brew & Pour-Over, and Signature Artisanal tiers.
- **Single-Origin Roast Lab:** Roast 10-minute Ethiopian Yirgacheffe, Yemeni Bani Matar, Sumatra Mandheling, or Uji First-Harvest Tencha House Bean Specials for +30–35% profit & Aroma XP.
- **Custom Barista Order Notes (+25% Tip) & Timed 2x VIP Gold Orders** on the 3-ticket hanging brass order rail, plus **Daily Barista Contracts** and **5x Golden Aroma Surge** fever mode.
- **8 Upgradable Equipment & Roast Profile Tracks** including passive online & **Offline Rewards** from the Multi-Drip Cold Brew Tower and Express Conveyor.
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
