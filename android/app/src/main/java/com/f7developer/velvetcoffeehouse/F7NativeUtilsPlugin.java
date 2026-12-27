package com.f7developer.velvetcoffeehouse;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Native Google Play In-App Review & Store Utilities Plugin (F7 Developer Standard).
 */
@CapacitorPlugin(name = "F7NativeUtils")
public class F7NativeUtilsPlugin extends Plugin {

    @PluginMethod
    public void requestInAppReview(PluginCall call) {
        ReviewManager manager = ReviewManagerFactory.create(getContext());
        manager.requestReviewFlow().addOnCompleteListener(task -> {
            if (task.isSuccessful()) {
                ReviewInfo reviewInfo = task.getResult();
                manager.launchReviewFlow(getActivity(), reviewInfo).addOnCompleteListener(flowTask -> {
                    JSObject res = new JSObject();
                    res.put("launched", true);
                    call.resolve(res);
                });
            } else {
                JSObject res = new JSObject();
                res.put("launched", false);
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void openPlayStoreListing(PluginCall call) {
        String pkg = getContext().getPackageName();
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Intent web = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + pkg));
            web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(web);
        }
        call.resolve();
    }
}
