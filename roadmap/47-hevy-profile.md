# Task 47 · Complete Hevy viewer

## Goal

Expand the lifting panel into a spacious, responsive account viewer with muscle distribution, the full available post feed and personal records. Make the existing archive/import path support a full owner-provided export and distinguish verified data from unavailable fields.

## Acceptance

Verify pagination through the last available post, PR and muscle summaries from known input, responsive access, and the upload/sync path without publishing owner data.

## Log

Planned against `0eadd3e`.

- Implemented a responsive, scrollable lifting journal with archive pagination, explicit record entries, labeled muscle-set distribution, source coverage and missing-data explanations. The live profile supplies its latest public workout; older sessions depend on the archive. The authenticated JSON endpoint can enrich CSV sessions with explicit muscle labels, PRs, links and HTTPS photo URLs; README documents the format and limitations. No owner export was imported.
- Verified the TypeScript/production build, Firebase Auth and Firestore emulator archive test with 28 synthetic workouts across three pages, and synthetic browser card checks at 1200px and 390px for summaries, pagination and horizontal overflow. Public records, muscle labels and historical media remain dependent on owner-supplied data; raw Hevy exports require conversion/enrichment for fields they do not include.
- Added an admin CSV/JSON file picker with local schema validation and session-level preview, explicit publication confirmation, size-aware batching and idempotent retry. The viewer can progressively load all available pages so muscle and record summaries cover the full available archive; until then the coverage is explicitly limited to loaded workouts. Synthetic 1200px and 390px browser fixtures verified all-history aggregation, and an account-page fixture verified JSON preview and invalid-file feedback.
