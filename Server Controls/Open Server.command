#!/bin/zsh
set -eu
cd "${0:A:h:h}"
source ./project.zsh
if ! curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:8100/server || ! grep -Eq '^DS_OWNER_TOKEN=[0-9a-f]{64}$' .env; then
  print 'Run Start.command first.'
  exit 1
fi
if grep -qx 'DS_LOCAL_PREVIEW=1' .env; then
  nohup python3 vpn_control.py </dev/null >/dev/null 2>&1 &!
  open http://127.0.0.1:8100/server
  exit 0
fi
print 'Press Return to copy your owner key to the clipboard and open the local server console.'
read -r
awk -F= '/^DS_OWNER_TOKEN=/{printf "%s",$2}' .env | /usr/bin/pbcopy
nohup python3 vpn_control.py </dev/null >/dev/null 2>&1 &!
open http://127.0.0.1:8100/server
print 'Paste the key into the owner sign-in field. Copy something else afterwards to replace it.'
