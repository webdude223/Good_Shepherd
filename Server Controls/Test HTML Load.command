#!/bin/zsh -f
set -eu
set -o pipefail
cd "${0:A:h:h}"
source ./project.zsh
project_lock
[[ ! -e .wifi-dns-before ]] || { print 'Run Restore Internet.command first.'; exit 1; }
desktop_ready && [[ -n $(project_compose ps --status running -q adguard) ]] || {
  print 'Run Start.command first.'; exit 1
}
print 'For two minutes, this Mac will send normal system DNS lookups to local AdGuard.'
print 'This also blocks html-load.com and its subdomains across this Mac during the test.'
print 'AdGuard may log requested domains from any app. Saved Wi-Fi and router settings stay unchanged.'
print 'Keep Terminal open. Return ends the test early. No KEEP option.'
read -r 'choice?Type TEST to start or press Return to cancel: '
[[ "$choice" == TEST ]] || exit 0
/usr/bin/python3 -Bu ./ad_trial.py 2>&1 | tee .dns-check.html.log
