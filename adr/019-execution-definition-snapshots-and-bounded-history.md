# ADR-019: Execution definition snapshots and bounded history reads

**Status:** ACCEPTED
**Date:** 2026-10-01
**Deciders:** Project owner, approved 2026-10-02
**Extends:** ADR-017 execution evidence and recovery boundaries
**Scope:** Local Engine execution history

## Context

Each accepted run currently stores an execution row, a complete immutable
execution definition and a progress document. In the measured fixture, 920
executions produced an 8,183,808-byte SQLite main file. The repeated definitions
used 3,764,224 bytes and progress used 3,747,840 bytes. Repeated runs of one
saved revision duplicate the same definition bytes.

The normal Designer route is paginated and indexed. A compatibility route with
no page still loads all matching executions, and large offset pages require a
count plus an increasingly deep scan.

Deleting progress, node status, request identity or execution headers requires
an audit and recovery policy that Planx does not have. Designing retention
eligibility, archive semantics or deletion confirmation now would add product
behavior without an approved need. This decision addresses the two measured
problems that do not require deletion: repeated immutable definition storage
and unbounded history reads.

## Decision

### 1. Retain execution evidence

Every execution header, request identity, node status and progress document is
retained. For `Get(executionID, tenantID)`, an execution header with no
definition reference is a valid header-only record and continues to return
`Definition == nil` while preserving all other evidence. `GetByRequest` has no
header-only fallback because the request ID exists on the definition reference:
no same-tenant mapping is not found. For a referenced execution, the header,
reference and snapshot tenant IDs must all equal the requested tenant. Any
cross-tenant link, missing snapshot or digest/byte mismatch is store corruption;
it never converts the accepted definition into a header-only result.

This decision adds no expiration state, archive, retention duration, deletion
endpoint, recovery-eligibility classifier, compaction job or Designer deletion
workflow.

### 2. Tenant-scoped exact definition snapshots

Definitions move to two tables:

```sql
CREATE TABLE execution_definition_snapshots (
    tenant_id       TEXT NOT NULL,
    digest          TEXT NOT NULL,
    format          TEXT NOT NULL,
    definition_json BLOB NOT NULL,
    created_at      DATETIME NOT NULL,
    PRIMARY KEY (tenant_id, digest)
);

CREATE TABLE execution_definitions (
    execution_id        TEXT PRIMARY KEY,
    tenant_id           TEXT NOT NULL,
    request_id          TEXT,
    request_fingerprint TEXT NOT NULL,
    definition_digest   TEXT NOT NULL,
    UNIQUE (tenant_id, request_id)
);
```

The digest is:

```text
SHA-256("planx.execution-definition.v1" || NUL || exact stored bytes)
```

For a new execution, the store serializes `ExecutionDefinition` once, hashes
that byte slice and stores the same slice. It does not re-marshal or
semantically canonicalize it. Tenant remains part of the snapshot primary key,
so two tenants do not share a row.

A digest match is verified by comparing both format and bytes. A mismatch is
storage corruption and rejects the complete acceptance transaction. The
execution header, request mapping and snapshot/reference writes remain one
SQLite transaction; unknown or failed acceptance never starts runtime I/O.

### 3. Final initial schema before the first release

**Scope amendment approved by the project owner, 2026-10-03:** Planx has no
formal release. Pre-release internal SQLite layouts do not require an automatic
upgrade path. The previous batch legacy migration is cancelled before
implementation; its DROP/RENAME authorization request is obsolete.

Define the final execution schema in the embedded initial SQL
`internal/api/schema/executions/001_init.sql`, with headers, node statuses,
definition references/snapshots, progress and the complete ordered indexes.
The Pipeline Spec Store separately embeds
`internal/api/schema/pipelines/001_init.sql`, including revision/project fields
at creation. These files retain existing table ownership, not a historical
migration chain. Resource/credential-vault initialization retains its approved
ownership and key/sentinel lifecycle.

The initial SQL is the single layout definition. Constructors compile it in a
private temporary in-memory SQLite database and compare existing owned objects
against its fixed DDL before persistent pragmas or DDL. Keyword/identifier case
and whitespace outside string literals may vary; literal bytes, token boundaries,
column constraints and comparison rules must match. This does not attempt to
recognize arbitrary equivalent SQL. Existing required named indexes must match
and are never silently rebuilt. Additional explicit UNIQUE indexes on owned
tables are refused because they can change accepted identity semantics. Ordinary
additional indexes and objects owned by other stores are retained. Actual index
metadata is inspected independently of same-name triggers. Missing named indexes
are created with each owner's initial tables in one transaction.

The Execution Store accepts either all four owned tables absent (fresh creation)
or all four present (current layout). A partial layout is refused; lost progress,
definitions or snapshots must not be concealed by creating empty evidence tables.
Header-only records remain valid within the complete current layout. The local
Engine takes its existing ownership lock and checks the pipeline layout through
a read-only connection before the execution constructor can persist WAL/DDL or
reconcile interrupted executions. Each store retains its table and pool ownership.

Reopening the current schema preserves stored data and metadata; it does not
backfill revisions, drop old indexes or add columns. Unsupported pre-release
layouts are rejected without modifying their database file. Tests use new isolated
fixtures; no existing local or remote database reset is implied.

There is no v2 reference table, batch converter, resume checkpoint, schema
version ledger, automatic swap or general migration runner in this slice.
Initial SQL is editable before release. After the first formal release it is
frozen, and a later real upgrade requirement may introduce incremental SQL.

### 4. Bounded history reads

Existing page/offset responses remain compatible and continue to cap
`pageSize` at 100. A new keyset mode orders by:

```text
created_at DESC, id DESC
```

Its opaque cursor is raw URL-safe base64 of one strict JSON object with version
`1`, the last UTC Unix nanosecond timestamp, execution ID and a lowercase
64-hex-character SHA-256 digest of the effective tenant, pipeline and status
filters. Digest input is the ASCII domain
`planx.execution-cursor-filters.v1`, one NUL byte, then each filter's UTF-8 bytes
in that fixed order preceded by its unsigned 32-bit big-endian byte length.
This makes field boundaries unambiguous. The encoded cursor is at most 4,096
bytes, and the execution ID is valid UTF-8, non-empty and at most 512 bytes. The
timestamp must fit signed `int64`; the decoder reconstructs
`time.Unix(0, value).UTC()` and requires it to round-trip to the same nanosecond
before SQLite binding. Unknown or trailing JSON values, invalid base64, version,
length, ID, timestamp or filter digest all return HTTP 400 with code
`invalid_cursor`.

A keyset request defaults `pageSize` to 20 and accepts 1 through 100. An invalid
page size returns HTTP 400 with code `invalid_pagination`. It returns this
distinct shape and does not run `COUNT(*)`:

```json
{"executions": [], "pageSize": 20, "nextCursor": "..."}
```

`executions` is always an array, `pageSize` is the effective requested size and
`nextCursor` is omitted on the last page. Both tenant and pipeline keyset routes
use this shape. The presence of both `cursor` and `page`, including empty
values, returns HTTP 400 with code `invalid_pagination`; an explicitly empty
cursor by itself requests the first keyset page.

The legacy request with neither `page` nor `cursor` performs one `LIMIT 1001`
query after applying every tenant, pipeline and status predicate in SQL. At
1,001 matching rows it returns HTTP 400 with code `pagination_required`; it
never loads the complete history or silently truncates it. Up to 1,000 matching
rows preserve today's response shapes: the tenant route returns the raw
execution array, and the pipeline route returns the existing
`ListExecutionsResponse` wrapper.

The existing tenant/status and tenant/pipeline indexes remain. Add
`(tenant_id, pipeline_id, status, created_at DESC, id DESC)` for keyset requests
that combine both filters; verify its plan with `EXPLAIN QUERY PLAN`.

No Designer change is required in this slice because its existing page/offset
path is already bounded.

## Consequences

- Repeated runs of the same exact definition keep one snapshot per tenant.
- Execution, request and recovery evidence remains intact; total header,
  progress and node-status storage still grows.
- Legacy unpaginated reads gain a clear upper bound, and clients that need deep
  traversal can use keyset pagination.
- First-release initialization creates the final schema directly. It carries
  no pre-release legacy conversion or duplicate-table storage requirement.
- Retention and archive policy remain future product decisions based on an
  explicit audit/recovery requirement.

## Rejected alternatives

- **Delete terminal details now:** requires policy and recovery semantics that
  have not been approved.
- **Automatic age or size retention:** can erase request and delivery evidence.
- **A local archive database:** moves unbounded storage without defining restore
  or durability.
- **Cross-tenant snapshots:** weakens isolation for a small storage benefit.
- **Digest reconstructed objects:** makes accepted evidence depend on the
  current serializer and can merge byte-distinct stored documents.
- **Only cap the compatibility route:** leaves deep offset scans as the only
  traversal option for large histories.

## Approval and implementation

The project owner approved the original snapshot/history decision and its
implementation plan on 2026-10-02 after the overdesign and correctness review.
The 2026-10-03 first-release amendment in section 3 replaces the former legacy
migration requirement. It preserves table ownership and execution evidence;
it does not authorize a deployment.

## References

- [ADR-017](017-builtin-typed-data-integration.md)
