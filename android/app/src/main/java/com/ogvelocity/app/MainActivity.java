package com.ogvelocity.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private PermissionRequest pendingWebPermissionRequest = null;

    private final ActivityResultLauncher<String> audioPermissionLauncher =
        registerForActivityResult(new ActivityResultContracts.RequestPermission(), isGranted -> {
            if (pendingWebPermissionRequest != null) {
                if (isGranted) {
                    pendingWebPermissionRequest.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                } else {
                    pendingWebPermissionRequest.deny();
                }
                pendingWebPermissionRequest = null;
            }
        });

    private final ActivityResultLauncher<String> notificationPermissionLauncher =
        registerForActivityResult(new ActivityResultContracts.RequestPermission(), _granted -> {
            // Foreground voice service remains functional even if user declines notification visibility
        });

    private class VoiceServiceJsBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public void start(final String roomTitle) {
            runOnUiThread(() -> {
                if (
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS) !=
                    PackageManager.PERMISSION_GRANTED
                ) {
                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
                }
                Intent svcIntent = new Intent(MainActivity.this, VoiceRoomForegroundService.class);
                svcIntent.putExtra(
                    VoiceRoomForegroundService.EXTRA_ROOM_TITLE,
                    roomTitle != null && !roomTitle.trim().isEmpty() ? roomTitle.trim() : "ZAYRO Live Voice Room"
                );
                ContextCompat.startForegroundService(MainActivity.this, svcIntent);
            });
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                Intent svcIntent = new Intent(MainActivity.this, VoiceRoomForegroundService.class);
                stopService(svcIntent);
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setBackgroundColor(Color.parseColor("#090B12"));
            webView.addJavascriptInterface(new VoiceServiceJsBridge(), "ZayroVoiceService");

            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);

            webView.setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        List<String> granted = new ArrayList<>();
                        boolean needsAudio = false;
                        for (String res : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                if (
                                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) ==
                                    PackageManager.PERMISSION_GRANTED
                                ) {
                                    granted.add(res);
                                } else {
                                    needsAudio = true;
                                }
                            }
                        }

                        if (!granted.isEmpty()) {
                            request.grant(granted.toArray(new String[0]));
                        } else if (needsAudio) {
                            if (pendingWebPermissionRequest != null) {
                                pendingWebPermissionRequest.deny();
                            }
                            pendingWebPermissionRequest = request;
                            audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO);
                        } else {
                            super.onPermissionRequest(request);
                        }
                    });
                }
            });
        }
    }

    @Override
    public void onDestroy() {
        try {
            stopService(new Intent(this, VoiceRoomForegroundService.class));
        } catch (Exception ignored) {
            // ignore
        }
        super.onDestroy();
    }
}
