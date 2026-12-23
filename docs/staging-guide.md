# Show Day · Two-phone staging guide

[Sign in to staging](https://showday-staging.clearteck.org/api/login) · [Seven-page PDF](Show-Day-SD8-staging-guide.pdf) · [README](../README.md)

**Allow about 25 minutes.** You and Mom each need a phone and a separate approved account. Use fictional information. Leave existing entries, accounts and results alone. Never restore a backup into staging.

If a save is uncertain, [go straight to step 6](#6-if-a-save-is-uncertain).

## 1. Sign in on two phones

1. Close older Show Day tabs. On each phone, open [shared staging](https://showday-staging.clearteck.org/api/login). Sign in with your own approved email and follow Cloudflare’s prompts. Never share a login code.
2. Check the address is `showday-staging.clearteck.org`. Open Help on both phones and compare the staging build ID with the first 12 characters of the [health response](https://showday-staging.clearteck.org/healthz) release. Stop if the IDs differ. Look for **Shared · admin** and a revision such as **r122**. If you see **Local**, reopen the shared link. If access is denied, stop and note the message.
3. Find **Menu**, **Refresh** and **Help → Walkthrough**. Tap **Refresh** when switching between testers, except during the conflict test in step 4.

**Pass when** both phones show **Shared · admin**. After refreshing, both should show the same revision if no one else is writing.

## 2. Set up a practice table

1. **Both** — Search **Exhibits** for `09741` and `09742`. Search **Maps** for `9741`. If anything is taken, choose two unused five-digit tags and a fresh suffix. Substitute those numbers throughout the guide.
2. **You** — In **Maps**, add a **Building** named `Test Hall 9741`. Enter `North door` for Directions and tap **Add location**.
3. **You** — Add a **Table** named `Test Table 9741`, then a **Booth** named `Test Booth 9741`. Select the new hall for each, use the same directions and save separately.
4. **Mom** — Tap **Refresh**, open **Maps** and search for `9741`.

**Pass when** the same hall, table and booth appear once each on both phones.

## 3. Check in one quilt

**Mom** — Open **Check-in**. Use the following sample values. If the exhibitor number already matches someone, choose another unused number.

| Field | Enter or choose |
| --- | --- |
| Tag | `09741` |
| Exhibitor number | `99741` |
| Full name | Taylor Test |
| Address | 1 Practice Lane |
| Division | Adult |
| Department | Sewing |
| Class | Class 4 - Quilts |
| Section | D. Paper Pieced |
| Lot | 2 · Lap |
| Exhibit | Test lap quilt |
| Description | Green squares |
| Station | Test Table 9741 |

1. **Mom** — Tap **Review & save**, check the details and confirm once. Look for **Draft**, then **Sending** and **Saved** with the fair time. Sending may appear only briefly.
2. **You** — Tap **Refresh**, open **Exhibits** and search for `09741`. Compare the name, description and station. Search for the tag in **Books** too.

**Pass when** exactly one quilt appears, the leading zero is intact and Books shows **Unjudged**.

## 4. Try a conflicting save

1. **Both** — Refresh to the same revision. Open **Check-in** and use the second unused tag, `09742`. Enter the same exhibitor number as in step 3. Check that Taylor Test matches.
2. Repeat the quilt category and station. Enter `Test runner` for Exhibit. Mom enters `Blue stripes` for Description. You enter `Yellow stripes`. Wait until both forms are ready.
3. **Mom** — Save first and wait for **Saved**.
4. **You** — Without refreshing, tap **Review & save** and confirm. Expect **Needs review** or a message that another desk saved changes.
5. Refresh, leave the duplicate form and discard only your test draft. In **Exhibits**, verify there is one `09742` with **Blue stripes**. Stop if Yellow stripes replaced it or a duplicate appeared.
6. **You** — Tap **Correct 09742**. Change only Description to `Blue border`. Tap **Review correction** and confirm. **Mom** — Refresh and check the same tag.

**Pass when** the first save wins and both phones show **Blue border** after the deliberate correction.

## 5. Reserve the booth

1. **You** — Open **Vendors**. Enter `Test Thread 9741` for Business. Choose **Confirmed** for Response. Leave optional fields blank and arrived unchecked. Tap **Add vendor**.
2. In that vendor’s reservation form, choose **Test Booth 9741** and **Held**. Tap **Save reservation** and wait for **Saved**.
3. **Mom** — Refresh and confirm **Held**. Choose the same booth and **Assigned**, then tap **Save reservation**. **You** — Refresh and check **Maps** and **Vendors**.
4. **Both** — In **Books**, clear other filters and search for `Test lap quilt`. Check the tag, **Unjudged** and **$0 estimated**. Try **Print book** or **Awards CSV** only on a private device.

**Pass when** only the test vendor has the booth and both phones agree on the quilt’s status.

## 6. If a save is uncertain

1. If **Checking save** appears, stop tapping. Note the tag, action and time privately. Reconnect on the same phone, browser and account.
2. Tap **Refresh** or [reopen shared staging](https://showday-staging.clearteck.org/api/login). A matching receipt shows **Saved** with the original fair time. Finding the tag alone cannot tell you whose save succeeded.
3. For **Needs review**, refresh and compare both screens. Never change the tag to force a second save.
4. For **Paper log required**, use a numbered sheet and have the office account for the operation before re-entry. Keep browser storage intact. **Office reconciliation** clears the reference and cannot retry a save.

**Reporting an issue** — Include the step, phone, browser, revision, expected result and exact message. Crop out private details. Never include login codes, backups or exports.

## 7. Optional judging drill

Use a fresh browser profile and [open local practice](https://showday-staging.clearteck.org/). Confirm **Local** and an empty workspace. Never reset an existing book. Shared admins cannot claim recorder shifts. This drill uses role preview.

1. Repeat steps 2–3 locally for one quilt, using one device for all actions.
2. In **Volunteers**, add Test Sam with Access subject ID `demo9741`. Select **Active** and **Recorder trained**. In **Judges**, add Test Jo. Give both **Sewing** and availability on August 20, 2099 from 10 to 11 am in fair time.
3. In **Schedule**, choose **Adult → Sewing → Class 4 - Quilts**, Test Jo and your table. Set the same hour, one recorder seat, **Confirmed**, **published** and **claimable**. Tap **Create session**.
4. Choose **Role preview → Record as Test Sam**, then **Schedule → Claim shift**. In **Judging**, select **Draft Second** and **Read back & submit**. Confirm the choice.
5. Choose **Role preview → Office**. In **Review**, select **Mark reviewed**, then **Release class**. Verify the totals before confirming.

**Pass when** Books shows **Second** and **$2**. This exercise stays in the local browser.
