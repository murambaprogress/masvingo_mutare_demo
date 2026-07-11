#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${1:-$SCRIPT_DIR/.env.chirpstack}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Environment file $ENV_FILE not found. Copy .env.chirpstack.example to .env.chirpstack first." >&2
  exit 1
fi

# shellcheck disable=SC1090
source "$ENV_FILE"

COMPOSE_CMD=("docker" "compose" "--env-file" "$ENV_FILE" "-f" "$SCRIPT_DIR/docker-compose.yml")

${COMPOSE_CMD[@]} exec chirpstack chirpstack \
  --config /etc/chirpstack admin create \
  --email "${CHIRPSTACK_ADMIN_EMAIL}" \
  --password "${CHIRPSTACK_ADMIN_PASSWORD}" || true
