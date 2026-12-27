package com.f7developer.velvetcoffeehouse;

import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;
import java.util.List;

/**
 * Native Google Play Billing v7 Capacitor Plugin (F7 Developer Global Standard).
 * Handles non-consumable Remove Ads ($4.99) purchase + acknowledgment + Restore Purchases.
 */
@CapacitorPlugin(name = "F7Billing")
public class F7BillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;
    private String pendingProductId;

    private void ensureClient(Runnable onReady, PluginCall errorCall) {
        if (billingClient != null && billingClient.isReady()) {
            onReady.run();
            return;
        }
        billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases()
                .build();

        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    onReady.run();
                } else {
                    JSObject res = new JSObject();
                    res.put("purchased", false);
                    res.put("owned", false);
                    res.put("message", "Google Play Billing unavailable: " + billingResult.getDebugMessage());
                    errorCall.resolve(res);
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Reconnects lazily on next call
            }
        });
    }

    @PluginMethod
    public void purchaseRemoveAds(PluginCall call) {
        String productId = call.getString("productId", "remove_ads_velvet_coffee");
        ensureClient(() -> {
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(Collections.singletonList(
                            QueryProductDetailsParams.Product.newBuilder()
                                    .setProductId(productId)
                                    .setProductType(BillingClient.ProductType.INAPP)
                                    .build()
                    ))
                    .build();

            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK
                        || productDetailsList == null
                        || productDetailsList.isEmpty()) {
                    JSObject res = new JSObject();
                    res.put("purchased", false);
                    res.put("message", "Product not yet active in Play Console (" + productId + ").");
                    call.resolve(res);
                    return;
                }

                ProductDetails details = productDetailsList.get(0);
                BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(
                                BillingFlowParams.ProductDetailsParams.newBuilder()
                                        .setProductDetails(details)
                                        .build()
                        ))
                        .build();

                pendingPurchaseCall = call;
                pendingProductId = productId;
                getActivity().runOnUiThread(() -> {
                    BillingResult launchRes = billingClient.launchBillingFlow(getActivity(), flowParams);
                    if (launchRes.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        JSObject res = new JSObject();
                        res.put("purchased", false);
                        res.put("message", "Could not launch Play Billing flow: " + launchRes.getDebugMessage());
                        if (pendingPurchaseCall != null) {
                            pendingPurchaseCall.resolve(res);
                            pendingPurchaseCall = null;
                        }
                    }
                });
            });
        }, call);
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        String productId = call.getString("productId", "remove_ads_velvet_coffee");
        ensureClient(() -> {
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();

            billingClient.queryPurchasesAsync(params, (billingResult, purchases) -> {
                boolean owned = false;
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED
                                && p.getProducts().contains(productId)) {
                            owned = true;
                            acknowledgeIfNeeded(p);
                            break;
                        }
                    }
                }
                JSObject res = new JSObject();
                res.put("owned", owned);
                res.put("message", owned
                        ? "Remove Ads purchase restored!"
                        : "No previous Remove Ads purchase found on this Google account.");
                call.resolve(res);
            });
        }, call);
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        if (pendingPurchaseCall == null) return;
        PluginCall call = pendingPurchaseCall;
        pendingPurchaseCall = null;

        JSObject res = new JSObject();
        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED
                        && (pendingProductId == null || p.getProducts().contains(pendingProductId))) {
                    acknowledgeIfNeeded(p);
                    res.put("purchased", true);
                    res.put("message", "Remove Ads unlocked forever! Thank you for supporting F7 Developer.");
                    call.resolve(res);
                    return;
                }
            }
        } else if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            res.put("purchased", true);
            res.put("message", "Remove Ads is already owned and restored!");
            call.resolve(res);
            return;
        }

        res.put("purchased", false);
        res.put("message", billingResult.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED
                ? "Purchase cancelled."
                : "Purchase did not complete (" + billingResult.getResponseCode() + ").");
        call.resolve(res);
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (!purchase.isAcknowledged() && billingClient != null && billingClient.isReady()) {
            AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
                    .setPurchaseToken(purchase.getPurchaseToken())
                    .build();
            billingClient.acknowledgePurchase(ackParams, billingResult -> {});
        }
    }
}
