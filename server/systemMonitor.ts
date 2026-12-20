import fs from 'fs';
import os from 'os';
import { monitorEventLoopDelay } from 'perf_hooks';

export interface VoiceQualityTelemetrySample {
  roomId: string;
  provider: 'livekit' | 'webrtc' | 'agora';
  rttMs: number;
  jitterMs: number;
  packetLossPct: number;
  usingTurnRelay: boolean;
  networkType?: string;
  at: number;
}

export interface SystemResourceSnapshot {
  host: {
    platform: string;
    cpuCores: number;
    cpuUsagePercent: number;
    loadAvg1m: number;
    loadAvg5m: number;
    loadAvg15m: number;
    totalRamMb: number;
    freeRamMb: number;
    usedRamMb: number;
    ramUsagePercent: number;
  };
  eventLoop: {
    p50Ms: number;
    p95Ms: number;
    maxMs: number;
  };
  bandwidth: {
    rxKbps: number;
    txKbps: number;
    totalRxMb: number;
    totalTxMb: number;
    available: boolean;
  };
  voiceQuality: {
    sampleCount5m: number;
    avgRttMs: number;
    avgJitterMs: number;
    avgPacketLossPct: number;
    turnRelayUsagePct: number;
    degradedReports5m: number;
  };
}

function readCpuTotals(): { idle: number; total: number } {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total };
}

function readLinuxNetBytes(): { rx: number; tx: number } | null {
  try {
    if (process.platform !== 'linux') return null;
    const raw = fs.readFileSync('/proc/net/dev', 'utf8');
    let rx = 0;
    let tx = 0;
    for (const line of raw.split('\n').slice(2)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('lo:')) continue;
      const parts = trimmed.split(/[:\s]+/).filter(Boolean);
      if (parts.length >= 10) {
        rx += Number(parts[1]) || 0;
        tx += Number(parts[9]) || 0;
      }
    }
    return { rx, tx };
  } catch {
    return null;
  }
}

class SystemResourceMonitor {
  private lastCpu = readCpuTotals();
  private lastNet = readLinuxNetBytes();
  private lastNetAt = Date.now();
  private lastRxKbps = 0;
  private lastTxKbps = 0;
  private cpuUsagePercent = 0;
  private readonly loopMonitor = monitorEventLoopDelay({ resolution: 20 });
  private voiceSamples: VoiceQualityTelemetrySample[] = [];
  private sampleTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.loopMonitor.enable();
    this.sampleTimer = setInterval(() => this.sample(), 5000);
    this.sampleTimer.unref();
  }

  private sample() {
    const curCpu = readCpuTotals();
    const idleDelta = curCpu.idle - this.lastCpu.idle;
    const totalDelta = curCpu.total - this.lastCpu.total;
    if (totalDelta > 0) {
      this.cpuUsagePercent = Math.max(
        0,
        Math.min(100, Math.round(((1 - idleDelta / totalDelta) * 100) * 10) / 10)
      );
    }
    this.lastCpu = curCpu;

    const now = Date.now();
    const curNet = readLinuxNetBytes();
    if (curNet && this.lastNet) {
      const elapsedSec = Math.max(0.5, (now - this.lastNetAt) / 1000);
      const rxDelta = Math.max(0, curNet.rx - this.lastNet.rx);
      const txDelta = Math.max(0, curNet.tx - this.lastNet.tx);
      this.lastRxKbps = Math.round(((rxDelta * 8) / 1000 / elapsedSec) * 10) / 10;
      this.lastTxKbps = Math.round(((txDelta * 8) / 1000 / elapsedSec) * 10) / 10;
    }
    if (curNet) {
      this.lastNet = curNet;
      this.lastNetAt = now;
    }

    // Prune voice quality samples older than 5 minutes
    const cutoff = now - 5 * 60 * 1000;
    if (this.voiceSamples.length > 0) {
      this.voiceSamples = this.voiceSamples.filter((s) => s.at >= cutoff).slice(-500);
    }
  }

  public recordVoiceQualitySample(sample: Omit<VoiceQualityTelemetrySample, 'at'>) {
    this.voiceSamples.push({
      ...sample,
      rttMs: Math.max(0, Math.min(5000, Number(sample.rttMs || 0))),
      jitterMs: Math.max(0, Math.min(2000, Number(sample.jitterMs || 0))),
      packetLossPct: Math.max(0, Math.min(100, Number(sample.packetLossPct || 0))),
      at: Date.now(),
    });
    if (this.voiceSamples.length > 500) {
      this.voiceSamples.shift();
    }
  }

  public getSnapshot(): SystemResourceSnapshot {
    const totalRamBytes = os.totalmem();
    const freeRamBytes = os.freemem();
    const usedRamBytes = Math.max(0, totalRamBytes - freeRamBytes);
    const loads = os.loadavg();
    const now = Date.now();
    const cutoff = now - 5 * 60 * 1000;
    const recentVoice = this.voiceSamples.filter((s) => s.at >= cutoff);
    const n = recentVoice.length;

    const avgRttMs =
      n > 0 ? Math.round((recentVoice.reduce((s, x) => s + x.rttMs, 0) / n) * 10) / 10 : 0;
    const avgJitterMs =
      n > 0 ? Math.round((recentVoice.reduce((s, x) => s + x.jitterMs, 0) / n) * 10) / 10 : 0;
    const avgPacketLossPct =
      n > 0 ? Math.round((recentVoice.reduce((s, x) => s + x.packetLossPct, 0) / n) * 10) / 10 : 0;
    const turnRelayUsagePct =
      n > 0
        ? Math.round((recentVoice.filter((x) => x.usingTurnRelay).length / n) * 1000) / 10
        : 0;
    const degradedReports5m = recentVoice.filter(
      (x) => x.packetLossPct >= 5 || x.rttMs >= 350
    ).length;

    return {
      host: {
        platform: `${os.platform()}/${os.arch()}`,
        cpuCores: os.cpus().length,
        cpuUsagePercent: this.cpuUsagePercent,
        loadAvg1m: Math.round((loads[0] || 0) * 100) / 100,
        loadAvg5m: Math.round((loads[1] || 0) * 100) / 100,
        loadAvg15m: Math.round((loads[2] || 0) * 100) / 100,
        totalRamMb: Math.round(totalRamBytes / (1024 * 1024)),
        freeRamMb: Math.round(freeRamBytes / (1024 * 1024)),
        usedRamMb: Math.round(usedRamBytes / (1024 * 1024)),
        ramUsagePercent:
          totalRamBytes > 0 ? Math.round((usedRamBytes / totalRamBytes) * 1000) / 10 : 0,
      },
      eventLoop: {
        p50Ms: Math.round((this.loopMonitor.percentile(50) / 1e6) * 100) / 100,
        p95Ms: Math.round((this.loopMonitor.percentile(95) / 1e6) * 100) / 100,
        maxMs: Math.round((this.loopMonitor.max / 1e6) * 100) / 100,
      },
      bandwidth: {
        rxKbps: this.lastRxKbps,
        txKbps: this.lastTxKbps,
        totalRxMb: this.lastNet ? Math.round((this.lastNet.rx / (1024 * 1024)) * 10) / 10 : 0,
        totalTxMb: this.lastNet ? Math.round((this.lastNet.tx / (1024 * 1024)) * 10) / 10 : 0,
        available: this.lastNet !== null,
      },
      voiceQuality: {
        sampleCount5m: n,
        avgRttMs,
        avgJitterMs,
        avgPacketLossPct,
        turnRelayUsagePct,
        degradedReports5m,
      },
    };
  }

  public shutdown() {
    clearInterval(this.sampleTimer);
    this.loopMonitor.disable();
  }
}

export const systemMonitor = new SystemResourceMonitor();
