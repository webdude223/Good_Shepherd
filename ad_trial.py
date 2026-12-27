"""Temporary, loopback-only negative DNS answers for the one test domain."""
import socket
import struct
import threading
import time
import subprocess
import mac_dns_trial as mac

DOMAIN = 'html-load.com'
KEY = 'State:/Network/Service/DigitalSovereigntyAdTest/DNS'


def reject(packet):
    if len(packet) < 17 or packet[2] & 0xf8 or packet[4:6] != b'\0\1':
        return None
    i, labels = 12, []
    while i < len(packet) and packet[i]:
        size = packet[i]
        if size > 63 or i + size >= len(packet) or i + size > 266:
            return None
        labels.append(packet[i+1:i+1+size].lower())
        i += size + 1
    if labels[-2:] != [b'html-load', b'com'] or i+5 > len(packet) or packet[i+3:i+5] != b'\0\1':
        return None
    # NXDOMAIN, echo the single question and omit any optional records.
    flags = 0x8083 | ((packet[2] & 1) << 8)
    return packet[:2] + struct.pack('!HHHHH', flags, 1, 0, 0, 0) + packet[12:i+5], labels


class AdTest:
    def __init__(self):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.bind(('127.0.0.1', 0))
        self.sock.settimeout(.2)
        self.marker = 'trial-%d' % time.time_ns()
        self.hit = threading.Event()
        self.stop = threading.Event()
        self.count = 0
        self.worker = threading.Thread(target=self.listen, daemon=True)

    def listen(self):
        while not self.stop.is_set():
            try:
                data, peer = self.sock.recvfrom(4096)
            except socket.timeout:
                continue
            result = reject(data)
            if not result:
                continue
            reply, labels = result
            self.sock.sendto(reply, peer)
            if labels == [self.marker.encode(), b'html-load', b'com']:
                self.hit.set()
            else:
                self.count += 1

    def request(self):
        return f"""d.init
d.add ServerAddresses * 127.0.0.1
d.add ServerPort # {self.sock.getsockname()[1]}
d.add SupplementalMatchDomains * {DOMAIN}
d.add SupplementalMatchDomainsNoSearch # 1
d.add SearchOrder # 1
add {KEY} temporary
"""

    def verify(self):
        for _ in range(12):
            if KEY in mac.output(mac.SC, data=f'list {KEY}\n') and DOMAIN in mac.output(mac.SC,'--dns'):
                break
            time.sleep(.3)
        else:
            raise RuntimeError('Temporary ad resolver missing.')
        reply = mac.output('/usr/bin/dscacheutil','-q','host','-a','name',self.marker+'.'+DOMAIN+'.')
        if not self.hit.wait(1) or 'ip_address:' in reply:
            raise RuntimeError('The test lookup did not confirm blocking.')
        print('Verified temporary block for html-load.com.')

    def check(self):
        if not self.worker.is_alive():
            raise RuntimeError('Test resolver stopped.')

    def run(self):
        if KEY in mac.output(mac.SC,data=f'list {KEY}\n') or DOMAIN in mac.output(mac.SC,'--dns'):
            raise RuntimeError('An existing ad resolver was detected. Leaving it alone.')
        self.worker.start()
        try:
            mac.trial(ad_test=self)
        finally:
            self.stop.set()
            self.worker.join(1)
            self.sock.close()
            print('Matching DNS replies excluding the test probe:', self.count)
            for _ in range(12):
                if KEY not in mac.output(mac.SC,data=f'list {KEY}\n') and DOMAIN not in mac.output(mac.SC,'--dns'):
                    print('Temporary html-load.com route removed.')
                    break
                time.sleep(.3)
            else:
                raise RuntimeError('Ad route cleanup unverified. See Offline Recovery.txt.')


if __name__ == '__main__':
    try:
        AdTest().run()
    except (RuntimeError,OSError,subprocess.SubprocessError,KeyboardInterrupt) as exc:
        print('Trial stopped.',exc)
        raise SystemExit(1)
