# Show Day

ALPHA v0.2 · Practice exhibit desk for Benewah County Fair. All classes, sections, lots and tags are illustrative. No real records, names or contact details. IndexedDB stores practice records in a separate database from v0.1. One browser profile, one tab at a time. Reset clears the practice list on this origin. CSV downloads remain on disk. No shared write API or multi-device sync.

## Run and test

From the repo root run `python3 -m http.server 8000 --directory public` and open http://localhost:8000. Use Python 3 with `pip install playwright` and `playwright install chromium`, then `python3 smoke.py http://localhost:8000`. Set CHROMIUM to a system Chromium path if preferred. Pass https://showday.clearteck.org instead to verify deployment in isolated browser contexts.

## Publish

Run smoke tests first. In Cloudflare Workers & Pages select the showday Worker and deploy the contents of public as static assets, index.html at root. Via Workers API, request an assets-upload-session with the file hash and byte size, upload requested base64 assets with its JWT, then PUT the script with multipart metadata containing assets.jwt from upload completion. Keep credentials and tokens outside git. Keep the custom domain showday.clearteck.org on that Worker. Verify HTTPS with smoke.py. Roll back by deploying public from the previous verified revision.

## Before real use

Confirm real forms and fairbook rules, configure department catalogs per fair, design authenticated volunteer roles and tenant isolation, and add durable transactional storage with duplicate constraints, correction history, retention rules and tested backup restores.

## Tag practice

Check in 07002 and 07003 with the same exhibitor number. Linked entries reuse the first name and address supplied. Keep descriptions anonymous. Use Judging to look up 07002 or point the camera at only the five printed digits and tap Read tag. The center crop goes to a local worker for template matching. No frame is saved or uploaded. Verify the displayed tag before tapping an award. A tap commits immediately to IndexedDB. Tap another award or Clear to correct it.

The five-digit format, divisions and awards are provisional. Judging hides identity fields visually only. Anyone with this browser can switch to check-in. Use synthetic data exclusively. Do not use for official judging. Camera tests use simulated video. Test real tags in different lighting and angles before relying on recognition.
