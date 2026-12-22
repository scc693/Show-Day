# Show Day changes

## v0.4.0 · local candidate

- Unified the former walkthrough and full desk into one responsive app. Existing bookmarks and IndexedDB records carry forward.
- Added linked phone intake, class and section selection, station sheets and filtered books.
- Added Access-linked recorder scheduling, claims, handoffs, blind decisions, read-back, corrections and secretary release.
- Added a searchable hall directory, station moves, vendor setup and booth reservations.
- Added full JSON recovery and retained the original limited ZIP and CSV format.

Apply migrations 0002 through 0004 after 0001. The previous Worker is incompatible with the release controls. See [deployment guidance](DEPLOYMENT.md).
