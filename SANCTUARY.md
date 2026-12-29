# Good Shepherd · Sanctuary review

See the [December 27 progress report](PROGRESS-2026-12-27.md) and the [household app feature list](FEATURES.md) for proposed additions, starting with home camera protection.

The owner console remains at /server. Unlocking starts at Overview. Existing AdGuard, device and technical tools retain their own routes. The appearance selector is under Settings. The default is Sanctuary and the dark palette uses the same layout.

## Implementation

- `api/console.html`, `api/sanctuary/app.js` and `api/sanctuary/theme.css` provide the page layouts, navigation, visualizations, sample flows and responsive theme. Local illustrations, fonts, licenses and icons live alongside them. The handoff archive, design viewer and review screenshots stay outside the image.
- `api/console.js`, `home.js`, `family.js`, `controls.js`, `interactions.js`, `map.js` and `visuals.js` connect the existing controls, household settings, confirmation dialogs, device views and command panel.
- `api/main.py`, `api/guard.py` and `api/Dockerfile` serve the assets, update page help and provide the signed-in owner with the selected and currently managed domains for the review step. Other AdGuard rules stay outside this comparison.

## Differences from the artwork

- Overview and Ads & trackers use AdGuard's available reporting period. Allowed means outside the rule-block count. Other protections can still intervene. The example diagrams retain the animated explanations.
- VPN city cards are previews. A saved network pin supplies the origin for the illustrated route. The separate local test cannot protect browsing or connect to remote cities.
- My devices uses saved profiles and observed DNS activity. It cannot establish Wi-Fi membership, measure all traffic or disconnect a client from the router.
- Speed test measures the server Mac. The helper can provide download estimates, download and upload results. It cannot report internet round-trip latency or cancel a running measurement. Cancel view stops updates. The separate sample can be cancelled completely.
- Internet boundaries can sync manual rules through AdGuard. Scheduled and duration rules remain previews. There is no browser timer for enforcing boundaries. Location lock still needs mobile enforcement. Practice contacts are fictional.
- The [agent cradle](CRADLE.md) accepts temporary MCP visits. Quick checks use built-in commands. Notifications and approvals use existing owner permissions. Additional existing controls can require scrolling beyond the reference frames.

## Verification

Run from the repository root with Node, Playwright and Chrome available.

```sh
node test_monitor.js
node test_boundaries.js
python3 -B -m unittest discover
SHOTS=/tmp/gs-shots node test_sanctuary.js
docker build -t good-shepherd-sanctuary-check api
```

The Chrome test intercepts browser requests. It checks 1680, 1440, 1280, 1024 and 390 pixel widths, navigation, modal dismissal, sample data, speed cancellation and interruption, theme changes, service failure, a rejected save, mock AdGuard confirmation and opening a fresh session. It does not start an internet speed test.

Local discovery passed 67 tests and skipped 24 container tests. The container run of test_server.py passed all 26 cases, including those 24, with a disposable PostgreSQL database. The monitor and 14 boundary cases passed. The isolated Docker build passed.

Review limits include full screen-reader and text zoom testing, physical mobile browsers, end-to-end role and approval workflows, live AdGuard, worker and notification delivery. The API was deployed locally. No production release was performed.

## Dashboard access

The owner key starts a tab-specific session. Lock in the header remembers the first name and returns to Overview after authentication. Click the avatar for Log out or click the name for Account settings → Dashboard access. Logging out forgets the tab's identity. Save edits before either action. Other tabs, AdGuard Home and network services have independent lifetimes.

The browser remembers the inactivity preference (15 minutes by default). An optional six-digit PIN is valid only for this session. Five failed attempts, a server restart, session logout or a 12-hour absolute limit require the owner key. Reloading an unlocked page also requires the owner key. The browser stores a locked ticket in session storage only while locked. It cannot authorize API access by itself. Session credentials are held in memory by one API process, so multi-worker deployment would require a shared session store.

### Local preview only

With DS_LOCAL_PREVIEW=1 in the private .env, opening http://127.0.0.1:8100/server automatically starts an owner session. Anyone or any local process with access to the API can obtain owner access. Do not expose this port through sharing, forwarding or a proxy. Keep the Compose loopback binding. Set DS_LOCAL_PREVIEW=0 and recreate the API to restore sign-in and invalidate preview sessions. The default is off.
