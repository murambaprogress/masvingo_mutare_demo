# HydroCloud Production Deployment Guide

## Prerequisites

- Ubuntu 20.04/22.04 LTS server
- Domain name pointing to your server's IP
- MySQL database (can be local or remote)
- Root or sudo access

## Quick Deployment

### 1. Transfer Files to Server

```bash
# From your local machine
scp -r hydrocloud_django root@YOUR_SERVER_IP:/var/www/
```

### 2. Run Deployment Script

```bash
ssh root@YOUR_SERVER_IP
cd /var/www/hydrocloud_django/deployment
chmod +x deploy.sh
./deploy.sh yourdomain.com admin@yourdomain.com
```

### 3. Configure Environment

Edit the production environment file:

```bash
nano /var/www/hydrocloud_django/.env
```

Update these critical values:
- `SECRET_KEY` - Auto-generated, but verify it's set
- `MYSQL_PASSWORD` - Your database password
- `EMAIL_HOST_PASSWORD` - Your email app password
- `MQTT_PASSWORD` - Your MQTT broker password

### 4. Create Database & Superuser

```bash
# Create MySQL database
mysql -u root -p
CREATE DATABASE hydrocloud CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'hydrocloud_user'@'localhost' IDENTIFIED BY 'your-password';
GRANT ALL PRIVILEGES ON hydrocloud.* TO 'hydrocloud_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;

# Run migrations
cd /var/www/hydrocloud_django
sudo -u www-data .venv/bin/python manage.py migrate

# Create admin user
sudo -u www-data .venv/bin/python manage.py createsuperuser
```

### 5. Restart Services

```bash
systemctl restart hydrocloud hydrocloud-mqtt hydrocloud-monitor
systemctl reload nginx
```

---

## Manual SSL Certificate Setup (if Certbot fails)

### Step 1: Ensure DNS is configured

Make sure your domain points to your server:
```bash
dig +short yourdomain.com
# Should return your server IP
```

### Step 2: Get SSL Certificate

```bash
# Stop nginx temporarily
systemctl stop nginx

# Get certificate in standalone mode
certbot certonly --standalone -d yourdomain.com -d www.yourdomain.com

# Start nginx
systemctl start nginx
```

### Step 3: Configure Nginx with SSL

The deployment script should have already configured this. Verify:
```bash
cat /etc/nginx/sites-available/hydrocloud
```

Check that SSL paths are correct:
```nginx
ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
```

### Step 4: Test SSL Renewal

```bash
certbot renew --dry-run
```

---

## Service Management

### Start/Stop/Restart Services

```bash
# All services
systemctl start hydrocloud hydrocloud-mqtt hydrocloud-monitor
systemctl stop hydrocloud hydrocloud-mqtt hydrocloud-monitor
systemctl restart hydrocloud hydrocloud-mqtt hydrocloud-monitor

# Individual service
systemctl restart hydrocloud
```

### View Logs

```bash
# Systemd journal
journalctl -u hydrocloud -f
journalctl -u hydrocloud-mqtt -f
journalctl -u hydrocloud-monitor -f

# Application logs
tail -f /var/log/hydrocloud/daphne.log
tail -f /var/log/hydrocloud/mqtt-listeners.log

# Nginx logs
tail -f /var/log/nginx/hydrocloud_access.log
tail -f /var/log/nginx/hydrocloud_error.log
```

### Check Service Status

```bash
systemctl status hydrocloud
systemctl status hydrocloud-mqtt
systemctl status hydrocloud-monitor
systemctl status nginx
systemctl status redis-server
systemctl status mosquitto
```

---

## Updating the Application

```bash
cd /var/www/hydrocloud_django

# Pull latest code (if using git)
git pull origin main

# Or rsync from local
rsync -av --exclude='.venv' --exclude='*.pid' --exclude='logs/' \
    /path/to/local/hydrocloud_django/ /var/www/hydrocloud_django/

# Activate environment
source .venv/bin/activate

# Update dependencies
pip install -r requirements.txt

# Run migrations
python manage.py migrate

# Collect static files
python manage.py collectstatic --noinput

# Restart services
systemctl restart hydrocloud hydrocloud-mqtt hydrocloud-monitor
```

---

## Rebuilding Frontend

If you need to rebuild the Vite frontend:

```bash
cd /var/www/hydrocloud_django/Chirongo-Cloud

# Install dependencies
npm install  # or pnpm install

# Build for production
npm run build

# Files are output to ../staticfiles/
```

---

## Troubleshooting

### 502 Bad Gateway

Check if Daphne is running:
```bash
systemctl status hydrocloud
journalctl -u hydrocloud -n 50
```

### Static Files Not Loading

```bash
# Collect static files
cd /var/www/hydrocloud_django
.venv/bin/python manage.py collectstatic --noinput

# Check permissions
ls -la /var/www/hydrocloud_django/staticfiles/
chown -R www-data:www-data /var/www/hydrocloud_django/
```

### WebSocket Connection Failed

Check Nginx WebSocket configuration:
```bash
# Test WebSocket upgrade
curl -i -N -H "Connection: Upgrade" \
    -H "Upgrade: websocket" \
    -H "Sec-WebSocket-Version: 13" \
    -H "Sec-WebSocket-Key: test" \
    https://yourdomain.com/ws/gateway/test/
```

### Database Connection Issues

```bash
# Test MySQL connection
mysql -u hydrocloud_user -p -h 127.0.0.1 hydrocloud

# Check Django database config
cd /var/www/hydrocloud_django
.venv/bin/python manage.py dbshell
```

### SSL Certificate Issues

```bash
# Check certificate status
certbot certificates

# Force renewal
certbot renew --force-renewal

# Check certificate expiry
echo | openssl s_client -servername yourdomain.com -connect yourdomain.com:443 2>/dev/null | openssl x509 -noout -dates
```

---

## Security Checklist

- [ ] `DEBUG=False` in `.env`
- [ ] Strong `SECRET_KEY` set
- [ ] Database password changed from default
- [ ] MQTT password changed from default
- [ ] Firewall configured (only ports 80, 443, 22 open)
- [ ] SSL certificate installed
- [ ] `ALLOWED_HOSTS` set correctly
- [ ] `CORS_ALLOWED_ORIGINS` set correctly
- [ ] `CSRF_TRUSTED_ORIGINS` set correctly
- [ ] File permissions are restrictive (`.env` is 600)

---

## Architecture Overview

```
                    ┌─────────────────────────────────────────────┐
                    │                   Internet                  │
                    └───────────────────────┬─────────────────────┘
                                            │
                                            ▼
                    ┌─────────────────────────────────────────────┐
                    │             Nginx (Port 443/80)             │
                    │   - SSL termination                         │
                    │   - Static file serving                     │
                    │   - Reverse proxy                           │
                    │   - WebSocket upgrade                       │
                    └───────────────────────┬─────────────────────┘
                                            │
                    ┌───────────────────────┼───────────────────────┐
                    │                       │                       │
                    ▼                       ▼                       ▼
        ┌───────────────────┐   ┌───────────────────┐   ┌───────────────────┐
        │  /static/         │   │  /api/, /admin/   │   │  /ws/             │
        │  Vite Build       │   │  Daphne (8000)    │   │  WebSocket        │
        │  (staticfiles/)   │   │  HTTP Requests    │   │  Connections      │
        └───────────────────┘   └─────────┬─────────┘   └─────────┬─────────┘
                                          │                       │
                                          └───────────┬───────────┘
                                                      │
                                                      ▼
                                    ┌─────────────────────────────────┐
                                    │       Django Application        │
                                    │   (Daphne ASGI Server)          │
                                    └─────────────────┬───────────────┘
                                                      │
                        ┌─────────────────────────────┼─────────────────────────────┐
                        │                             │                             │
                        ▼                             ▼                             ▼
            ┌───────────────────┐       ┌───────────────────┐       ┌───────────────────┐
            │      MySQL        │       │      Redis        │       │    Mosquitto      │
            │    (Database)     │       │  (Channel Layer)  │       │   (MQTT Broker)   │
            └───────────────────┘       └───────────────────┘       └───────────────────┘
```

---

## Backup Strategy

### Database Backup

```bash
# Daily backup script
mysqldump -u hydrocloud_user -p hydrocloud > /backup/hydrocloud_$(date +%Y%m%d).sql

# Add to crontab
0 2 * * * mysqldump -u hydrocloud_user -p'password' hydrocloud > /backup/hydrocloud_$(date +\%Y\%m\%d).sql
```

### Application Backup

```bash
# Backup entire application
tar -czf /backup/hydrocloud_app_$(date +%Y%m%d).tar.gz \
    --exclude='.venv' \
    --exclude='logs' \
    /var/www/hydrocloud_django/
```
