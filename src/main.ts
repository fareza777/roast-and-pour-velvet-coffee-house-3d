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

async function runDualSplashSequence(modelsPromise: Promise<void>): Promise<void> {
  const overlay = document.getElementById('splash-overlay')!;
  const gamePane = document.getElementById('splash-game')!;
  const f7Pane = document.getElementById('splash-f7')!;
  const video = document.getElementById('f7-splash-video') as HTMLVideoElement;

  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
  await Promise.all([modelsPromise, wait(1650)]);

  gamePane.classList.remove('active');
  f7Pane.classList.add('active');

  await new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    f7Pane.addEventListener('pointerdown', done, { once: true });
    video.addEventListener('ended', done, { once: true });
    video.addEventListener('error', done, { once: true });

    video.muted = true;
    video.currentTime = 0;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        window.setTimeout(done, 1500);
      });
    }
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
  scene.setOnColdBrewDrip(() => audio.playColdBrewDrip());

  const { offlineCoins, offlineSeconds } = await save.load();
  HapticsService.setEnabled(save.data.settings.hapticsEnabled);

  const modelsPromise = scene.loadAllModels((pct) => {
    progressFill.style.width = `${pct}%`;
    progressText.textContent = pct >= 100
      ? 'Velvet Coffee House Ready!'
      : `Brewing 3D Assets... ${pct}%`;
  });

  let ui!: AppUI;
  const controller = new BaristaController(scene, save, audio, {
    onQueueChanged: (queue, activeIdx, cup) => ui?.onQueueChanged(queue, activeIdx, cup),
    onStageChanged: (stage, drink, iceCount, iceTarget, customNote, garnishTaps) =>
      ui?.onStageChanged(stage, drink, iceCount, iceTarget, customNote, garnishTaps),
    onProgressTick: (stage, norm, bar, sMin, sMax, steamTempC) =>
      ui?.onProgressTick(stage, norm, bar, sMin, sMax, steamTempC),
    onCallout: (badge) => ui?.showCallout(badge),
    onComboChanged: (streak, mult, surgeSec) => ui?.onComboChanged(streak, mult, surgeSec),
    onCupServed: (ev) => ui?.onCupServed(ev),
    onStatusToast: (msg) => ui?.toast(msg),
  });
  ui = new AppUI(save, scene, audio, controller);

  await runDualSplashSequence(modelsPromise);

  const decor = save.getEquippedDecorHexes();
  scene.applyBarDecor(decor.counterHex, decor.ceramicHex);
  scene.applyVenueStyle(save.getCurrentVenue());
  scene.syncEquipmentVisuals(save.data.equipmentLevels);
  scene.setLatteArtPattern(save.data.selectedLattePattern);
  audio.setVenueAmbience(save.getCurrentVenue().index);
  ui.showHud();
  controller.start();

  void AdMobService.initialize(save.data.adsRemoved);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void save.saveNow();
  });
  if (Capacitor.isNativePlatform()) {
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) void save.saveNow();
    });
  }

  if (!save.data.onboardingCompleted) {
    ui.openOnboarding();
  } else if (offlineCoins > 0) {
    ui.openOfflineRewardsModal(offlineCoins, offlineSeconds);
  }
}

void bootstrap();
