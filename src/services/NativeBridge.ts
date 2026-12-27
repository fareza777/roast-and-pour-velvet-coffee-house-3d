import { Capacitor, registerPlugin } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { ThemeMode } from '../state/SaveManager';

interface F7NativeUtilsPlugin {
  requestInAppReview(): Promise<{ launched: boolean }>;
  openPlayStoreListing(): Promise<void>;
}

const F7NativeUtils = registerPlugin<F7NativeUtilsPlugin>('F7NativeUtils');

export const APP_META = {
  appName: 'Roast & Pour: Velvet Coffee House 3D',
  developer: 'F7 Developer',
  packageId: 'com.f7developer.velvetcoffeehouse',
  version: '1.5.0',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.f7developer.velvetcoffeehouse',
};

export async function syncNativeStatusBar(theme: ThemeMode): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (theme === 'dark') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#1B1613' });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#F6EFE6' });
    }
  } catch {
    // Ignore on unsupported OS levels
  }
}

export async function shareCafeProgress(cupsServed: number, venueName: string, bestCombo: number): Promise<string> {
  const text = `I've handcrafted ${cupsServed} specialty cups at ${venueName} (Best Flow: ${bestCombo}x) in Roast & Pour: Velvet Coffee House 3D by F7 Developer!`;
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: APP_META.appName,
        text,
        url: APP_META.playStoreUrl,
        dialogTitle: 'Share your Velvet Coffee House',
      });
      return 'Shared your barista craft!';
    } catch {
      return 'Share sheet dismissed.';
    }
  }
  if (navigator.share) {
    try {
      await navigator.share({ title: APP_META.appName, text, url: APP_META.playStoreUrl });
      return 'Shared your barista craft!';
    } catch {
      return 'Share cancelled.';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${APP_META.playStoreUrl}`);
    return 'Barista card copied to clipboard!';
  } catch {
    return text;
  }
}

export async function triggerInAppReview(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await F7NativeUtils.requestInAppReview();
      if (res.launched) return 'Thank you for rating Roast & Pour!';
      await F7NativeUtils.openPlayStoreListing();
      return 'Opening Google Play Store...';
    } catch {
      window.open(APP_META.playStoreUrl, '_blank', 'noopener');
      return 'Opening Google Play Store...';
    }
  }
  window.open(APP_META.playStoreUrl, '_blank', 'noopener');
  return 'Thank you for supporting F7 Developer!';
}
