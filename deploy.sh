#!/bin/bash
# Redeploy the Rose game to the DigitalOcean droplet "rose-game".
#   ./deploy.sh            build + sync static files
#   ./deploy.sh --setup    first-time server setup (nginx, ufw, HTTPS) + password hash, then deploy
#   ./deploy.sh --password refresh basic-auth password from $GAME_PASSWORD (user: player)
set -euo pipefail
cd "$(dirname "$0")"
HOST=138.197.108.128
HOSTN=138-197-108-128.sslip.io
KEY=$HOME/.ssh/rose_game_ed25519
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new root@$HOST"
set_password() {
  : "${GAME_PASSWORD:?GAME_PASSWORD env var not set}"
  # hash computed locally; the plaintext never leaves this box or hits a file
  printf '%s' "$GAME_PASSWORD" | openssl passwd -apr1 -stdin | sed 's/^/player:/' | $SSH 'umask 077; cat > /etc/nginx/.htpasswd-rose; chown root:www-data /etc/nginx/.htpasswd-rose; chmod 640 /etc/nginx/.htpasswd-rose'
}
if [ "${1:-}" = "--password" ]; then set_password; $SSH 'nginx -t && systemctl reload nginx'; echo password updated; exit 0; fi
if [ "${1:-}" = "--setup" ]; then
  scp -i $KEY -o StrictHostKeyChecking=accept-new server-setup.sh root@$HOST:/root/server-setup.sh
  # htpasswd must exist before nginx config references it
  $SSH 'mkdir -p /etc/nginx && touch /etc/nginx/.htpasswd-rose' 
  set_password
  $SSH "bash /root/server-setup.sh $HOSTN"
fi
npm run build
rsync -az --delete -e "ssh -i $KEY" build-output/ root@$HOST:/var/www/rose-game/
$SSH 'chown -R www-data:www-data /var/www/rose-game'
echo "Deployed: https://$HOSTN/  (user: player)"
