#!/bin/bash
# HydroCloud Production Deployment Script
# Run as root or with sudo

set -e

# ==================== CONFIGURATION ====================
DOMAIN_MUTARE="${1:-chirongo.com}"
DOMAIN_MASVINGO="${2:-masvingocctelemetry.org}"
APP_USER="www-data"
APP_DIR="/var/www/hydrocloud_django"
LOG_DIR="/var/log/hydrocloud"
PYTHON_VERSION="3.12"
EMAIL="${3:-admin@$DOMAIN_MUTARE}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# ==================== CHECKS ====================
if [[ $EUID -ne 0 ]]; then
   log_error "This script must be run as root"
   exit 1
fi

if [[ "$DOMAIN_MUTARE" == "YOUR_DOMAIN.com" ]]; then
    log_error "Please provide your domains as arguments"
    echo "Usage: $0 <mutare_domain> <masvingo_domain> [email]"
    echo "Example: $0 chirongo.com masvingocctelemetry.org admin@example.com"
    exit 1
fi

log_info "Starting HydroCloud production deployment"
log_info "  Mutare  (LoRaWAN) domain: $DOMAIN_MUTARE"
log_info "  Masvingo (radar)  domain: $DOMAIN_MASVINGO"

# ==================== SYSTEM PACKAGES ====================
log_info "Installing system packages..."
apt-get update
apt-get install -y \
    python${PYTHON_VERSION} \
    python${PYTHON_VERSION}-venv \
    python${PYTHON_VERSION}-dev \
    python3-pip \
    nginx \
    certbot \
    python3-certbot-nginx \
    redis-server \
    mosquitto \
    mosquitto-clients \
    mysql-client \
    libmysqlclient-dev \
    pkg-config \
    git \
    curl \
    supervisor

# ==================== DIRECTORIES ====================
log_info "Creating directories..."
mkdir -p "$APP_DIR"
mkdir -p "$LOG_DIR"
mkdir -p /var/www/certbot

# ==================== COPY APPLICATION ====================
log_info "Copying application files..."
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
rsync -av --exclude='.venv' --exclude='*.pid' --exclude='logs/' \
    "${SCRIPT_DIR}/../" "$APP_DIR/"

# ==================== PYTHON VIRTUAL ENVIRONMENT ====================
log_info "Setting up Python virtual environment..."
cd "$APP_DIR"
python${PYTHON_VERSION} -m venv .venv
source .venv/bin/activate
pip install --upgrade pip wheel
pip install -r requirements.txt 2>/dev/null || pip install \
    django \
    djangorestframework \
    django-cors-headers \
    channels \
    channels-redis \
    daphne \
    mysqlclient \
    python-dotenv \
    paho-mqtt \
    whitenoise

# ==================== ENVIRONMENT FILE ====================
if [[ ! -f "$APP_DIR/.env" ]]; then
    log_warn ".env file not found. Creating from template..."
    cp "$APP_DIR/deployment/.env.production.template" "$APP_DIR/.env"
    
    # Generate secret key
    SECRET_KEY=$(.venv/bin/python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())")
    sed -i "s|your-super-secret-key-here-change-me|$SECRET_KEY|g" "$APP_DIR/.env"
    sed -i "s|YOUR_DOMAIN.com|$DOMAIN|g" "$APP_DIR/.env"
    
    log_warn "Please edit $APP_DIR/.env to set database and other credentials!"
fi

# ==================== PERMISSIONS ====================
log_info "Setting permissions..."
chown -R $APP_USER:$APP_USER "$APP_DIR"
chown -R $APP_USER:$APP_USER "$LOG_DIR"
chmod 600 "$APP_DIR/.env"

# ==================== COLLECT STATIC FILES ====================
log_info "Collecting static files..."
cd "$APP_DIR"
sudo -u $APP_USER .venv/bin/python manage.py collectstatic --noinput

# ==================== DATABASE MIGRATIONS ====================
log_info "Running database migrations..."
sudo -u $APP_USER .venv/bin/python manage.py migrate --noinput
sudo -u $APP_USER .venv/bin/python manage.py migrate --database=mutare --noinput

# ==================== SYSTEMD SERVICES ====================
log_info "Installing systemd services..."
cp "$APP_DIR/deployment/hydrocloud.service" /etc/systemd/system/
cp "$APP_DIR/deployment/hydrocloud-mqtt.service" /etc/systemd/system/
cp "$APP_DIR/deployment/hydrocloud-monitor.service" /etc/systemd/system/
cp "$APP_DIR/deployment/hydrocloud-lorawan-mqtt.service" /etc/systemd/system/

systemctl daemon-reload
systemctl enable hydrocloud hydrocloud-mqtt hydrocloud-monitor hydrocloud-lorawan-mqtt

# ==================== NGINX CONFIGURATION ====================
log_info "Configuring Nginx..."

# Create initial HTTP-only config for Certbot
cat > /etc/nginx/sites-available/hydrocloud << 'NGINX_TEMP'
server {
    listen 80;
    listen [::]:80;
    server_name MUTARE_DOMAIN_PLACEHOLDER MASVINGO_DOMAIN_PLACEHOLDER;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        root /var/www/hydrocloud_django/staticfiles;
        try_files $uri $uri/ /index.html;
    }
}
NGINX_TEMP

sed -i "s|MUTARE_DOMAIN_PLACEHOLDER|$DOMAIN_MUTARE www.$DOMAIN_MUTARE|g" /etc/nginx/sites-available/hydrocloud
sed -i "s|MASVINGO_DOMAIN_PLACEHOLDER|$DOMAIN_MASVINGO www.$DOMAIN_MASVINGO|g" /etc/nginx/sites-available/hydrocloud
ln -sf /etc/nginx/sites-available/hydrocloud /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

# Test nginx config
nginx -t
systemctl reload nginx

# ==================== SSL CERTIFICATE ====================
log_info "Obtaining SSL certificate with Certbot..."
log_info "Obtaining SSL certificates with Certbot..."
certbot --nginx -d "$DOMAIN_MUTARE" -d "www.$DOMAIN_MUTARE" --non-interactive --agree-tos -m "$EMAIL" --redirect || {
    log_warn "Certbot failed for $DOMAIN_MUTARE. You may need to run it manually after DNS is configured."
    log_warn "Run: certbot --nginx -d $DOMAIN_MUTARE -d www.$DOMAIN_MUTARE"
}
certbot --nginx -d "$DOMAIN_MASVINGO" -d "www.$DOMAIN_MASVINGO" --non-interactive --agree-tos -m "$EMAIL" --redirect || {
    log_warn "Certbot failed for $DOMAIN_MASVINGO. You may need to run it manually after DNS is configured."
    log_warn "Run: certbot --nginx -d $DOMAIN_MASVINGO -d www.$DOMAIN_MASVINGO"
}

# ==================== FULL NGINX CONFIG ====================
log_info "Installing full Nginx configuration..."
cp "$APP_DIR/deployment/nginx/hydrocloud.conf" /etc/nginx/sites-available/hydrocloud
nginx -t && systemctl reload nginx

# ==================== REDIS ====================
log_info "Configuring Redis..."
systemctl enable redis-server
systemctl start redis-server

# ==================== MOSQUITTO ====================
log_info "Configuring Mosquitto MQTT..."
# Only create config if no custom config already exists
if [[ ! -f /etc/mosquitto/conf.d/custom.conf ]]; then
    cat > /etc/mosquitto/conf.d/hydrocloud.conf << 'MQTT_CONF'
listener 1883 127.0.0.1
allow_anonymous false
password_file /etc/mosquitto/passwd
MQTT_CONF
else
    log_info "Existing custom.conf found, skipping hydrocloud.conf creation"
    # Remove stale hydrocloud.conf if it exists to avoid duplicate listener
    rm -f /etc/mosquitto/conf.d/hydrocloud.conf
fi

# Create mqtt user if not exists
if [[ ! -f /etc/mosquitto/passwd ]]; then
    log_warn "Creating MQTT user 'prog' with default password. Change it!"
    mosquitto_passwd -c -b /etc/mosquitto/passwd prog prog
fi

systemctl enable mosquitto
systemctl restart mosquitto

# ==================== START SERVICES ====================
log_info "Starting HydroCloud services..."
systemctl start hydrocloud
systemctl start hydrocloud-mqtt
systemctl start hydrocloud-monitor
systemctl start hydrocloud-lorawan-mqtt

# ==================== FIREWALL ====================
log_info "Configuring firewall..."
if command -v ufw &> /dev/null; then
    ufw allow 'Nginx Full'
    ufw allow ssh
    ufw --force enable
fi

# ==================== CERTBOT AUTO-RENEWAL ====================
log_info "Setting up Certbot auto-renewal..."
systemctl enable certbot.timer
systemctl start certbot.timer

# ==================== SUMMARY ====================
echo ""
echo "========================================"
echo -e "${GREEN}  HydroCloud Deployment Complete!${NC}"
echo "========================================"
echo ""
echo "Mutare domain:   https://$DOMAIN_MUTARE"
echo "Masvingo domain: https://$DOMAIN_MASVINGO"
echo ""
echo "Services status:"
systemctl status hydrocloud --no-pager -l | head -5
echo ""
echo "Important files:"
echo "  - Environment: $APP_DIR/.env"
echo "  - Nginx config: /etc/nginx/sites-available/hydrocloud"
echo "  - Logs: $LOG_DIR/"
echo ""
echo "Useful commands:"
echo "  - View logs: journalctl -u hydrocloud -f"
echo "  - Restart: systemctl restart hydrocloud hydrocloud-mqtt hydrocloud-monitor hydrocloud-lorawan-mqtt"
echo "  - Nginx reload: systemctl reload nginx"
echo "  - SSL renewal: certbot renew --dry-run"
echo ""
log_warn "Don't forget to:"
echo "  1. Edit $APP_DIR/.env with your database credentials"
echo "  2. Change the MQTT password"
echo "  3. Set up your MySQL database"
echo "  4. Create a Django superuser: cd $APP_DIR && .venv/bin/python manage.py createsuperuser"
