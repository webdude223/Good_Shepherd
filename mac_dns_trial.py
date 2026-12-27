"""Short-lived macOS default resolver trial. Never edit existing service keys."""
from pathlib import Path
import re
import select
import subprocess as sp
import sys
import time

SC = '/usr/sbin/scutil'
KEY = 'State:/Network/Service/DigitalSovereigntyTrial/DNS'
FLAG = Path('.mac-dns-trial')
REQUEST = f'''d.init
d.add ServerAddresses * 127.0.0.1
d.add ServerPort # 1053
d.add SupplementalMatchDomains * ""
d.add SupplementalMatchDomainsNoSearch # 1
d.add SearchOrder # 1
add {KEY} temporary
'''


def output(*args, data=None):
    return sp.run(args, input=data, stdout=sp.PIPE, text=True, timeout=5, check=True).stdout


def default_local(report):
    blocks = re.split(r'(?m)^resolver #\d+.*$', report)
    if len(blocks) < 2:
        raise RuntimeError('Cannot identify the default macOS resolver.')
    first = blocks[1]
    return (re.findall(r'nameserver\[\d+\]\s*:\s*(\S+)', first) == ['127.0.0.1']
            and bool(re.search(r'(?m)^\s*port\s*:\s*1053\s*$', first))
            and not re.search(r'(?m)^\s*domain\s*:', first))


def registered():
    report = output(SC, data=f"list {KEY}\n")
    if 'denied' in report.lower() or 'error' in report.lower():
        raise RuntimeError('Cannot check the temporary DNS session.')
    return KEY in report


def check_guard():
    for transport in ('+tcp', '+notcp'):
        answer = output('/usr/bin/dig', '@127.0.0.1', '-p', '1053', '+tries=1',
                        '+time=2', '+ignore', transport, '+short', 'example.com', 'A')
        if not re.search(r'(?m)^[1-9]\d*\.\d+\.\d+\.\d+$', answer):
            raise RuntimeError('AdGuard did not answer. Check Docker.')


def wait_ready(enabled):
    for _ in range(16):
        if registered() == enabled and default_local(output(SC, '--dns')) == enabled:
            return True
        time.sleep(.4)
    return False


def trial(seconds=120, ad_test=None):
    if registered() or default_local(output(SC, '--dns')):
        raise RuntimeError('A local DNS session is already active. No changes made.')
    check_guard()
    print('Enter your Mac password if prompted.')
    sp.run(['/usr/bin/sudo', '-v'], check=True)
    FLAG.write_text('active')
    try:
        # Only scutil receives privileges. EOF ends the temporary store session.
        with sp.Popen(['/usr/bin/sudo','-n',SC], stdin=sp.PIPE, text=True) as session:
            session.stdin.write(REQUEST + (ad_test.request() if ad_test else ""))
            session.stdin.flush()
            if not wait_ready(True):
                raise RuntimeError('macOS did not select AdGuard as default. Ending test.')
            marker = f'ds-mac-{int(time.time())}.example.org'
            print('AdGuard log marker:',marker)
            output('/usr/bin/dscacheutil','-q','host','-a','name',marker+'.')
            if ad_test:
                ad_test.verify()
            print('ACTIVE - Open Food & Wine in a new private window. Scroll and compare.')
            print('Press Return to stop or wait two minutes.')
            end = time.monotonic()+seconds
            next_check = time.monotonic()+10
            while time.monotonic()<end and FLAG.exists():
                if session.poll() is not None:
                    raise RuntimeError('DNS session ended early.')
                if select.select([sys.stdin],[],[],.5)[0]:
                    break
                if time.monotonic() >= next_check:
                    if not default_local(output(SC,'--dns')):
                        raise RuntimeError('Default resolver changed. Ending test.')
                    if ad_test:
                        ad_test.check()
                    check_guard()
                    next_check = time.monotonic()+10
    finally:
        FLAG.unlink(missing_ok=True)
        if not wait_ready(False):
            raise RuntimeError('Cleanup unverified. See Offline Recovery.txt.')
        print('Temporary session gone. AdGuard is no longer the default resolver.')


if __name__ == '__main__':
    try:
        trial()
    except (RuntimeError, OSError, sp.SubprocessError, KeyboardInterrupt) as error:
        print('Trial stopped.',error)
        sys.exit(1)
