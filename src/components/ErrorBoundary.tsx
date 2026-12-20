import React from 'react';
import { isRateLimitActive } from '../utils/apiClient';
import { isDynamicImportError } from '../utils/lazyWithRetry';

interface ErrorBoundaryState {
  hasError: boolean;
  isRateOrChunkIssue: boolean;
}

const TELEMETRY_WINDOW_MS = 60_000;
const MAX_TELEMETRY_PER_WINDOW = 3;
const recentTelemetryTimestamps: number[] = [];
const sentTelemetryKeys = new Set<string>();

export function sendCrashTelemetry(payload: {
  source: string;
  message: string;
  stack?: string;
}) {
  try {
    if (isRateLimitActive()) return;
    if (/Rate exceeded|Failed to fetch dynamically imported module/i.test(payload.message)) {
      return;
    }
    const now = Date.now();
    while (recentTelemetryTimestamps.length > 0 && now - recentTelemetryTimestamps[0] > TELEMETRY_WINDOW_MS) {
      recentTelemetryTimestamps.shift();
    }
    if (recentTelemetryTimestamps.length >= MAX_TELEMETRY_PER_WINDOW) {
      return;
    }
    const dedupeKey = `${payload.source}:${payload.message.slice(0, 140)}`;
    if (sentTelemetryKeys.has(dedupeKey)) {
      return;
    }
    sentTelemetryKeys.add(dedupeKey);
    recentTelemetryTimestamps.push(now);

    const isNative = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    void fetch('/api/telemetry/crash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        platform: isNative ? 'android' : 'web',
        appVersion: String(import.meta.env.VITE_ANDROID_APK_VERSION || '1.0.0'),
        source: payload.source,
        message: payload.message.slice(0, 500),
        stack: payload.stack?.slice(0, 3000),
        url: typeof window !== 'undefined' ? window.location.pathname : undefined,
      }),
    }).catch(() => {});
  } catch {
    // Never throw from telemetry
  }
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, isRateOrChunkIssue: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      isRateOrChunkIssue: isDynamicImportError(error) || /Rate exceeded/i.test(error?.message || ''),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[App ErrorBoundary]', error.message, info.componentStack);
    sendCrashTelemetry({
      source: 'error_boundary',
      message: error.message || 'React render error',
      stack: `${error.stack || ''}\n${info.componentStack || ''}`,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#F6F4FF] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-slate-900 dark:bg-[#070B14] dark:text-white">
          <div className="w-full max-w-sm rounded-3xl border border-violet-200 bg-white p-6 shadow-2xl dark:border-cyan-500/25 dark:bg-[#0D1526]">
            <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {this.state.isRateOrChunkIssue ? 'Connection Busy — Ready to Retry' : 'Something needs a quick refresh'}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {this.state.isRateOrChunkIssue
                ? 'A view module was temporarily throttled by the server preview proxy. Wait a couple of seconds and tap Try Again — your session stays intact.'
                : 'OG VELOCITY recovered from an unexpected display hiccup. Tap below to continue cleanly — your session and data remain safe.'}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, isRateOrChunkIssue: false })}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-xs font-black text-white shadow-lg hover:brightness-105 dark:from-cyan-500 dark:to-teal-400 dark:text-slate-950"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
              >
                Reload OG VELOCITY
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
