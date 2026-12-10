#!/usr/bin/env bash
# Build and deploy GardenOS Web (apps/web) to garden.bitos.space.
# Usage:
#   ./deploy/deploy.sh              # check, build, and deploy
#   ./deploy/deploy.sh --skip-check # skip svelte-check (build & deploy only)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$SCRIPT_DIR/.env"

SKIP_CHECK=false
for arg in "$@"; do
  case "$arg" in
    --skip-check) SKIP_CHECK=true ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: $0 [--skip-check]" >&2
      exit 1
      ;;
  esac
done

# Load deploy/.env while preserving any explicit environment overrides.
if [[ -f "$ENV_FILE" ]]; then
  _REMOTE_HOST="${REMOTE_HOST-}"
  _REMOTE_USER="${REMOTE_USER-}"
  _REMOTE_PORT="${REMOTE_PORT-}"
  _REMOTE_DIR="${REMOTE_DIR-}"
  _SSH_KEY="${SSH_KEY-}"
  _SITE_URL="${SITE_URL-}"
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
  [[ -n "$_REMOTE_HOST" ]] && REMOTE_HOST="$_REMOTE_HOST"
  [[ -n "$_REMOTE_USER" ]] && REMOTE_USER="$_REMOTE_USER"
  [[ -n "$_REMOTE_PORT" ]] && REMOTE_PORT="$_REMOTE_PORT"
  [[ -n "$_REMOTE_DIR" ]] && REMOTE_DIR="$_REMOTE_DIR"
  [[ -n "$_SSH_KEY" ]] && SSH_KEY="$_SSH_KEY"
  [[ -n "$_SITE_URL" ]] && SITE_URL="$_SITE_URL"
  unset _REMOTE_HOST _REMOTE_USER _REMOTE_PORT _REMOTE_DIR _SSH_KEY _SITE_URL
fi

REMOTE_HOST="${REMOTE_HOST:?Set REMOTE_HOST in deploy/.env or the environment}"
REMOTE_USER="${REMOTE_USER:?Set REMOTE_USER in deploy/.env or the environment}"
REMOTE_PORT="${REMOTE_PORT:-2222}"
REMOTE_DIR="${REMOTE_DIR:?Set REMOTE_DIR in deploy/.env or the environment}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/id_ed25519}"
SSH_KEY="${SSH_KEY/#\~/$HOME}"
SITE_URL="${SITE_URL:-https://garden.bitos.space}"

BUILD_DIR="$ROOT_DIR/apps/web/build"

SSH_OPTS=(-p "$REMOTE_PORT" -o BatchMode=yes -o StrictHostKeyChecking=accept-new)
if [[ -f "$SSH_KEY" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY" -o IdentitiesOnly=yes)
fi

log() { printf '\033[1;36m==>\033[0m %s\n' "$1"; }

cd "$ROOT_DIR"

if [[ "$SKIP_CHECK" != "true" ]]; then
  log "Running svelte-check"
  pnpm --dir apps/web check
fi

log "Building GardenOS Web static bundle"
pnpm --dir apps/web build

if [[ ! -f "$BUILD_DIR/index.html" ]]; then
  echo "Error: $BUILD_DIR/index.html not found after build" >&2
  exit 1
fi

log "Syncing $BUILD_DIR/ to $REMOTE_USER@$REMOTE_HOST:$REMOTE_DIR/"
if command -v rsync >/dev/null 2>&1 && ssh "${SSH_OPTS[@]}" "$REMOTE_USER@$REMOTE_HOST" "command -v rsync >/dev/null 2>&1"; then
  rsync -az --delete-delay --chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r \
    -e "ssh ${SSH_OPTS[*]}" \
    "$BUILD_DIR/" \
    "$REMOTE_USER@$REMOTE_HOST:$REMOTE_DIR/"
else
  # Fallback when rsync is unavailable: stream tarball and swap cleanly.
  tar -C "$BUILD_DIR" -czf - . | ssh "${SSH_OPTS[@]}" "$REMOTE_USER@$REMOTE_HOST" bash -s -- "$REMOTE_DIR" <<'REMOTE_SCRIPT'
set -euo pipefail
REMOTE_DIR="$1"
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT
tar -xzf - -C "$STAGE_DIR"
mkdir -p "$REMOTE_DIR"
find "$REMOTE_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -a "$STAGE_DIR/." "$REMOTE_DIR/"
find "$REMOTE_DIR" -type d -exec chmod 755 {} \;
find "$REMOTE_DIR" -type f -exec chmod 644 {} \;
REMOTE_SCRIPT
fi

log "Verifying live endpoint: $SITE_URL"
HTTP_STATUS="$(curl -sS -o /dev/null -w '%{http_code}' "$SITE_URL" || true)"
if [[ "$HTTP_STATUS" == "200" ]]; then
  log "Deploy complete ($HTTP_STATUS OK): $SITE_URL"
else
  log "Deploy uploaded, but $SITE_URL returned HTTP $HTTP_STATUS"
fi
