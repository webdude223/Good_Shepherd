"""Exercise real launcher logic in a disposable directory without admin or network access."""
from pathlib import Path
import subprocess
import tempfile
import unittest
import sys


@unittest.skipUnless(sys.platform == 'darwin', 'macOS launchers')
class Recovery(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.dns = self.root/'dns'
        self.dns.write_text('Empty\n')
        self.backup = self.root/'.wifi-dns-before'
        (self.root/'Server Controls').mkdir()
        for name in ['project.zsh','Test Ad Blocking.command','Test One Domain.command','Check DNS.command','Stop.command','Restore Internet.command','Test Wi-Fi DNS.command','wifi-dns.sh']:
            src = Path('Server Controls')/name if name.endswith('.command') else Path(name)
            code = src.read_text()
            for binary in ('/usr/sbin/networksetup','/usr/bin/sudo','/usr/bin/dig','/usr/sbin/lsof','/usr/sbin/scutil','/usr/bin/dscacheutil'):
                code = code.replace(binary, './'+Path(binary).name)
            code = code.replace('read -r -t 120','read -r -t 1')
            code=code.replace('dir=/etc/resolver','dir=./resolver')
            if name in ('Test One Domain.command','Test Ad Blocking.command'):
                self.assertNotIn('/etc/resolver',code)
                self.assertNotIn('/usr/bin/sudo',code)
            if name=='project.zsh':
                code += '\nexport PATH="$PWD:$PATH"\n'
            (self.root/src).write_text(code)
        for name, code in {
            'sudo': 'case "$1" in -v) exit 0;; -n) shift;; esac; exec "$@"',
            'scutil': 'if test -f resolver/doubleclick.net; then echo "resolver #1\n domain : doubleclick.net\n nameserver[0] : 127.0.0.1\n port : 1053"; fi; echo "resolver #2\n  domain   : example.org\n  nameserver[0] : 127.0.0.1\n  port     : 1053"',
            'dscacheutil': 'if [[ "$*" == *doubleclick* ]]; then if test -f resolver/doubleclick.net; then echo "ip_address: 0.0.0.0"; else echo "ip_address: 192.0.2.1"; fi; exit; fi; test -f resolver/example.org || exit 1; echo "$*" >> queries; echo "ip_address: 192.0.2.1"',
            'lsof':  'exit 0',
            'dig': 'echo 93.184.216.34',
            'docker': 'echo "$*" >> calls; case "$*" in *"dns-trial.yaml up"*) if [[ -f conflict && "$TRIAL_BIND" == 127.0.0.1 || -f both ]]; then exit 1; fi;; *"ps -q adguard"|*"ps --status running -q adguard") echo mock;; *" stop") grep -qx 127.0.0.1 dns && exit 1; exit 0;; *"port "*) echo "$TRIAL_BIND:53";; esac',
            'networksetup': """
if [[ $1 == -getdnsservers ]]; then
  if grep -qx Empty dns; then echo "There aren't any DNS Servers set on Wi-Fi."; else cat dns; fi
else
  shift 2
  printf '%s\\n' "$@" > dns
fi
"""
        }.items():
            script = self.root/name
            script.write_text('#!/bin/bash\n'+code+'\n')
            script.chmod(0o700)

    def launch(self,name,reply='',ok=True):
        result=subprocess.run(['/bin/zsh','-f','Server Controls/'+name+'.command'],cwd=self.root,
                              input=reply,text=True,capture_output=True,timeout=6)
        self.assertEqual(result.returncode==0,ok,result.stdout+result.stderr)

    def test_stop(self):
        self.dns.write_text('1.1.1.1\n2606:4700:4700::1111\n')
        original=self.dns.read_text()
        self.launch('Test Wi-Fi DNS','TEST\nKEEP\n')
        self.assertEqual(self.dns.read_text(),'127.0.0.1\n')
        self.assertEqual(self.backup.read_text(),original)
        self.launch('Stop')
        self.assertIn('compose.yaml --env-file .env stop',(self.root/'calls').read_text())
        self.assertEqual(self.dns.read_text(),original)
        self.assertFalse(self.backup.exists())

    def test_return(self):
        self.launch('Test Wi-Fi DNS','TEST\n\n')
        self.assertEqual(self.dns.read_text(),'Empty\n')
        self.assertFalse(self.backup.exists())

    def test_timeout(self):
        with subprocess.Popen(['/bin/bash','wifi-dns.sh','trial'],cwd=self.root,
                              stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc:
            self.assertEqual(proc.wait(timeout=6),0)
            self.assertIn('Automatic rollback',proc.stdout.read())
        self.assertEqual(self.dns.read_text(),'Empty\n')
        self.assertFalse(self.backup.exists())

    def test_restore(self):
        self.launch('Test Wi-Fi DNS','TEST\nKEEP\n')
        (self.root/'docker').unlink()
        self.launch('Restore Internet')
        self.assertEqual(self.dns.read_text(),'Empty\n')
        self.launch('Restore Internet')

    def test_conflict(self):
        self.backup.write_text('Empty\n')
        self.dns.write_text('9.9.9.9\n')
        self.launch('Stop',ok=False)
        self.assertFalse((self.root/'calls').exists())
        self.assertTrue(self.backup.exists())

    def test_ipv6_recovery(self):
        (self.root/'conflict').touch()
        self.launch('Test Wi-Fi DNS','TEST\nKEEP\n')
        self.assertEqual(self.dns.read_text(),'::1\n')
        self.launch('Restore Internet')
        self.assertEqual(self.dns.read_text(),'Empty\n')

    def test_port_conflict_restores_normal_container(self):
        (self.root/'both').touch()
        self.launch('Test Wi-Fi DNS','TEST\n',ok=False)
        self.assertFalse(self.backup.exists())
        self.assertEqual(self.dns.read_text(),'Empty\n')
        last=(self.root/'calls').read_text().splitlines()[-1]
        self.assertTrue(last.endswith('--env-file .env up -d --no-deps adguard'))

    def test_dns_check(self):
        (self.root/'lsof').write_text('''#!/bin/bash
echo "COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME"
echo "resolver 32 root 4u IPv4 123 0t0 UDP *:53"
echo "client 42 user 4u IPv4 123 0t0 UDP 127.0.0.1:55555->127.0.0.1:53"
''')
        self.launch('Check DNS','YES\n')
        log=(self.root/'.dns-check.log').read_text()
        self.assertIn('resolver PID 32 UDP *:53',log)
        self.assertNotIn('client',log)
        self.assertIn('UDP passed',log)
        self.assertIn('TCP passed',log)
        self.assertEqual(self.dns.read_text(),'Empty\n')
        self.assertFalse(self.backup.exists())

    def test_domain_only(self):
        self.launch('Test One Domain','TEST\n')
        self.assertIn('ds-check-',(self.root/'queries').read_text())
        self.assertIn('Temporary rule removed',(self.root/'.dns-check.domain.log').read_text())
        self.assertFalse((self.root/'resolver/example.org').exists())
        self.assertEqual(self.dns.read_text(),'Empty\n')

    def test_existing_resolver(self):
        (self.root/'resolver').mkdir()
        rule=self.root/'resolver/example.org'
        rule.write_text('existing')
        self.launch('Test One Domain','TEST\n',ok=False)
        self.assertEqual(rule.read_text(),'existing')
        self.assertFalse((self.root/'queries').exists())

    def test_ad_window(self):
        self.launch('Test Ad Blocking','TEST\n\n')
        log=(self.root/'.dns-check.ads.log').read_text()
        for message in ['Before - IPv4','During - zero','ACTIVE','After - IPv4']:
            self.assertIn(message,log)
        self.assertEqual(list((self.root/'resolver').iterdir()),[])

    def test_ad_timer(self):
        with subprocess.Popen(['/bin/zsh','-f','Server Controls/Test Ad Blocking.command'],cwd=self.root,
                              stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc:
            proc.stdin.write('TEST\n')
            proc.stdin.flush()
            self.assertEqual(proc.wait(timeout=10),0)
            self.assertIn('Finished.',proc.stdout.read())
        self.assertEqual(list((self.root/'resolver').iterdir()),[])

    def test_skip_existing_ad_rule(self):
        d=self.root/'resolver'
        d.mkdir()
        (d/'openx.net').write_text('original')
        self.launch('Test Ad Blocking','TEST\n',ok=False)
        self.assertEqual(list(d.iterdir()),[d/'openx.net'])
        self.assertEqual((d/'openx.net').read_text(),'original')
