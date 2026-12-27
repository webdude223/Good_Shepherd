#!/bin/zsh -f
set -eu
set -o pipefail
cd "${0:A:h:h}"
source ./project.zsh
project_lock
print 'Two-minute Food & Wine ad test. Selected ad domains across this Mac will use AdGuard.'
print 'Your normal Wi-Fi DNS stays in place. Keep Terminal open. Return ends the test early.'
read -r 'choice?Type TEST to start or press Return to cancel: '
[[ "$choice" == TEST ]] || exit 0
[[ ! -e .wifi-dns-before ]] || { print 'Restore the Wi-Fi trial first.'; exit 1; }
desktop_ready && [[ -n $(project_compose ps --status running -q adguard) ]] || {
  print 'Run Start.command first.'; exit 1
}
for flag in +notcp +tcp; do
  /usr/bin/dig @127.0.0.1 -p 1053 +time=3 +tries=1 +ignore "$flag" +short example.com A |
    grep -Eq '^[1-9][0-9]*\.[0-9]+\.[0-9]+\.[0-9]+$' || {
      print 'AdGuard preflight failed. No DNS changes made.'; exit 1
    }
done
print 'Enter your Mac password if prompted.'
/usr/bin/sudo /bin/bash -p -c '
set -eu
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
umask 022
dir=/etc/resolver
rule="# Digital Sovereignty timed ad trial
nameserver 127.0.0.1
port 1053"
domains="doubleclick.net googlesyndication.com amazon-adsystem.com adsrvr.org ad-delivery.net openx.net openxcdn.net rubiconproject.com pubmatic.com adnxs.com criteo.com criteo.net btloader.com casalemedia.com 3lift.com fastclick.net smartadserver.com ay.delivery sharethrough.com onetag-sys.com"
[[ ! -L "$dir" ]] || exit 1
mkdir -p "$dir"
for domain in $domains; do
  if [[ -e "$dir/$domain" || -L "$dir/$domain" ]]; then
    echo "Existing resolver for $domain. Left untouched. See Offline Recovery.txt."
    exit 1
  fi
done
probe() {
  answer=$(/usr/bin/dscacheutil -q host -a name securepubads.g.doubleclick.net. | grep "^ip_address:" || true)
  case "$answer" in
    "ip_address: 0.0.0.0") echo "$1 - zero address (block signal)" ;;
    "") echo "$1 - no IPv4 answer (inconclusive)" ;;
    *) echo "$1 - IPv4 address returned" ;;
  esac
}
active() {
  /usr/sbin/scutil --dns | awk "/^resolver #/ {d=s=p=0} /domain[[:space:]]*:[[:space:]]*doubleclick[.]net$/ {d=1} /nameserver\\[0\\][[:space:]]*:[[:space:]]*127[.]0[.]0[.]1$/ {s=1} /port[[:space:]]*:[[:space:]]*1053$/ {p=1} d && s && p {seen=1} END {exit !seen}"
}
created=""
cleanup() {
  trap "" INT TERM HUP
  failed=0
  for file in $created; do
    if [[ ! -L "$file" && -f "$file" && "$(cat "$file")" == "$rule" ]]; then
      rm "$file" || failed=1
    else
      failed=1
    fi
  done
  if [[ "$failed" != 0 ]]; then echo "Check Offline Recovery.txt for remaining files."; exit 2; fi
  echo "Temporary ad rules removed."
}
probe Before
trap cleanup EXIT
trap "exit 1" HUP INT TERM
set -C
for domain in $domains; do
  trap "" INT TERM HUP
  printf "%s\n" "$rule" > "$dir/$domain"
  created="$created $dir/$domain"
  trap "exit 1" HUP INT TERM
done
for attempt in {1..12}; do
  if active; then break; fi
  sleep 1
done
active || { echo "Could not confirm routing. Ending test."; exit 1; }
probe During
echo "ACTIVE - Reload Food & Wine NOW. Scroll down the article."
echo "Press Return to finish early or wait 120 seconds."
IFS= read -r -t 120 reply || true
trap - EXIT
cleanup
for attempt in {1..12}; do
  if ! active; then break; fi
  sleep 1
done
if active; then echo "macOS still shows the route. Recheck before retrying."; exit 1; fi
probe After
echo "Finished. Reload again to compare."
' ds-ad-test 2>&1 | tee .dns-check.ads.log
