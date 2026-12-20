import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary, sendCrashTelemetry } from './components/ErrorBoundary.tsx';
import { clearChunkReloadGuard } from './utils/lazyWithRetry.ts';
import { ogRealtime } from './utils/realtimeClient.ts';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    // Prevent unhandled reload storms; lazyWithRetry & ErrorBoundary let user retry safely
    event.preventDefault();
  });

  window.setTimeout(() => {
    clearChunkReloadGuard();
  }, 10_000);

  const configuredApiBase = String(import.meta.env.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/$/, '');

  if (configuredApiBase && /^https?:\/\//i.test(configuredApiBase)) {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        return nativeFetch(`${configuredApiBase}${input}`, init);
      }
      if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        return nativeFetch(`${configuredApiBase}${input.pathname}${input.search}`, init);
      }
      return nativeFetch(input, init);
    };
  }

  if (Capacitor.isNativePlatform()) {
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: '#090B12' }).catch(() => {});
    void SplashScreen.hide().catch(() => {});
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        ogRealtime.handleAppForegroundResume();
      }
    }).catch(() => {});
    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void CapacitorApp.minimizeApp().catch(() => {});
      }
    }).catch(() => {});
  }

  window.addEventListener('error', (event) => {
    if (event.message) {
      if (
        /Rate exceeded|Failed to fetch dynamically imported module|WebSocket closed without opened/i.test(
          event.message
        )
      ) {
        return;
      }
      sendCrashTelemetry({
        source: 'window_error',
        message: event.message,
        stack: event.error instanceof Error ? event.error.stack : undefined,
      });
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    const stack = reason instanceof Error ? reason.stack : undefined;
    if (
      (msg.includes('WebSocket closed without opened') && (!stack || stack.includes('@vite/client'))) ||
      /Rate exceeded|Failed to fetch dynamically imported module/i.test(msg)
    ) {
      return;
    }
    sendCrashTelemetry({
      source: 'unhandled_rejection',
      message: msg,
      stack,
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
