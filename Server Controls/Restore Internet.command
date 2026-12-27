#!/bin/zsh -f
set -eu
cd "${0:A:h:h}"
source ./project.zsh
if [[ -f .mac-dns-trial ]]; then
  rm -f .mac-dns-trial
  print "Stop requested. Check the trial window for cleanup confirmation."
  exit 0
fi
project_lock
if [[ ! -e .wifi-dns-before ]]; then
  print 'No Wi-Fi DNS backup from this project. Leaving DNS untouched.'
  exit 0
fi
exec /bin/bash ./wifi-dns.sh restore
