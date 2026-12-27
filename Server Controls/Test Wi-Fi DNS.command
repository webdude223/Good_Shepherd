#!/bin/zsh -f
set -eu
cd "${0:A:h:h}"
source ./project.zsh
project_lock
[[ ! -e .wifi-dns-before ]] || { print 'Run Restore Internet.command first.'; exit 1; }
desktop_ready || { print 'Run Start.command first.'; exit 1; }
print 'This restarts project AdGuard and temporarily changes Wi-Fi DNS on this Mac.'
print 'Keep the Mac awake. Press Return during the trial to undo. Read Offline Recovery.txt first.'
read -r 'choice?Type TEST to proceed or press Return to cancel: '
[[ "$choice" == TEST ]] || exit 0
restore_adguard() {
  print 'Restoring the normal AdGuard container on port 1053...'
  project_compose up -d --no-deps adguard || {
    print -u2 'AdGuard restart failed. Run Start.command.'
    return 1
  }
}

try_address() {
  local proto container
  export TRIAL_BIND="$1"
  project_compose -f dns-trial.yaml up -d --no-deps adguard || return 1
  container=$(project_compose -f dns-trial.yaml ps -q adguard) || return 1
  [[ -n "$container" ]] || return 1
  for proto in udp tcp; do
    docker --context desktop-linux port "$container" "53/$proto" | grep -Fxq "$1:53" || return 1
  done
}

# Repair a failed trial from an earlier run before attempting any changes.
restore_adguard
trap 'if [[ ! -e .wifi-dns-before ]]; then restore_adguard || exit 1; fi' EXIT
if try_address 127.0.0.1; then
  resolver=127.0.0.1
else
  print 'IPv4 port unavailable. Trying IPv6 loopback on this Mac.'
  if try_address '[::1]'; then
    resolver=::1
  else
    print -u2 'Neither local address is available. Wi-Fi DNS unchanged.'
    /usr/sbin/lsof -nP -iTCP:53 -sTCP:LISTEN -iUDP:53 || true
    exit 1
  fi
fi
print "Testing AdGuard on $resolver"
/bin/bash ./wifi-dns.sh trial "$resolver"
