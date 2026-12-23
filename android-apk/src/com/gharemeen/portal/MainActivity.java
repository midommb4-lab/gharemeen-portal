package com.gharemeen.portal;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Bundle;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://gharemeen-portal-819867814491.europe-west2.run.app";
    private WebView webView;
    private Dialog popupDialog;

    private boolean isNetworkAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        NetworkInfo active = cm.getActiveNetworkInfo();
        return active != null && active.isConnected();
    }

    private void configureWebSettings(WebSettings settings) {
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(isNetworkAvailable() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        String ua = settings.getUserAgentString();
        if (ua != null) {
            settings.setUserAgentString(ua.replace("; wv", ""));
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(webView);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        configureWebSettings(webView.getSettings());
        webView.addJavascriptInterface(new PrintBridge(), "AndroidPrint");
        webView.setWebViewClient(new MainWebViewClient());
        webView.setWebChromeClient(new MainWebChromeClient());
        webView.loadUrl(APP_URL);
    }

    private static class MainWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return false;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.evaluateJavascript(
                "if (!window.__androidPrintPatched) { window.__androidPrintPatched = true; " +
                "window.print = function() { try { window.dispatchEvent(new Event('beforeprint')); } catch(e) {} AndroidPrint.printCurrentPage(); }; }",
                null
            );
        }
    }

    private static class PopupWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return false;
        }
    }

    private class PopupWebChromeClient extends WebChromeClient {
        @Override
        public void onCloseWindow(WebView window) {
            if (popupDialog != null && popupDialog.isShowing()) {
                popupDialog.dismiss();
            }
        }
    }

    private class MainWebChromeClient extends WebChromeClient {
        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            WebView childWebView = new WebView(MainActivity.this);
            configureWebSettings(childWebView.getSettings());
            CookieManager.getInstance().setAcceptThirdPartyCookies(childWebView, true);

            popupDialog = new Dialog(MainActivity.this, android.R.style.Theme_Material_Light_NoActionBar);
            popupDialog.setContentView(childWebView);
            popupDialog.show();

            childWebView.setWebViewClient(new PopupWebViewClient());
            childWebView.setWebChromeClient(new PopupWebChromeClient());

            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(childWebView);
            resultMsg.sendToTarget();
            return true;
        }
    }

    private class PrintBridge {
        @JavascriptInterface
        public void printCurrentPage() {
            runOnUiThread(new PrintRunner());
        }
    }

    private class PrintRunner implements Runnable {
        @Override
        public void run() {
            PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
            if (printManager == null) return;
            PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter("gharemeen_form");
            PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
            printManager.print("منظومة استمارات الغارمين", adapter, attrs);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
