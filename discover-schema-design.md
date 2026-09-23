# Data Exploration and Safe Preview

Status: current contract, implementation and scoped real evidence, 2026-09-10.
Authority: [ADR-017](adr/017-builtin-typed-data-integration.md).
Related: [database integration](db-connectors-design.md) and
[unified workbench](unified-ui-design.md).

## 1. Distinct operations

| Operation | Establishes | Does not establish |
| --- | --- | --- |
| Catalog discovery | Registered identity, roles and configuration description | Resource reachability |
| Connection test | Explicit bounded connection probe | Business-read safety, write permissions or delivery |
| Schema discovery | Objects and field metadata | Successful sample execution or exact delivery |
| Source preview | An explicit bounded typed sample in a supported mode | Full-source validity, ACK or checkpoint advancement |
| Processed preview | The sample after supported real processors | Target writes or a persistent execution |
| Target compatibility | Conservative compatibility of actual input schema | Successful target commit or recoverability |

Builtin discovery calls the registered Factory's DiscoverSchema operation through
the existing API and tenant-scoped component context. It does not spawn an
official plugin process or use loopback RPC. Genuine external components retain
the existing protocol/SDK discovery path.

The existing `/api/plugins/discover-schema` route is retained. Do not add a
parallel database discovery API solely to rename this user workflow.

The list/detail Catalog responses expose `operations.discoverSchema` as an
explicit boolean for builtin hooks, and `connectionKinds` from the owning
Connection profile or a component's declared borrowed profile. Lookup borrows
PostgreSQL; it does not register a duplicate driver. These are lazy metadata
projections, not resource probes or a second frontend catalog. UI connection
selection and creation must respect the declared kinds. An explicit false
disables discovery without disabling table/configuration editing. The discovery
flag is omitted for genuine external components whose protocol has no
per-component declaration; unknown is not verified support, and the existing
external RPC/API remains intact.

## 2. Existing SQL exploration

The SQL domain accepts connection configuration with no table to list objects;
a selected table/view requests its columns. It supports metadata for the
implemented database roles, with driver-specific catalog queries. Discovery
does not execute arbitrary user SQL.

PostgreSQL, SQL Server and MySQL object queries include base tables and views.
Oracle uses its own catalog and compatibility checks. Do not reinstate the old
base-table-only discovery query or assume ANSI metadata works on every driver.

TableInfo now adds kind to schema/name through the existing protocol and API;
TABLE and VIEW are distinguished in the managed UI. Empty or unknown kinds from
external components remain unknown, not silently TABLE. ColumnInfo still exposes
name/type/nullable rather than a complete public typed schema. Source previews
carry an actual public Batch schema with supported exact type and precision.

The SQL domain bounds native metadata work at 10,000 objects, 4,096 columns,
1 MiB and 10 seconds. Those bounds do not establish full driver allocation or
RSS behavior. Native SQL Server/MySQL object-kind and field discovery have new
real HTTP evidence. The managed UI now consumes the canonical Connection-list
envelope; a complete UI-created live delivery remains a separate acceptance gate
and is not inferred from metadata tests.

## 3. Safe samples

SQL preview hooks are now wired for PostgreSQL, SQL Server, MySQL and Oracle.
Supported scope is restricted local tables and vetted projection/rename views,
not arbitrary SELECT execution. PostgreSQL inspects native parse-tree permissions
and dependencies. The other domains apply their restricted native-object/view
policies; unsupported functions, joins, external dependencies and unsafe object
forms are rejected rather than sampled optimistically. These hooks do not make
procedures, foreign/linked reads or arbitrary query preview safe.

Real evidence covers PostgreSQL 18.6 projection-view Preview and SQL Server
17.0.4065.4/MySQL 8.4.8 table/view discovery and Preview. Each bounded sample
preserved large Int64, exact Decimal and NULL/empty distinctions. Oracle's hook
is implemented but its 11.2.0.4.0 real compatibility gate remains BLOCKED. A hook,
version gate or double is not equivalent to that real evidence.

Preview must be explicitly invoked, independently bounded and cancellable.
Current API limits are at most 100 rows, 1 MiB of successful response data and
10 seconds; hooks must also bound reads and intermediates. A response limit
alone does not bound driver materialization or process RSS. Independent operations
also share finite aggregate Engine admission for concurrency and owned resources,
including driver connections, intermediates and response allocations. Reserve
before I/O, reject excess work without an unbounded queue, and retain the charge
through actual completion and cleanup. Cancellation is not budget release.

A missing or unsupported hook is not permission to call generic Open, create a
real execution, consume messages, ACK a source, advance a checkpoint or write a
target. Never produce synthetic values or successful empty results to conceal
unsupported operations, sensitive output or failures.

View discovery and bounded view sampling are required for every supported SQL
Source database, including PostgreSQL, SQL Server, MySQL and Oracle. The narrow
real samples above do not close all view permission, type, cancellation, bounds
or version cases. Keep those cases and the full-read delivery gate in the final
matrix; unavailable evidence remains explicitly unverified.

Define the supported view/object and permission scope explicitly. Denied access,
unsupported types or unsafe object dependencies fail with a clear reason rather
than synthetic rows or implicit conversion. View readability does not imply
view writability; Sink capabilities and acceptance are separate.

Arbitrary SQL sampling remains a distinct operation with explicit safety and
resource requirements; the word SELECT alone is not proof. An unsupported
preview must not prevent draft editing/saving and applicable static validation,
but unavailable data/compatibility evidence remains unverified. No database
operation is authorized merely by opening a page or choosing a step.

## 4. One exploration workflow

Select/reuse a Connection, explore supported objects and fields, then carry that
selection into Source configuration. Default to guided table/view selection;
preserve advanced parameterized SQL. Configuration is validated by its domain.

Source, Sink and Lookup reuse presentation where their actual capabilities
permit it. Lookup currently has PostgreSQL-only access and no own
DiscoverSchema/TestConnection hook; a field named table must not invent either
operation. Do not build an Oracle-only explorer or duplicate connection logic.

Preview and target compatibility operate on the current processing path. Keep
raw Source metadata separate from Mapping/CEL/Lookup output; do not check a
processed Sink against stale raw Source columns.

## 5. UI state and errors

Discovery evidence is scoped to tenant, component, connection identity/version
and relevant configuration. Register all declared connections, including Lookup,
under the same admission/change boundary as formal execution before resource I/O.
Keep use ownership through actual completion and cleanup; these independent
operations cannot disappear from an impact set merely because they have no
persistent execution ID. Cancellation alone is not release.

Connection mutation follows the database design's stop-before-change contract;
invalidating a cache is not permission for a hot edit. After change, invalidate
evidence for all dependent tasks, not only the open editor. Revision comparison
must reject stale evidence even if a browser missed an invalidation notification.
Changing other relevant inputs invalidates evidence, not the user's entire draft. Old asynchronous responses cannot overwrite the
current object or field list. Cancellation and failure cannot leave old results
presented as current success.

Unsupported, empty, failed and unknown are different outcomes. Older external
operation support may be unknown; an empty optional protocol response must not
be interpreted as verified support or an empty database. Preserve the external
wire path and require explicit capability evidence before offering the action. Keep metadata
errors visible and safe; do not leak DSNs, secrets or business rows. The managed
UI now tracks resource runtime revisions for dependent evidence and consumes the
canonical `{connections: [...]}` Connection-list envelope. Remaining late-save
acceptance and earlier request-order and capability requirements remain mandatory.

## 6. Acceptance and historical replacement

Retain unit/double coverage for dispatch, errors, exact types and cancellation.
Cover concurrent independent operations reaching capacity, explicit excess
rejection, and charges retained while cancellation cleanup remains blocked.
Real database evidence is required for metadata compatibility, safe reads and
end-to-end delivery. The current [evidence report](../planx-engine/docs/managed-integration-implementation-20260910.md)
records actual commands, restricted real table/view samples, the positive full
SQL Server chain and remaining failures. A documentation update is not a gate.

The July plan to recreate RPCs, rebuild retired official plugins, remove query
mode and copy unsafe SELECT construction is obsolete and has been removed.
Existing external DiscoverSchema protocol support is retained. The additive
TableInfo.kind field uses the same RPC and generated protocol artifacts; it does
not create another discovery path or certify unsupported external hooks.
