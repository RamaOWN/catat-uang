package com.pribadi.catatuang;

import android.graphics.Color;
import android.view.View;
import android.view.Window;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Mengirim ukuran status bar / notch / navigation bar ke CSS (banyak WebView Android
 * tidak mengisi env(safe-area-inset-*) dengan benar), dan mengatur warna ikon sistem.
 */
@CapacitorPlugin(name = "EdgeToEdge")
public class EdgeToEdgePlugin extends Plugin {
    private float top, right, bottom, left;

    @Override
    public void load() {
        getActivity().runOnUiThread(() -> {
            View container = (View) getBridge().getWebView().getParent();
            ViewCompat.setOnApplyWindowInsetsListener(container, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                boolean keyboard = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
                int keyboardHeight = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom;

                // Saat keyboard muncul, kecilkan WebView agar form tetap terlihat
                view.setPadding(0, 0, 0, keyboard ? keyboardHeight : 0);

                float density = view.getResources().getDisplayMetrics().density;
                top = bars.top / density;
                right = bars.right / density;
                bottom = keyboard ? 0 : bars.bottom / density;
                left = bars.left / density;
                notifyListeners("insetsChanged", currentInsets(), true);

                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(container);
        });
    }

    private JSObject currentInsets() {
        JSObject data = new JSObject();
        data.put("top", (double) top);
        data.put("right", (double) right);
        data.put("bottom", (double) bottom);
        data.put("left", (double) left);
        return data;
    }

    @PluginMethod
    public void getInsets(PluginCall call) {
        call.resolve(currentInsets());
    }

    @PluginMethod
    public void setTheme(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        String background = call.getString("background", dark ? "#050505" : "#f2f2f2");
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
            ((View) getBridge().getWebView().getParent()).setBackgroundColor(Color.parseColor(background));
            call.resolve();
        });
    }
}
