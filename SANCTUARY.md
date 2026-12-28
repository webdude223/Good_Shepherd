# Good Shepherd · Sanctuary review

The owner console remains at /server. Unlocking starts at Overview. Existing AdGuard, device and technical tools retain their own routes. The appearance selector is under Settings. The default is Sanctuary and the dark palette uses the same layout.

## Implementation

- `api/console.html`, `api/sanctuary/app.js` and `api/sanctuary/theme.css` provide the page layouts, navigation, visualizations, sample flows and responsive theme. Local illustrations, fonts, licenses and icons live alongside them. The handoff archive, design viewer and review screenshots stay outside the image.
- `api/console.js`, `home.js`, `family.js`, `controls.js`, `interactions.js`, `map.js` and `visuals.js` connect the existing controls, household settings, confirmation dialogs, device views and assistant.
- `api/main.py`, `api/guard.py` and `api/Dockerfile` serve the assets, update page help and provide the signed-in owner with the selected and currently managed domains for the review step. Other AdGuard rules stay outside this comparison.

## Differences from the artwork

- Overview and Ads & trackers use AdGuard's available reporting period. Allowed means outside the rule-block count. Other protections can still intervene. The example diagrams retain the animated explanations.
- VPN city cards are previews. A saved network pin supplies the origin for the illustrated route. The separate local test cannot protect browsing or connect to remote cities.
- My devices uses saved profiles and observed DNS activity. It cannot establish Wi-Fi membership, measure all traffic or disconnect a client from the router.
- Speed test measures the server Mac. The helper can provide download estimates, download and upload results. It cannot report internet round-trip latency or cancel a running measurement. Cancel view stops updates. The separate sample can be cancelled completely.
- Internet boundaries can sync manual rules through AdGuard. Scheduled and duration rules remain previews. There is no browser timer. Location lock still needs mobile enforcement. Practice contacts are fictional.
- The assistant starts with an empty conversation. The example is separate. Notifications and approvals use existing owner permissions. Additional existing controls can require scrolling beyond the reference frames.

## Verification

Run from the repository root with Node, Playwright and Chrome available.

```sh
node test_monitor.js
node test_boundaries.js
python3 -B -m unittest discover
SHOTS=/tmp/gs-shots node test_sanctuary.js
docker build -t good-shepherd-sanctuary-check api
```

The Chrome test intercepts browser requests. It checks 1440 × 960, 1024 × 768 and 390 × 844, navigation, modal dismissal, sample data, speed cancellation and interruption, theme changes, service failure, a rejected save, mock AdGuard confirmation and opening a fresh session. It does not start an internet speed test.

Local discovery passed 64 tests and skipped 18 container tests. The container run of test_server.py passed all 20 cases, including those 18, with a disposable PostgreSQL database. The monitor and 14 boundary cases passed. The isolated Docker build passed.

Review limits include full screen-reader and text zoom testing, physical mobile browsers, end-to-end role and approval workflows, live AdGuard, worker and notification delivery. No release or deployment was performed.
