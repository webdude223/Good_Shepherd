# Good Shepherd household apps

**Proposed roadmap • First pilot: home camera protection**

Give a household one place to see who can access its devices and data, what leaves the home, and how to stop access. These are product requirements for future development. The current dashboard cannot control camera streams or isolate devices.

## Dashboard changes implemented

- [x] **Help & terms** opens Network basics topics as single-slide pop-ups without moving walkthrough progress. Removed the old address book and duplicate definitions.
- [x] **Settings** leads with Light, Dark and Follow system previews, walkthrough controls and alert preferences. The existing internet plan, account and server settings remain available below.
- [x] **Adult content filter** opens an accountability contact manager on the current page. Existing contacts stay locked while protection is on.
- [x] **Internet boundaries** now houses Rules & exceptions. Block selected uses only active groups and their selected sites. Unset schedules show unfilled 24-hour bars. Internet blackout remains a future feature.
- [x] **My devices** has spacing between Monitoring and Recent activity.
- [x] **VPN** shows a home icon, selectable city previews and a side panel to connect or disconnect the local test tunnel. Remote city endpoints are still unavailable.

## App library

| App | What a household can do | Control to include from day one |
| --- | --- | --- |
| Home security cameras | Watch and record supported cameras at home, even during a cloud outage. | See active viewers, revoke access immediately and block unnecessary internet connections. |
| Personal photo library | Import, organize and share photos locally. | Share a single album with an expiry date and strip location data from shared copies by default. |
| Private family cloud | Back up phones and share household files. | Keep personal folders private, grant access by folder and test restoring an encrypted backup. |
| Parental controls | Set age-appropriate device schedules and website boundaries. | Explain a block on the device, support requests for exceptions and limit who can see activity. |
| Personal finance assistant | Review spending using locally imported statements. | Start with read-only files. Keep financial records outside general household and assistant searches. |
| Local document intelligence | Search and summarize documents on the appliance. | Honor file permissions in search results, summaries and indexes. Remove access when the source is unshared. |

## Camera protection pilot

**Household question:** Can I let a neighbor check the front door this weekend without giving them access to the nursery, recordings or microphone?

- [ ] **Check compatibility.** Identify which cameras support local viewing, recording and updates. Flag cloud-only models and explain which features would stop working if internet access were blocked.
- [ ] **Separate cameras from the rest of the home.** Use a dedicated network with a local recorder. Allow only required connections. Give supported cameras a controlled update path. Keep camera administration off the public internet.
- [ ] **Keep footage at home.** Encrypt recordings with household-controlled keys. Offer retention limits, storage warnings and a tested recovery process. Give company staff and the AI no default access.
- [ ] **Grant access per camera.** Separate live viewing, playback, downloads, talkback and settings. Show exactly what a guest can do and when access ends. Require strong sign-in for remote access and keep it off by default.
- [ ] **Show who is watching.** Show active sessions by account, device and camera. Record access events locally and alert the household when a new viewer or device joins. Clearly label activity outside Good Shepherd’s visibility.
- [ ] **Stop access now.** Offer one action to end all remote sessions and revoke guest links while preserving local recording. Explain that revocation cannot erase previously downloaded copies.
- [ ] **Give residents privacy.** Provide an obvious indoor privacy mode. Distinguish stopping Good Shepherd recording from disabling the camera sensor or microphone. Show “unverified” when hardware state cannot be confirmed.

### Tests before calling a camera protected

1. Give a guest front-door live view for ten minutes. Verify that other cameras, recordings, audio and settings remain inaccessible. Confirm that expiration ends an already-open stream.
2. Revoke a phone while it is watching. Verify the stream stops, reconnection fails, and the household sees the event.
3. Disconnect the internet. Verify local viewing and recording on a supported camera. Confirm that a full recording disk cannot interrupt the router.
4. Check the manufacturer’s app and alternate access paths. If an independent stream remains possible, disclose it and withhold any claim that Good Shepherd controls every viewer.

## Rules for every app

- [ ] Put permissions, active sharing, external connections and a revoke button in one household dashboard.
- [ ] Show requested data and network access before installation. Require explicit consent for expanded permissions after an update.
- [ ] Isolate apps from one another and from router administration. Limit storage, processor and memory use so one app cannot interrupt basic connectivity.
- [ ] Verify signed updates and publish support lifetimes. Include security fixes, privacy controls and access revocation throughout the supported lifetime without a premium subscription.
- [ ] Keep purchased local features usable if the company service is unavailable. Provide export, deletion and uninstall controls.
- [ ] Start with first-party apps. Review independent apps before listing them and show the publisher and support policy. Pricing remains undecided.

## Review decision

Choose one locally operable camera and one cloud-dependent camera for the first compatibility comparison. Record which protections can be enforced, which can only be observed and which remain outside household control.

Background for the pilot: [FTC complaint against Ring, page 14](https://search.ftc.gov/system/files/ftc_gov/pdf/complaint_ring.pdf#page=14).
