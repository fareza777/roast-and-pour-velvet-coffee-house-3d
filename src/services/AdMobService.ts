/**
 * Policy-Compliant AdMob Monetization Service (F7 Developer Global Standard).
 *
 * - Centralized Test/Production Ad Unit ID configuration.
 * - Safe-area Bottom Banner Ad (never overlaps gameplay or Android system nav bar).
 * - Natural-break Interstitial Ad (only on shift-end / venue expansion with 120s cooldown,
 *   never on first shift, permanently disabled when Remove Ads IAP is active).
 * - 100% Opt-in Rewarded Ads (2x Offline Earnings, 2x Daily Reward, VIP Rush, Instant Upgrade),
 *   kept available even after Remove Ads IAP since they are strictly user-initiated!
 */

import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';

export const AD_CONFIG = {
  // Set to false ONLY after configuring real Play Console / AdMob production IDs below.
  USE_TEST_IDS: true,
  INTERSTITIAL_COOLDOWN_MS: 120_000, // 2 minutes strict policy-friendly cooldown
  TEST_IDS: {
    ANDROID_BANNER: 'ca-app-pub-3940256099942544/6300978111',
    ANDROID_INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
    ANDROID_REWARDED: 'ca-app-pub-3940256099942544/5224354917',
  },
  PRODUCTION_IDS: {
    ANDROID_BANNER: 'ca-app-pub-XXXXXXXXXXXXXXXX/1111111111',
    ANDROID_INTERSTITIAL: 'ca-app-pub-XXXXXXXXXXXXXXXX/2222222222',
    ANDROID_REWARDED: 'ca-app-pub-XXXXXXXXXXXXXXXX/3333333333',
  },
};

function getAdIds() {
  return AD_CONFIG.USE_TEST_IDS ? AD_CONFIG.TEST_IDS : AD_CONFIG.PRODUCTION_IDS;
}

class AdMobServiceImpl {
  private initialized = false;
  private bannerVisible = false;
  private adsRemoved = false;
  private lastInterstitialAt = 0;

  public async initialize(adsRemoved: boolean): Promise<void> {
    this.adsRemoved = adsRemoved;
    this.syncBannerSafeSpace();
    if (!Capacitor.isNativePlatform()) {
      this.initialized = true;
      return;
    }
    try {
      await AdMob.initialize({
        initializeForTesting: AD_CONFIG.USE_TEST_IDS,
      });
      this.initialized = true;
      if (!this.adsRemoved) {
        await this.showBanner();
        void this.prepareInterstitial();
      }
      void this.prepareRewarded();
    } catch (err) {
      console.warn('[AdMob] Init skipped:', err);
    }
  }

  public async setAdsRemoved(removed: boolean): Promise<void> {
    this.adsRemoved = removed;
    if (removed) {
      await this.hideBanner();
    } else if (this.initialized) {
      await this.showBanner();
    }
    this.syncBannerSafeSpace();
  }

  private syncBannerSafeSpace(): void {
    const reservePx = this.adsRemoved ? 0 : (Capacitor.isNativePlatform() ? 60 : 54);
    document.documentElement.style.setProperty('--ad-banner-height', `${reservePx}px`);
  }

  public async showBanner(): Promise<void> {
    if (this.adsRemoved || this.bannerVisible) return;
    this.syncBannerSafeSpace();
    if (!Capacitor.isNativePlatform()) {
      this.bannerVisible = true;
      return;
    }
    try {
      await AdMob.showBanner({
        adId: getAdIds().ANDROID_BANNER,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: AD_CONFIG.USE_TEST_IDS,
      });
      this.bannerVisible = true;
    } catch (err) {
      console.warn('[AdMob] Banner error:', err);
    }
  }

  public async hideBanner(): Promise<void> {
    this.bannerVisible = false;
    this.syncBannerSafeSpace();
    if (!Capacitor.isNativePlatform()) return;
    try {
      await AdMob.hideBanner();
      await AdMob.removeBanner();
    } catch {
      // Ignore if not mounted
    }
  }

  private async prepareInterstitial(): Promise<void> {
    if (this.adsRemoved || !Capacitor.isNativePlatform()) return;
    try {
      await AdMob.prepareInterstitial({
        adId: getAdIds().ANDROID_INTERSTITIAL,
        isTesting: AD_CONFIG.USE_TEST_IDS,
      });
    } catch {
      // Retry next natural break
    }
  }

  /** Shows natural-break Interstitial ONLY if not removed and cooldown elapsed. */
  public async tryShowInterstitial(isFirstShift: boolean): Promise<boolean> {
    if (this.adsRemoved || isFirstShift) return false;
    const now = Date.now();
    if (now - this.lastInterstitialAt < AD_CONFIG.INTERSTITIAL_COOLDOWN_MS) return false;
    if (!Capacitor.isNativePlatform()) {
      this.lastInterstitialAt = now;
      return false;
    }
    try {
      await AdMob.showInterstitial();
      this.lastInterstitialAt = now;
      void this.prepareInterstitial();
      return true;
    } catch {
      void this.prepareInterstitial();
      return false;
    }
  }

  private async prepareRewarded(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await AdMob.prepareRewardVideoAd({
        adId: getAdIds().ANDROID_REWARDED,
        isTesting: AD_CONFIG.USE_TEST_IDS,
      });
    } catch {
      // Retry on demand
    }
  }

  /**
   * Shows 100% opt-in Rewarded Ad and resolves true ONLY if user earned reward.
   * On Web preview, simulates a brief 1.2s test reward preview cleanly.
   */
  public async showRewardedAd(placementLabel: string): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'reward-preview-toast';
        overlay.innerHTML = `<div class="reward-preview-card"><strong>Opt-In Rewarded Preview</strong><span>${placementLabel} · Google Test Ad Mode</span><div class="reward-preview-bar"><div></div></div></div>`;
        document.body.appendChild(overlay);
        window.setTimeout(() => {
          overlay.remove();
          resolve(true);
        }, 1250);
      });
    }

    return new Promise(async (resolve) => {
      let earned = false;
      const listener = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
        earned = true;
      });
      try {
        await AdMob.prepareRewardVideoAd({
          adId: getAdIds().ANDROID_REWARDED,
          isTesting: AD_CONFIG.USE_TEST_IDS,
        });
        await AdMob.showRewardVideoAd();
      } catch (err) {
        console.warn('[AdMob] Rewarded failed:', err);
      } finally {
        await listener.remove();
        void this.prepareRewarded();
        resolve(earned);
      }
    });
  }
}

export const AdMobService = new AdMobServiceImpl();
