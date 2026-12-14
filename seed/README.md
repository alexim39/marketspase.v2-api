# Academy course snapshots

This folder preserves the legacy **Initial Planning Orientation (IPO)**, **Quick Start Guide (QSG)**, **Standard Method of Operation (SMO)** and **Leadership Development** training records from the `marketspaseV2` database.

## Current curriculum

The live Academy is now the hybrid curriculum in `scripts/data/academy-hybrid-courses.js`. Apply it with:

```bash
npm run backup:academy      # snapshot courses, lessons and progress first
npm run seed:academy:validate
npm run seed:academy
```

The migration updates the four rank courses in place by milestone, so course ids, lesson ids and member progress survive. It creates the Social Selling, Digital Marketing and Drop-Shipping electives, and archives the surplus recruiting lessons instead of deleting them.

The files below are legacy snapshots. They are useful for historical restoration only; do not run the old content seeds after applying `seed:academy` unless you intend to roll back the curriculum.

## Files

- `ipo-course.snapshot.json` — exact IPO course and five lessons.
- `remaining-courses.snapshot.json` — exact QSG, SMO and Leadership courses with twelve lessons.
- Matching `.sha256` files — integrity checks.
- `README.md` — this document.

## What is preserved

### IPO

- Course ID: `6af43d2a78d4a0509fd40a0f`
- Course title: **Initial Planning Orientation (IPO)**
- Status: **published**
- Rank milestone: **IPO**
- Five published lessons with original lesson IDs
- Course title, tagline and description
- Lesson summaries, full study notes and key takeaways
- YouTube IDs, watch URLs, thumbnails and durations
- Video summaries / transcripts
- All **22 quiz questions**, options and correct-answer indexes
- Original created/updated timestamps and `__v` metadata

### QSG, SMO and Leadership

- Three published courses, twelve published lessons and **56 quiz questions** in total.
- Original course and lesson IDs.
- All notes, takeaways, transcripts, YouTube IDs, thumbnails and durations.
- All quiz options and correct-answer indexes.
- Original timestamps and metadata.

## Restore after the database is wiped

From `api/`:

```bash
# IPO only — check first, then apply
npm run restore:ipo
APPLY=1 npm run restore:ipo

# QSG, SMO and Leadership — check first, then apply
npm run restore:courses
APPLY=1 npm run restore:courses
```

On Windows PowerShell:

```powershell
$env:APPLY="1"; npm run restore:ipo; Remove-Item Env:APPLY
$env:APPLY="1"; npm run restore:courses; Remove-Item Env:APPLY
```

The restore scripts use the raw MongoDB driver, preserve the original ids and timestamps, and are idempotent.

## Important notes

- The snapshots contain quiz answer keys. Keep the repository private.
- The original admin id is stored in `createdBy` / `updatedBy` as part of the exact records. If the admin account is recreated with a different id after a wipe, the courses still work normally; those metadata references will point to the old id.
- The restore scripts only restore training courses and lessons. They do not restore partners, progress, certificates, transactions or other collections.
- `seed-ipo-course.js`, `seed-remaining-courses.js` and `seed-recruiting-course.js` are legacy content workers. They still write the old network-marketing curriculum; use `seed:academy` for the current hybrid Academy. Use the `restore:*` commands when exact historical reproduction is required.
