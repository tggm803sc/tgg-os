package com.tgg.platform;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.ArrayList;
import java.util.Collections;
import java.util.UUID;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PICK = 41, SAVE = 42, ALLOW = 43;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest pending;
    private String[] pendingResources;
    private boolean cctv, piano, fx;
    private File saveFile;
    private String saveToken, saveName, saveMime;
    private long saveBytes;
    private boolean savePicking;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final long MAX_SAVE = 125L * 1024 * 1024;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        cctv = getPackageName().endsWith(".cctv");
        piano = getPackageName().endsWith(".piano");
        fx = getPackageName().endsWith(".fxlab");
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !trusted(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (trusted(url)) {
                    String path = cctv ? "/assets/cctv.html" : piano ? "/assets/piano.html" : fx ? "/assets/fx.html" : "/assets/index.html";
                    if (path.equals(url.getPath())) {
                        try {
                            return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                                Collections.singletonMap("Cache-Control","no-store"), getAssets().open(path.substring(8)));
                        } catch (IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.<String,String>emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (cctv || piano) { cb.onReceiveValue(null); return true; }
                if (picker != null) { picker.onReceiveValue(null); picker = null; }
                picker = cb;
                try { Intent i = params.createIntent(); startActivityForResult(i, PICK); }
                catch (Exception ex) { picker.onReceiveValue(null); picker = null; toast("File picker not available."); }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> requestMedia(request));
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (request == pending) { pending = null; pendingResources = null; }
            }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                if (!trusted(Uri.parse(url))) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("OK",(d,w)->result.confirm())
                    .setOnCancelListener(d->result.cancel()).show(); return true;
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                if (!trusted(Uri.parse(url))) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("OK",(d,w)->result.confirm())
                    .setNegativeButton("Cancel",(d,w)->result.cancel()).setOnCancelListener(d->result.cancel()).show(); return true;
            }
            @Override public boolean onJsPrompt(WebView view, String url, String message, String value, JsPromptResult result) {
                if (!trusted(Uri.parse(url))) { result.cancel(); return true; }
                android.widget.EditText edit = new android.widget.EditText(MainActivity.this); edit.setText(value);
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setView(edit).setPositiveButton("OK",(d,w)->result.confirm(edit.getText().toString()))
                    .setNegativeButton("Cancel",(d,w)->result.cancel()).setOnCancelListener(d->result.cancel()).show(); return true;
            }
        });
        web.addJavascriptInterface(new NativeExports(), "TGGNative");
        web.loadUrl("https://" + HOST + (cctv ? "/assets/cctv.html" : piano ? "/assets/piano.html" : fx ? "/assets/fx.html" : "/assets/index.html"));
    }

    private boolean trusted(Uri url) {
        return url != null && "https".equals(url.getScheme()) && HOST.equalsIgnoreCase(url.getHost()) &&
            (url.getPort() == -1 || url.getPort() == 443) && url.getUserInfo() == null;
    }

    private String permissionFor(String resource) {
        if (!piano && !fx && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        if (cctv && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        return null;
    }
    private void requestMedia(PermissionRequest request) {
        if (isFinishing() || !trusted(request.getOrigin()) || pending != null) { request.deny(); return; }
        ArrayList<String> missing = new ArrayList<>();
        String[] resources = request.getResources();
        if (resources.length == 0) { request.deny(); return; }
        for (String resource:resources) {
            String permission = permissionFor(resource);
            if (permission == null) { request.deny(); return; }
            if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED && !missing.contains(permission)) missing.add(permission);
        }
        if (missing.isEmpty()) { request.grant(resources); return; }
        pending = request; pendingResources = resources;
        requestPermissions(missing.toArray(new String[0]), ALLOW);
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != ALLOW || pending == null) return;
        PermissionRequest request = pending; String[] resources = pendingResources;
        pending = null; pendingResources = null;
        for (String resource:resources) {
            String perm = permissionFor(resource);
            if (perm == null || checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) { request.deny(); return; }
        }
        if (!isFinishing()) request.grant(resources); else request.deny();
    }

    private void toast(String message) { Toast.makeText(this,message,Toast.LENGTH_LONG).show(); }
    private synchronized void clearExport() {
        if(saveFile!=null) saveFile.delete();
        saveFile=null; saveToken=null; saveName=null; saveMime=null; saveBytes=0; savePicking=false;
    }
    private class NativeExports {
        @JavascriptInterface public synchronized String beginSave(String name,String mime) {
            synchronized (MainActivity.this) {
                if (isFinishing() || saveToken != null || name == null || name.length() > 200 || mime == null) return "";
                if (!(mime.startsWith("audio/") || mime.startsWith("video/") || mime.startsWith("image/") || mime.equals("application/json") || mime.equals("application/octet-stream"))) return "";
                String safe = name.replaceAll("[^A-Za-z0-9._ -]", "_");
                if(safe.equals(".") || safe.equals("..") || safe.trim().isEmpty()) return "";
                try {
                    saveFile=File.createTempFile("tgg-export-",".tmp",getCacheDir());
                    saveToken=UUID.randomUUID().toString();saveName=safe;saveMime=mime.split(";")[0];saveBytes=0;return saveToken;
                } catch(IOException ex) { clearExport();return ""; }
            }
        }
        @JavascriptInterface public boolean appendSave(String token,String base64) {
            synchronized(MainActivity.this) {
                if(token==null||!token.equals(saveToken)||savePicking||saveFile==null||base64==null||base64.length()>190000) return false;
                try {
                    byte[] bytes=Base64.decode(base64,Base64.DEFAULT);
                    if(saveBytes+bytes.length>MAX_SAVE){ clearExport();return false; }
                    try(FileOutputStream out=new FileOutputStream(saveFile,true)){out.write(bytes);}
                    saveBytes+=bytes.length;return true;
                } catch(Exception ex){clearExport();return false;}
            }
        }
        @JavascriptInterface public boolean finishSave(String token) {
            synchronized(MainActivity.this) {
                if(token==null||!token.equals(saveToken)||savePicking||saveFile==null||saveBytes<=0)return false;
                savePicking=true;
                main.post(()->{
                    synchronized(MainActivity.this) {
                        if(isFinishing()||!savePicking||saveName==null){clearExport();return;}
                        Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(saveMime);
                        i.putExtra(Intent.EXTRA_TITLE,saveName);
                        try {startActivityForResult(i,SAVE);}catch(Exception ex){clearExport();toast("Save dialog unavailable.");}
                    }
                });
                return true;
            }
        }
        @JavascriptInterface public void cancelSave(String token) {
            synchronized(MainActivity.this){if(token!=null&&token.equals(saveToken)&&!savePicking)clearExport();}
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if(code==PICK){ValueCallback<Uri[]> cb=picker;picker=null;if(cb!=null)cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));}
        else if(code==SAVE) {
            synchronized(this) {
                if(result==RESULT_OK&&data!=null&&data.getData()!=null&&saveFile!=null) {
                    // Copy on a worker so large exports do not block the interface.
                    final Uri uri=data.getData();final File pendingFile=saveFile;final String token=saveToken;
                    new Thread(()->{
                        boolean ok=false;
                        try(InputStream in=new FileInputStream(pendingFile);OutputStream out=getContentResolver().openOutputStream(uri,"w")) {
                            if(out==null)throw new IOException("No output stream");
                            byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);out.flush();ok=true;
                        }catch(Exception ignored){}
                        final boolean success=ok;main.post(()->{synchronized(MainActivity.this){if(token.equals(saveToken))clearExport();}toast(success?"TGG file saved.":"Save failed. Choose another destination.");});
                    },"TGG-Export").start();
                } else {clearExport();toast("Save canceled.");}
            }
        }
    }
    @Override public void onBackPressed() {
        new AlertDialog.Builder(this).setTitle("Exit TGG?")
            .setMessage("Save any sessions or events you want to keep before exiting.")
            .setPositiveButton("Exit",(d,w)->finish()).setNegativeButton("Stay",null).show();
    }
    @Override protected void onPause() {
        super.onPause();
        if(web!=null)web.onPause();
    }
    @Override protected void onStop() {
        super.onStop();
        if(web!=null)web.evaluateJavascript(cctv ? "if(typeof stopCamera===\"function\")stopCamera(\"App hidden; camera stopped.\")" : "if(typeof recording!==\"undefined\"&&recording)record();if(typeof allKeysOff===\"function\")allKeysOff();if(typeof stopBeat===\"function\")stopBeat();",null);
    }
    @Override protected void onResume() {super.onResume();if(web!=null)web.onResume();}
    @Override protected void onDestroy() {
        if(picker!=null){picker.onReceiveValue(null);picker=null;}
        if(pending!=null){pending.deny();pending=null;}
        if(!savePicking)clearExport();
        if(web!=null){web.removeJavascriptInterface("TGGNative");web.stopLoading();web.destroy();web=null;}
        super.onDestroy();
    }
}
