package local.shero.uat;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import java.io.ByteArrayInputStream;

// Emulator-only test host for the mobile web build. No JavaScript bridge,
// external navigation, microphone, file access or arbitrary URL arguments.
public final class Rehearsal extends Activity {
    private WebView page;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String origin = getIntent().getBooleanExtra("demo", false)
            ? "http://127.0.0.1:3210/" : "http://127.0.0.1:33214/";
        WebView.setWebContentsDebuggingEnabled(true);
        page = new WebView(this);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(origin);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(origin)) return null;
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(page);
        page.loadUrl(origin + "join");
    }
    @Override public void onBackPressed() {
        if (page.canGoBack()) page.goBack();
        else super.onBackPressed();
    }
}
