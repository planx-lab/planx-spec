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
| Configuration schema derivation | Component-declared shape and presence along the authored DAG | Source data existence, remote schema or target delivery |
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

The Connection-kind response may additionally expose each field's optional
`visibleWhen: {field, equals}` display condition. It refers to a declared non-secret
enumerated parameter and its canonical value, independent of translated labels.
InfluxDB declares version-specific database/retention/authentication versus
organization/bucket/token fields through this metadata. Engine domain validation
still rejects invalid or mixed configurations. All variants use the same driver
Catalog and external plugin contract.

### InfluxDB 1.x selection

For a new 1.x Connection, **Connect and list databases** sends the draft address
and credentials to the owning Connection profile. The bounded options request
uses read-only metadata queries, with no saved credential lookup or Connection
write. The form selects a database when only one is visible and selects the
server's default retention policy when present. Connection save still uses the
existing managed resource lifecycle. A new 1.x Connection uses its generated ID
as the initial source data version. The operator changes the version after a
source replacement or rebuild.

After selecting a saved Connection, the existing DiscoverSchema operation lists
measurements under its selected retention policy. Selecting a measurement fetches
its field names and types and the tag keys reported by InfluxDB. In 1.8.10 the
tag-key inventory can include tags from another retention policy of the same
database. Those tags remain optional on individual points. The node stores the
discovered field types and tag keys with the measurement so Mapping and
validation have a stable schema when the editor is offline. Users can select
discovered tags as required tags or filter keys, and enter exact filter values.
The filter action for a missing tag uses InfluxQL's empty-string comparison.
A changed connection or measurement requires a new lookup. Reading sample
values remains an explicit Preview operation.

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
name/type/nullable rather than a complete public typed schema. A selected SQL
Sink can additionally return optional `target_metadata`: per-column default,
generated and identity flags. PostgreSQL reports exact usable unqualified
`ON CONFLICT` key sets with a completeness flag; SQL Server and MySQL do not
claim a complete upsert-key inventory. Older external components and Source
discovery omit target metadata, which remains unknown. A target whose column
policy cannot be read still returns its discoverable columns without inventing
write-policy evidence. A failed PostgreSQL key read keeps the column policy but
does not claim a complete key inventory. Source previews carry an actual public
Batch schema with supported exact type and precision.

The target column catalog and write-policy rows must describe the same column
set without duplicates. If they disagree, discovery retains columns with
unknown write policy and the static compatibility check gives no conclusion.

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

SQL Server discovery uses the metadata visible to the configured account. A
sample checks for row security predicates because selecting a protected table
can execute a predicate that reads another object. A restricted account can see
an empty predicate catalog even when a policy exists. The sample reader checks
database-level `VIEW DEFINITION` and denies in the account's effective database
roles or user permissions that can hide policies at database, schema or object
scope. If policy visibility is incomplete, the user can still select columns
and save the task.

Arbitrary SQL sampling remains a distinct operation with explicit safety and
resource requirements; the word SELECT alone is not proof. An unsupported
preview must preserve draft editing, saving and applicable static validation.
Opening an InfluxDB 1.x Source with a selected Connection may load its bounded
measurement list. A sample or write requires its own explicit action.

## 4. One exploration workflow

Select/reuse a Connection, explore supported objects and fields, then carry that
selection into Source configuration. Default to guided table/view selection;
preserve advanced parameterized SQL. Configuration is validated by its domain.
Designer assigns the connection ID when opening a new connection form. Users
identify the connection by its name. Editing and checking an uncertain save
continue to use the same ID.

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
end-to-end delivery. The current evidence report
records actual commands, restricted real table/view samples, the positive full
SQL Server chain and remaining failures. A documentation update is not a gate.

The July plan to recreate RPCs, rebuild retired official plugins, remove query
mode and copy unsafe SELECT construction is obsolete and has been removed.
Existing external DiscoverSchema protocol support is retained. The additive
TableInfo.kind field uses the same RPC and generated protocol artifacts; it does
not create another discovery path or certify unsupported external hooks.

## 7. Design-time evidence for target mapping

Target comparison uses the public `record.Schema` at each Sink input, after its
actual Mapping, Lookup and other upstream nodes. Compute that contract along the
declared DAG edges, independently for each Sink. Generic graph traversal may
dispatch component-owned schema descriptions, but must not interpret field
operations or database types. A bounded processed preview remains sample
evidence; the current single-path preview limit must not define the contract for
a branched DAG. Schema derivation and comparison use deterministic rules and
require no LLM.

Source components report a typed schema when metadata or an explicit declaration
supports one. A component can describe a deterministic output shape from its
validated configuration without reading business records. Operations whose
output shape cannot be determined return unknown; a user may supply an explicit
output contract subject to runtime validation. Do not infer a complete contract
from the first row, a successful sample or an unavailable external hook. Keep
the public `record.Schema` about business fields and types; database keys,
indexes, defaults and generated columns belong to the target description.

`Nullable` on a `record.Field` does not prove that every record contains that
field. Preserve presence guarantees as separate evidence. Selected SQL Sink
fields still require present values at Write; a declared Validate `required`
condition can enforce presence on the relevant path. Static compatibility never
replaces per-value runtime checks.

The current configuration-only implementation uses an optional Engine
`Factory.DescribeOutput` hook and the public SDK schema. Influx sources reuse
their configured schema and require no source read; Typed Records processors
reuse their runtime schema projection. Presence guarantees apply to successful
output records and are separate from NULL allowance. Known empty fields and
presence are explicit empty JSON arrays. Lookup, external components and other
owners without a description remain unknown. This adds no external protocol
capability or database-specific rule to the generic graph walker.

`POST /api/pipeline-schema` takes `{tenantId, spec}` and validates the tenant,
canonical DAG and Catalog identities. It derives each Sink input independently;
fan-in requires identical schemas and intersects presence guarantees. Unknown
or differing inputs remain unknown; an invalid upstream contract invalidates
only its downstream path. The response has `scope: configuration_schema`, the
tenant, a fingerprint of the submitted specification and component descriptions,
and `sinkInputs` keyed by authored Sink ID. Each input is `known` with a contract,
or `unknown`/`invalid` with a stable code and no contract. This fingerprint is
local configuration evidence, not a remote schema witness or execution token.

An explicit `inspectSource` names one authored SQL Source with selected table
columns. The managed operation reads the native catalog through its saved
Connection. The same DAG analysis uses that projection and returns
`scope: source_metadata`. The fingerprint includes the inspected contract. This
check neither runs the source SELECT nor saves a schema or checkpoint. Wildcard
projections, arbitrary queries and manually declared SQL schemas are outside
this metadata check.

The operation allows at most 256 nodes, 1024 edges, a 1 MiB request, 1024 nested
fields and 1 MiB accounted metadata per contract, and 8 MiB retained serialized
contracts. It reserves 32 MiB in the existing operation budget and has a ten-second
deadline including transport reads and response flushing. After expiration or
cancellation, only a separately bounded 250 ms error-report flush is allowed;
any admitted reservation is held until the response work returns. These accounting bounds are not a process RSS
guarantee. Derivation never opens runtime components, reads or ACKs business
data, creates executions, saves checkpoints or writes targets. Only the explicit
metadata inspection resolves a Connection.

SQL target discovery needs enough read-only metadata to show required/defaulted/
generated columns and unique constraints for the selected write mode. The
optional target metadata now exposes column write policy and PostgreSQL usable
upsert key sets, but does not expose a complete index inventory, workload
profile or durable source contract. HTTP and message targets may expose only a
user-declared contract. Mark its provenance and the Sink's actual encoder shape;
do not probe a business write to pretend to discover a remote contract.

Bind each comparison to tenant, pipeline and component revisions, relevant
Connection versions, target identity and the target metadata observed for that
operation. Invalidate it when the mapped path or target changes. A stale,
unsupported or unknown result is not a current compatible result. Schema
comparison, write-mode validation and delivery/replay evidence remain separate
in the UI and API.

## 8. JSON expansion schema evidence

The builtin JSON Expand processor accepts a known `String` source field and a
fully explicit projection. It does not inspect sample rows during schema
derivation. Its configuration selects an optional RFC 6901 container pointer,
either object-member or array-item expansion, retained input fields, a required
child-path field, an optional raw-value-hash field and projected output fields.
Every parser and expansion limit is explicit and bounded.

Output field order is deterministic: retained fields in configured order, then
the child path, then the optional hash, then projections in configured order.
The child path is a present non-null `String` on every successful output record.
When configured, the hash is a present non-null `Binary` SHA-256 digest of the
exact original UTF-8 source-field bytes. Object members are emitted in sorted
key order; array items preserve their source order. An empty selected object or
array emits an empty batch with the same known output schema and normal source
completion; it does not turn the schema unknown.

A projection with `missing=fail` is present on every successful output record.
A projection with `missing=null` is also present, is nullable and carries NULL
when its pointer is absent. JSON `null` remains distinct from a missing pointer;
configured null policy determines whether it is emitted or rejected. Duplicate
object keys, malformed UTF-8, trailing values, depth or size overflow, and a
container of the wrong kind fail the record instead of producing partial output.
Scalar conversion uses declared target kinds and preserves exact integer and
temporal values; floating conversion cannot silently stand in for an exact
integer.

Schema derivation is known only when the input contract contains the declared
String source field and every retained field is known. Duplicate output names,
an identity field overwritten by a derived value, an unsupported projection or
an indeterminate retained field makes the component description invalid or
unknown as applicable. Runtime parsing success, a preview and target metadata
remain separate evidence from this configuration schema.
