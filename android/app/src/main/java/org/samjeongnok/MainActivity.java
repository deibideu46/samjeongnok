package org.samjeongnok;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;

public final class MainActivity extends Activity {
    private static final String ASSET_PREFIX = "file:///android_asset/";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView game = new WebView(this);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ASSET_PREFIX);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(ASSET_PREFIX)) return null;
                return new WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        403,
                        "Blocked",
                        null,
                        new ByteArrayInputStream(new byte[0])
                );
            }
        });
        setContentView(game);
        game.loadUrl(ASSET_PREFIX + "index.html");
    }
    @Override public void onBackPressed() { new android.app.AlertDialog.Builder(this).setTitle("게임 종료").setMessage("게임을 종료하시겠습니까? 저장하지 않은 진행 내용은 사라질 수 있습니다.").setNegativeButton("취소", (dialog, which) -> dialog.dismiss()).setPositiveButton("앱 종료", (dialog, which) -> finish()).show(); } }
