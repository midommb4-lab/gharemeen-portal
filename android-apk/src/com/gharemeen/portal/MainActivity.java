package com.gharemeen.portal;

import android.app.Activity;
import android.app.Dialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://gharemeen-portal-819867814491.europe-west2.run.app";
    private static final String APP_HOST = "gharemeen-portal-819867814491.europe-west2.run.app";
    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;

    private WebView webView;
    private WebView popupWebView;
    private Dialog popupDialog;
    private ValueCallback<Uri[]> filePathCallback;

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
        webView.addJavascriptInterface(new FilesBridge(), "AndroidFiles");
        webView.setDownloadListener(new PdfDownloadListener());
        webView.setWebViewClient(new MainWebViewClient());
        webView.setWebChromeClient(new MainWebChromeClient());
        webView.loadUrl(APP_URL);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_CHOOSER_REQUEST_CODE) return;
        if (filePathCallback == null) return;

        Uri[] results = null;
        if (resultCode == RESULT_OK && data != null) {
            ClipData clipData = data.getClipData();
            String dataString = data.getDataString();
            if (clipData != null && clipData.getItemCount() > 0) {
                results = new Uri[clipData.getItemCount()];
                for (int i = 0; i < clipData.getItemCount(); i++) {
                    results[i] = clipData.getItemAt(i).getUri();
                }
            } else if (data.getData() != null) {
                results = new Uri[] { data.getData() };
            } else if (dataString != null) {
                results = new Uri[] { Uri.parse(dataString) };
            }
        }
        filePathCallback.onReceiveValue(results);
        filePathCallback = null;
    }

    private class MainWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAppHost(uri)) return false;
            openExternally(uri);
            return true;
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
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

    private class PdfDownloadListener implements DownloadListener {
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
            if (url == null || webView == null) return;
            if (!isAppHost(Uri.parse(String.valueOf(webView.getUrl())))) return;
            if (url.startsWith("data:") || url.startsWith("blob:")) {
                String safeMime = (mimetype != null && !mimetype.isEmpty()) ? mimetype : "application/pdf";
                String escUrl = url.replace("\\", "\\\\").replace("'", "\\'");
                String escMime = safeMime.replace("'", "");
                webView.evaluateJavascript(
                    "(function(){try{fetch('" + escUrl + "').then(function(r){return r.blob();}).then(function(b){var fr=new FileReader();fr.onloadend=function(){var res=String(fr.result||'');var b64=res.indexOf(',')>=0?res.split(',')[1]:res;if(b64&&window.AndroidFiles){AndroidFiles.saveBase64File(b64,'" + escMime + "','gharemeen_file.pdf');}};fr.readAsDataURL(b);});}catch(e){}})();",
                    null
                );
            }
        }
    }

    private class PopupWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAuthHost(uri)) return false;
            return true;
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
        public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams fileChooserParams
        ) {
            if (!isAppHost(Uri.parse(String.valueOf(view.getUrl())))) {
                callback.onReceiveValue(null);
                return false;
            }
            if (MainActivity.this.filePathCallback != null) {
                MainActivity.this.filePathCallback.onReceiveValue(null);
                MainActivity.this.filePathCallback = null;
            }
            MainActivity.this.filePathCallback = callback;
            try {
                Intent intent = fileChooserParams != null
                        ? fileChooserParams.createIntent()
                        : new Intent(Intent.ACTION_GET_CONTENT);
                if (intent == null) {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                }
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                String[] mimes = new String[] {
                        "image/*",
                        "application/pdf",
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                };
                intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes);
                startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE);
            } catch (ActivityNotFoundException e) {
                MainActivity.this.filePathCallback = null;
                Toast.makeText(MainActivity.this, "لا يوجد تطبيق لاختيار الملفات", Toast.LENGTH_SHORT).show();
                return false;
            }
            return true;
        }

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

    private class FilesBridge {
        @JavascriptInterface
        public void saveBase64File(String base64Data, String mimeType, String fileName) {
            runOnUiThread(new SaveFileRunner(base64Data, mimeType, fileName));
        }
    }

    private class SaveFileRunner implements Runnable {
        private final String base64Data;
        private final String mimeType;
        private final String fileName;

        SaveFileRunner(String base64Data, String mimeType, String fileName) {
            this.base64Data = base64Data;
            this.mimeType = mimeType;
            this.fileName = fileName;
        }

        @Override
        public void run() {
            if (webView == null || !isAppHost(Uri.parse(String.valueOf(webView.getUrl())))) return;
            if (base64Data == null || base64Data.isEmpty()) return;
            try {
                String cleanB64 = base64Data;
                int commaIdx = cleanB64.indexOf(',');
                if (commaIdx >= 0) {
                    cleanB64 = cleanB64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanB64, Base64.DEFAULT);
                String safeName = (fileName == null || fileName.trim().isEmpty())
                        ? "gharemeen_bundle.pdf"
                        : fileName.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
                if (safeName.length() > 140) safeName = safeName.substring(0, 140);
                String safeMime = (mimeType == null || mimeType.trim().isEmpty()) ? "application/pdf" : mimeType;

                Uri openUri = null;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    openUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (openUri != null) {
                        OutputStream os = getContentResolver().openOutputStream(openUri);
                        if (os != null) {
                            os.write(bytes);
                            os.flush();
                            os.close();
                        }
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null) {
                        if (!dir.exists()) dir.mkdirs();
                        File outFile = new File(dir, safeName);
                        FileOutputStream fos = new FileOutputStream(outFile);
                        fos.write(bytes);
                        fos.flush();
                        fos.close();
                    }
                }

                Toast.makeText(MainActivity.this, "تم حفظ الملف: " + safeName, Toast.LENGTH_LONG).show();
                if (openUri != null) {
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                    viewIntent.setDataAndType(openUri, safeMime);
                    viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        startActivity(viewIntent);
                    } catch (ActivityNotFoundException ignored) {
                        // File saved safely in Downloads even without PDF viewer installed
                    }
                }
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "تعذر حفظ الملف على الجهاز", Toast.LENGTH_SHORT).show();
            }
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
