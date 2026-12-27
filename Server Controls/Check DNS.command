#!/bin/zsh -f
set -eu
cd "${0:A:h:h}"
source ./project.zsh
report=$(mktemp "$PWD/.dns-check.XXXXXXXX")
trap 'rm -f "$report"' EXIT
print 'Checking local DNS. No network settings or containers will change.'
print 'Optional admin access lets the check see system processes on port 53.'
read -r 'choice?Type YES for the full check or press Return for a basic check: ' || choice=''
runner=()
if [[ "$choice" == YES ]]; then
  runner=(/usr/bin/sudo)
fi
{
  print "DNS check · $(date)"
  print 'Mac processes using port 53'
  if ! "${runner[@]}" /usr/sbin/lsof -nP +c 32 -iUDP:53 -iTCP:53 |
    awk 'NR==1{next} {split($9,a,"->")} a[1] ~ /:53$/ && ($8=="UDP" || $10=="(LISTEN)") {print $1, "PID", $2, $8, a[1]; found=1} END{exit !found}'; then
    print 'No local owner visible. Docker may still report a conflict.'
  fi
  print 'Docker containers publishing host port 53'
  if desktop_ready; then
    docker --context desktop-linux ps --format '{{.Names}} {{.Ports}}' |
      awk '/:53->/{print $1; found=1} END{if(!found) print "None listed"}'
  else
    print 'Docker unavailable'
  fi
  print 'Direct queries to AdGuard on 127.0.0.1 port 1053'
  for transport in UDP TCP; do
    flag=+notcp
    [[ "$transport" == TCP ]] && flag=+tcp
    if /usr/bin/dig @127.0.0.1 -p 1053 +time=3 +tries=1 +ignore "$flag" +short example.com A |
      grep -Eq '^[1-9][0-9]*\.[0-9]+\.[0-9]+\.[0-9]+$'; then
      print "$transport passed"
    else
      print "$transport failed"
    fi
  done
} | tee "$report"
mv -f "$report" .dns-check.log
print 'Check finished. Report saved in Personal Server as .dns-check.log.'
