# OG VELOCITY — Production VPS Deployment, Architecture & Capacity Guide

**Target VPS Specification:** 8 vCPU · 24–32 GB RAM · 200 GB NVMe SSD · 1 Gbps NIC · 20–32 TB/mo Bandwidth · Ubuntu 24.04 LTS · India (Mumbai/Bangalore) or Singapore  
**Target Scale:** Up to 1,500 concurrent users · Multiple real-time voice rooms (≥15 users/room, up to 15 simultaneous speakers/room)  
**Production Stack:** Docker Compose (`ogv-app`, `postgres:16-alpine`, `redis:7-alpine`, `livekit/livekit-server:v1.8` with built-in TURN/TLS, `nginx:1.27-alpine` or optional `Caddyfile`, `ogv-pg-backup`, optional `minio` S3, optional `coturn`)

---

## 1. Complete Technical Stack & Architecture Overview

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS 4, Capacitor 8 (Android APK) | Served as static SPA + immutable `/assets` from `dist/` |
| Backend | Node.js 22, Express 4, `ws` 8 (WebSocket hub), Drizzle ORM 0.45 | Bundled to `dist-server/server.js` via `esbuild` |
| Primary Database | PostgreSQL 16 (`pg` Pool, 81 tables in `src/db/schema.ts`) | Authoritative state for users, wallets, gifts, PK, games, chat, rooms, weddings, admin |
| Firebase | Firebase Auth (Google & Facebook verified ID tokens) + Firestore + Storage + FCM HTTP v1 | Dual-project auth support (`og-velocity` + applet project); strict `firestore.rules` & `storage.rules` |
| Real-Time Bus | Redis 7 (`server/redisBus.ts` + LiveKit SFU Redis state) | Pub/Sub cross-instance fan-out, single-use WS auth tickets, LiveKit clustering |
| Voice SFU & TURN | Self-Hosted LiveKit Server v1.8 (`livekit-server-sdk` / `livekit-client`) + Built-in TURN/TLS (3478/5349) | LiveKit Cloud & WebRTC mesh fallback remain 100% preserved |
| Object Storage | S3-compatible (`server/s3Storage.ts`: AWS S3, Cloudflare R2, or MinIO) | Offloads music, images, animated gifts & videos out of PostgreSQL |
| Reverse Proxy & TLS | Nginx 1.27 + Let's Encrypt Certbot (`deploy/nginx/zayro.conf`) or Caddy 2 (`deploy/Caddyfile`) | TLS 1.2/1.3, HTTP/2, HSTS, `/ws` & LiveKit WSS upgrade, CGNAT-safe rate limits |

---

## 2. Domain & DNS Records (Configure Before Issuing TLS)

Point the following DNS records to your VPS public IPv4 (and IPv6 `AAAA` if provisioned):

| Hostname | Type | Value | Proxy Mode | Purpose |
| --- | --- | --- | --- | --- |
| `app.yourdomain.com` | `A` | `<VPS_IPV4>` | DNS-Only (recommended for WS) | Main OG VELOCITY web app, REST API, `/ws` Realtime |
| `livekit.yourdomain.com` | `A` | `<VPS_IPV4>` | **DNS-Only (Grey Cloud)** | LiveKit SFU WSS signaling (`wss://livekit.yourdomain.com`) |
| `turn.yourdomain.com` | `A` | `<VPS_IPV4>` | **DNS-Only (Grey Cloud)** | LiveKit built-in TURN/TURNS relay (`3478/udp`, `5349/tcp`) |
| `cdn.yourdomain.com` | `CNAME` / `A` | R2/S3 CDN or `<VPS_IPV4>` | Proxied OK | Static media & gift animations CDN (optional) |

> **CRITICAL — Do NOT proxy `livekit.yourdomain.com` or `turn.yourdomain.com` through Cloudflare orange-cloud.** Cloudflare's standard proxy drops WebRTC UDP media and non-HTTP TURN/TLS traffic on ports `3478/5349`.

### Required Firebase Console Setup (Zero Login Breakage)
1. Open **Firebase Console → Authentication → Settings → Authorized domains** for your active project (`og-velocity` and/or applet project).
2. Add `app.yourdomain.com` (and root domain if used).
3. Verify Google & Facebook OAuth redirect URIs remain untouched. Existing user UIDs, coins, VIP levels, charm, inventory, and rooms are matched by verified Firebase UID / email and are **never reset**.

---

## 3. Firewall & Required Ports (UFW + VPS Provider Security Group)

Open **only** these inbound ports on both your VPS provider firewall and Ubuntu UFW (applied automatically by `deploy/scripts/setup-vps.sh`):

| Port(s) | Protocol | Source | Service |
| --- | --- | --- | --- |
| `22` | TCP | Admin IP (or Any + fail2ban) | SSH |
| `80` | TCP | Any | HTTP -> HTTPS redirect + Let's Encrypt ACME |
| `443` | TCP | Any | HTTPS, `/ws` Realtime WebSocket, LiveKit WSS Signaling |
| `3478` | UDP + TCP | Any | LiveKit Built-in STUN/TURN |
| `5349` | TCP + UDP | Any | LiveKit Built-in TURNS (TLS/DTLS — critical for Indian Jio/Airtel CGNAT & corporate Wi-Fi) |
| `7881` | TCP | Any | LiveKit RTC ICE-over-TCP fallback |
| `40000–49999` | UDP | Any | TURN Media Relay UDP range |
| `50000–60000` | UDP | Any | LiveKit SFU WebRTC RTP/RTCP media range (10,001 ports for 1,500+ users) |
| `7880` | TCP | `172.16.0.0/12` ONLY | Internal Docker `ogv-app` -> LiveKit `RoomServiceClient` API (blocked from public internet) |

> **Never expose publicly:** PostgreSQL (`5432`), Redis (`6379`), Node (`3000`), LiveKit Prometheus (`6789`), MinIO (`9000/9001`).

---

## 4. Step-by-Step Ubuntu 24.04 LTS Deployment

### Step 4.1 — OS Hardening, Docker, Sysctl & UFW
```bash
ssh root@<VPS_IPV4>
mkdir -p /opt/ogvelocity && cd /opt/ogvelocity
# Clone or rsync your repository into /opt/ogvelocity
sudo bash deploy/scripts/setup-vps.sh
```

### Step 4.2 — Issue Unified Let's Encrypt SAN Certificate
Issue one SAN certificate covering all three hostnames (shared by Nginx and LiveKit built-in TURN/TLS):
```bash
sudo certbot certonly --standalone \
  -d app.yourdomain.com \
  -d livekit.yourdomain.com \
  -d turn.yourdomain.com \
  --agree-tos --email admin@yourdomain.com --non-interactive
```
Verify auto-renewal and add a deploy hook so Nginx & LiveKit reload renewed certificates cleanly:
```bash
sudo mkdir -p /etc/letsencrypt/renewal-hooks/deploy
cat <<'EOF' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-ogv.sh
#!/usr/bin/env bash
docker exec ogv-nginx nginx -s reload || true
docker restart ogv-livekit || true
EOF
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-ogv.sh
sudo systemctl status certbot.timer
```

### Step 4.3 — Generate Production Secrets & Create `.env`
```bash
cd /opt/ogvelocity
cp .env.example .env
chmod 600 .env

# Generate high-entropy secrets and paste each into .env:
echo "SESSION_SECRET=$(openssl rand -hex 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "REDIS_PASSWORD=$(openssl rand -hex 24)"
echo "LIVEKIT_API_KEY=API$(openssl rand -hex 8)"
echo "LIVEKIT_API_SECRET=$(openssl rand -hex 24)"
echo "METRICS_BEARER_TOKEN=$(openssl rand -hex 24)"
```
Fill in `.env`:
- `APP_URL="https://app.yourdomain.com"`, `APP_DOMAIN="app.yourdomain.com"`, `LIVEKIT_DOMAIN="livekit.yourdomain.com"`, `TURN_DOMAIN="turn.yourdomain.com"`
- `LIVEKIT_URL="wss://livekit.yourdomain.com"`
- `LIVEKIT_INTERNAL_URL="http://host.docker.internal:7880"`
- `LIVEKIT_BUILTIN_TURN_ENABLED="true"`
- `VOICE_PLAN_TIER="self_hosted"`
- `VOICE_MAX_ROOMS="100"`, `VOICE_MAX_PARTICIPANTS_PER_ROOM="25"`, `VOICE_MAX_TOTAL_PARTICIPANTS="1500"`
- `PG_POOL_MAX="40"`
- Optional S3/R2 storage (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`)
- Optional FCM HTTP v1 credentials (`FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`)
- **Keep `PAYMENT_RECONCILIATION_ENABLED="false"`** until payment gateway webhooks & bank settlement are audited.

> **Using LiveKit Cloud instead?** Simply leave `LIVEKIT_INTERNAL_URL=""`, set `LIVEKIT_URL="wss://<your-project>.livekit.cloud"`, set `VOICE_PLAN_TIER="ship"` (or `scale`), and start Docker Compose without the `livekit` service (`docker compose -f docker-compose.prod.yml up -d postgres redis app nginx postgres-backup`).

### Step 4.4 — Replace Placeholders in `deploy/livekit.yaml` & `deploy/nginx/zayro.conf`
1. In `deploy/livekit.yaml`:
   - Replace `REPLACE_WITH_REDIS_PASSWORD` with your `REDIS_PASSWORD`.
   - Replace `REPLACE_WITH_LIVEKIT_API_KEY` and `REPLACE_WITH_LIVEKIT_API_SECRET` with your `.env` values.
   - Replace `yourdomain.com` with your real domain (in `turn.domain`, `turn.cert_file`, `turn.key_file`).
2. In `deploy/nginx/zayro.conf`:
   - Replace all `yourdomain.com` occurrences with your real domain.
3. *(Optional)* If you prefer Caddy 2 instead of Nginx, edit `deploy/Caddyfile` with your domain and email.

### Step 4.5 — Launch & Verify Production Stack
```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```
Run health & LiveKit verification checks:
```bash
# 1. Public health check
curl -sS https://app.yourdomain.com/api/health | jq .
# Expected: status:"ok", dbReady:true, redisConnected:true, livekitConfigured:true,
# livekitMode:"self_hosted", livekitInternalUrlUsed:true, builtinTurnEnabled:true, turnConfigured:true

# 2. Verify LiveKit RoomService reachable from app container
docker exec ogv-app node -e "fetch('http://host.docker.internal:7880').then(r=>console.log('LiveKit HTTP:', r.status)).catch(console.error)"

# 3. Verify LiveKit TLS/WSS endpoint externally
curl -I https://livekit.yourdomain.com
```

---

## 5. Safe Database Migration, Automated Backups & Disaster Recovery

### 5.1 Importing Existing Data (Zero User / Coin / VIP Reset)
```bash
# Export from existing database:
pg_dump --format=plain --no-owner --no-privileges "$OLD_DATABASE_URL" | gzip -9 > ogv_export.sql.gz

# Copy to VPS and restore into ogv-postgres:
scp ogv_export.sql.gz root@<VPS_IPV4>:/opt/ogvelocity/backups/postgres/
bash deploy/scripts/restore-postgres.sh ./backups/postgres/ogv_export.sql.gz
```

### 5.2 Applying Production Indexes Safely
```bash
bash deploy/scripts/migrate-db.sh up
# Safe rollback (never touches user accounts, wallets, VIP, or rooms):
bash deploy/scripts/migrate-db.sh rollback
```

### 5.3 Automated Backups & Offsite Sync
- `ogv-pg-backup` runs daily at **03:00 UTC**, writes `gzip -t` integrity-verified dumps into `./backups/postgres/`, and prunes archives older than `BACKUP_RETENTION_DAYS` (default `14`).
- Mirror `./backups/postgres/` nightly to Cloudflare R2 / AWS S3 using `rclone sync` or `aws s3 sync` so backups survive VPS disk loss.

---

## 6. Monitoring, Logging & Alert Thresholds

1. **Docker Log Rotation:** All containers use `json-file` with `max-size: 25m` × `max-file: 5` (max 125 MB/container) to protect the 200 GB NVMe disk.
2. **Prometheus Metrics:**
   - App & host metrics: `GET https://app.yourdomain.com/api/metrics` (`Authorization: Bearer <METRICS_BEARER_TOKEN>`)
   - LiveKit SFU metrics: `http://127.0.0.1:6789/metrics` (localhost-only; scrape via local Prometheus / Grafana Agent)
3. **In-App Admin Panel:** `GET /api/admin/server-metrics` shows live CPU %, RAM %, event-loop lag (p50/p95/max), NIC RX/TX kbps, PostgreSQL pool health, Redis Pub/Sub status, and 5-minute voice quality telemetry (RTT, jitter, packet loss %, TURN relay %).
4. **Recommended Alert Thresholds:**
   - Host CPU > **75%** sustained for 5 min (critical > **85%**)
   - Host RAM > **80%**
   - Node.js event-loop p95 lag > **50 ms**
   - PostgreSQL `zayro_pg_pool_waiting > 5`
   - UDP packet receive errors (`netstat -su` / `nstat -az UdpInErrors`) increasing
   - Voice average packet loss > **4%** or RTT > **200 ms**

---

## 7. Performance & Capacity Plan (ESTIMATED — Must Be Verified by Live Load Test)

> **Important Honesty Notice:** All figures below are **engineering estimates** derived from OG VELOCITY's configured Opus speech codec (`28 kbps` payload + IP/UDP/SRTP/RED overhead ≈ **40 kbps wire rate** per active speaking stream, `DTX = true` dropping silent mics to **~4 kbps**, and ~25% Indian/SEA mobile users traversing built-in TURN relay). **Real-world capacity MUST be verified on the target VPS using the staged load test in Section 8.**

### Per-Room Audio Bandwidth Model (15 Users/Room, 15 Seated Mics)
- **Scenario A — Realistic Conversational Voice (DTX active, 3 simultaneous active talkers at any instant):**
  - SFU ingress: `3×40 + 12×4 = 0.17 Mbps` · SFU egress: `42×40 + 0.20 = 1.88 Mbps` · With 25% TURN relay overhead: **~2.35 Mbps egress** (**~2.7 Mbps** bidirectional) per room.
- **Scenario B — Extreme Continuous Stress (ALL 15 speakers talking continuously with zero DTX silence, e.g., loud music/crowd):**
  - SFU ingress: `15×40 = 0.60 Mbps` · SFU egress: `15×14×40 = 8.40 Mbps` · With 25% TURN relay overhead: **~10.5 Mbps egress** (**~11.8 Mbps** bidirectional) per room.

### Scaling Table: 100 to 1,500 Concurrent Users (Rooms of 15 Users)

| Concurrent Users | Active Rooms (15/room) | Est. CPU (Realistic / 15-Talker Stress) | Est. RAM (Total Stack) | Est. Egress Mbps (Realistic / Stress) | Est. Monthly Bandwidth (Realistic: 8h/day peak / 24×7) | Fits 8 vCPU · 24–32 GB · 1 Gbps · 20–32 TB VPS? |
| --- | --- | --- | --- | --- | --- | --- |
| **100** | 7 | 1.5–2.0 / 2.5 vCPU | 5.5–6.5 GB | 16.5 / 73.5 Mbps | 1.4 TB / 4.2 TB | **Yes — Large Headroom** |
| **300** | 20 | 2.5–3.0 / 4.0 vCPU | 7.5–9.0 GB | 47.0 / 210 Mbps | 4.0 TB / 12.0 TB | **Yes — Comfortable** |
| **500** | 33 | 3.5–4.0 / 5.5 vCPU | 9.5–11.5 GB | 78.0 / 347 Mbps | 6.6 TB / 19.8 TB | **Yes — Comfortable** |
| **1,000** | 67 | 5.0–6.0 / 7.8 vCPU | 13–15.5 GB | 157 / 703 Mbps | 13.3 TB / 39.9 TB | **Realistic: Yes · Stress/24×7: Near Limit** |
| **1,500** | 100 | 6.5–7.5 / **>10 vCPU** | 16–19.5 GB | 235 / **1,050 Mbps** | **19.9 TB** / **59.8 TB** | **Realistic (peak hours): Tight · Continuous 15-speaker stress or 24×7: Exceeds 8 vCPU, 1 Gbps & 32 TB** |

### Key Capacity Takeaways for Your 8 vCPU / 24–32 GB / 1 Gbps / 20–32 TB VPS
1. **RAM (24–32 GB) & NVMe (200 GB):** Plenty of headroom for 1,500 users (choose **32 GB RAM** if price difference is small for comfortable OS page cache).
2. **Primary Bottlenecks Above 1,000 Users:**
   - **CPU & NIC Bandwidth** if rooms have 8–15 simultaneous continuous talkers (e.g., music/background noise preventing Opus DTX silence).
   - **Monthly Bandwidth Quota (20–32 TB):** At 1,500 concurrent users with realistic 8h/day peak-equivalent utilization, monthly transfer is **~20 TB** (safe inside 32 TB, tight inside 20 TB). Sustained 24×7 at 1,500 users exceeds 32 TB.
3. **Zero-Rework Horizontal Scaling Path:** Because Redis Pub/Sub is already wired for both `ogv-app` and LiveKit, when live metrics approach **70% CPU or 500 Mbps egress** (~900–1,100 concurrent voice users), move **LiveKit SFU to a dedicated 8–16 vCPU media VPS** while keeping PostgreSQL + Redis + Node on VPS #1.

---

## 8. Realistic Load-Testing Plan (Estimated vs. Tested)

Never assume capacity from math alone. Run staged tests from a **separate load-generator VM** in India/Singapore before opening to 1,500 users:

### Phase 1 — Signaling, Token Minting & WebSocket Fan-Out (Can Run Locally or Staging)
```bash
node scripts/loadtest-staged.mjs --per-room=15 --stages=100,300,500,1000,1500
```
*Validates:* JWT token minting latency, room capacity locks, WebSocket join/gift fan-out latency, Node.js event-loop p95 lag, and RSS memory. *(Does NOT test real UDP RTP media or TURN traversal.)*

### Phase 2 — Real WebRTC Opus Audio SFU Load Test (Requires Live VPS + Separate Load VM)
Install LiveKit CLI (`curl -sSL https://get.livekit.io/cli | bash`) on a separate cloud VM and ramp in 5 stages while watching `htop`, `docker stats`, `nstat -az UdpInErrors`, and `/api/metrics`:

```bash
# Stage 1 — 100 users (7 rooms x 15 users; run 7 parallel rooms)
lk load-test \
  --url wss://livekit.yourdomain.com \
  --api-key "$LIVEKIT_API_KEY" \
  --api-secret "$LIVEKIT_API_SECRET" \
  --room prod:loadtest-1 \
  --audio-publishers 15 \
  --subscribers 0 \
  --duration 5m

# Stage 2 — Ramp to 300 -> 500 -> 1,000 -> 1,500 users across rooms of 15
# Include 25% of clients with forced TURN/TLS relay testing to validate port 5349 under load!
```
**Stop ramping immediately if:** host CPU stays > 75%, `UdpInErrors` climbs, average RTT exceeds 180 ms, or packet loss exceeds 2%.

### Phase 3 — Real Mobile Network & Device QA
Test on physical Android devices (3–4 GB RAM low-end + mid-range) on Jio 4G/5G, Airtel 4G/5G, and restrictive office Wi-Fi:
- Verify Google Sign-In preserves existing UID, coins, VIP, charm, inventory, and room levels.
- Verify 15-seat room audio has zero duplicate voices, zero echo, and clean mic mute/unmute + seat switching.
- Verify automatic TURN/TLS relay fallback when UDP is blocked.
- Verify automatic reconnect during 4G <-> Wi-Fi handoff and app backgrounding.

---

## 9. Estimated Monthly Infrastructure Cost (India / Singapore)

| Component | Recommended Option | Est. Monthly Cost (USD) |
| --- | --- | --- |
| Primary VPS (8 vCPU, 24–32 GB RAM, 200 GB NVMe, 1 Gbps, 20–32 TB, Singapore/India) | Contabo / Hetzner SG / Hostinger KVM8 / DigitalOcean / Vultr | **$30 – $95 / mo** *(budget VPS $30–$50; Tier-1 cloud $80–$160)* |
| Domain Name (`.com` / `.xyz`) | Cloudflare Registrar / Namecheap | **$1 – $2 / mo** (~$12/yr) |
| SSL / TLS Certificates | Let's Encrypt (Certbot / Caddy) | **$0** |
| Self-Hosted LiveKit + Built-in TURN + PostgreSQL + Redis | Included on VPS | **$0 license** *(vs $300–$1,200+/mo on LiveKit Cloud at 1,500 users)* |
| Object Storage + Offsite Backups (optional) | Cloudflare R2 (zero egress) or AWS S3 `ap-south-1` | **$0 – $15 / mo** |
| Firebase Auth + FCM Push | Firebase Spark / Blaze | **$0 – $10 / mo** *(Auth & FCM free; Firestore pay-as-you-go)* |
| **Total Initial Monthly Estimate** | **Single VPS Production Stack** | **~$35 – $120 / mo** |
| *Optional Phase-2 Dedicated LiveKit Media Node (above ~1,000–1,200 users)* | *Second 8 vCPU VPS in same region* | *+$35 – $90 / mo* |
