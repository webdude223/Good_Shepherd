# Bring your own agent to Good Shepherd

During development on this Mac, open [Good Shepherd](http://127.0.0.1:8100/server) directly. The dashboard starts an owner session automatically. Select **Agent cradle** and **Create access key**.

In your trusted local agent's MCP settings, add a Streamable HTTP server at `http://127.0.0.1:8100/mcp`. Use the temporary key as its bearer token. Clients that take headers directly need `Authorization: Bearer <temporary key>`. Keep the token in the client’s secret store. Clear the clipboard after setup. Never give the agent the owner key.

Try asking your agent “Read Good Shepherd’s orientation and instruments. Is anything down? Tell me how recent the DNS sample is.” The dashboard’s Quick checks run fixed commands. Conversations and inference stay with your agent. A cloud-backed client can send the data it reads to its provider.

## What a visit allows

| Tool | Scope |
| --- | --- |
| orientation | Page guide, limitations, expiry and shared panel name |
| instruments | Current service checks, monitor interval, open alerts and latest DNS counts |
| check | Inventory counts, rules summary, VPN lab, incidents, DNS summary or daily activity |
| navigate | Request a named panel while the owner is sharing a tab |
| propose | Submit a rename, profile, simulated schedule or service interval for review |
| receipt | Retrieve the outcome of a request from this visit |

Select **Share this tab’s panel name and allow page navigation** to browse together. Only the panel identifier is shared from the browser. The tab checks for one requested destination every two seconds while active. Sharing expires server-side after eight seconds without a heartbeat. **Stop sharing** leaves the read and proposal tools available.

An owner can review or decline proposals under **Approvals** for five minutes. Reuse the request UUID when retrying a proposal. The server stores requests, results and decisions under the existing retention policy. A submitted proposal can still be reviewed after the agent leaves.

**End visit** revokes the key. One visit can be active at a time. It expires in one hour or when the single API process restarts. Locking or closing the dashboard does not revoke the key. The server cannot erase anything already read by the client.

## Deployment and checks

Keep port 8100 on loopback. Leave DS_LOCAL_PREVIEW=1 on this development Mac. Local processes can obtain owner access in preview mode. Disable preview for deployment. A process with unrestricted access to the Mac, owner secrets or Docker is outside the protection of this interface. The existing Val REST bridge uses its own credential. No tunnel is needed.

Run these checks after building the API with the local database initialized. The tests use temporary tables and the cradle suite uses a separate in-process HTTP server.

```sh
docker compose exec -T api python -B - < test_cradle.py
docker compose exec -T api python -B - < test_server.py
```

## Guppi read-only proof

The separate **Good Shepherd Cradle** tunnel uses the personal Platform organization. Run [Start Guppi Tunnel.command](Server%20Controls/Start%20Guppi%20Tunnel.command) on this Mac. Supply the Platform runtime key with Tunnels Read and Use at the hidden prompt. The launcher only borrows Horizon’s installed runtime executable. Its target is the loopback MCP endpoint. The server still requires its own bearer on every request.

The launcher creates or reuses a one-hour orientation-only visit and checks the local tool list before starting the tunnel. Its private header lives in the ignored, owner-only .cradle-private directory. End visit invalidates the credential immediately. Stop the launcher with Control-C as well. Restarting the launcher after expiry requires a new visit. A normal dashboard invite has broader permissions and cannot be used by the launcher.

A local pass does not prove cloud access. In ChatGPT Plugins, use Add custom MCP server with the separate Good Shepherd Cradle tunnel. The tunnel supplies the Authorization header locally. The connector has no static bearer entry. Keep the server’s bearer requirement in place. Review the discovered tools before enabling the plugin for Guppi. Only orientation should appear.

Ask Guppi in its own session to call orientation with no arguments and return site, scope and server_time_unix. Verify the current time and orientation-only scope. No household activity or change requests are needed.

## Standalone Cradle installation

For the reusable plugin, Settings shows three temporary buttons when DS_LOCAL_PREVIEW=1. The original Agent cradle page still manages the older /mcp bridge and Guppi’s orientation-only test. Its keys and visits are separate from this installation.

- **Server admin** opens Cradle’s own panel. The endpoint is `http://127.0.0.1:8100/cradle/mcp`. Each visit gets its own credential. Visitors default to orientation. Only owner invitations can include server_health, which reads the existing service checks. The chat inbox and reply tools need a client that actually reads and responds. Policy changes end affected visits. The cradle-policy volume retains permissions across restarts. Visits, chat and recent events live in the Cradle process until they expire or the service restarts.
- **Browser tools** starts a five-minute read-only test on request. Only the site guide and public page descriptions are exposed. Closing the panel ends the test. In browsers without WebMCP the local check runs the same callbacks.
- **Connection status** shows the plugin, recent calls, original bridge activity, local service health and browser capability. It refreshes every ten seconds while visible. No cloud agent or external tunnel is started by these controls.

The source is pinned via the private [Cradle submodule](https://github.com/webdude223/Cradle). On a fresh checkout run `git submodule update --init -- vendor/cradle` with access to the private repo. Build with Docker Compose so both builds use the same source. The cradle service uses a shared Unix socket with no network interface beyond loopback. The API verifies owner sessions. Agent calls use their own bearer. No port on the standalone demo is required.

Run `docker compose exec -T api python -B - < test_cradle_host.py` with the default policies for two temporary read checks. Run `node test_room_controls.cjs` with Playwright and Chrome installed during local preview to verify the panels. Remove the development shortcuts by removing roomShortcuts, roomPanel and the room-controls.js script tag from console.html. This leaves the plugin and the original bridge in place.

## Guppi server chat

Run [Start Guppi Chat.command](Server%20Controls/Start%20Guppi%20Chat.command) for the paired server connection. Use only one Guppi tunnel launcher at a time. Enter the Platform runtime key at the hidden prompt. The private pairing header stays on the Mac. The launcher registers its fingerprint with Good Shepherd. Running the tunnel launcher with both `--chat` and `--rotate` replaces that pairing and clears its event subscription.

Open **Agent chat** and select **Summon your agent**. This opens or reuses a one-hour Cradle visit scoped to orientation, inbox and reply. End the visit in **Settings → Server admin** to revoke chat access. Closing the drawer alone leaves the visit active. The chat indicator tracks recent inbox checks and replies over 90 seconds.

Automatic delivery requires an active ChatGPT subscription to `agent.summoned`. Local tests use a simulated receiver. Guppi has not registered that subscription in the live connector. Until it does, use **Copy invitation** and send the invitation in Guppi’s ChatGPT conversation. No background polling starts on its own. A successful notification only confirms delivery. Check the chat for an actual reply.
