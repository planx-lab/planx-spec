# Builtin Integration: Connections and SQL

Status: current implementation design and scoped execution evidence, 2026-09-10;
unreleased migration scope clarified by the owner on 2026-10-16.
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
  Environment input is controlled fixture setup, not the public editor or a live
  resolver.
- Accepted executions retain bindingVersion=managed-v1, the saved definition,
  component versions and Connection runtime revisions. Saving a draft does not
  start an execution. Shared SQL cursor writers are fenced; failed/interrupted
  recovery contracts reject blind resume. Checkpoint and replay support remain Source/mode-specific; unsupported
  one-time or third-party contracts do not acquire that support implicitly.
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
- The implementation evidence
  records commands, exact scope, retained failures and distribution, non-SQL
  recovery and full connector gates. Current self-migration scope is section 5.
  Earlier evidence is retained without extending its coverage to the revised managed workflow.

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
work. Current-schema initialization and same-version reopen must retain these
safety properties; do not rewind delivery/recovery history or add a migration or
restore-generation subsystem for a hypothetical future workflow.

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

## 5. Unreleased schema and configuration scope

Owner clarification, 2026-10-16: Planx has no published historical versions.
Migration of Planx's own SQLite schema, stored configuration or old backups is
not a current implementation requirement or acceptance gate. The previous
one-time conversion requirement is superseded for current work. Do not require
the historical file-reference backup or build an upgrade/conversion framework.

Initialize a new store with the current schema and support normal reopening of
that same format. Reject an incompatible existing owned schema without rewriting
it; retain current execution, request, credential and checkpoint evidence.
A missing or wrong credential key still fails closed. These are current-state
safety requirements, independent of historical-version compatibility.

Use the single structured Connection model. The production Store has no legacy
connection table, environment-reference importer or migration editor state.
Reject unsupported development storage before schema/key writes or startup
reconciliation. Current initialization, exact credential persistence and
checkpoint recovery remain required.

Isolated integration fixtures may adapt explicit native connection inputs in
test-only helpers, then use the same Catalog validation and structured Apply
route. They do not add a runtime configuration mode. Remove obsolete old-backup
migration tests from the executable suite; retain prior evidence as history.

Source-to-Sink business-data extraction and transformation remain part of the
approved product scope; they are distinct from migration of Planx's own state.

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
connection. Every mutation and maintenance path follows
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

### Explicit operator-reconciled replay

The owner-approved minimal recovery action
permits one new execution only after current quiescence, same-definition/resource
binding checks and recorded operator reconciliation. The Source owns a pure,
default-unsupported replay assessment. The accepted table-cursor, query-window, complete-result and broker modes
expose their own replay assessment.
Native Source compatibility checks still run. A broker origin consumes remaining
or redelivered messages; it cannot rewind acknowledged history and does not
pretend to have a local checkpoint.
Confirmed positions delimit data replay, not every Source/Open/Read/Close effect:
reconcile all unproven effects from the failed attempt and every required target.
A missing checkpoint means explicitly restarting from the configured origin;
missing historical live identity remains unknown and requires external evidence.
Current active or uncertain leases remain hard blockers. Historical cleanup
uncertainty is retained, with separately recorded evidence of current quiescence.
Keep original FAILED records, unsafe snapshots and checkpoints. The single-use
recovery decision is part of the existing atomic immutable execution snapshot;
no clean gap, separate recovery table, offset editor or generic compensation
framework is introduced. Ordinary Run, unknown commit and pending-confirmation
protection retain their contracts. Only a complete successful delivery/ACK/cleanup
may establish the current clean frontier after explicitly reconciled admission.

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

For a confirmed checkpoint, the two local recovery-state writes around
component cleanup share SQLite with other tasks. Each may spend up to
15 seconds waiting for the resource lock and the writer connection. After
acquiring the lock, an expired wait must stop before starting a transaction.
Each transaction has at most 5 seconds, subject to the caller's earlier
deadline. This is an admission limit, not a guarantee that a mutex waiter
will return immediately. Component Close keeps its separate 5-second limit.
This does not retry a transaction, write, or ACK. If the cleanup fence or
restoration fails, the existing recovery protections still apply.
Without a confirmed frontier the ordinary 5-second finish limit applies.
If the pre-close fence cannot be persisted, do not invoke owner Close.
Cancel the execution, report `cleanup=uncertain` and retain the reservation
until process shutdown. A subsequent Stop cannot bypass the failed fence.
If storage remains unavailable, the last durable clean point still refers
to an idle confirmed window with no subsequent write or Close in progress.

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
or a different database client does not verify the pinned Go driver. Bring
approved isolated authentication/service/SID, exact NUMBER/time, representative
view and selected large-value probes forward alongside the common work.
Do not create a site-specific runtime, infer a universal 12g split, or access
production data. Absence of the approved 11.2.0.4 fixture blocks that
version's compatibility claim; it does not invalidate independently verified
HTTP/SOAP, DAG or other connector scenarios. Required business fields cannot
simply be excluded to claim compatibility. Enable LOB/other new types only after
exact, bounded behavior is evidenced. Binary-to-text is an explicit reusable encoding operation, not a
default Oracle conversion. Preserve the distinction between empty text and NULL.

The owner-authorized 2026-10-16 fix adds bounded Oracle character/binary LOB
collection through the existing SQL domain. Read and preview share one generated
scalar projection through explicitly qualified SYS.DBMS_LOB calls and the existing
rowReader boundary: CLOB/NCLOB become String
and BLOB becomes Binary, with original length evidence in private result columns.
For Oracle 11g SQL scalar compatibility, this implementation caps character LOBs
at 1000 UCS2 units and BLOBs at 2000 bytes, further constrained by max_value_bytes
and existing batch/preview
budgets. Length NULL remains NULL; zero becomes a present, non-NULL empty value.
Oversized or incomplete values fail without truncation or row filtering. This
adds no locator/stream contract, arbitrary chunking, durable Oracle cursor or
new Runtime. Current real acceptance uses the owner's selected 11.2.0.2 XE;
11.2.0.4 compatibility remains unverified.

Oracle read-only transactions retain
one explicit cleanup owner; operation cancellation still interrupts SQL/network
I/O. Only a physically closed independent read-only pool with no other cleanup
failure may accept a single-cause net.ErrClosed rollback. Genuine and joined
failures remain errors; no Sink commit or durable Source ACK semantics change.

SQL Preview preserves primary and cleanup errors separately. An uncertain
cleanup retains its lease and operation budget. A closed transport on its own
does not prove a successful rollback or authorize a retry.

PostgreSQL Source cursor metadata uses the native primary-constraint catalog so
a SELECT-only reader does not need Source write privileges merely to discover
its primary key. The real PostgreSQL 15.15 read-only gate reproduced the old
information-schema visibility failure and verified the repaired builtin Open;
key order and the existing single-column primary-key restriction remain intact.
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
3. Current-schema initialization and the connection-first workbench with shared
   exploration, table/view capability descriptions and exact current-stage evidence.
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

## 12. Existing target tables and optional creation

The ordinary database Sink configuration names an existing target table. Discover
that table's columns, native types, nullability, defaults, generated/identity
rules and relevant unique constraints through the owning SQL domain. Compare
them with the actual post-processor `record.Schema` and selected columns. Report
unmapped required columns, unsupported or narrowing types, missing/NULL policy
and write-mode constraints separately. An insert may omit target columns that
have valid defaults or generated values. Update/upsert keys must be selected,
present and non-NULL; PostgreSQL upsert conflict columns must match a usable
target uniqueness rule. A source primary key is only a mapping suggestion after
projection and transformation, never proof of a target key or a durable source
cursor. Existing target indexes are inspected where relevant; configuration
does not modify them.

Source-owned row identity is separate from target uniqueness. Builtin deliveries
may carry bounded identity-field evidence outside the public business Schema.
Processors derive that evidence in their own domain; unsupported transformations
make it unknown. Runtime only forwards the evidence along the actual DAG. A
protected PostgreSQL keyed write, MySQL update or SQL Server update must select
every identity field and compare the existing row with the incoming identity before updating it, using exact text
equality and explicit NULL semantics. A conflicting identity rolls back that
transaction and cannot be acknowledged. This comparison applies across batches,
windows and executions; a batch-local duplicate check is insufficient. Unknown
identity cannot authorize a protected keyed write. This is a runtime guard, not
a proof from a bounded sample or a special Source-to-Sink adapter.
MySQL identity text currently requires utf8mb4 TEXT or VARCHAR storage and
NULL-safe byte comparison; CHAR and other character sets are refused. Its update
only matches existing rows. Zero or multiple matches roll back the whole batch;
no insert or upsert is implied.
MySQL Sink transactions retain their own native connection through cancellation
and explicit rollback. Operation cancellation uses the same account and the
instance pool's second connection to interrupt only that retained connection's
current query. The five-second cancellation deadline covers both the cancel
request and command completion; a separate five-second deadline bounds rollback
and connection release. Transport closure or a KILL acknowledgement alone is not
rollback proof. Unconfirmed cancellation/cleanup remains a sticky cleanup error;
COMMIT reply errors remain unknown and cannot authorize ACK or checkpoint advance.
SQL Server protected update targets an existing ordinary table whose schema is
stable during the execution. It uses a same-statement base-table guard and direct
`UPDATE ... OUTPUT` without `INTO`; enabled UPDATE triggers are refused by the
server. Exactly one output row is required, but output is not commit evidence:
all result sets, read errors and Close must complete before the batch COMMIT.
NVARCHAR, existing ASCII-only VARCHAR and variable binary identity retain exact
values and lengths; fixed-padding and legacy text/binary storage are refused.
SQL Server native TDS cancellation retains an explicit rollback owner. A five-second
hard transport bound after operation cancellation covers connection acquisition,
handshake, BEGIN, OUTPUT draining and COMMIT; an independent five-second deadline
covers rollback and retained-connection release. Unconfirmed cleanup stays sticky.
Native statements receive ordinary cancellation when the operation deadline
expires, while the domain retains the original deadline error. This avoids the
pinned driver treating a confirmed ATTENTION deadline as a network failure;
actual I/O errors and unconfirmed replies still remain uncertain.
SQL Server upsert and automatic DDL remain unsupported.
The identity-aware write extension is owned by the Sink domain. Current builtin
PostgreSQL keyed writes, MySQL update and SQL Server update use it; ordinary
append/publish Sinks
and the external SPI keep their existing delivery contracts. Forwarding identity fields over the external
wire does not establish a remote target's key-preservation guarantee. A future
builtin keyed Sink must implement the extension before claiming that guarantee.

Target indexes follow the target's write and query workload, not the source
database's index list. A primary/unique constraint may be necessary for the
selected write mode. Additional query indexes need stated filters or ordering
requirements and a review of write/storage cost. Do not invent a universal index
set from column names or a bounded sample. Storage and precision choices are
target-specific: preserve exact Decimal, integer and temporal semantics, and
reject silent narrowing. PostgreSQL/TimescaleDB time-series layouts, partition
columns, chunk/retention policy and secondary indexes require an explicit
target-specific plan and versioned real acceptance; TimescaleDB unique indexes
must include all hypertable partitioning columns.

The approved InfluxDB 1.x Sink uses an existing database, retention policy,
measurement, tag names and typed fields; 1.8.10 is the acceptance target.
The target layout must stay stable during execution. Connection and credentials,
Mapping, DAG delivery and optional source identity protection remain shared.
Timestamp is an exact Int64 Unix nanosecond value; declared tags are nonempty
String/Int64/Uint64, and value fields are exact Int64/Float64/Bool/String.
Unsupported values, missing/NULL selected values and batch-local duplicate native
point keys fail before target writes. Known source identity must enter the complete
native timestamp/tag key; Unknown cannot be downgraded to absent evidence. Inputs
without source-owned identity retain explicitly configured native point writes and
do not gain identity protection. Equal native point keys merge fields and replace
conflicting values; confirmed point count is not net inserted point count.
A complete native write acknowledgement confirms that batch. Partial write, lost
response, timeout or cancellation after submission can leave effects and remain
unknown; the affected delivery is not acknowledged and its checkpoint cannot pass
the last confirmed position. No rollback, automatic replay, DDL or new retry/runtime
framework is implied. Target compatibility and connection probing remain separate
read-only operations; target discovery does not require Source incarnation probes.

The initial InfluxDB 1.x/2.x Source integration reads one explicit, bounded
`[start_ns, end_ns)` window for one measurement and field. Its tenant-bound
Connection owns endpoint and credentials. Source output keeps `time_ns` as exact
Int64 Unix nanoseconds, the measurement and field names, an explicitly typed
value, and the complete configured `tag_*` fields. `tag_keys` must include every
source tag returned by the selected query; it is not a request to discard other
tags. Undeclared tags fail the entire window with an actionable configuration
error before delivery, including in an explicit preview. Optional tags remain
missing when absent; tag keys declared required fail the whole window if absent and may participate
in a non-NULL target key. A complete response is converted before any delivery;
an incomplete or invalid response emits no partial batch. The original one-shot
window mode has no durable cursor. Repeating it is a new read, so target write
mode and uniqueness must make replay behavior explicit.

InfluxDB 1.x `GROUP BY *` may encode an absent tag as an empty string in the
query response. The Source normalizes that representation to missing before
checking required tags or building row identity. Stored tab characters in
present 1.x tag values are part of the exact source identity. An explicit
empty-string tag filter selects that missing-tag case. For an existing SQL target,
selecting a missing `tag_*` column fails before the Sink starts a transaction:
missing is not SQL NULL or an empty string. If the intended target value is
NULL, configure an explicit Mapping `default` operation with a typed NULL
literal for that optional field; present tag values remain unchanged. Omitting
the target column through the Sink's explicit `columns` selection is a separate
user choice for insert; a protected keyed write must retain all source identity
fields. Static schema compatibility alone cannot prove row presence or complete
key preservation.

An optional `window_ns` splits the selected range into fixed-width subwindows.
Each subwindow, including an empty one, is delivered to the required Sink and
advances the source-owned checkpoint only after Sink completion and Source ACK.
The checkpoint binds the tenant, pipeline, source node, Connection identity,
selected source configuration and observed source namespace/principal/schema.
A failed or unknown confirmation does not become success; changing a
checkpointed task's definition is blocked by delivery
history until reconciled. The Source resumes at the last confirmed boundary on
the next admitted run. The selected `end_ns` is part of that bound definition;
editing it does not silently extend a checkpointed capture.

InfluxDB 1.x durable continuation uses ordinary database READ access. It does
not query `SHOW DIAGNOSTICS` or shard groups and does not require an
administrator to supply incarnation evidence. Its Connection declares an optional,
non-secret `source_instance`, displayed as **Source data version** / **源数据版本标识**
only for 1.x. Connection creation, connection testing, one-shot reads and Sink
use do not require it; actual 1.x persistent-window Validate/Open requires a
nonempty value. Keep it for normal source restarts and retention expiry; change
it when source data is replaced or rebuilt. The field's help is: “Keep for normal
restarts; change when source data is replaced or rebuilt.”

The checkpoint binding combines that operator-maintained value with the existing
Connection identity, configured database/retention policy, selected measurement's
actual field type and tag-key set, and effective anonymous or authenticated Basic
principal. The Source still reads field/tag metadata with READ access at Open,
before and after each read, and before ACK/resume. A normal source process restart
or retention expiry may continue with the same value when the selected schema
remains readable and unchanged. An absent selected measurement/field, unreadable
metadata or changed field/tag schema blocks confirmation/resume; an empty time
window inside an existing measurement remains confirmable. A changed value,
Connection binding or observed schema rejects the old checkpoint without clearing
or migrating it. The value affects checkpoint continuation only: business output,
WriteIdentity and target Mapping stay unchanged.

Each 1.x observation requests field and tag keys together. The first GET
checks anonymous visibility. A 401 here is expected for a protected database.
The second GET uses the configured account. If both return metadata they
must agree. Each window checks before and after reading and checks again
before saving progress, since a target transaction may outlive a change of
source. A successful target commit proves only the write. A failed check
does not undo the write or advance the checkpoint. Do not replay the write
to repair the check.

For windowed 1.x Sources in the same Engine catalog, space outbound request
starts to the same host and port at least 4 ms apart (up to 250 starts/s).
The budget covers the probe, metadata including retries, and data reads.
Only request admission waits. Network I/O, processing and commits still
run concurrently. Waiting consumes the original request deadline and honors
cancellation. Keep only timing state while readers overlap. Never share
credentials, responses or progress. Single reads, discovery, writes and 2.x
are unchanged. Different aliases and separate engines have independent
budgets. Size windows so the available rate can keep up with published data.

During a 1.x observation, each failed metadata GET may be repeated once on
a transient failure before receiving headers or HTTP 408, 429, 502, 503 or 504. Both attempts
and the wait share the original request deadline and caller cancellation.
Respect Retry-After or stop if it exceeds the short wait budget. Never retry
invalid credentials, inconsistent metadata, changed identity, malformed or
oversized responses, a cancelled read, a write or a checkpoint save through
this path. Report the execution stage and a fixed diagnostic identifying the
failed check and failure class without request data or credentials.

InfluxDB 1.x exposes no reliable database incarnation ID through ordinary READ
access. A same-name replacement or rebuild that preserves schema and principal
cannot be detected automatically when the operator leaves `source_instance`
unchanged. This is an explicit source-data version contract, not automatic
replacement detection or lossless CDC.

This mode requires a trusted fixed single-instance endpoint: metadata and data
requests must reach the same source instance. An HTTP reverse proxy that splits
metadata and SELECT requests between instances, load-balanced replicas or a
server that misreports identity is outside this recovery guarantee. The connector
cannot infer HTTP routing topology from a URL. Configuration descriptions state
this prerequisite; the real acceptance uses a direct dedicated loopback instance.

New 1.x source nodes use the complete point from the selected measurement.
The saved `field_types` map and `tag_keys` come from metadata discovery. A read
returns one record with `time_ns`, `measurement`, typed `field_*` columns and
`tag_*` columns. A field absent on a point stays Missing, including when a shard
omits that column. Whole-point reads require the same field/type and tag-key
inventory before and after a window. Ambiguous field types, extra or changed
keys, and incomplete responses fail the window. The durable namespace witness
also binds this inventory at confirmation and restart. Write identity uses
nanosecond time, measurement and all tags, with the existing rules for optional
tags. Selecting a target with nullable payload columns may require explicit
Mapping defaults to write SQL NULLs. Existing explicit `field` and `value_kind`
projections retain their output and checkpoint binding.

InfluxDB 2.x keeps its existing one-shot and durable-window behavior: observe the
selected bucket and current user with the required read permissions, and validate
the complete returned structure of each window. A bucket ID alone is insufficient;
this change adds no `source_instance` field or new permission requirement to 2.x.
Only hashes of non-secret observed evidence enter the checkpoint fingerprint;
passwords and API tokens do not. Checkpoint payload version 2 retains the old
checkpoint scope key so version 1 state is rejected for explicit reconciliation,
never silently ignored or reset. Neither version claims lossless CDC or automatic
recovery through source replacement.

For a serial builtin delivery path whose every component declares no delivery
effects outside Sink Write, a completed subwindow may establish a durable clean
frontier while its execution is still active. The full required Sink set must
have confirmed, the source-owned checkpoint candidate must match the persisted
ACK, and no pending confirmation may remain. Before any later Sink Write, the
same recovery scopes must be durably fenced unsafe again. A crash between a
confirmed frontier and the next write can resume that frontier; a crash during
an unconfirmed write or ACK remains blocked or follows the existing pending
confirmation protocol. At execution teardown, the frontier is fenced unsafe
before owner Close and restored clean only after every owner joins successfully;
uncertain cleanup or a process exit during Close stays blocked. This transition
is not inferred from counters, source query results or an idempotent upsert
label. Components without the no-effects guarantee do not gain this transition.

With `follow=true`, the Source continues beyond the initial `end_ns` in
fixed-width windows after each window end passes `now - settle_delay_ns`. It
polls at `poll_interval_ms` and normally completes after
`max_windows_per_run` confirmed windows; another explicit run resumes from the
checkpoint. These are Source-owned query intervals, not a generic scheduler.
The user must choose a settlement delay longer than the source's maximum late
publication time. InfluxDB's query API does not enforce that promise; writes
arriving after a window is checkpointed may be missed. An interrupted run may
resume from its durably confirmed frontier under the conditions above; an
unconfirmed write, ACK or cleanup still requires the existing recovery gate.
Tasks with separate identities may read different measurements or disjoint
ranges of one measurement concurrently. They own independent checkpoints.
Do not use a shared target without defining how overlapping writes are handled.
Automatic running repeats successful rounds after the configured interval
(10 to 86,400 seconds). It preserves the configured end unless follow is
enabled. Restart may continue an authorized waiting task with unchanged
bindings and a safe checkpoint. Failed or uncertain executions need review.

The independent Source preview reads only when the complete selected initial
window fits its smaller row/byte limits; an oversized window reports a limit
error rather than presenting a truncated result as complete evidence.

Source output derivation reports the configured typed columns without reading
InfluxDB. InfluxDB 1.x also supports live metadata through the existing discovery
route. A Connection reference lists measurements. A reference and a measurement
name return its field and tag columns. A bounded preview separately reads values.
An Influx connection probe confirms endpoint health and version only; it does
not prove credentials, database/bucket access or permission to read source data.

For an existing TimescaleDB hypertable that must retain nanoseconds, use an
integer `BIGINT` time dimension corresponding to `time_ns`; a PostgreSQL
`TIMESTAMPTZ` column has insufficient fractional precision for arbitrary
nanoseconds. The user selects that existing table, its actual columns and
write mode. Upsert requires a usable unique constraint that includes every
hypertable partitioning column and matches the Sink's explicit `conflict_keys`.
The source schema does not infer chunk size, retention, compression or query
indexes. Exact value-kind compatibility and target metadata must be checked
before execution; a synthetic SQL transaction test is not TimescaleDB delivery
acceptance. See the [Timescale integer-time guidance](https://docs.timescale.com/use-timescale/latest/continuous-aggregates/time/)
and [hypertable unique-index rules](https://docs.timescale.com/use-timescale/latest/hypertables/hypertables-and-unique-indexes/).

Auto-create is a separate, optional SQL Sink capability. It applies only when
the user chooses "Create new table" instead of the default existing-table mode.
The Sink domain generates a read-only plan from a sufficiently determined
post-processor schema, the user-selected target name, write mode, applicable
key and index choices, and actual driver/version capabilities. The plan shows
exact DDL, column types/nullability, constraints, indexes, target identity and
unresolved choices. Only a plan with no blocking choices can be confirmed and
applied. Unknown field presence can lead to a nullable column; a NOT NULL
column needs a demonstrated presence guarantee, target default or explicit
runtime enforcement. Unknown type or precision cannot become a guessed exact
mapping. No Source-to-Sink pair owns special creation logic, and ordinary
Processors never execute DDL.

Applying the plan requires the target account's DDL permission, explicit user
authorization and a modal second confirmation of that same bound plan. The
control plane binds tenant, pipeline/configuration revision, Connection identity
and version, target identity and plan fingerprint; it rechecks current target
state immediately before applying. The Sink owns dialect-specific DDL and
read-back verification. A lost response or partial resource creation retains
its actual outcome for inspection; do not blindly retry or silently delete
created objects. Saving, previewing and ordinary Run never call this operation.
The create authorization does not authorize ALTER, TRUNCATE, DROP or data
deletion. A changed mapping, Connection or target state invalidates the plan.

Table creation settles only target resource preparation. Source snapshot/cursor
eligibility, target insert/update/upsert effects, replay identity, target commit,
source ACK and checkpoint recovery retain their independent contracts. A
structurally compatible table does not establish safe replay or complete sync.
The current SQL Sink has no production target DDL operation; auto-create and
richer target metadata presentation remain design and acceptance requirements.
The PostgreSQL static compatibility check now inspects usable unique indexes
for explicit-key upsert. The isolated real TimescaleDB fixture verifies refusal
when the selected existing hypertable has no matching arbiter, then successful
delivery after the fixture adds the required unique constraint.
Acceptance must cover the default existing-table path without DDL; required,
defaulted and generated columns; key and uniqueness mismatches; exact-type
failures; and stale target metadata. Creation gates must cover missing DDL
privilege, declined confirmation, plan edits, a table appearing before apply,
partial creation, lost responses and read-back mismatch. A successful creation
test does not replace the separate delivery and recovery gates above.

## 13. Raw-to-standard processing with existing tables


Raw capture and standardization are ordinary pipeline composition. A deployment
may use two saved pipelines, `source -> raw table` and `raw table -> processors
-> standard table`, so that durable source evidence can be replayed while the
mapping evolves. A source that already emits suitable structured records may
feed the same processors directly. Neither topology creates a special runtime
mode, and both use user-selected existing target tables by default. Optional
target creation remains governed by section 12 and is outside this capability.

Each owner has one bounded responsibility:

- the SQL Source owns source-row discovery, validation of the declared ordered
  append-only cursor, resume tokens and checkpoint candidates;
- the JSON Expand processor owns strict bounded JSON parsing, deterministic
  child paths, preservation of an exact raw-value hash and one-to-many record
  derivation;
- Mapping, Lookup and Validate own explicitly configured field conversion,
  dictionary enrichment and output constraints;
- the SQL Sink owns binding fields to the selected existing table, target-side
  validation and commit outcome; and
- the Runtime coordinates the static DAG, delivery confirmations, ACK and
  checkpoint transitions without interpreting SQL cursors, JSON paths or a
  domain standard model.

For an incremental SQL source, `cursor_columns` is an additive alternative to
the singular `cursor_column`. The configured columns must be two through
eight distinct selected, non-null signed `Int64` fields, and their set must equal
the table's complete primary-key column set. Set equality establishes row
uniqueness while configuration order establishes lexicographic traversal. The
source uses an exclusive tuple frontier, orders by every configured column and
stores every cursor value exactly as a decimal integer. The owner must still
assert `cursor_publication=ordered_append_only`; key metadata alone cannot prove
publication order. A late or backfilled row whose tuple sorts at or before an
already confirmed frontier can be missed. This is a bounded polling cursor, not
change data capture.

### Explicit initial SQL cursor boundary (approved 2026-10-22)

PostgreSQL, SQL Server and MySQL table cursor Sources accept optional
`cursor_start_after`: an array of canonical signed decimal Int64 strings in
configured cursor-column order. Its length must equal the complete cursor key;
the boundary is exclusive and composite keys use the existing lexicographic order.
This does not extend cursor eligibility, the ordered-append-only contract, or
Oracle/query/view recovery. Missing configuration preserves the full initial scan.

Only a Source without a stored checkpoint uses this configured lower bound.
Open, configuration and empty reads must not persist it as an acknowledged
checkpoint. A compatible checkpoint remains authoritative; adding or changing
the configured boundary changes the bound definition and cannot overwrite,
reset or bypass an incompatible checkpoint or unsafe evidence. Omitted new
configuration preserves the existing fingerprint bytes. Explicit bounds are
included in the cursor identity and validated against native key ranges before
business reads. Values remain strings in configuration and the Designer; native
query parameters use exact signed Int64 values through the existing SQL binder.

Replay reports the configured boundary as `configured_start`, distinct from
`checkpoint`; it grants no effects, identity, cleanup or automatic recovery proof.
Saving remains non-executing and the existing run confirmation presents the
excluded history. There is no automatic MAX, arbitrary WHERE, upper bound,
CDC, new scheduler or new persistence table in this slice.

PostgreSQL, SQL Server and MySQL table Sources support optional native `follow` reading.
It requires the existing complete signed-integer primary-key cursor and explicit
`ordered_append_only` publication contract. `poll_interval_ms` is 10-60000 and
`max_polls_per_run` is 1-10000; both are required when follow is enabled and
rejected when it is disabled. The initial query counts as the first poll, including
an empty result. Empty polls wait without emitting or acknowledging synthetic
deliveries. After a result is exhausted and all its deliveries are confirmed,
the same Source queries strictly after the confirmed frontier on its retained
connection. PostgreSQL holds a bounded read-only transaction and ACCESS SHARE
relation lock through metadata inspection and result consumption. SQL Server
uses a READ COMMITTED transaction plus one unordered `TOP (1)` cursor-column
read with `REPEATABLEREAD,ROWLOCK`: the retained intent lock protects metadata
without retaining every data row or locking the whole table. The driver does
not support ReadOnly transactions; only generated SELECTs are executed. Native
hints that the table/index cannot support fail rather than being dropped. MySQL
follow requires an InnoDB base table and an explicit read-only READ COMMITTED
transaction. Metadata checks reuse that same retained transaction, including
engine, schema and key checks; idle query rounds do not create extra connections.
A bounded ordinary table read acquires native metadata protection
before the first and every subsequent engine/schema/key check; protection lasts
through result consumption. All owners roll back before waiting. SQL Server and
MySQL follow own tracked transports,
bounded by each query and the independent cleanup deadline; no dial-time
absolute timeout is retained across polls. The cleanup deadline covers
Rows.Close and rollback writes/responses. Cleanup uncertainty stays an error. Every query has its own timeout; idle waits use execution cancellation.
The query deadline remains active until EOF is observed. For a full batch whose
EOF has not yet been read, downstream processing and ACK time count toward that
same deadline.
Namespace, selected schema and primary-key changes fail closed. Query failure,
cancel and checkpoint persistence errors do not trigger retries or reset progress.
The limit ends the execution normally. A SQL Server table cursor can pick
up ordered appends on the next authorized round even without follow. Existing
rows edited behind that cursor require a different selection contract such
as a query window with protected writes. The same automatic interval and
restart rules apply as for windowed collection. Preview remains a separate,
bounded one-time read with no ACK/checkpoint changes. Oracle does not
advertise follow. This adds no scheduler or alternative DAG/recovery state.

Correctness does not make an arbitrary cursor order efficient. The source owner
should provide a B-tree index whose leading columns match `cursor_columns` in
the configured order. When that order differs from the primary-key definition,
the additional index avoids repeated full scans or sorts; Planx reports the
configuration but does not create or infer the index. Selected payload columns
may be included only after measuring database-specific read and write cost.
For PostgreSQL, the Source uses a row comparison such as
`(key_a,key_b) > ($1,$2)` so a matching composite B-tree can serve the frontier
and ordering directly. MySQL and SQL Server retain the portable expanded
lexicographic predicate required by their connector contracts.

An existing relational target should store source integer nanoseconds as a
signed 64-bit integer when exact nanoseconds are required; a microsecond
database timestamp cannot replace that lineage value. Exact homogeneous JSON
numbers should use a declared `numeric(precision,scale)` that accepts every
configured value, while heterogeneous or uninterpreted values remain strings
until an explicit Mapping converts them. A raw SHA-256 is 32 binary bytes, and
the deterministic JSON path is text. A replay key normally contains the full
source primary key plus the child path. On a Timescale hypertable every unique
index must also satisfy its partition-dimension rules, so the retained source
time commonly participates in that key. Query-specific secondary indexes, the
hypertable time dimension and chunk interval remain target administration
choices based on measured access patterns and ingestion volume; Planx does not
infer them from sample rows. When multiple source namespaces share one target,
the target key also needs an explicitly mapped stable namespace or dataset
field; field names alone do not make identities global across source tables.

One raw row can produce many target rows. Capacity planning must therefore use
measured expansion ratio as well as source-row rate. `max_rows`, `max_bytes`,
`max_json_bytes` and `max_depth` bound each execution batch, but they do not
predict retained target size, index amplification or Timescale chunk growth.
JSON decoding also stops before retaining more than 1,048,576 value/container
nodes for one source value, independently of output cardinality.

The PostgreSQL Sink executes one statement per input row by default. An operator
may explicitly set `statement_batch_rows` from 2 through 1,000, no greater than
`batch_rows`, for PostgreSQL `insert` or `upsert`. The Sink then emits bounded
multi-row statements while retaining one transaction for the delivery. It also
splits a statement before a repeated conflict key, the 65,535-parameter limit
or eight MiB of converted parameter values. This option changes statement-level
trigger behavior because a statement trigger runs once for each generated SQL
statement rather than once for each input row. Targets whose comparison rules,
including collations, equate different parameter encodings must keep the
default value of one; a database rejection rolls back the complete delivery.

SQL Server insert also supports this existing option with default one. Opt-in
2–1,000 uses an existing ordinary table with stable schema and no enabled INSERT
triggers. Omitted columns retain SQL default/generated-value semantics; volatile
defaults and generated values need not match row-by-row evaluation or input order.
It emits direct `INSERT ... OUTPUT 1` from bounded VALUES and checks the
ordinary-table guard in the same statement. Every native output must match the
chunk row count; late reads, extra result sets and Close errors prevent COMMIT.
The complete delivery still uses one transaction and one source confirmation.

SQL Server chunks are capped at 2,000 business parameters and eight MiB of
converted values. Text, including converted decimal/date/UUID parameters, counts
two bytes per UTF-16 unit; binary counts its length and other scalars use a
conservative fixed allowance. Oversized single rows fail without truncation.
SQL/parameter metadata are bounded by parameter/row counts separately from this
value-byte estimate. Native connection/transaction/cleanup ownership is selected
from configuration even for single-row deliveries or tails. Default insert,
protected update, Unknown COMMIT, ACK and checkpoints retain their existing
semantics. This option does not add upsert, BulkCopy, automatic DDL or retry.

The derived write identity is the source row's complete primary key followed by
the JSON child path. JSON expansion may preserve that identity only when every
input identity field remains unchanged and the configured path field is always
present and deterministic. Lookup preserves a known identity only when it does
not overwrite an identity field. Any processor that can change or remove an
identity field must transform it exactly or mark it unknown. The Sink retains
its existing rule that keyed replay is unavailable when identity is unknown.

Domain dictionaries, metric identities, unit conversions and the definition of
the standard model remain configuration or an external domain authority. JSON
member names and samples do not prove those semantics. A structural acceptance
fixture may show that records reach an existing standard-shaped table while
preserving lineage; it must not claim that the fixture establishes an approved
clinical or industry standard.

## 14. HTTP/SOAP bounded time-window continuation

The existing read-only complete-enumeration Source may opt into `query_window`.
The endpoint contract must honor a fixed `[lower, upper)` updated-time range,
complete stable pagination and unique, non-reused source keys. Each execution
starts its pagination anew within that range. A successful window advances only
after every page and required Sink has completed and the terminal Source delivery
is acknowledged through the existing checkpoint store. Empty windows follow the
same confirmation path. Failure before confirmation retains the previous
frontier. A checkpoint save with an unknown outcome may have persisted either
the previous position or its candidate; retain the pending confirmation and
existing operator recovery rules without overwriting or blindly retrying it.

Bounds are UTC RFC3339 strings aligned to a declared fractional-second precision.
The first lower bound is configured; subsequent windows start from the confirmed
frontier minus a bounded lookback, clamped to the configured start. The upper
bound is at most one configured step ahead and no later than now minus the
settling delay. The Source binds query parameters, existing JSON string leaves,
or SOAP arguments; it does not interpolate SQL/expressions or infer a vendor
change token. Opaque next-URL pagination and redirects are refused in this mode.
The account/endpoint must satisfy the declared update and lateness contract;
unchanged update timestamps, deletions and unbounded late publication are outside
the polling guarantee. Repeated writes still require the existing protected
PostgreSQL upsert path. This scope text is not implementation or acceptance proof.


## 15. Current continuous Source additions

Oracle may use the existing SQL `query_window` under the explicit complete,
read-only selection contract. Lower and upper parameters retain their native
DateTime/Timestamp kinds and declared precision 0–9. Capture the execution bound
before starting the read-only snapshot. Observe the database, session user and
schema through `SYS_CONTEXT` on the retained connection; no V$ grant is required.
Reuse `sql.query_window.v1`, terminal confirmation and existing operator recovery.
This does not add an Oracle primary-key follow mode. Current native acceptance
uses the authorized XE 11.2.0.2 fixture, not 11.2.0.4 certification.

CSV `read_contract=append_only` reads one regular, confined file with stable,
unique, non-reused keys and protected repeatable target writes. Complete logical
records require a final newline. Byte/row limits apply to each round; an oversized
first pending record fails. `csv.append.v1` binds file identity and exact bounded
sample ranges. Recheck those ranges, observed length and the confined pathname
before confirming a new position. Prior history must remain unchanged under the
publisher contract; sampled evidence is not a full historical edit detector.
Only all-data-ACK plus terminal ACK saves a changed candidate. An unchanged,
zero-record round rechecks its evidence and returns EOF without delivery, ACK or
save. File growth containing an unpublished tail still changes the observed
length and requires confirmation. No artificial sequence value bypasses the
existing unchanged-frontier protection. Rotation and copytruncate are unsupported;
the existing published-snapshot mode remains distinct.

RabbitMQ supports existing classic/quorum queues whose consumer ACK removes
messages. `stream`, `poll` and `bounded` select consumption modes, not queue types;
`stream` means continuous consumption through normal idle periods. Native
RabbitMQ Streams are unsupported: reopening without a persisted stream offset
can skip messages, and consumer ACK does not remove their history. An observed
`x-stream-offset` header is rejected before decoding, delivery registration or
ACK. This guard cannot identify a quiet Stream at startup; operators must verify
the configured queue type. No management API, topology permission or offset
state is introduced. See the [official Stream consumption contract](https://www.rabbitmq.com/docs/4.2/streams#consuming).

Poll ends one round at its message cap or own idle timeout,
then uses the existing task automatic-running interval. Idle EOF keeps the
channel alive for outstanding target commits and source ACKs. Cancellation,
parent deadline, disconnect, malformed data and unknown ACK outcomes remain
failures. Bounded retains exact-count semantics and fails on idle timeout.
Queue progress belongs to broker ACKs; `rabbitmq.consumer.v1` is a recovery scope,
not a local offset. Recovery reports and the UI identify broker remaining or
redelivered messages, retain unknown historical identity and preserve explicit
operator reconciliation. There is no new automatic reconnect or retry framework.

<a id="complete-delivery"></a>
## 16. Completed read publication (ADR-021)

The ADR-021 repeated INSERT path is an explicitly bound, isolated execution
dataset. The SQL Source requires `read_contract=complete_read_only_reenumeration`,
a stable namespace, complete unique key fields and no cursor, follow or
`query_window`. A resource assessment key alone does not imply progress.
The normal key and row limits apply across batches. A late duplicate, timeout
or limit excess fails the run. Only the configured result is covered. The
operator must check consistent read isolation and match the scope declaration
to the actual selection. Never infer completeness from a page, recent window,
mutable filter, row counts alone or an undeclared ordinary query.

`processors/json-pack` emits one String object per input row in configured
`fields` order, plus explicitly retained fields. The schema must declare each
selection. Absent row values are omitted, NULL becomes JSON null and present
scalars become escaped strings. Preserve text whitespace, integer and Decimal
precision, declared fractional precision and civil time. Encode binary as
base64. Typed UUIDs use canonical lowercase text in JSON. Optional
`uuid_format=lowercase` also converts retained UUIDs to String. No guessing
from arbitrary text. Reject invalid UTF-8, nested selections, name collisions
and byte overflow. A lost or transformed key invalidates keyed-write evidence.
No token, namespace or execution metadata is implicitly added to the object.

The PostgreSQL Sink uses `write_mode=insert` and `on_complete_insert` with
a distinct existing `table`, mandatory `batch_id_column` on both tables and
an ordered `columns` list. Each entry names a `column`, a destination
`scope` (default `completion`, or `detail` / `both`) and either a literal
String `value` or a `from` binding. The bindings are `execution_id` (String),
`started_at` (UTC Timestamp), `committed_rows` (Int64, required once on the
receipt) and `completed_at` (UTC Timestamp at attempted publication). The
last two are receipt-only. Timestamps have microsecond precision. Sink-owned
fields cannot shadow incoming detail fields. Explicit detail column selection
covers incoming fields only. Validate both targets with their effective
schemas, including on empty input. Require an existing usable unique key on
the receipt that contains the batch ID and only supplied non-null columns.
Use bound parameters, the same managed Connection and existing byte, row,
statement, timeout and ownership bounds. Require each INSERT to affect exactly
its requested row count before commit. Successful detail transactions alone
advance the counter. A zero count is a valid completed read.

A receiver must pair rows and receipt by the same execution ID and scope,
check counts, and separately verify keys and scope before acting on absence.
Do not infer gaps from database sequence values. Do not retry an uncertain
receipt. No extra SQLite state, cross-run deduplication or delete processing.
See [ADR-021](adr/021-complete-read-delivery.md) for lifecycle and recovery.

<a id="window-publication"></a>
## 17. Window publication and receipt verification (ADR-022)

[ADR-022](adr/022-window-publication.md) permits a SQL Server complete query
with a bounded `query_window` in the linear publication path of section 16.
Require one result set. Keep all key, limit and binding checks. Recovery that
only confirms a checkpoint checks the live schema by binding the proposed upper
bound to both ends of the original half-open query. It must not read the next
window. No due window means no publication.
A completed empty window publishes zero. Confirm the receipt before saving
the terminal checkpoint. The existing pending confirmation storage carries a
distinct publication state. Preserve original and proposed checkpoints, batch,
counts, precise range, complete contract and connection versions until success.

Optional `on_complete_insert.verify_function` is a trusted, schema-qualified
PostgreSQL function. Use two ASCII identifiers, each beginning with a letter
or underscore, followed by letters, underscores or digits, at most 63 bytes.
System schemas are excluded. Its exact parameters are the original batch ID (text),
expected detail count (bigint) and static receipt bindings (jsonb object of
string values, including both-table bindings, excluding detail-only and
generated values). Grant the writing role execution only on this restricted
STABLE function. Revoke PUBLIC execution. Neither the function nor the schema
may be controlled by the writer. The owner must isolate the search path,
authorize the caller's dataset and verify a unique matching receipt, scope
and actual detail count, including zero. Keep evidence through outages.
Invoke with bound parameters under a bounded read-only transaction against
the primary. Only one boolean true verifies the original publication. Neither
absence nor an error authorizes a retry. No general table read is required.
Omit the function to require operator verification on ambiguity.
