package local.shero.fold;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.graphics.Rect;
import android.os.Bundle;
import android.view.PixelCopy;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

// Temporary USB rehearsal only. No URL arguments, JavaScript bridge or permission prompts.
public final class Rehearsal extends Activity {
    private static final String ORIGIN = "http://127.0.0.1:33217/";
    private static final String CAPTURE = "local.shero.fold.CAPTURE";
    private WebView page;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        setRecentsScreenshotEnabled(false);
        WebView.setWebContentsDebuggingEnabled(true);
        page = new WebView(this);
        page.setKeepScreenOn(true);
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(ORIGIN)) return null;
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
        });

        // Keep one live page while folding. Resize it inside the current safe area and keyboard.
        FrameLayout root = new FrameLayout(this);
        root.addView(page);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        page.loadUrl(ORIGIN + "join");
    }

    @Override protected void onResume() {
        super.onResume();
        registerReceiver(capture, new IntentFilter(CAPTURE), Manifest.permission.DUMP, null, RECEIVER_EXPORTED);
    }

    @Override protected void onPause() {
        unregisterReceiver(capture);
        super.onPause();
    }

    // Copy only this app's window surface clipped to its WebView, never the display.
    private final BroadcastReceiver capture = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (!CAPTURE.equals(intent.getAction()) || !hasWindowFocus()
                || getSystemService(KeyguardManager.class).isKeyguardLocked()
                || !page.isShown() || page.getWidth() == 0 || page.getHeight() == 0) return;
            int[] xy = new int[2];
            page.getLocationInWindow(xy);
            Rect area = new Rect(xy[0], xy[1], xy[0] + page.getWidth(), xy[1] + page.getHeight());
            Bitmap bitmap = Bitmap.createBitmap(area.width(), area.height(), Bitmap.Config.ARGB_8888);
            PixelCopy.request(getWindow(), area, bitmap, result -> {
                if (result != PixelCopy.SUCCESS) {
                    bitmap.recycle();
                    return;
                }
                new Thread(() -> save(bitmap)).start();
            }, page.getHandler());
        }
    };

    private void save(Bitmap bitmap) {
        File tmp = new File(getFilesDir(), "view.tmp");
        try (FileOutputStream stream = new FileOutputStream(tmp)) {
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)) return;
            stream.flush();
            tmp.renameTo(new File(getFilesDir(), "view.png"));
        } catch (IOException ignored) {
            // The caller requires a fresh, complete PNG and fails on timeout.
        } finally {
            bitmap.recycle();
            tmp.delete();
        }
    }
}
