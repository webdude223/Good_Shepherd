DIGITAL SOVEREIGNTY  /  SERVER CONTROLS

For everyday use, double-click Start.command when you want the server
and Stop.command when you’re done. Leave the Wi-Fi test for later.

SERVER CONSOLE  •  Open Server.command

On this development Mac, Open Server.command opens the dashboard without a key.
With preview disabled, open Open Server.command and press Return to copy the
owner key. Paste it into http://127.0.0.1:8100/server and replace the
clipboard contents afterwards. Lock or reload the tab to sign out.
The network dashboard at http://127.0.0.1:8100/ uses AdGuard sign-in.
Open its Monitor tab to record 15-minute DNS samples while it is visible.
Samples overlap. Reports count observations, never sum overlapping windows.

Overview widgets are saved in this browser. Open Agent cradle to invite a visiting MCP agent
for one hour. See CRADLE.md for setup. Review requests in Approvals.
Settings reports API container CPU and memory, Docker filesystem
usage, and periodic service checks. In Settings, propose a new check
interval and confirm it in Approvals. Default checks run every 90 seconds.
The monitor runs inside the API and cannot observe its own downtime.
Database outages buffer up to 960 samples in memory until reconnection.
The UTC activity report includes alerts, actions and saved-device counts.
Set DS_RETENTION_DAYS in .env (1–3650, default 30) and restart to change
retention. Open alerts and unrecovered incidents survive cleanup.

Adult filter uses the AdGuard parental control. Enter AdGuard credentials
on that tab when prompted. Changes through DS use a server-side unlock
window (10:00–19:00, America/Chicago by default, DS_TIMEZONE in .env).
Direct AdGuard administration is separate and can override DS controls.
Contacts and thumbnail photos are stored locally in PostgreSQL. Each
address provided receives its own notification on a verified DS toggle.
For SMTP over TLS on port 465 configure DS_SMTP_HOST, DS_SMTP_USER,
DS_SMTP_PASSWORD and DS_SMTP_FROM in .env. For Twilio SMS configure
DS_SMS_SID, DS_SMS_TOKEN and DS_SMS_FROM. Restart after changing these.
Messages queue for up to 24 hours, including while providers are absent.
Queued recipients stay attached to pending messages after contact removal.

The VPN button controls only the local WireGuard lab client. Start.command
and Open Server.command start vpn_control.py with a dedicated worker key.
The helper exits when the API stops. Run Open Server.command to reconnect.
The offline example map uses simplified Natural Earth 1:50m land outlines.
https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/
Browser location is optional and stays in memory. The route preview is
illustrative. Both lab peers run locally.

Good Shepherd groups saved profiles and archives the display after 30 days
without a new observation of a previously seen device. Its alert limits
apply to persisted DNS alerts. The network dashboard has its own live
indicators. Site schedules and block notices are previews.

LOCAL API  •  http://127.0.0.1:8100/docs

Start.command provisions separate secrets in the private .env file.
Use Authorization: Bearer followed by the appropriate key. Keep these
keys out of URLs, chat messages and source control.

DS_READ_TOKEN allows GET /ds/status, GET /ds/incidents?days=1 and
POST /ds/ask with a JSON question field. DS_OWNER_TOKEN is for the
console. DS_VAL_TOKEN is reserved for the DS side of the Horizon bridge.
Only the owner can approve or cancel a bridge proposal.

POST /bridge/v1/requests accepts a new UUID and an instruction, for example
{"id":"d82da381-7e4c-4fed-978b-9eb6f72ce954","instruction":"Server health"}
Other examples include Network status, Daily report, Recent service incidents,
Any alerts?, Set service checks to 120 seconds, and Rename Kitchen TV to Den.
Use the same UUID and instruction on retry. A changed instruction with the
same UUID returns 409. Poll GET /bridge/v1/requests/{id} for status and result.
Read requests complete or are denied. Pending changes expire in five minutes.
Final review states are executed, cancelled or expired. Receipt IDs and results
are kept for the configured retention period. Use a fresh UUID for new work.
GET /bridge/v1/reports?day=2026-12-27&offset=0 returns a UTC daily report.
Advance offset by 50 while more is true. HTTP 401 means authentication failed,
404 means an unknown receipt, 400 or 422 means invalid input, 409 indicates
a conflict and 503 indicates an unavailable dependency.

If websites stopped loading during a trial, press Return in the trial
window. If you already chose KEEP, run Restore Internet.command.
If that fails, open Offline Recovery.txt. It works without internet.


TWO-MINUTE MAC TEST  •  Test Mac DNS.command

Start the server first. This trial asks macOS to use local AdGuard on
port 1053 for ordinary DNS across apps. AdGuard can log those domains.
Specific VPN routes, cached connections and apps using their own DNS
can give different results. No router or saved Wi-Fi settings change.

Type TEST. Enter your Mac password if prompted. Keep Terminal open.
Wait for ACTIVE before visiting the article in a new private window.
Press Return or use Restore Internet.command to end early. Otherwise
the temporary session ends automatically after two minutes of testing.
There is no KEEP option. Wait for “Temporary session gone” before
stopping Docker. Look for the ds-mac marker in AdGuard’s Query log.
The project saves the test report in .dns-check.mac.log.


START THE SERVER  •  Start.command

Use after a reboot, after stopping the server, or to load updated code.
It opens Docker Desktop if needed, starts the project and checks the
dashboard and VPN lab. Give it a few minutes to finish.

Open the dashboard in your browser at http://127.0.0.1:8100/
The AdGuard dashboard is at http://127.0.0.1:3080/

Closing Terminal after startup leaves the server running. Starting the
server does not change Wi-Fi DNS. If you previously chose KEEP, run
Restore Internet.command before rebuilding.


STOP THE SERVER  •  Stop.command

Use when you’re done, want to free up memory, or plan to quit Docker
or restart the Mac. It restores any Wi-Fi DNS settings saved by the trial
first. If it can’t verify that restore, it cancels shutdown.

Wait for “Digital Sovereignty stopped” before quitting Docker Desktop.
Your saved data stays in place. Other Docker projects keep running.


UNDO THE WI-FI TEST ONLY  •  Restore Internet.command

Use to return to your previous Wi-Fi DNS while leaving the server on.
This also works if Docker is down. If asked, enter your Mac password
and press Return. Terminal hides your typing.

Look for “Original Wi-Fi DNS verified.” If there’s no project backup,
the launcher leaves your settings alone. If you’re still offline,
follow Offline Recovery.txt in this folder.


LEGACY PORT 53 TRIAL  •  Test Wi-Fi DNS.command
Skip this on this Mac. Use Test Mac DNS.command instead.

Use when you want this Mac to ask AdGuard for website addresses over
Wi-Fi. This can affect browsing. It doesn’t change the household router.

1. Finish Start.command. Read Offline Recovery.txt and take a photo of
   your current DNS settings. Stay on home Wi-Fi and keep the Mac awake.
2. Double-click the trial. Type TEST and press Return. It restarts
   AdGuard and checks that it answers before changing Wi-Fi DNS.
   Enter your Mac password if prompted.
3. When the timer starts, try several websites in a browser.
   For the first run, let it roll back and verify recovery.

   Return or no answer for two minutes  →  Restore previous DNS.
   KEEP followed by Return             →  Keep using AdGuard.

KEEP ends the timer. Wi-Fi will depend on AdGuard, even if you change
networks. Use Stop.command before quitting Docker or restarting.
If a launcher says it’s busy, finish the open trial first.


KEEP THIS FOLDER INSIDE PERSONAL SERVER

The launchers use files in the parent folder. For quick access, drag
Server Controls to the Finder sidebar. The original DNS backup lives
in Personal Server as the hidden file .wifi-dns-before during a trial
and after KEEP, until restoration is verified.

CHECK DNS  •  Check DNS.command

Use if the trial reports “address already in use” or to test AdGuard
without changing Wi-Fi. Type YES for the optional administrator check
or press Return for a basic check. It lists visible port 53 owners and
asks AdGuard for example.com twice on port 1053, once over UDP and once
over TCP. A pass confirms direct queries work for that protocol.
It saves the latest result in Personal Server as .dns-check.log.

TEST ONE DOMAIN  •  Test One Domain.command

Use this first when Apple or another program already occupies port 53.
With the server running, type TEST and give macOS your password if
prompted. The test briefly directs example.org and subdomains to port
1053. It does not restart Docker services or edit your Wi-Fi settings.
Leave Terminal open until “Temporary rule removed” appears.

Open http://127.0.0.1:3080/ and look under Query log for the unique
ds-check name printed in Terminal. The random name may have no answer.
Its appearance in AdGuard shows that the Mac sent that lookup there.
The last test output is in Personal Server under .dns-check.domain.log.
This test does not enable filtering for other sites.

TEST AD BLOCKING  •  Test Ad Blocking.command

With AdGuard running, type TEST and enter your Mac password if prompted.
When ACTIVE appears, reload the Food & Wine page and scroll down.
Press Return to end early or wait two minutes. Reload after Finished.
This temporarily routes 20 ad domains and their subdomains through AdGuard
across the Mac. Your usual Wi-Fi DNS and AdGuard settings stay in place.
Cached ads, browser DNS settings and ads from other domains can affect
the comparison. The script checks one DoubleClick hostname before, during
and after. Verify actual blocks in AdGuard’s Query log. The test report
is .dns-check.ads.log in the parent folder.

FOOD & WINE COMPARISON  •  Test HTML Load.command

This repeats Test Mac DNS with a temporary local DNS block for html-load.com
and its subdomains. It uses a separate Mac resolver for the block, so those
requests are counted in .dns-check.html.log instead of AdGuard. It leaves
AdGuard’s saved rules alone. Other apps using the domain can be affected.

Type TEST, authenticate and wait for ACTIVE. Open the same recipe article
in a fresh private window. Wait at least 15 seconds, then scroll. Compare
the ads and check whether normal videos still play. Press Return or wait
two minutes. Restore Internet.command also ends the trial. The log counts
DNS replies across apps, not individual ads. Look for both cleanup messages.
