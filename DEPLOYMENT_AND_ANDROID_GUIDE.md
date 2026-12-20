# OG VELOCITY — Production Cloud & Android APK Deployment Guide

This guide covers deploying **OG VELOCITY** as a shared Web + Android (`com.ogvelocity.app`) platform using Firebase Hosting, Google Cloud Run (`asia-south1`), Cloud SQL (PostgreSQL), Firestore, and Capacitor.

---

## 1. Prerequisites
- **Node.js 22+** and **npm 10+**
- **Google Cloud CLI (`gcloud`)** & **Firebase CLI (`firebase-tools`)**
- **Android Studio** + **JDK 17+** & **Android SDK Platform 36** (for compiling the signed `.apk` on Windows/macOS/Linux)

---

## 2. Production Cloud Infrastructure (Backend + Web)

### A. Secrets & Environment Variables
Never commit secrets to git. Set these in **Google Secret Manager / Cloud Run** (see `.env.example` and `cloudrun-service.yaml`):
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` (or `DATABASE_URL`) — Cloud SQL PostgreSQL runtime credentials (`USAGE` on `schema public`, `SELECT/INSERT/UPDATE/DELETE` on tables)
- `SESSION_SECRET` — strong random 32+ byte secret used to sign server-side session tokens
- `PAYMENT_WEBHOOK_SECRET` — HMAC-SHA256 verification key for `POST /api/payments/webhook`
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` *(or `AGORA_APP_ID` + `AGORA_APP_CERTIFICATE`)* for SFU voice room audio
- `ANDROID_APK_URL`, `ANDROID_APK_VERSION`, `ANDROID_APK_SIZE` — optional env fallback for `/api/app-config`

### B. Schema Migrations (Admin Role Only)
Never run DDL (`CREATE TABLE` / `ALTER TABLE`) as the runtime app user. Run Drizzle schema pushes with `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` during release/migration steps before deploying runtime containers.

### C. Deploy Backend to Cloud Run (`asia-south1`)
```bash
# 1. Build and push container image (uses multi-stage --omit=dev Dockerfile < 250 MB)
gcloud builds submit --tag asia-south1-docker.pkg.dev/<PROJECT_ID>/og-velocity/server:latest

# 2. Deploy Cloud Run service with WebSocket support & health checks
gcloud run deploy og-velocity \
  --image asia-south1-docker.pkg.dev/<PROJECT_ID>/og-velocity/server:latest \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --port 3000 \
  --session-affinity \
  --min-instances 1 \
  --max-instances 1
```

### D. Deploy Web Frontend + Firestore Indexes to Firebase
1. Build frontend & server bundles:
   ```bash
   npm run build
   ```
2. Update `firebase.json` if your Cloud Run service name or region differs from `og-velocity` (`asia-south1`).
3. Deploy Hosting & Firestore composite indexes:
   ```bash
   firebase deploy --only hosting,firestore:indexes
   ```
4. Add your production domain(s) under **Firebase Console → Authentication → Settings → Authorized Domains**.

---

## 3. Android APK Build & Signed Release (`com.ogvelocity.app`)

The Capacitor Android project in `android/` is pre-configured with:
- **App Name**: `OG VELOCITY` (`android/app/src/main/res/values/strings.xml`)
- **Package / Application ID**: `com.ogvelocity.app` (`capacitor.config.ts`, `android/app/build.gradle`)
- **Min SDK**: API 26 / Android 8.0+ (`android/variables.gradle`)
- **Minimal Permissions**: `INTERNET`, `ACCESS_NETWORK_STATE`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `WAKE_LOCK` (`AndroidManifest.xml`)
- **Voice Room Audio Bridge**: `MainActivity.java` bridges `RECORD_AUDIO` runtime permission and WebView media autoplay
- **Icons & Splash Screens**: Generated across `mipmap-*` (square, round, adaptive foreground `#090B12`) and `drawable*/splash.png`
- **Release Output Filename**: `og-velocity-v1.0.0.apk`

### Step 1 — Sync Production Web / API Origin into `android/`
Point the Android build at your live HTTPS production domain (e.g. `https://ogvelocity.xyz`):
```bash
CAPACITOR_SERVER_URL="https://ogvelocity.xyz" VITE_API_BASE_URL="https://ogvelocity.xyz" npm run build
CAPACITOR_SERVER_URL="https://ogvelocity.xyz" npx cap sync android
```

### Step 2 — Generate Release Keystore (`keytool`)
Run once and store the `.jks` file and passwords safely offline (never commit to git):
```bash
keytool -genkey -v -keystore android/app/og-velocity-release.jks -alias ogvelocity -keyalg RSA -keysize 2048 -validity 10000
```
Print your release SHA-1 and SHA-256 fingerprints:
```bash
keytool -list -v -keystore android/app/og-velocity-release.jks -alias ogvelocity
```

### Step 3 — Configure Firebase Android App & Signing Credentials
1. In **Firebase Console → Project Settings → Add Android App (`com.ogvelocity.app`)**, add the release SHA-1 and SHA-256 fingerprints, then download `google-services.json` to `android/app/google-services.json`.
2. Copy `android/keystore.properties.example` to `android/keystore.properties` (already ignored by `.gitignore`) and fill in:
   - `storeFile=og-velocity-release.jks`
   - `storePassword=<your keystore password>`
   - `keyAlias=ogvelocity`
   - `keyPassword=<your key password>`
   *(Alternatively set env vars `OGV_KEYSTORE_PATH`, `OGV_KEYSTORE_PASSWORD`, `OGV_KEY_ALIAS`, `OGV_KEY_PASSWORD`.)*

### Step 4 — Build Signed Release APK
On a machine with JDK 17+ and Android SDK installed:
```bash
cd android
./gradlew assembleRelease
```
On Windows PowerShell:
```powershell
cd android
.\gradlew.bat assembleRelease
```
Signed APK output path:
`android/app/build/outputs/apk/release/og-velocity-v1.0.0.apk`

### Step 5 — Host APK & Activate the Download Button
Upload `og-velocity-v1.0.0.apk` to **Google Cloud Storage** or Firebase Hosting (public HTTPS download URL), e.g.:
`https://storage.googleapis.com/<BUCKET>/releases/og-velocity-v1.0.0.apk`

Then configure either:
- **Live Admin Portal (no redeploy needed):** Sign in as Super Admin (`/admin`), open **App Config & Rooms**, set the HTTPS APK URL, version (`1.0.0`), and exact file size under **Android APK Download Settings**, and save.
- **Environment Variables:** Set `ANDROID_APK_URL`, `ANDROID_APK_VERSION`, and `ANDROID_APK_SIZE` on Cloud Run.

When `apkUrl` is blank, the login screen automatically displays **Coming Soon** so users never hit a broken link.

---

## Scalable LiveKit Voice Infrastructure (1,000 Participants / 50 Rooms / 20 Per Room)

### 1. Strict Environment Separation (`development`, `testing`, `production`)
Never share LiveKit rooms between environments. Set `VOICE_ENV` separately for each environment—the backend automatically prefixes LiveKit room names (`dev:*`, `test:*`, `prod:*`) and filters incoming webhooks to the matching environment:
- **Development**: `VOICE_ENV=development` (LiveKit Cloud **Build** $0/mo free tier, hard-capped, zero overage risk)
- **Testing / Staging**: `VOICE_ENV=testing` (Dedicated LiveKit Cloud staging project or local LiveKit server; used for load tests)
- **Production**: `VOICE_ENV=production` (LiveKit Cloud **Ship** / **Scale** or self-hosted Mumbai LiveKit cluster)

Configure the LiveKit Cloud Webhook URL to point to:
`https://<YOUR_APP_DOMAIN>/api/livekit/webhook`

### 2. Monthly Cost Reality Check (Before Production Launch)
| Usage Level (28 kbps Adaptive Opus Audio) | Monthly Participant-Minutes | LiveKit Cloud Plan | Est. LiveKit Cloud Cost | Future Self-Hosted (Mumbai VM + Redis + Coturn) |
| :--- | :--- | :--- | :--- | :--- |
| Dev & Staging | < 5,000 min/mo | **Build ($0/mo)** | **$0 / mo** | Not needed |
| Early Launch (~150 avg, brief 1,000 spikes) | 150k – 500k min/mo | **Ship ($50/mo)** (150k min incl. + ~$0.0005/min) | **~$50 – $225 / mo** | ~$60 – $120 / mo |
| Sustained Peak (1,000 concurrent × 4 hrs/day) | ~7.2M min/mo | **Scale ($500/mo)** (1.5M min incl. + ~$0.0004/min) | **~$2,800 – $3,400 / mo** | 2–3× 8 vCPU Mumbai SFU + Coturn: **~$300 – $550 / mo** |

Set `VOICE_PLAN_TIER` (`build`/`ship`/`scale`), `VOICE_MONTHLY_BUDGET_USD`, and optionally `VOICE_ALERT_WEBHOOK_URL` (HTTPS Slack/Discord/PagerDuty webhook) to receive 70% / 85% / 95% budget and capacity alerts in the Admin Panel and externally.

### 3. Zero-Code Migration to Self-Hosted LiveKit + Coturn
When sustained traffic makes self-hosting cheaper, deploy LiveKit Server + Redis + Coturn (TURN/TLS on TCP 443 for Indian carrier/corporate NATs) in Mumbai (`asia-south1` / `ap-south-1`) and simply swap `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `TURN_URLS` / `TURN_USERNAME` / `TURN_CREDENTIAL`—no application code changes required.

### 4. Running the 1,000-Participant Load Test
- **Backend signaling, 1,000-WS concurrency, 15m tokens, capacity caps & signed webhooks (zero cloud cost):**
  ```bash
  VOICE_ENV=testing npx tsx scripts/loadtest-voice-1000.mjs
  ```
- **Staging LiveKit SFU probe (explicit opt-in to prevent accidental cloud billing):**
  ```bash
  VOICE_ENV=testing LIVEKIT_URL=wss://... LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=... \
    npx tsx scripts/loadtest-voice-1000.mjs --livekit-sfu --confirm-cloud-usage
  ```

