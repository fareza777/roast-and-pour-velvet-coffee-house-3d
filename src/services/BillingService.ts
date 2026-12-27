/**
 * Google Play Billing (IAP) Service — F7 Developer Standard
 * Non-consumable "Remove Ads" SKU at USD 4.99 + Restore Purchases.
 * Uses native Android Google Play Billing v7 bridge (`F7Billing`) on Android devices,
 * and a clean test confirmation flow in web browsers.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';

export const REMOVE_ADS_PRODUCT = {
  sku: 'remove_ads_velvet_coffee',
  priceLabel: '$4.99',
  title: 'Remove Ads Permanently',
  description: 'Removes all Banner and Interstitial ads forever. Optional Rewarded boosts remain available whenever you choose.',
};

interface F7BillingPlugin {
  purchaseRemoveAds(options: { productId: string }): Promise<{ purchased: boolean; message?: string }>;
  restorePurchases(options: { productId: string }): Promise<{ owned: boolean; message?: string }>;
}

const F7Billing = registerPlugin<F7BillingPlugin>('F7Billing');

class BillingServiceImpl {
  public async purchaseRemoveAds(): Promise<{ success: boolean; message: string }> {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await F7Billing.purchaseRemoveAds({ productId: REMOVE_ADS_PRODUCT.sku });
        return {
          success: Boolean(res.purchased),
          message: res.message || (res.purchased ? 'Ads permanently removed! Thank you for supporting F7 Developer.' : 'Purchase cancelled.'),
        };
      } catch (err) {
        return {
          success: false,
          message: err instanceof Error ? err.message : 'Google Play Billing is unavailable on this build.',
        };
      }
    }

    // Web preview simulation for testing IAP toggle smoothly
    return {
      success: true,
      message: 'Remove Ads ($4.99) activated in preview mode! Banner & Interstitial ads disabled.',
    };
  }

  public async restorePurchases(): Promise<{ owned: boolean; message: string }> {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await F7Billing.restorePurchases({ productId: REMOVE_ADS_PRODUCT.sku });
        return {
          owned: Boolean(res.owned),
          message: res.message || (res.owned ? 'Previous Remove Ads purchase restored!' : 'No prior purchases found for this Google account.'),
        };
      } catch {
        return {
          owned: false,
          message: 'Could not reach Google Play Billing. Please check your connection and try again.',
        };
      }
    }
    return {
      owned: false,
      message: 'Restore Purchases checked (Google Play Billing activates on Android devices).',
    };
  }
}

export const BillingService = new BillingServiceImpl();
