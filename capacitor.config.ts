const remoteOrigin = process.env.CAPACITOR_SERVER_URL?.trim();

const config = {
  appId: 'com.ogvelocity.app',
  appName: 'OG VELOCITY',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    ...(remoteOrigin ? { url: remoteOrigin, cleartext: false } : {}),
    allowNavigation: [
      'ogvelocity.xyz',
      '*.ogvelocity.xyz',
      '*.run.app',
      '*.firebaseapp.com',
      'accounts.google.com',
      '*.facebook.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#090B12',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#090B12',
    },
  },
};

export default config;
