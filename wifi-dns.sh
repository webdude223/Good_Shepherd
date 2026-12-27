# Run via the Finder launchers. Only networksetup and the timed guard need admin rights.
set -eu
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=C
backup=.wifi-dns-before
resolver=${2:-127.0.0.1}
[[ "$resolver" == 127.0.0.1 || "$resolver" == ::1 ]] || exit 1
network=/usr/sbin/networksetup
fail() { echo "$*" >&2; exit 1; }
read_dns() {
  local value
  value=$("$network" -getdnsservers Wi-Fi) || return 1
  case "$value" in
    "There aren't any DNS Servers set on Wi-Fi."|"There aren't any DNS Servers set on Wi-Fi") echo Empty ;;
    *) printf '%s\n' "$value" ;;
  esac
}
validate() {
  [[ -n "$1" ]] || return 1
  [[ "$1" == Empty ]] && return 0
  local ip
  while IFS= read -r ip; do
    [[ "$ip" =~ ^[0-9A-Fa-f:.]+$ && ( "$ip" == *:* || "$ip" == *.* ) ]] || return 1
    case "$ip" in 127.*|::1|0:0:0:0:0:0:0:1) return 1 ;; esac
  done <<< "$1"
}
probe() {
  local answer
  answer=$(/usr/bin/dig "@$resolver" -p 53 +time=2 +tries=1 "$1" +short example.com A) || return 1
  echo "$answer" | grep -Eq '^[1-9][0-9]*\.[0-9]+\.[0-9]+\.[0-9]+$'
}
if [[ "$1" == restore && ! -e "$backup" ]]; then
  echo 'No project DNS backup. Leaving Wi-Fi alone.'
  exit 0
fi
current=$(read_dns) || fail 'Cannot read Wi-Fi DNS. See Offline Recovery.txt.'
if [[ "$1" == restore ]]; then
  original=$(cat "$backup")
  validate "$original" || fail 'Invalid DNS backup. See Offline Recovery.txt.'
elif [[ "$1" == trial ]]; then
  [[ ! -e "$backup" ]] || fail 'Restore the previous trial first.'
  validate "$current" || fail 'Unrecognized or local Wi-Fi DNS settings. No changes made.'
  original=$current
  for attempt in {1..10}; do
    if probe +notcp && probe +tcp; then break; fi
    sleep 1
  done
  probe +notcp && probe +tcp || fail 'DNS preflight failed. Wi-Fi unchanged.'
else
  exit 1
fi
servers=()
while IFS= read -r ip; do servers+=("$ip"); done <<< "$original"
if [[ "$1" == restore ]]; then
  if [[ "$current" == 127.0.0.1 || "$current" == ::1 ]]; then
    /usr/bin/sudo "$network" -setdnsservers Wi-Fi "${servers[@]}"
  elif [[ "$current" != "$original" ]]; then
    fail 'DNS changed outside the trial. Backup retained. Check Offline Recovery.txt.'
  fi
else
  echo "Original Wi-Fi DNS (Empty means automatic):"
  echo "$original"
  /usr/bin/sudo -v
  [[ "$(read_dns)" == "$original" ]] || fail 'DNS changed. Trial cancelled.'
  temp=$(mktemp "$backup.XXXXXXXX")
  printf '%s\n' "$original" > "$temp"
  mv "$temp" "$backup"
  # Keep rollback inside the authenticated process so it needs no second password.
  # Only fixed code runs elevated. Original DNS addresses are positional arguments.
  if /usr/bin/sudo -n /bin/bash -p -c '
    set -eu
    target=$1
    shift
    network=/usr/sbin/networksetup
    rollback() {
      trap "" HUP INT TERM
      "$network" -setdnsservers Wi-Fi "$@" || exit 2
    }
    trap "exit 1" HUP INT TERM
    trap '\''rollback "$@"'\'' EXIT
    "$network" -setdnsservers Wi-Fi "$target"
    echo "Try opening several websites. Automatic rollback in 120 seconds."
    echo "Type KEEP and press Return to stay connected. Anything else restores DNS."
    if IFS= read -r -t 120 reply && [[ "$reply" == KEEP ]]; then
      trap - EXIT
      exit 0
    fi
    exit 1
  ' dns-trial "$resolver" "${servers[@]}"; then
    echo 'Wi-Fi now depends on AdGuard. Use Stop.command before quitting Docker or restarting.'
    exit 0
  fi
fi
[[ "$(read_dns)" == "$original" ]] || fail 'Restore unverified. Run Restore Internet.command or follow Offline Recovery.txt.'
rm -f "$backup"
echo 'Original Wi-Fi DNS verified.'
