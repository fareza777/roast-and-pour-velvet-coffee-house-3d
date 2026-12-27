import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

class HapticsServiceImpl {
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public light(): void {
    if (!this.enabled) return;
    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    } else if ('vibrate' in navigator) {
      navigator.vibrate(10);
    }
  }

  public medium(): void {
    if (!this.enabled) return;
    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
    } else if ('vibrate' in navigator) {
      navigator.vibrate(22);
    }
  }

  public success(): void {
    if (!this.enabled) return;
    if (Capacitor.isNativePlatform()) {
      void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    } else if ('vibrate' in navigator) {
      navigator.vibrate([18, 30, 28]);
    }
  }
}

export const HapticsService = new HapticsServiceImpl();
