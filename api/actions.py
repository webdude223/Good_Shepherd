"""Only explicit user commands can produce these plans. Model output is never parsed."""
import hashlib
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from ipaddress import ip_address

PROFILE_PERMISSIONS = {
    "Trusted": (True, True), "Guest": (True, False),
    "IoT": (True, False), "Restricted": (False, False),
}
PROFILES = tuple(PROFILE_PERMISSIONS)
CATEGORIES = ('Social media', 'Adult content', 'Gaming', 'Streaming', 'Gambling')
TIME = r'(?:[01]?\d|2[0-3])(?::[0-5]\d)?(?:\s?[ap]m)?'
SCHEDULE = re.compile(r'block ('+'|'.join(CATEGORIES)+r') (?:after|from) ('+TIME+
                      r')(?: (?:to|until) ('+TIME+r'))?(?: for (?:the )?('+
                      '|'.join(PROFILES)+r')(?: profile)?)?', re.I)


def parse_time(value):
    value = value.lower().replace(' ', '')
    suffix = value[-2:] if value.endswith(('am', 'pm')) else ''
    h, _, m = value[:-2].partition(':') if suffix else value.partition(':')
    hour = int(h)
    if suffix:
        if not 1 <= hour <= 12:
            raise ValueError("Use 1–12 with AM or PM.")
        hour = hour % 12 + (12 if suffix == 'pm' else 0)
    elif not m:
        raise ValueError("Include AM or PM, or enter a 24-hour time like 22:00.")
    return hour * 60 + int(m or 0)


def parse(text):
    text = re.sub(r'^(?:please |can you |could you )+', '', ' '.join(text.split()), flags=re.I).rstrip('?.!')
    profile = re.fullmatch(r"set profile for (.+) to (.+)", text, re.I)
    if profile:
        for name in PROFILES:
            if name.casefold() == profile[2].casefold():
                return ("profile", profile[1].strip('"“”'), name)
        raise ValueError("Choose Trusted, Guest, IoT or Restricted.")
    rename = re.fullmatch(r'rename (.+?) to (.+)', text, re.I)
    if rename:
        name = rename[2].strip('"“”')
        if name=="NEW NAME" or not name or len(name)>64 or not name.isprintable():
            raise ValueError("Choose a device name of 1–64 printable characters.")
        return ('rename', rename[1].strip('"“”'), name)
    inspect = re.fullmatch(r'(?:investigate|check activity for) (.+)|why is (.+?) (?:making|generating|sending) (?:so many |many )?(?:dns )?requests', text, re.I)
    if inspect:
        return ('inspect', (inspect[1] or inspect[2]).strip('"“”'))
    match = SCHEDULE.fullmatch(text)
    if match:
        category = next(c for c in CATEGORIES if c.lower()==match[1].lower())
        profile = next(p for p in PROFILES if p.lower()==(match[4] or 'Trusted').lower())
        start, end = parse_time(match[2]), parse_time(match[3] or '7 AM')
        if start == end:
            raise ValueError('Choose different start and end times.')
        return ('schedule',profile,category,start,end)
    if re.match(r'^(rename|block|investigate)\b',text,re.I):
        raise ValueError('Try “Rename Kitchen TV to Living Room TV”, “Investigate Kitchen TV” or “Block social media from 10 PM to 7 AM for Trusted”.')
    return None


def resolve(target, devices, allow_ip=False):
    try:
        ip = str(ip_address(target))
    except ValueError:
        ip = None
    matches = [d for d in devices if d['name'].casefold()==target.casefold() or d['address']==ip]
    if len(matches)>1:
        raise ValueError("Multiple matches. Use the saved IP address instead.")
    if matches:
        return matches[0]
    if allow_ip and ip:
        return {'address':ip}
    raise ValueError("No matching saved device. Use a name or IP from Devices → Inventory. Simulated devices are separate.")


def profile_change(row, profile):
    internet, lan = PROFILE_PERMISSIONS[profile]
    updated = dict(row, profile=profile, internet=internet, lan=lan)
    if updated == row:
        raise ValueError("This device already uses that profile and its default permissions.")

    def describe_device(device):
        internet = "on" if device["internet"] else "off"
        lan = "on" if device["lan"] else "off"
        return f"{device['profile']} · internet {internet} · local network {lan}"

    answer = (f"Inventory only · {row['name']} · {row['address']}\n"
              f"Current: {describe_device(row)}\nProposed: {describe_device(updated)}\n"
              "This replaces simulated permissions with the profile defaults. Live access stays unchanged.")
    return {"kind": "profile", "device": updated}, answer


def describe(p):
    def clock(n):
        return f'{n//60:02d}:{n%60:02d}'
    days = ', '.join(('Sun','Mon','Tue','Wed','Thu','Fri','Sat')[d] for d in p['days'])
    if len(set(p['days']))==7:
        days='Every day'
    window = {'scheduled':clock(p['start'])+'–'+clock(p['end'])+(' next day' if p['end']<p['start'] else ''),
              'always':'all day','budget':'budget only'}[p['mode']]
    return f"{days} · {window} · daily limit {p['minutes'] or 'off'} · cooldown {p['cooldown']} min"


def schedule(command, rules):
    _,profile,category,start,end=command
    old=next((r for r in rules if r['profile']==profile and r['category']==category),None)
    if old and old['settings']['cooldown']:
        if not old['unlock_at'] or datetime.now(timezone.utc)<datetime.fromisoformat(old['unlock_at']):
            raise ValueError("Rule locked. Use Boundaries to request a change and let the cooldown finish.")
    settings=dict(mode='scheduled',days=list(range(7)),start=start,end=end,minutes=0,cooldown=0)
    if old:
        if 'domains' in old['settings']:
            settings['domains']=old['settings']['domains']
        for key in ('minutes','cooldown'):
            settings[key]=old['settings'][key]
    plan=dict(kind='schedule',profile=profile,category=category,settings=settings,
              revision=old['revision'] if old else None)
    before=describe(old['settings']) if old else 'No saved rule'
    return plan, (f"{profile} · {category}\nCurrent: {before}\nProposed: {describe(settings)}\n"
                  "Local time. Saves a simulation only. No live filtering changes.")


def investigate(data, ip):
    row=next((c for c in data['clients'] if c['address']==ip),None)
    note=" Sample may be incomplete." if data['capped'] or data['skipped'] else ""
    if not row:
        return "No matching DNS requests in the last 15 minutes of sampled logs. This does not establish that the device is offline."+note
    return (f"Last 15 minutes: {row['queries']} DNS requests, {row['blocked']} blocked, "
            f"{row['threats']} Safe Browsing flags. Latest minute: {row['last_minute']} requests. "
            "A shared IP can cover multiple devices. Counts cannot identify a specific app or cause."+note)


class Pending:
    def __init__(self):
        self.lock=threading.Lock()
        self.items={}

    def issue(self, credentials, plan):
        token=secrets.token_urlsafe(32)
        with self.lock:
            now=time.monotonic()
            self.items={k:v for k,v in self.items.items() if v[0]>now}
            if len(self.items)>=128:
                raise ValueError("Too many pending changes. Try again in five minutes.")
            self.items[token]=(now+300,hashlib.sha256(credentials.encode()).digest(),plan)
        return token

    def take(self, credentials, token):
        with self.lock:
            item=self.items.get(token)
            if not item or item[0]<=time.monotonic() or item[1]!=hashlib.sha256(credentials.encode()).digest():
                raise ValueError("Review expired or already used. Ask again to create a new preview.")
            return self.items.pop(token)[2]
