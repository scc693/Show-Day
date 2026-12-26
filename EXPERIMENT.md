# One fair at a time

A fair manager needs to scan entries quickly at intake, correct one record deliberately and fix batches without opening every card. A second fair may reuse entry numbers. Its people, booth assignments and map changes must stay separate. The original desk starts in one practice admin context.

## Working hypothesis

Keep a visible fair and season on the staff desk. Make the fair manager the user administrator for that fair. Give the technical administrator a cross-fair list and manager assignment only. A volunteer receives entries, a vendor updates one stand and a renter updates one booth. The map editor manages destination closures. Visitors open a dedicated map with no staff navigation.

The fair and role pickers simulate different sessions. A team assignment records a local decision and does not authenticate a person or restrict the preview picker. Both fictional fairs use the same terrain and different local state. The map is schematic. Never use it for real directions.

## Rehearsal and evidence

Use the README loopback command in a disposable profile. Open / for the lab or /?classic for the original desk. The two desks use separate storage.

1. Open Pine Valley E-1001 and edit the table to A7. Reload and switch to Cedar County. Observed A7 at Pine Valley and A1 on Cedar County's different E-1001.
2. Open Cedar County Exhibitors and Bulk edit. Rename P-1004 to Bea Alderwood and save. Observed the new name on E-1004. For a smaller sheet filter before opening it. Cancel abandons the sheet.
3. Compare Preview as choices. Observed the volunteer intake, vendor stand, renter booth, map and platform views. The manager owns individual edits and bulk sheets. Checked the directory at 390 and 1280 pixels.
4. Open Kiosk mode in the same browser profile. As Map editor select Exhibit hall and mark closed, then reopen. Observed the public status change without staff controls.
5. The shared query flag blocked startup. Before and after request logs showed loopback static assets. The earlier missing favicon was replaced with an empty local data icon. The browser policy still forbids connections.

## Exit decision

Keep in skunkworks. Ask a fair manager and intake volunteer to review the card and correction flow first. Measure time to find a record and wrong-record edits with duplicate names before proposing a narrow independent port. Review filtered sheet scope, keyboard navigation and recovery from competing edits. Local storage can be cleared or overwritten and has no transaction guarantees. Kiosk mode is a presentation view on a practice device. A real kiosk would need a public-only data source and device controls.

Exclude fixtures, preview switches, local storage, authentication, real access enforcement, imports, billing, backend work and deployment from any card proposal. Keep judging, schedules, books and backup workflows in the original desk. Follow BRANCHES.md for any reviewed slice. Never merge the lab wholesale.

## Year-round operations on 2.0-Skunkworks

A manager needs to book an arena outside exhibit season without opening intake or double-booking a public event. A smaller fair may need only exhibits. This experiment keeps the two existing desks intact and adds optional tools to the local manager view. Use fictional data only.

Run `python3 -m http.server 8173 --bind 127.0.0.1 --directory public`. At http://127.0.0.1:8173/ open Modules and enable Rentals and Events. Reserve a building, arena or campsite. Turn Rentals off and try an overlapping event. The agenda hides rental details and keeps the hold. An event starting at checkout succeeds. Re-enable Rentals to cancel the original hold. Switch fairs to check independent settings. Personnel records a duty and date, Projects tracks assignments to completion, Maintenance logs service, and Vehicles registers odometers in miles. Archiving retains history.

### Boundaries

- public/platform.js owns the module catalog, menu selection, validation and state transitions. Exhibit data stays in the original desk. Team access, booths and the map remain core. The classic desk and kiosk are separate entry points. Role previews and menu filtering provide no security.
- public/operation-store.js implements read(fair) and execute(fair, expectedRevision, command). Web Locks serialize writes per fictional fair. A stale draft must be copied before refreshing. Browser storage is disposable, has quotas and is outside exhibit backups. The two fixed fair indexes, resource names, positional fields and local wall times are rehearsal shortcuts. Do not migrate these fixtures to customer data.
- public/office.js renders the manager tools. Only the local persistence adapter registers them. The private Worker bundle retains its existing storage contract. There is no shared mode, hosted service or installer in this change.

### Path to independent installations

1. Keep one application with modules sharing identity, audit, facility inventory and a booking ledger. Give each organization a permanent ID and an IANA time zone. Scope exhibit editions to an organization, keep assets and bookings across editions. Replace positional fields with versioned named records and durable IDs. Link work orders to vehicles or facilities and tasks to staff IDs. Separate personnel records from login privileges.
2. Put commands behind an authenticated service. Resolve membership and fair database from trusted session context, then enforce module and action permissions on every read and write. Restrict platform operators to provisioning by default. Return only permitted summaries, including anonymous busy intervals for restricted modules. Keep visitor data in a separate public projection.
3. Use the same migrations and command tests for both hosts. For managed service, provision a separate database and backup namespace per fair through a tenant directory. For self-hosting, map one configured fair to a local SQLite volume with an administrator bootstrap, migration command, health check and restore tool. No dependency on a central account service for self-hosting. Test export and restore across hosts before onboarding.
4. Move bookings first. Normalize local times to UTC with explicit daylight-saving disambiguation. Check overlap and insert in one serialized transaction per facility, with request IDs for retries and an audit event in the same transaction. Index by facility and time, paginate schedules, and measure contention at peak intake. Replace whole-fair revisions with record revisions as concurrency grows.
5. Before porting, have a manager and facilities coordinator rehearse cancellations, concurrent holds and recovery. Require negative cross-fair authorization tests, tested restores, upgrade rollback and accessibility review. Keep existing exhibit records unchanged until a verified migration reconciles counts, ownership and historical results. Contracts, payments, payroll and fleet servicing workflows remain future work.

### Local evidence

Run `node --test tests/platform.mjs`, `node preview/test.mjs` (mocked requests and in-memory databases) and `python tests/office.py` (Playwright with system Chromium). The loopback rehearsal covered all new modules, disabled intake, a conflicting rental, adjacent event, cancellation and a second fair. The browser requested only loopback assets before and after. The local desk added office.js, operation-store.js and platform.js. The shared flag still blocked startup. Port reviewed slices independently under BRANCHES.md.

## Independent operations workspace

See [Operations rehearsal](OPERATIONS.md) for the follow-up to 80866d8, including reproducible steps, architecture and release exclusions. A manager can set up multiple fairs without editing fixtures. The rehearsal exercised distinct editions, disabled bookings, gate scans, public requests, an offline operating window and recovery into a fresh fair. Browser traces before and after contained only loopback static resources. The lab remains isolated from the private preview and live data.
