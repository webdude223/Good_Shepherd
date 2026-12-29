#!/bin/zsh
set -eu
set -o pipefail
cd "${0:A:h:h}"
source ./project.zsh
project_lock
if [[ -e .wifi-dns-before ]]; then
  print 'Run Restore Internet.command before rebuilding the server.'
  exit 1
fi
fail_start() { print -u2 -- "$1"; exit 1; }

command -v docker >/dev/null || fail_start "Docker Desktop is missing. Install it before starting Digital Sovereignty."
if ! desktop_ready; then
  open /Applications/Docker.app || fail_start "Could not open Docker Desktop."
  echo "Waiting for Docker Desktop..."
  for attempt in {1..90}; do
    desktop_ready && break
    sleep 2
  done
  desktop_ready || fail_start "Docker Desktop is still unavailable after 3 minutes. Check its status and run Start.command again."
fi

if [[ ! -e .env ]]; then
  existing=$(docker --context desktop-linux volume ls -q --filter label=com.docker.compose.project=digital-sovereignty --filter label=com.docker.compose.volume=database)
  [[ -z "$existing" ]] || fail_start "The database exists but .env is missing. Restore the original .env before starting."
  password=$(openssl rand -hex 32)
  echo "DB_PASSWORD=$password" > .env
fi
for role in READ OWNER VAL; do
  if ! grep -q "^DS_${role}_TOKEN=" .env; then
    token=$(openssl rand -hex 32)
    printf '\nDS_%s_TOKEN=%s\n' "$role" "$token" >> .env
  fi
done
if ! grep -q '^DS_VPN_WORKER=' .env; then
  token=$(openssl rand -hex 32)
  printf '\nDS_VPN_WORKER=%s\n' "$token" >> .env
fi
if [[ ! -f vendor/cradle/server/index.js ]]; then
  git submodule update --init -- vendor/cradle || fail_start "Restore access to the private Cradle repository and retry."
fi
project_compose config -q
echo "Starting Digital Sovereignty."
# Keep only this run's startup diagnostics, never the expanded Compose configuration.
logfile=$(mktemp "$PWD/.startup.XXXXXXXX")
mv -f "$logfile" .startup.log
# Recreate only stateless API services if Compose left them in Created state.
if ! project_compose up --build --detach --wait --wait-timeout 180 postgres redis adguard vpn-client vpn-gateway cradle api 2>&1 | tee .startup.log; then
  project_compose ps --all 2>&1 | tee -a .startup.log || true
  echo "Retrying the dashboard separately..."
  project_compose up --detach --force-recreate --no-deps --wait --wait-timeout 90 api 2>&1 | tee -a .startup.log || fail_start "Dashboard startup failed. See .startup.log."
fi
project_compose ps --all | tee -a .startup.log
dashboard=http://127.0.0.1:8100
curl -fsS --max-time 8 "$dashboard/health" || fail_start "API health check failed. Check api, postgres and redis in Docker Desktop."
echo
curl -fsS --max-time 5 -o /dev/null "$dashboard/" || fail_start "Dashboard did not respond."
echo "Server console at $dashboard/server"
nohup python3 vpn_control.py </dev/null >/dev/null 2>&1 &!
echo "Network dashboard at $dashboard/"
echo "API docs at $dashboard/docs"
if curl -fsS --max-time 3 -o /dev/null http://127.0.0.1:3080/login.html 2>/dev/null; then
  echo "AdGuard Home at http://127.0.0.1:3080/"
elif curl -fsS --max-time 3 -o /dev/null http://127.0.0.1:3000/ 2>/dev/null; then
  echo "AdGuard setup at http://127.0.0.1:3000/ (internal web port 80 and DNS port 53)."
else
  echo "Warning: AdGuard is not responding yet. Check its container in Docker Desktop."
fi
if ! project_compose exec -T api python -B - <<'PY'
import tunnel, time
for attempt in range(10):
    if tunnel.status()["state"] == "connected":
        print("WireGuard lab: matching reply received.")
        break
    time.sleep(2)
else:
    print("WireGuard lab: no fresh reply yet. Check the VPN tab.")
PY
then
  echo "Optional diagnostics unavailable. Check VPN in the dashboard."
fi
