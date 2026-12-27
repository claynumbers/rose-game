#!/bin/bash
# Runs ON the droplet (Ubuntu 24.04). Usage: bash server-setup.sh <hostname>
set -euo pipefail
HOSTN="$1"
export DEBIAN_FRONTEND=noninteractive
if ! swapon --show | grep -q swapfile; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
apt-get update -y
apt-get install -y nginx ufw certbot
ufw allow 22/tcp; ufw allow 80/tcp; ufw allow 443/tcp
ufw --force enable
mkdir -p /var/www/rose-game /var/www/letsencrypt
cat > /etc/nginx/conf.d/rose-mime.conf <<'EOF'
types {
    model/gltf-binary glb;
    model/gltf+json   gltf;
}
EOF
cat > /etc/nginx/conf.d/rose-gzip.conf <<'EOF'
gzip_vary on;
gzip_proxied any;
gzip_comp_level 6;
gzip_min_length 512;
gzip_types text/plain text/css application/javascript text/javascript application/json application/wasm image/svg+xml application/xml;
EOF
cat > /etc/nginx/snippets/rose-site.conf <<'EOF'
root /var/www/rose-game;
index index.html;
auth_basic "Rose Game";
auth_basic_user_file /etc/nginx/.htpasswd-rose;
location ^~ /.well-known/acme-challenge/ { auth_basic off; root /var/www/letsencrypt; }
location = /index.html { add_header Cache-Control "no-cache"; }
location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; try_files $uri =404; }
location ~* \.(glb|gltf|wasm|png|jpg|jpeg|webp|ktx2|basis|hdr|mp3|ogg|wav)$ { add_header Cache-Control "public, max-age=2592000"; try_files $uri =404; }
location / { add_header Cache-Control "no-cache"; try_files $uri $uri/ /index.html; }
EOF
rm -f /etc/nginx/sites-enabled/default
if [ ! -d "/etc/letsencrypt/live/$HOSTN" ]; then
cat > /etc/nginx/sites-available/rose-game <<EOF
server { listen 80 default_server; listen [::]:80 default_server; server_name _; include snippets/rose-site.conf; }
EOF
ln -sf /etc/nginx/sites-available/rose-game /etc/nginx/sites-enabled/rose-game
nginx -t; systemctl reload nginx
certbot certonly --webroot -w /var/www/letsencrypt -d "$HOSTN" --non-interactive --agree-tos --register-unsafely-without-email || echo "CERTBOT_FAILED"
fi
if [ -d "/etc/letsencrypt/live/$HOSTN" ]; then
cat > /etc/nginx/sites-available/rose-game <<EOF
server { listen 80 default_server; listen [::]:80 default_server; server_name _;
  location ^~ /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
  location / { return 301 https://$HOSTN\$request_uri; } }
server { listen 443 ssl http2 default_server; listen [::]:443 ssl http2 default_server; server_name $HOSTN;
  ssl_certificate /etc/letsencrypt/live/$HOSTN/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/$HOSTN/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  include snippets/rose-site.conf; }
EOF
fi
nginx -t; systemctl reload nginx
systemctl enable nginx
echo SETUP_DONE
