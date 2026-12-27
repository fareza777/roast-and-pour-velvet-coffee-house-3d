import './styles/main.css';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BaristaAudio } from './audio/BaristaAudio';
import { CafeScene } from './engine/CafeScene';
import { BaristaController } from './game/BaristaController';
import { AdMobService } from './services/AdMobService';
import { HapticsService } from './services/HapticsService';
import { SaveManager } from './state/SaveManager';
import { AppUI } from './ui/AppUI';

/**
 * Dual Sequential Splash Screen Orchestrator (F7 Developer Global Standard)
 * 1st: Custom "Roast & Pour: Velvet Coffee House 3D" ceramic-and-brass splash (while 3D assets load)
 * 2nd: Official F7 Developer animated brand splash (strictly silent portrait MP4/WebM from F7 Brand)
 */
async function runDualSplashSequence(modelsPromise: Promise<void>): Promise<void> {
  const overlay = document.getElementById('splash-overlay')!;
  const gamePane = document.getElementById('splash-game')!;
  const f7Pane = document.getElementById('splash-f7')!;
  const video = document.getElementById('f7-splash-video') as HTMLVideoElement;

  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

  // Splash 1: Roast & Pour: Velvet Coffee House 3D (minimum 1.6s display + wait for 3D GLB preload)
  await Promise.all([modelsPromise, wait(1650)]);

  // Transition smoothly to Splash 2: Official F7 Developer Brand Splash (strictly silent!)
  gamePane.classList.remove('active');
  f7Pane.classList.add('active');

  await new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      resolve();
    };

    // Tap anywhere to skip F7 splash gracefully
    f7Pane.addEventListener('pointerdown', done, { once: true });
    video.addEventListener('ended', done, { once: true });
    video.addEventListener('error', done, { once: true });

    video.muted = true;
    video.currentTime = 0;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback if autoplay blocked: hold final crisp F7 poster frame briefly
        window.setTimeout(done, 1500);
      });
    }

    // Hard 4.4s safety timeout so splash NEVER blocks the player
    window.setTimeout(done, 4400);
  });

  overlay.classList.add('fade-out');
  await wait(550);
  overlay.remove();
}

async function bootstrap(): Promise<void> {
  const sceneRoot = document.getElementById('scene-root')!;
  const progressFill = document.getElementById('splash-progress-fill')!;
  const progressText = document.getElementById('splash-loader-text')!;

  const save = new SaveManager();
  const audio = new BaristaAudio();
  const scene = new CafeScene(sceneRoot);

  // Load crash-safe save + compute Offline Cold-Brew Rewards
  const { offlineCoins, offlineSeconds } = await save.load();
  HapticsService.setEnabled(save.data.settings.hapticsEnabled);

  // Begin loading all 9 Blender-baked GLB models in parallel during Splash 1
  const modelsPromise = scene.loadAllModels((pct) => {
    progressFill.style.width = `${pct}%`;
    progressText.textContent = pct >= 100
      ? 'Velvet Coffee House Ready!'
      : `Brewing 3D Assets... ${pct}%`;
  });

  // Wire gameplay controller + UI once models are ready
  let ui!: AppUI;
  const controller = new BaristaController(scene, save, audio, {
    onOrderChanged: (drink, cup) => ui?.onOrderChanged(drink, cup),
    onStageChanged: (stage, drink) => ui?.onStageChanged(stage, drink),
    onProgressTick: (stage, norm, bar, sMin, sMax) => ui?.onProgressTick(stage, norm, bar, sMin, sMax),
    onCallout: (badge) => ui?.showCallout(badge),
    onComboChanged: (streak, mult) => ui?.onComboChanged(streak, mult),
    onCupServed: (ev) => ui?.onCupServed(ev),
  });
  ui = new AppUI(save, scene, audio, controller);

  // Run Dual Sequential Splash (1st: Velvet Coffee House -> 2nd: Official F7 Brand Splash)
  await runDualSplashSequence(modelsPromise);

  // Apply persisted Theme (Default Light Mode) & Venue 3D architecture
  scene.applyVenueStyle(save.getCurrentVenue());
  ui.showHud();
  controller.start();

  // Initialize Policy-Compliant AdMob after splash completes
  void AdMobService.initialize(save.data.adsRemoved);

  // Crash-safe auto-save on tab switch / Android backgrounding
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void save.saveNow();
    }
  });
  if (Capacitor.isNativePlatform()) {
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) void save.saveNow();
    });
  }

  // First-run Interactive Onboarding OR Offline Cold-Brew Rewards return popup
  if (!save.data.onboardingCompleted) {
    ui.openOnboarding();
  } else if (offlineCoins > 0) {
    ui.openOfflineRewardsModal(offlineCoins, offlineSeconds);
  }
}

void bootstrap();
