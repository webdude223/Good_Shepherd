#!/bin/zsh -f
set -eu
set -o pipefail
cd "${0:A:h:h}"
source ./project.zsh
project_lock
print 'This briefly routes example.org and its subdomains through local AdGuard.'
print 'It leaves normal Wi-Fi DNS alone. Keep Terminal open until cleanup finishes.'
read -r 'choice?Type TEST to continue or press Return to cancel: '
[[ "$choice" == TEST ]] || exit 0
[[ ! -e .wifi-dns-before ]] || { print 'Restore your earlier Wi-Fi trial first.'; exit 1; }
desktop_ready && [[ -n $(project_compose ps --status running -q adguard) ]] || {
  print 'Run Start.command first.'; exit 1
}
for flag in +notcp +tcp; do
  /usr/bin/dig @127.0.0.1 -p 1053 +time=3 +tries=1 +ignore "$flag" +short example.com A |
    grep -Eq '^[1-9][0-9]*\.[0-9]+\.[0-9]+\.[0-9]+$' || {
      print 'Port 1053 preflight failed. No DNS changes made.'; exit 1
    }
done
print 'Enter your Mac password if prompted. Nothing appears as you type.'
/usr/bin/sudo /bin/bash -p -c '
set -eu
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
umask 022
dir=/etc/resolver
file=$dir/example.org
rule="# Digital Sovereignty single-domain test
nameserver 127.0.0.1
port 1053"
[[ ! -L "$dir" ]] || { echo "Custom resolver directory. Stopping."; exit 1; }
mkdir -p "$dir"
if [[ -e "$file" || -L "$file" ]]; then
  echo "Existing example.org resolver. Left untouched."
  exit 1
fi
active() {
  /usr/sbin/scutil --dns | awk "/^resolver #/ {domain=server=port=0} /domain[[:space:]]*:[[:space:]]*example[.]org$/ {domain=1} /nameserver\\[0\\][[:space:]]*:[[:space:]]*127[.]0[.]0[.]1$/ {server=1} /port[[:space:]]*:[[:space:]]*1053$/ {port=1} domain && server && port {seen=1} END {exit !seen}"
}
cleanup() {
  trap "" INT TERM HUP
  if [[ -L "$file" || ! -f "$file" || "$(cat "$file")" != "$rule" ]]; then
    echo "Resolver changed unexpectedly. Check Offline Recovery.txt."
    exit 2
  fi
  rm "$file"
  echo "Temporary rule removed."
}
trap "" INT TERM HUP
set -C
printf "%s\n" "$rule" > "$file"
trap cleanup EXIT
trap "exit 1" INT TERM HUP
for attempt in {1..12}; do
  if active; then
    echo "macOS registered example.org on port 1053."
    marker=ds-check-$(date +%s).example.org
    echo "Check the AdGuard query log for $marker"
    /usr/bin/dscacheutil -q host -a name "$marker." >/dev/null || true
    if /usr/bin/dscacheutil -q host -a name www.example.org. | grep -q "ip_address:"; then
      echo "macOS returned an address for www.example.org."
    else
      echo "No IPv4 answer for www.example.org. Check the query log."
    fi
    exit 0
  fi
  sleep 1
done
echo "Could not verify the new rule in macOS. Skipping lookups."
exit 1
' ds-domain 2>&1 | tee .dns-check.domain.log
