# Supabase migrations — reconciliation record

> **Safety notice:** files in this directory are historical records. Do not replay an existing SQL file against the connected production project to repair migration history. The Supabase migration ledger is the runtime record of what was applied.

## Production ledger checked

Project: `suzbxmdnxefyvcmddbrw`

The Supabase migration ledger returned these versions:

| Version | Name recorded by Supabase |
|---|---|
| `20261210121342` | `harden_clinic_rls_tenant_isolation` |
| `20261210121546` | `restrict_patient_policy_to_authenticated` |
| `20261210123346` | `restrict_clinic_table_grants` |
| `20261210124716` | `clinical_note_audit_and_updated_at` |
| `20261210125311` | `clinical_audit_retention_policy` |
| `20261211183515` | `increase_clinical_audio_limit` |

## Files currently present in this directory

| File | Reconciliation status |
|---|---|
| `20261210121342_harden_clinic_rls_tenant_isolation.sql` | Timestamp and name match the production ledger. |
| `20261210121546_restrict_patient_policy_to_authenticated.sql` | Timestamp and name match the production ledger. |
| `20261210130500_clinical_audit_history_retention.sql` | Does **not** match a ledger version. It contains updated-at triggers, the audit table/trigger, and audit-retention setup in one combined script. The production ledger instead records audit-related work under `20261210124716` and `20261210125311`. Do not execute this combined file on production. |
| `20261210132100_private_clinical_audio_storage.sql` | No matching version appears in the production ledger. The bucket and owner-scoped policies were observed in the live database, but this file's timestamp is not registered. Do not replay it. |
| `20261211190000_increase_clinical_audio_limit.sql` | Timestamp differs from production's `20261211183515` entry. The live bucket was observed as private with a 50 MiB limit. Do not replay this file. |

The production ledger also contains `20261210123346_restrict_clinic_table_grants`, for which no same-version SQL file is currently present in this directory.

## What is and is not established

- The two files whose timestamps match the ledger are identifiable as matching records.
- The combined audit/retention file is evidence of SQL currently kept in Git, but it is not proof of the exact contents of the two separately registered production migrations.
- The live database state confirms the private audio bucket and the 50 MiB limit, but does not recover the exact SQL originally used to create or update them.
- The exact original SQL for the missing `20261210123346`, `20261210124716`, and `20261210125311` versions has not been recovered.
- A matching current schema is not sufficient to reconstruct an exact historical migration: intermediate operations, grants, comments, and ordering may be missing.

## Safe reconciliation procedure

1. Preserve the existing SQL files unchanged until the original migration contents can be recovered from a trusted source (deployment artifact, original SQL editor history, or source-control history).
2. Do not rename a combined migration to one of the missing timestamps or split it by inference.
3. Do not insert, update, or delete rows in `supabase_migrations.schema_migrations` manually.
4. Do not run any historical SQL again merely to make the ledger and filenames look aligned.
5. Once the exact historical SQL is recovered, document the provenance and reconcile the ledger using an official Supabase migration-history workflow. If the required CLI workflow is unavailable in the cloud environment, keep the discrepancy explicit rather than fabricating a repair.
6. New schema changes must use new migration versions and must not depend on replaying the historical files above.

## P1 hardening work

The audio reservation/rate-limit and audit-data-minimization changes are **not represented as applied migrations** by this reconciliation record. They must be added as new, separately versioned migrations only after their SQL has been reviewed against the live schema. Their corresponding API and frontend changes must be deployed together with the database changes.

## Last checked

2026-12-12. Recheck the live migration ledger before any future migration operation.
