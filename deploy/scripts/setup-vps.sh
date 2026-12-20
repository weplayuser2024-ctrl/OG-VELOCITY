#!/usr/bin/env bash
# ==============================================================================
# OG VELOCITY Ubuntu 24.04 LTS VPS Bootstrap, Sysctl Tuning & Firewall Hardening
# Target: 8 vCPU · 24–32 GB RAM · 200 GB NVMe · 1 Gbps · India or Singapore
# Run as root or with sudo: sudo bash deploy/scripts/setup-vps.sh
# ==============================================================================
set -euo pipefail

echo "[1/5] Updating Ubuntu 24.04 packages & installing base tools..."
apt-get update -y
apt-get install -y ca-certificates curl gnupg lsb-release ufw fail2ban certbot jq openssl htop

echo "[2/5] Installing Docker Engine & Docker Compose plugin..."
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    | tee /etc/apt/sources.list.d/docker.list >/dev/null
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
fi

echo "[3/5] Applying kernel sysctl tuning for 1,500+ WebSocket & UDP RTP voice streams..."
cat >/etc/sysctl.d/99-ogvelocity-realtime.conf <<'EOF'
# Socket & UDP receive/send buffers for LiveKit SFU & built-in TURN at 1,500+ concurrent peers
net.core.rmem_max = 26214400
net.core.wmem_max = 26214400
net.core.rmem_default = 2097152
net.core.wmem_default = 2097152
net.core.netdev_max_backlog = 32768
net.core.somaxconn = 8192
net.ipv4.tcp_max_syn_backlog = 8192
net.ipv4.ip_local_port_range = 10240 39999
net.ipv4.tcp_tw_reuse = 1
vm.overcommit_memory = 1
fs.file-max = 524288
EOF
sysctl --system

echo "[4/5] Configuring UFW firewall (SSH, HTTPS/HTTP, LiveKit SFU/TURN, Docker->LiveKit internal)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP redirect + Certbot ACME'
ufw allow 443/tcp comment 'HTTPS + WSS + LiveKit Signaling'
ufw allow 3478/udp comment 'LiveKit Built-in TURN/STUN UDP'
ufw allow 3478/tcp comment 'LiveKit Built-in TURN/STUN TCP'
ufw allow 5349/tcp comment 'LiveKit Built-in TURNS TLS TCP'
ufw allow 5349/udp comment 'LiveKit Built-in TURNS DTLS UDP'
ufw allow 7881/tcp comment 'LiveKit RTC ICE-over-TCP fallback'
ufw allow 40000:49999/udp comment 'TURN Media Relay UDP range'
ufw allow 50000:60000/udp comment 'LiveKit SFU WebRTC Media UDP range'
# Allow Docker bridge container (ogv-app) to reach host-networked LiveKit HTTP API (7880) without exposing 7880 publicly
ufw allow from 172.16.0.0/12 to any port 7880 proto tcp comment 'Docker bridge -> LiveKit internal RoomService'
ufw --force enable
ufw status verbose

echo "[5/5] Creating directories for Certbot & automated PostgreSQL backups..."
mkdir -p /var/www/certbot /opt/ogvelocity/backups/postgres
systemctl enable --now fail2ban

echo "Done! Next steps: clone repo to /opt/ogvelocity, issue SSL cert with Certbot, configure .env, deploy/livekit.yaml, and deploy/nginx/zayro.conf, then run: docker compose -f docker-compose.prod.yml up -d --build"
