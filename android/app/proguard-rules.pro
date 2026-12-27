# Keep F7 Developer Capacitor Plugins & Billing/Review Bridges
-keep class com.f7developer.velvetcoffeehouse.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class com.android.billingclient.** { *; }
-keep class com.google.android.play.core.review.** { *; }
