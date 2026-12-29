# Show Day 2.0 private test

> **Show-Day 2.0 is isolated.** `2.0-Skunkworks` is separate from `skunkworks` and the normal promotion path. Do not merge, copy or cherry-pick work across this boundary, promote it, or publish a release until Stuart explicitly authorizes that specific release and destination manually. Passing tests, PR approval and owner-only preview access do not grant permission. Keep data, credentials and infrastructure separate.
>
> Develop and test in **Codex Cloud** by default. Use **Codex Desktop** only when a task explicitly requires it. Record why Desktop is needed.

The owner authorized this branch, the private test hostname and its dedicated resources. Keep all other environments out of this experiment. No automatic deployments, production imports, shared mode, external integrations or real fair records. The original skunkworks branch stays local.

- Branch `2.0-Skunkworks` on scc693/Show-Day. Git pushes alone do not publish updates.
- Exact domain `showday-2.clearteck.org`, dedicated Worker `showday-v2-skunkworks`. Disable workers.dev and version preview URLs. Never attach a wildcard route.
- Cloudflare Access covers all paths. The only allowed identity is the owner's email. Passkeys are enabled alongside email PIN for enrollment and recovery. In Safari, open the root hostname, select Sign in with a passkey, then choose the setup option. Verify the owner email once and save the passkey. Avoid reusing old Access callback URLs. Sessions last eight hours. Worker bindings are OWNER (secret email) and AUD (this application's audience). The Worker checks the signed token before serving files or data. Never commit the email, tokens or private keys.
- PINE binds only to `showday-v2-skunkworks-pine`. CEDAR binds only to `showday-v2-skunkworks-cedar`. Both are dedicated D1 databases inside the existing Cloudflare account. No production or staging bindings. No server calls other than Access key retrieval and these bindings.
- For initial provisioning only, apply schema.sql to each empty database and insert one workspace row with id 1, revision 1 and snapshot JSON from public/fixtures.js seed(0) for Pine or seed(1) for Cedar. Both are already initialized. Updates compare revisions. A conflict reloads the current state and discards the unsaved draft.
- The protected owner can inspect both fairs and simulate all roles. Role previews and team settings do not grant anyone else access. Kiosk mode is also private. Fair membership enforcement remains a separate design task before multi-user testing.

## Rehearse and verify

Run `node preview/test.mjs` with Node 24 from the repository root. The tests use synthetic tokens, mock signing keys and two in-memory SQLite databases. Run `node preview/build.mjs > /tmp/showday-v2.mjs` to produce the Worker module. Only the allowlisted desk assets and private adapter enter the bundle. The local entry point keeps its loopback guard and connection ban. The private build permits same-origin calls for the two API paths and excludes the classic workspace.

Before a separately authorized update, verify the exact name, database IDs, Access audience and policy. Keep the owner secret in Cloudflare. Upload the module with the dedicated bindings only. Verify that logged-out requests to /, /desk.js and /api/fairs/0 redirect to Access. Sign in, change a synthetic Pine table, reload and confirm Cedar is unchanged. For rollback, restore a verified version of this Worker with its original private bindings, or detach this hostname while retaining Access. Never route to production as a fallback.

## Operations suite review

The private root and /?suite open the operations suite. /?visit=<fair ID> opens its visitor view in the same browser profile. The suite uses IndexedDB on the preview origin. Use only fictional records, save a local backup before clearing browser data and keep the same browser profile when checking persistence. The cloud and site controls simulate two replicas in that browser.

Use /?desk for the previous two-fair D1 desk. Existing /?fair and /?kiosk links remain supported. Every page, script and API stays behind the same owner-only Access check. No shared mode or additional database bindings are used. Build from the repository root on Node 24. The preview build regenerates the suite modules before packaging its allowlist.
