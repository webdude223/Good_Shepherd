#!/bin/zsh
set -eu
cd "${0:A:h:h}"
if ! curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:8100/server || ! grep -Eq '^DS_OWNER_TOKEN=[0-9a-f]{64}$' .env; then
  print 'Run Start.command first.'
  exit 1
fi
print 'Press Return to copy your owner key to the clipboard and open the local server console.'
read -r
awk -F= '/^DS_OWNER_TOKEN=/{printf "%s",$2}' .env | /usr/bin/pbcopy
open http://127.0.0.1:8100/server
print 'Paste the key into the owner sign-in field. Copy something else afterwards to replace it.'
