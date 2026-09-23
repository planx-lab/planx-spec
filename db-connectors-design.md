# Builtin Integration: Connections and SQL

Status: current implementation design and scoped execution evidence, 2026-09-10.
Authority: [ADR-017](adr/017-builtin-typed-data-integration.md), its approved
[original brief](plans/Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md)
and the existing [workbench](unified-ui-design.md).
Implementation evidence belongs in the
[acceptance matrix](plans/2026-09-08-builtin-acceptance-matrix.md).
The requirements below are not claims that the current code already meets them.

## 1. One integration path, explicit database differences

Official database components are builtin-only in Engine's SQL domain, registered
in the existing Catalog and resolved by the single Resolver/DAG Runtime.
Keep plugin_id/component_id identities and public planx-sdk-go/record data.
Database connection construction, authentication adaptation, metadata, quoting,
bound parameters, exact conversion and commit behavior belong to the domain,
not the generic Executor. A common workflow does not make drivers or server
versions interchangeable. Do not create per-database products or a universal
database framework.

Keep CEL, Lookup and the measured typed-row physical baseline. Genuine external
protocol/SDK/template and regression components remain supported; they are not
duplicate official implementations. Repository consolidation is not a prerequisite.

## 2. Current source baseline

- IMPLEMENTED in the current working tree: Catalog-owned structured Connection
  profiles, authenticated encrypted credentials, immutable declared-resource
  sets, original editor revisions and connection-scoped stop/change admission.
  Environment input is migration-only, not the public editor or a live resolver.
- Accepted executions retain bindingVersion=managed-v1, the saved definition,
  component versions and Connection runtime revisions. Saving a draft does not
  start an execution. Shared SQL cursor writers are fenced; failed/interrupted
  recovery contracts reject blind resume. These SQL guards do not yet cover
  every full-scan or non-SQL delivery mode.
- VERIFIED real managed vertical slice on isolated SQL Server 17.0.4065.4 and
  PostgreSQL 18.6: 3 Source rows -> exact CEL -> dimension Lookup ->
  Validate/Filter -> 2 independently reconciled target rows; 1 filtered row,
  3 acknowledged deliveries, cursor 9223372036854775807 and zero InFlight.
  Reusing the same durable run request returned the same execution without
  another target write. This does not certify all failure/recovery modes.
- VERIFIED narrow real exploration: PostgreSQL 18.6 projection-view Preview;
  SQL Server and MySQL 8.4.8 ordinary-table and restricted projection-view
  discovery/Preview, including exact Decimal, Int64 and NULL/empty distinctions.
  Oracle 11.2.0.4.0 remains unverified. The openGauss 6.0.5 Linux x86_64 Sink
  subset is verified through the real Catalog/API/DAG path for insert, update,
  exact representative types, batch rollback and lock-wait cancellation.
- VERIFIED scoped local gates include vault authentication and atomic credential
  persistence, immutable resource bindings, selected API -race tests, runtime
  and external SDK/template/regression packages. The vault constructor now
  canonicalizes its managed-store parent path; `TMPDIR=/private/tmp` in test
  commands isolates temporary build/test files and is not a runtime workaround.
- Actual partial-commit evidence retains 3 rows at one required target, 0 at the
  other, no source ACK and no checkpoint. Its original fault-order test FAILED.
  A separate same-current-state process restart rejected a new run with the
  recovery reconciliation error and left both target counts unchanged.
  That later negative gate does not turn the failed fault-order test into a pass.
- Current local implementation gates are green for the repaired Connection
  envelope, credential initialization, cleanup classification and Designer
  workflow covered by the final 44-file/467-test suite, zero-error lint and
  production build. This is not a global compatibility claim: real Oracle
  11.2.0.4 and vendor public-service compatibility remain BLOCKED or UNVERIFIED.
  The verified openGauss slice does not certify other server versions or modes.
- The [implementation evidence](../planx-engine/docs/managed-integration-implementation-20260910.md)
  records commands, exact scope, retained failures and remaining migration,
  distribution, non-SQL recovery and full connector gates. Earlier evidence is
  retained without extending its coverage to the revised managed workflow.

## 3. A single structured Connection product model

Use one tenant-scoped Connection referenced by supported Source, Sink and Lookup
roles. Its shared metadata is identity, display name, connection kind and revision;
the owning domain declares applicable address, database/service, authentication
and option fields. HTTP, RabbitMQ and file resources do not acquire fictitious SQL
database fields. Select supported, pinned implementations through the existing
Catalog; do not add a second driver registry or arbitrary driver installation.

Connection kind/protocol is stable after creation. Changing PostgreSQL to MySQL,
for example, creates a new Connection with explicit rebinding and component/SQL/
type validation. Do not silently change component IDs or reinterpret old config.
Same-kind endpoint, database, principal, credential and other connection-parameter
changes use section 7. A display-only label change or an exact no-op does not change
runtime parameters or recovery identity; it must not stop work unnecessarily.

Factories/resource owners declare allowed connection kinds, resource references
and any recovery scope before resource I/O. Generic scheduling consumes that
declaration without scanning business fields. A bound resolver rejects undeclared,
wrong-tenant or incompatible resources. Driver validation, non-secret settings,
credential resolution and version binding use one consistent immutable snapshot.

Connection parameters belong to this resource; Source/processor/Sink config owns
business operations. A node cannot override connection authentication or endpoint
through raw config and bypass the shared lifecycle.

External components without a declared managed-resource contract keep their
existing protocol behavior; do not infer Connection support or inject secrets
into opaque config. Supporting managed Connection use by an external component
requires an explicit compatible declaration/adapter and regression evidence.
Existing resource-free external fixtures remain usable. Declared authentication
secret fields/headers must not be persisted inline through raw config/import as a
bypass. If an external component lacks a supported secret-reference mechanism,
report that management capability as unsupported rather than copying plaintext
into a draft or silently transforming its opaque protocol. This does not remove
its resource-free protocol regressions or authorize a new external secret RPC. Optional external
operation support may be unknown; empty results are not evidence of support.

## 4. User-managed credentials and the trusted management boundary

Users enter supported database/service credentials through the UI. Creating a
connection requires neither per-connection deployment configuration nor restart.
Use explicit keep/replace/clear semantics. Blank or masked input never implicitly
clears/replaces a secret; keep on creation is invalid. Validation errors are safe
and leave the user's non-secret draft intact.

Credential input stays in the local editor/request only as long as needed. Never
put it in global draft/history persistence, PipelineSpec, ordinary metadata,
execution snapshots, configuration exports, logs, URLs, analytics or GET responses.
Read responses expose non-secret settings and configured-secret indicators.
Permit secret-bearing mutation requests only through the trusted management
entry used for control-plane operations, not by trusting a supplied tenantId.
Domain endpoint/redirect rules must not transfer credentials to another authority.

Ship encrypted local persistence with the form. Reuse local storage ownership:
metadata, ciphertext and revision commit atomically; key material is outside the
credential database and ordinary metadata. Use a standard authenticated-encryption
primitive with unique nonces and authenticated tenant/resource/secret-field binding.
Do not invent cryptography or a Vault service. Plaintext is resolved only inside the
owning resource operation, never supplied to CEL or business records.

Specify protected persistent key creation, restrictive file access, restart and
separate key/database backup/restore. If ciphertext exists but its key is missing
or wrong, fail closed; never generate a replacement key or report credentials as
unset. Recovery of a backup requires its matching key and schema version. No
automatic key rotation or user/role platform is introduced by this work.

### Current local credential-store operation

The implementation uses AES-256-GCM, random nonces and authenticated
tenant/resource/secret-field binding. Metadata, ciphertext and the Connection
revision commit in the same SQLite transaction. The key is a separate 32-byte
file at `<canonical database path>.credentials.key`; production startup supplies
the existing execution owner's canonical database path.

Create the immediate key directory beforehand and keep it private to the Engine
user. The key must be a regular, single-link file owned by that effective user,
with mode 0600 or 0400. New keys use exclusive creation with mode 0600; file and
directory are synced before SQLite commits the key-check sentinel. Symlink path
components and key-file symlinks are not followed. The immediate directory cannot
be group/other writable; trusted sticky temporary ancestors are treated separately.
Unsafe existing permissions are rejected, not silently repaired.

Normal restart authenticates the existing key against the versioned SQLite
sentinel. Missing, wrong, corrupt or unsafe key material fails startup; retain
the original database and key evidence. A failed initialization can retain a
new key because filesystem and SQLite commits are not one transaction. A complete
orphan key can be reused; an incomplete key requires explicit operator remediation,
not automatic deletion/regeneration.

Current initialization canonicalizes the managed-store parent path before safety
checks and rejects an absent sentinel when managed resource rows already exist,
including rows without secrets. These repairs close the former raw macOS path-alias
and missing-sentinel blockers; they do not create or authorize a credential reset.

For credential/configuration protection, retain a coherent SQLite snapshot and
its matching key in separately protected backup material. Use closed handles or
the SQLite backup mechanism; copying only a live main database file is not a
coherent backup. With the current database intact, a lost key requires that same
matching key, not a newly generated one. Do not replace current execution,
run-intent, checkpoint or recovery state with an older whole database to repair
credentials. The observed current-state restart test restored no old backup.

Errors must remain generic and safe. Do not put plaintext credentials, DSNs,
encryption keys or their bytes into diagnostics, exported config or test logs.

Credential/configuration protection and matching-key restoration do not authorize
rollback of the complete execution, run-intent or checkpoint store. Whole-state
backup restoration and old-version compatibility are not requirements of this
work. Necessary conversion of actual local configuration remains a one-time
operation under the normal mutation rules; do not rewind delivery/recovery history
or add a restore-generation subsystem for a hypothetical future workflow.

At-rest encryption does not secure an exposed management API. Default operation
is a trusted local management surface; restrict effective network exposure and
validate the configured trusted Host/authority for the entire management HTTP
entry, including read-only APIs. Mutating operations additionally enforce the
trusted Origin/CSRF boundary. A loopback listener alone is not an HTTP authority
check. Non-local use requires an explicit deployment with an existing authenticated
TLS entry protecting both reads and mutations, and trusted tenant mapping; do not
expose a direct bypass to the Engine. Trust forwarded authority/identity headers
only from the configured protected entry, never arbitrary request headers. Container configuration
must restrict the actual reachable host/network entry, not merely change the
container's bind address. Do not claim hostile-user multi-tenancy based on a
tenantId filter. No new Planx login/RBAC, proxy deployment or paid infrastructure
is authorized; an unavailable protected remote entry blocks remote use, not local
configuration.

## 5. One-time migration, not two operating modes

Current dsnEnv is an interim representation, not an established release contract.
Migrate local resources once to the structured form, preserving tenant, IDs and
pipeline references. Cover the actual postgres/sqlserver/mysql/oracle/opengauss/
http/rabbitmq/file resources. Domain parsers preserve supported authentication,
TLS, service/SID, endpoint and other options exactly; ambiguous or unsupported
conversion requires explicit field completion, not guesses or dropped options.

Inventory and protect existing local configuration and a restorable private backup.
Use the same stop/change rules as ordinary updates. Each converted resource is an
atomic metadata/ciphertext transition. A conversion failure retains the original
data for completion and marks that resource not ready; unaffected resources keep
working. An incomplete resource must not execute through a hidden old resolver.
Only after every resource is converted, explicitly completed or deliberately
retired may the obsolete editor/parser and migration-only input be removed.
Migration-only data is not a permanent configuration mode or ordinary export.

Any existing local checkpoints lacking the required recovery-contract binding cannot be
certified by today's editable spec. Preserve them and require an evidenced,
supported transition or an explicit new task/range; do not synthesize their history.
Record whether actual connection semantics changed. A format-only migration must
not silently reset checkpoints or claim a changed namespace is the same source.
Do not erase user configurations, useful tests or evidence to finish migration.

## 6. Saving drafts, explicit runs and durable binding

Use the existing pipeline control plane. Make new and existing definition saves
non-executing; retire the old create-and-run behavior with coordinated callers,
embedded assets, examples and tests. Saving must not resolve credentials or contact
resources. The authoritative tenant comes from the trusted request scope; reject a conflicting
authoring tenant rather than silently rewriting it. Persist a bounded,
tenant-scoped draft even when business configuration
is incomplete; record validation results separately and never call it runnable.
Preserve authored configuration/topology rather than silently removing invalid
edges. Full domain/DAG/resource validation is required for a run, not a substitute
for draft saving. There is still one authoring specification, not a draft runtime.

Every accepted run binds an immutable non-secret saved specification revision,
component identity/version and exact Connection revision vector. A deleted and
recreated resource must not be mistaken for the unchanged prior revision. Persist that
binding before starting external resource work; historical detail reads it rather
than joining today's mutable definition. Compare expected revisions before
acceptance. Changed configuration requires fresh evidence/confirmation, not
silently running a different version.

Use a client-generated request identity scoped by tenant for the run intent and
a durable local association to its intent fingerprint and execution identity.
The same identity and intent return the original outcome; reuse with a different
intent is a conflict. Claim it atomically before any launch. A lost response can
be queried or resubmitted with that same identity without another execution.
A new identity means a genuinely new run, not an automatic retry. Rejections,
interrupted acceptance and an unknown remote delivery remain distinguishable.

Reuse the local Engine ownership and interrupted-execution reconciliation.
A crash between durable acceptance and launching must not silently replay the
request on restart. Keep the original interrupted result and its known evidence;
do not infer no writes solely from an incomplete progress record.

## 7. Stop before modifying runtime connection parameters

Editing a form does not stop anything. On an explicit apply action, validate the
candidate without I/O, use the revision on which the user's draft was based,
and show affected work. Do not substitute today's freshly read revision for the
draft's expected revision.
The impact includes saved references AND actual admitted/running bindings,
including executions whose editable definition changed or was deleted. It also
includes independent test/discovery/preview/Lookup-preview/compatibility users,
not just formal executions or the currently open editor.

Use one lifecycle admission boundary for runs, resource operations and connection
mutation. Under that boundary, compare the submitted expected revision BEFORE
establishing a change barrier or stopping/cancelling any work. A stale request
returns conflict with no operational side effects. A matching request can then
establish the change barrier and obtain an authoritative impact snapshot.
New references/starts/resolutions cannot cross it. Register all required resources
as a consistent set before work; do not acquire one connection, perform I/O and
only later discover another dependency. Do not hold a registry/store mutex while
waiting for work that needs it to clean up.

Lifecycle registration is not a resource budget. Independent probes, discovery,
previews and compatibility operations must also enter finite aggregate admission,
reusing the existing Engine budget/ownership facilities rather than a new quota or
scheduler framework. Bound concurrent operations and their driver connections,
intermediates and response allocations as well as each operation's row/time/byte
limits. Reserve before opening resources; if budget or resource admission fails,
release any partial reservations without I/O and return a clear capacity/conflict
error. Do not create an unbounded waiting queue. Retain charges until actual
operation/response completion and cleanup, not merely request cancellation.
Uncertain or blocked cleanup continues to consume its bounded reservation.

Stop affected queued/admitted/starting/running executions and cancel/wait for
independent operations. Confirm actual termination and resource release before
applying. A cancellation request, terminal UI status, timeout, zero InFlight or a
Close call returning an error is not proof of release. Keep ownership until
outstanding callbacks/cleanup really finish. Do not stop unrelated tenants or use
global Shutdown as the implementation of a per-connection edit.

Apply metadata/ciphertext/revision atomically after quiescence and expected-revision
comparison. Serialize simultaneous edits; a stale editor cannot overwrite a newer
connection. Every mutation route, import, migration and maintenance path follows
this rule. A new use after release binds only the new revision.

Failure or cancellation before commit retains the old connection. Already stopped
tasks stay stopped until explicit action; do not automatically restore them.
During an uncertain cleanup, reject the change and new conflicting use until
ownership is established. If a client disconnects after commit, return/query the
committed revision on reconnect; never report the server edit as rolled back.
Process crashes use the existing exclusive Engine ownership plus atomic storage
to recover old-or-new configuration; unknown prior deliveries stay unknown.

All dependent evidence becomes stale when semantic parameters change. The UI
checks resource/config revisions before treating old evidence as current; it does
not rely solely on a notification arriving at the open browser. Restarting is
explicit and does not launch tasks that were previously inactive.

## 8. Recovery identity, exclusive writers and publication order

Execution/configuration revision is an audit/evidence identity, not sufficient
proof that a checkpoint is reusable. Resource/component owners supply the
non-secret source namespace, authenticated principal and relevant read/delivery
contract identity. Include source selection/schema/parameters, DAG processing
semantics, dimension resource contract and required targets. Generic scheduling
may compare opaque identities, never interpret SQL or business records.

A pure secret rotation may keep recovery eligibility only when namespace,
principal and the relevant read/delivery contract remain the same. A different
username or unknown principal is not automatically equivalent. Unsupported
identity checks fail closed. Do not include secret bytes in persisted identities
or use a password hash as a recovery key.

Unchanged, supported recovery identity is necessary but not sufficient for
continuing at the last confirmed checkpoint. For every delivery after that
checkpoint, account for all required targets. Any target that committed OR might
have committed requires reconciliation or verified whole-path replay/idempotency
conditions before resumption, even when the other targets definitely did not
commit and there is no Unknown outcome. The same rule applies to a single target
committed before the source ACK. Otherwise block resume and retain all evidence. Changed or uncertain identity blocks resume while retaining the old
state. Do not automatically reset, copy or rewrite the checkpoint to make an edit
work. A different source/target/transform requires an explicit supported transition
or a separately configured new task/read range; no generic migration platform is
promised. If only future records should reach a new target, state that cutover
scope explicitly rather than claim it received historical rows.

For any shared checkpoint scope (tenant, canonical pipeline, source node and
checkpoint key), admit only one active writer. Reserve ownership before loading
state or doing source I/O and keep it through ACKs and confirmed cleanup.
Different request IDs do not bypass this rule. Reject a second conflicting start;
do not queue/retry it or serialize unrelated tasks. A late callback from a released
owner cannot save state. Independent runs need an explicitly independent scope,
not a copy of an active checkpoint. The existing local single-Engine lock handles
process ownership; this is not a distributed lease service.

Within that owner, checkpoint progress is a monotonic, contiguous confirmation
frontier, not the maximum completed key. Never advance past an earlier delivery
whose required-target/source-confirmation conditions remain pending. Preserve the
existing SQL cursor's rejection of out-of-order ACK and handling of duplicate ACK;
the new ownership and recovery work must not weaken them. A recoverable mode that
cannot maintain this rule must restrict itself to one outstanding delivery rather
than skip a gap. Higher-position target commits before a lower delivery completes
remain after-frontier delivery evidence for the replay gate above. Same-owner late
ACK cannot regress or overwrite a newer frontier; released-owner writes remain
forbidden.

The SQL high-water-mark cursor requires more than an increasing integer primary
key. In the final selected SQL Source result, the cursor must be non-NULL, stable
and unique, with reads, confirmation positions and the resume predicate using the
same strict total order. Preserve the current single signed-integer key/range and
increasing-scan guards. A base-table primary key does not prove uniqueness after a
join/view/query: two result rows with key 101 cannot safely resume using key > 101.
Do not extend cursor eligibility to a selection that cannot establish these
conditions; keep its ordinary bounded read available. No composite-cursor feature
is introduced by this clarification.

Its supported publication contract also guarantees that no record with a key at
or below the confirmed position becomes newly visible later, and that eligible
rows/keys are not retrospectively changed or deleted. Generated/autoincrement keys
and a sorted sample do not prove this. For example, key 102 committed/confirmed
before key 101 becomes visible would skip 101 on a later key > 102 read.

Enable that recovery mode only for an explicit, supported source publication
contract with the documented key/table/selection conditions. A connection test
cannot establish a future commit-order guarantee. Without that guarantee, keep
bounded table/view/query reads available but do not advertise safe cursor resume
or silently enable it. Do not add an unrequested CDC/change-log system as a shortcut.
Real acceptance includes delayed lower-key visibility, a static duplicated cursor
in a joined/view result, and concurrent run attempts, not only sequential restart
with a static fixture.

A source ACK, persisted checkpoint, required target commit and local InFlight
release remain different facts. Stop does not undo writes. Required targets do
not share a transaction and BatchID is not a business idempotency key. Known partial commits and unknown
prior commit/ACK outcomes both require the reconciliation/replay gate above;
a new run ID or upsert name does not make replay safe. Reopened Lookup
may read new dimensions, so neither its resource_version label nor a snapshot ID
proves reproducible historical enrichment.

### Approved continuation clarification, 2026-09-11

Preserve records whose required targets have confirmed commit, including their
original Lookup values. Completing their pending local source confirmation is
not a request to run those records through current CEL/Lookup/Sink logic again.
The owner-approved clarification is recorded in ADR-017. The initial bounded
path retains one source-owned candidate and its prior checkpoint separately in
the existing SQLite store, only after the entire builtin delivery committed,
local confirmation failed, and workers/cleanup joined successfully. It must not
advance the actual checkpoint at that point. A subsequent same-contract Run
validates the actual source namespace/schema and completes that exact checkpoint
before Source.Read or Sink.Write. Native Open may perform its normal query and
metadata initialization; no delivery processing is authorized before confirmation.

Absent evidence, partial/unknown commits, uncertain cleanup, changed identities,
and a process crash before this post-cleanup evidence is persisted remain blocked.
Do not infer a durable per-delivery receipt from aggregate execution counters or
rewrite those counters as a successful old ACK. This bounded continuation adds
no batch-payload journal, automatic retry loop, forced unlock or historical
dimension reconstruction. Implementation and real acceptance status remain in
the existing acceptance matrix, not implied by this approved contract.

## 9. Implemented SQL roles and exact records

A Source currently requires exactly one table or query. Keep guided table/view
projection and advanced parameterized query. Quote identifiers in the domain and
bind typed values; never interpolate parameters. A Sink requires a table.
Insert omits unselected columns to preserve database defaults/generated values.
Update requires selected, present, non-NULL keys and exactly one matching row.
No implicit DDL, truncate, target clearing or retry.

| Catalog ID | Source | Sink modes | Current safe Source preview |
| --- | --- | --- | --- |
| postgres | Table/view or query | insert, update, explicit-key upsert | Local tables and restricted projection views; real PostgreSQL 18.6 slice verified |
| sqlserver | Table/view or query | insert, update | Local tables and restricted projection views; real 17.0.4065.4 slice verified |
| mysql | Table/view or query | insert, update | Local tables and restricted projection views; real 8.4.8 slice verified |
| oracle | Table/view or query, restricted types | Not implemented | Hook wired for restricted local objects; real 11.2.0.4.0 gate BLOCKED |
| opengauss | Not implemented | insert, update; real 6.0.5 Linux x86_64 Catalog/API/DAG, representative exact types, batch rollback and cancellation verified | Not applicable |

This is current scope, not certification of all database versions. PostgreSQL
wire similarity or a database's native upsert does not establish Planx support.

Preserve exact integers/Decimal, temporal kind/known precision, Binary and
missing/NULL/empty/zero distinctions. Unsupported or lossy conversion fails,
rather than using declared schema to justify coercion. Target compatibility uses
the actual post-processor schema and retains per-value write checks. Unknown
precision stays unknown. Keep row/value/batch/time limits, cancellation and
bounded independent cleanup. A post-Scan limit is not proof of bounded driver
wire allocation or process RSS.

## 10. Views, Oracle and the full connector matrix

Every supported SQL Source database, including PostgreSQL, SQL Server, MySQL and
Oracle, must cover table/view discovery, object kind, typed field metadata,
selection, independently bounded preview and real reads. Restricted view hooks
are now wired, but only the scoped real gates above are verified. Unsupported/unsafe view
dependencies, missing permission or unrepresentable selected types fail with
specific safe diagnostics. Readable views do not imply writable Sink views or
new Source/Sink roles. Advanced SQL preview remains a separate explicit capability.

Oracle priority is Database 11g EE 11.2.0.4.0, 64-bit. An accepting version gate
or CMG's .NET Jiahe implementation does not verify the pinned Go driver. Bring
approved isolated authentication/service/SID, exact NUMBER/time, representative
view and selected large-value probes forward alongside the common work.
Do not create a hospital-specific runtime, infer a universal 12g split, or access
clinical production data. Required business fields cannot simply be excluded to
claim compatibility. Enable LOB/other new types only after exact, bounded behavior
is evidenced. Binary-to-text is an explicit reusable encoding operation, not a
default Oracle conversion or CMG's empty-text-to-NULL normalization.

PostgreSQL Source cursor metadata uses the native primary-constraint catalog so
a SELECT-only reader does not need Source write privileges merely to discover
its primary key. The real PostgreSQL 15.15 read-only gate reproduced the old
information-schema visibility failure and verified the repaired builtin Open;
key order and the existing single-column primary-key restriction remain intact.
See [the metadata regression evidence](../planx-engine/docs/evidence/postgres-readonly-cursor-metadata-20260912.md).
This does not clear unsafe history from an earlier failed execution.

Lookup remains one auxiliary processor. Its current database access is PostgreSQL
only, with exact/composite keys, explicit missing/multiple/collision policy,
snapshot and bounded batched-query/TTL-cache modes, cancellation and tenant/resource
isolation. Reuse presentation/operations only where declared; a table field does
not create an absent DiscoverSchema/TestConnection hook.

Retain the complete brief matrix: SQL Server -> Typed Records -> precise CEL ->
PostgreSQL dimension Lookup -> Validate/Filter -> PostgreSQL -> source confirmation;
also PostgreSQL/MySQL sources, SOAP/XML, HTTP JSON, RabbitMQ, CSV and the requested
PostgreSQL/SQL Server/MySQL/openGauss/HTTP/RabbitMQ/CSV targets and genuine external
regressions. Oracle and unavailable vendor environments remain BLOCKED or
UNVERIFIED; another database cannot pass their gates.

## 11. Dependency order and acceptance

Implement the minimal connected path, not a sequence of cosmetic-only screens:

1. Shared resource declarations/snapshots, secure credential storage and trusted
   entry; non-executing draft save, revision binding and durable run intent.
2. Connection-scoped stop/update admission, exclusive recovery writers and
   explicit recovery-eligibility rules; exercise a real shared-connection path.
3. One-time migration and the connection-first workbench with shared exploration,
   table/view capability descriptions and exact current-stage evidence.
4. Real PostgreSQL/SQL Server/MySQL view and full delivery gates; run Oracle risk
   probes as early as its approved environment permits, not after all UI work.
5. Remaining full connector/target matrix, external regressions and reviewed
   removal of replaced entrypoints/assets. No remote archival, push or release.

Unit/double gates cover save-with-zero-external-resource-I/O, incomplete drafts, stale edits causing
no stop/cancel side effects, known partial commits and single-target commit-before-ACK,
revision and
same/different request identities, start/start and start/edit/edit races, old
execution references after edit/delete, independent operations, stop/cleanup
failure, key loss/corruption/restore and secret-free responses/export/logs.
Exercise independent-operation capacity, excess rejection and reservations
retained during blocked cleanup. Credential/configuration protection is not
evidence of supported rollback of execution or delivery state.
Reject untrusted Host on read APIs as well as mutations; cover trusted-entry
forwarded-header boundaries. Preserve contiguous progress when a higher batch
finishes first and a lower one remains pending at crash, including duplicate and
late same-owner ACK.
Include crash-before/after acceptance and connection commit, late callbacks,
credential/principal/source/target/processing changes, and preserved Unknown
delivery states. Real database gates cover precision, view projections, bounds,
cancellation, commit visibility, source confirmation and independent reconciliation.

Update the owning canonical documents and existing ADR-017/index for affected
ADR-010/013 clauses. Keep original decisions, original brief and useful evidence;
do not create another spec per helper or silently rewrite history. Mirror updates
use only the existing synchronization script. Review closure means the design
has no outstanding review findings, not that this remaining implementation is done.
