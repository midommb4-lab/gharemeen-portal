package com.gharemeen.portal;

import android.app.Activity;
import android.app.Dialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.webkit.SslErrorHandler;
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
    private static final String APP_HOST = "gharemeen-portal-819867814491.europe-west2.run.app";
    private WebView webView;
    private WebView popupWebView;
    private Dialog popupDialog;

    /** Hosts the in-app WebView is allowed to navigate to (own site only). */
    private static boolean isAppHost(Uri uri) {
        return uri != null && "https".equalsIgnoreCase(uri.getScheme()) && APP_HOST.equalsIgnoreCase(uri.getHost());
    }

    /** Hosts allowed inside the sign-in popup (strictly pinned Google / Firebase auth hosts). */
    private static boolean isAuthHost(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
        String h = uri.getHost();
        if (h == null) return false;
        h = h.toLowerCase();
        return h.equals(APP_HOST)
                || h.equals("fifth-mote-0m2sj.firebaseapp.com")
                || h.equals("accounts.google.com")
                || h.equals("myaccount.google.com")
                || h.equals("consent.google.com")
                || h.equals("gds.google.com")
                || h.equals("ogs.google.com")
                || h.equals("apis.google.com")
                || h.equals("accounts.youtube.com")
                || h.equals("oauth2.googleapis.com")
                || h.equals("content.googleapis.com")
                || h.equals("www.googleapis.com")
                || h.equals("securetoken.googleapis.com")
                || h.equals("identitytoolkit.googleapis.com")
                || h.equals("www.gstatic.com")
                || h.equals("ssl.gstatic.com")
                || h.equals("fonts.gstatic.com");
    }

    private static boolean isAllowedExternalScheme(Uri uri) {
        if (uri == null) return false;
        String sc = uri.getScheme();
        return "https".equalsIgnoreCase(sc);
    }

    private void openExternally(Uri uri) {
        if (!isAllowedExternalScheme(uri)) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, uri);
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i);
        } catch (ActivityNotFoundException ignored) {
            // no browser available
        }
    }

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
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setSaveFormData(false);
        if (Build.VERSION.SDK_INT >= 26) {
            settings.setSafeBrowsingEnabled(true);
        }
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

        WebView.setWebContentsDebuggingEnabled(false);
        configureWebSettings(webView.getSettings());
        webView.addJavascriptInterface(new PrintBridge(), "AndroidPrint");
        webView.setWebViewClient(new MainWebViewClient());
        webView.setWebChromeClient(new MainWebChromeClient());
        webView.loadUrl(APP_URL);
    }

    private class MainWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAppHost(uri)) return false;
            // Anything outside our own site opens in the system browser, never inside the privileged WebView
            openExternally(uri);
            return true;
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel(); // never proceed on certificate errors
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            if (!isAppHost(Uri.parse(url == null ? "" : url))) return;
            view.evaluateJavascript(
                "if (!window.__androidPrintPatched) { window.__androidPrintPatched = true; " +
                "window.print = function() { try { window.dispatchEvent(new Event('beforeprint')); } catch(e) {} AndroidPrint.printCurrentPage(); }; }",
                null
            );
        }
    }

    private class PopupWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAuthHost(uri)) return false;
            return true; // block navigation to any non-auth host inside the popup
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
        }
    }

    private void dismissPopup() {
        if (popupDialog != null) {
            if (popupDialog.isShowing()) {
                popupDialog.dismiss();
            }
            popupDialog = null;
        }
        if (popupWebView != null) {
            popupWebView.destroy();
            popupWebView = null;
        }
    }

    private class PopupWebChromeClient extends WebChromeClient {
        @Override
        public void onCloseWindow(WebView window) {
            dismissPopup();
        }
    }

    private class MainWebChromeClient extends WebChromeClient {
        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            dismissPopup();
            WebView childWebView = new WebView(MainActivity.this);
            configureWebSettings(childWebView.getSettings());
            CookieManager.getInstance().setAcceptThirdPartyCookies(childWebView, true);

            popupWebView = childWebView;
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
            // Only honour print requests coming from our own origin
            if (webView == null || !isAppHost(Uri.parse(String.valueOf(webView.getUrl())))) return;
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

    @Override
    protected void onDestroy() {
        dismissPopup();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
