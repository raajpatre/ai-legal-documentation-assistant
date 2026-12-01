# Legacy snapshot timestamp repair

Four pre-hosting saved versions had `generated_at` metadata 330 minutes earlier than the timestamp inside their intact, hashed snapshot. The old local PostgreSQL/Prisma connection interpreted UTC values in the local timezone. Once those rows were copied to a UTC database, historical reads correctly rejected the mismatch. Notification links reached their review, but loading that review failed its snapshot integrity check.

Application database connections now explicitly use UTC. Keep the strict historical integrity checks; do not regenerate snapshots, alter text, or recompute hashes to hide this issue.

The maintenance command defaults to a dry run:

```sh
npm --prefix server run ops:repair-snapshot-timestamps
```

Configure a direct connection through the process environment using `DATABASE_URL_UNPOOLED`. The tool uses `server/.env` only as a local fallback; do not overwrite local configuration with hosted credentials.

After reviewing the dry run and backing up the database, apply the reviewed row count:

```sh
npm --prefix server run ops:repair-snapshot-timestamps -- --apply --expected-count=4 --backup=/private/tmp/snapshot-timestamp-repair.json
```

The tool refuses corrupt content, unrelated mismatches, or snapshots from December 2026 onward. It accepts only the known 330-minute legacy offset, verifies every snapshot hash and its saved text and identity, and requires the affected count to match the reviewed plan. An exclusive table lock covers the short transaction. The original update trigger is restored before commit; rollback restores it on any failure. Fingerprints verify that every column except `generated_at` is unchanged. A private metadata-only backup records old/new timestamps and hashes, and an audit event records each repaired version. There is no application API for this maintenance operation.

Test on a disposable database copy before production. Verify the affected notification links and historical downloads afterward. Legal text, JSON snapshots, hashes, review records, and notification destinations must remain unchanged.
