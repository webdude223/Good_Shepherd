#!/bin/zsh -f
set -eu
cd "${0:A:h:h}"
source ./project.zsh
project_lock
if ! /bin/bash ./wifi-dns.sh restore; then
  print -u2 'Shutdown cancelled. Check Offline Recovery.txt before stopping AdGuard.'
  exit 1
fi
desktop_ready || { print -u2 'Docker Desktop is unreachable. Could not verify shutdown.'; exit 1; }
project_compose stop
remaining=$(project_compose ps --status running -q)
[[ -z "$remaining" ]] || { print -u2 'Some project containers are still running.'; exit 1; }
print 'Digital Sovereignty stopped. Data preserved. Docker Desktop stays open.'
