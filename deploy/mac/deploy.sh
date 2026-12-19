#!/usr/bin/env bash
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
APP="$HOME/fuellog-app"
LOGS="$HOME/Library/Logs/fuellog"
AGENTS="$HOME/Library/LaunchAgents"
GUI="gui/$(id -u)"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }

say "Checking what's needed"
for f in core-api/.env ai-service/.env web/.env jobs/.env; do
  [ -f "$REPO/$f" ] || die "$f is missing. Copy it from $f.example (next to it) and fill it in."
done

command -v tailscale >/dev/null || die "Tailscale isn't installed."
HOST="$(tailscale status --json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))' 2>/dev/null || true)"
[ -n "$HOST" ] || die "Tailscale isn't running or signed in. Open the Tailscale app and sign in."
ORIGIN="https://$HOST"

JAVA21="$(/usr/libexec/java_home -v 21 2>/dev/null)" || die "Java 21 isn't installed."
PY312="$(command -v python3.12)" || die "Python 3.12 isn't installed."

node_ok() { "$1" -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' 2>/dev/null; }
NODE=""
for n in "$(command -v node || true)" $(ls -rd "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null); do
  if [ -n "$n" ] && node_ok "$n"; then NODE="$n"; break; fi
done
[ -n "$NODE" ] || die "Node 20 or newer is needed for the web build (nvm install 24)."

grep -Eq "^WEB_ORIGINS=.*${ORIGIN//./\\.}" "$REPO/core-api/.env" \
  || die "Add $ORIGIN to WEB_ORIGINS in core-api/.env (comma separated), then run this again."
echo "App address: $ORIGIN"

say "Building the web app (Node $("$NODE" -v))"
printf '# Written by deploy/mac/deploy.sh. The app and API share the Tailscale address.\nVITE_API_URL=%s\n' "$ORIGIN" \
  > "$REPO/web/.env.production.local"
(cd "$REPO/web" && PATH="$(dirname "$NODE"):$PATH" npm run build --silent >/dev/null)

say "Building jobs"
(cd "$REPO/jobs" && PATH="$(dirname "$NODE"):$PATH" npm ci --silent --no-audit --no-fund >/dev/null \
  && PATH="$(dirname "$NODE"):$PATH" npm run build --silent >/dev/null)

say "Building core-api"
(cd "$REPO/core-api" && JAVA_HOME="$JAVA21" ./gradlew bootJar --no-daemon -q)

say "Copying to $APP"
mkdir -p "$APP/core-api" "$APP/ai-service" "$APP/web" "$APP/jobs" "$LOGS" "$AGENTS"
chmod 700 "$APP" "$LOGS"
cp "$REPO/core-api/build/libs/core-api-0.0.1-SNAPSHOT.jar" "$APP/core-api/core-api.jar"
cp "$REPO/core-api/.env" "$APP/core-api/.env"
rsync -a --delete --exclude __pycache__ "$REPO/ai-service/app/" "$APP/ai-service/app/"
cp "$REPO/ai-service/requirements.txt" "$REPO/ai-service/.env" "$APP/ai-service/"
rsync -a --delete "$REPO/web/dist/" "$APP/web/dist/"
cp "$REPO/deploy/mac/serve-web.py" "$APP/web/serve.py"
rsync -a --delete "$REPO/jobs/dist/" "$APP/jobs/dist/"
cp "$REPO/jobs/package.json" "$REPO/jobs/package-lock.json" "$REPO/jobs/.env" "$APP/jobs/"
chmod 600 "$APP/core-api/.env" "$APP/ai-service/.env" "$APP/jobs/.env"

LOCK_SUM="$(shasum "$APP/jobs/package-lock.json" | cut -d' ' -f1)"
if [ "$(cat "$APP/jobs/.lock-sum" 2>/dev/null)" != "$LOCK_SUM" ]; then
  say "Installing jobs packages"
  (cd "$APP/jobs" && PATH="$(dirname "$NODE"):$PATH" npm ci --omit=dev --silent --no-audit --no-fund >/dev/null)
  echo "$LOCK_SUM" > "$APP/jobs/.lock-sum"
fi

VENV="$APP/ai-service/.venv"
[ -x "$VENV/bin/python" ] || "$PY312" -m venv --upgrade-deps "$VENV"
REQ_SUM="$(shasum "$APP/ai-service/requirements.txt" | cut -d' ' -f1)"
if [ "$(cat "$VENV/.requirements-sum" 2>/dev/null)" != "$REQ_SUM" ]; then
  say "Installing ai-service packages"
  "$VENV/bin/pip" install -q --disable-pip-version-check -r "$APP/ai-service/requirements.txt"
  echo "$REQ_SUM" > "$VENV/.requirements-sum"
fi

agent() {
  local name="$1" dir="$2"; shift 2
  local label="dev.fuellog.$name" plist="$AGENTS/dev.fuellog.$name.plist" new args="" a
  new="$(mktemp)"
  for a in "$@"; do args+="    <string>$a</string>"$'\n'; done
  cat > "$new" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>dev.fuellog.$name</string>
  <key>WorkingDirectory</key><string>$dir</string>
  <key>ProgramArguments</key><array>
$args  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>15</integer>
  <key>StandardOutPath</key><string>$LOGS/$name.log</string>
  <key>StandardErrorPath</key><string>$LOGS/$name.log</string>
</dict></plist>
EOF
  plutil -lint -s "$new"
  if launchctl print "$GUI/$label" >/dev/null 2>&1 && cmp -s "$new" "$plist"; then
    rm "$new"
    launchctl kickstart -k "$GUI/$label"
    return
  fi
  launchctl bootout "$GUI/$label" 2>/dev/null || true
  for _ in $(seq 1 20); do
    launchctl print "$GUI/$label" >/dev/null 2>&1 || break
    python3 -c 'import time; time.sleep(0.5)'
  done
  mv "$new" "$plist"
  launchctl bootstrap "$GUI" "$plist"
}

say "Starting the services"
agent ai-service "$APP/ai-service" "$VENV/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8090
agent core-api "$APP/core-api" "$JAVA21/bin/java" -Xmx384m -XX:+UseSerialGC -jar core-api.jar
agent web "$APP/web" "$PY312" "$APP/web/serve.py" "$APP/web/dist"
agent jobs "$APP/jobs" "$NODE" --env-file=.env dist/main.js

tailscale serve --bg --set-path /api http://127.0.0.1:8080/api >/dev/null
tailscale serve --bg --set-path / http://127.0.0.1:8070 >/dev/null

say "Checking it works"
check() { curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$1" || true; }
for _ in $(seq 1 45); do
  [ "$(check "$ORIGIN/api/health")" = 200 ] && break
  python3 -c 'import time; time.sleep(2)'
done
ok=1
for url in "$ORIGIN/" "$ORIGIN/api/health"; do
  code="$(check "$url")"; echo "$code  $url"; [ "$code" = 200 ] || ok=0
done
code="$(check "$ORIGIN/api/profile")"; echo "$code  $ORIGIN/api/profile (401 expected: needs a login)"; [ "$code" = 401 ] || ok=0
[ "$ok" = 1 ] || die "Something didn't start. Logs are in $LOGS."

say "Done. Open $ORIGIN in Safari on the iPhone (Tailscale on)."
