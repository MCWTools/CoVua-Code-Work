package com.chessmaster.vn;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        web.addJavascriptInterface(new Bridge(), "Lan");
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setBackgroundColor(0xFF211F1C);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }
        });
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }

    class Bridge {
        @JavascriptInterface public String ip() { return LanService.localIp(); }
        @JavascriptInterface public boolean running() { return LanService.server != null && LanService.server.isRunning(); }
        @JavascriptInterface public String start() { startForegroundService2(); return LanService.localIp(); }
        @JavascriptInterface public void stop() { stopService(new Intent(MainActivity.this, LanService.class)); }
        @JavascriptInterface public String name() { return Build.MODEL; }
    }
    void startForegroundService2() {
        Intent i = new Intent(this, LanService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
    }

    @Override public boolean onKeyDown(int k, KeyEvent e) {
        if (k == KeyEvent.KEYCODE_BACK) { // nút Back: nhờ trang xử lý (đóng hộp thoại / màn phân tích)
            web.evaluateJavascript("window.__onBack&&window.__onBack()", v -> { if (!"true".equals(v)) finish(); });
            return true;
        }
        return super.onKeyDown(k, e);
    }
    @Override protected void onPause() { super.onPause(); if (LanService.server == null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
}
