# ADR-017: Builtin-only official integration and typed delivery

**Status:** ACCEPTED
**Date:** 2026-09-08
**Deciders:** Project owner, through the approved implementation brief
**Supersedes:** ADR-015; the process-only, opaque-only and unconditional delivery provisions of ADR-004/005/006/007/011/016
**Preserves:** One static DAG, one main Source, required terminal Sinks, ordered edges, external protocol/SDK/template and tenant isolation

## Context

The owner approved [the complete implementation brief](../plans/Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md). The previous process-only architecture, deferred builtin mode, opaque-only business data and unconditional at-least-once claims conflict with this scope. Historical decisions remain recorded; their original statements are not evidence of implementation. The M0 plan records current source and execution evidence separately.

## Decision

1. PostgreSQL, SQL Server, CSV and standard record processors become trusted static Engine components, with builtin-only implementations. Further sources and targets follow the brief's complete matrix. Generic Executor code does not know database names, SQL dialects, field expressions or component algorithms.
2. Extend the existing registry into the single Component Catalog. Builtin descriptors and factories register locally without connecting resources. External descriptors still use Discovery. Reject duplicate IDs, preserve `plugin_id`/`component_id` references and use the existing Resolver and DAG Runtime for both paths. No fake remote objects or loopback RPC for builtin.
3. A public, transport-independent typed-data package in the Go SDK owns Schema, Field, Value, Record and Batch contracts. Engine may import this public contract, never SDK internals. Drivers, CEL, Lookup and domain algorithms remain Engine-internal. Runtime identity and source-delivery ownership are not business fields. External encoding happens only at the adapter boundary.
4. Preserve signed/unsigned integers, exact Decimal with precision/scale, floating point, Boolean, string, binary, UUID, Date, local DateTime, absolute Timestamp and bounded List/Struct. Missing, NULL, empty and zero are distinct. Reject unsupported or inexact conversions. Shared input is read-only; processors produce independent output. An empty batch retains schema and completion identity and is not EOF.
5. Use pinned CEL-Go with one host contract. Compile/check at initialization and bound expression size/cost and input/output. Decimal arithmetic uses an established exact library; mixed arithmetic, division scale/rounding and inexact results must be explicit. Expressions never access credentials, databases, network, filesystem or source confirmation tokens.
6. Use row-oriented typed records as the implementation candidate, not a declared performance winner. Compare Arrow on the same real database -> mapping/Decimal -> Lookup -> PostgreSQL slice. Record raw semantic, lifetime, throughput, allocation, memory and GC evidence before deciding the production physical baseline. An unavailable comparison is UNVERIFIED, not an invented result.
7. Lookup is an auxiliary resource, not a second main Source. Implement bounded execution snapshots and deduplicated parameterized batched queries with bounded TTL caches. Define exact/composite keys, missing/multiple matches, collision policy, tenant/resource-version isolation and cancellation. Refresh is atomic at batch boundaries. A snapshot ID alone does not provide recoverability.
8. Runtime tracks source delivery, runtime batches, required sink outcomes, source acknowledgment/checkpoint persistence and local resource release separately. Confirm a source delivery only after all its batches and required sinks have completed their commit contracts. A commit/ACK with unknown outcome remains unknown. Cleanup releases local resources without reporting source success. Duplicate completion/release is an error, not a silent counter adjustment.
9. Required sinks do not form an atomic transaction. BatchID is execution-local, not a stable business idempotency key. Guarantees derive from verified source replay/checkpoint and sink commit/idempotency capabilities; neither an ACK RPC nor an upsert name proves at-least-once/exactly-once. Persist supported cursor recovery locally using the existing SQLite storage; do not introduce distributed infrastructure.
10. WaitAll is completion coordination; record append requires compatible schemas and preserves declared input-edge order. Lookup is keyed enrichment. Opaque concatenation and positional zipping are not record merge. Intermediate Merge cleanup cannot release source InFlight ownership.
11. Bound records, batches, execution/aggregate bytes, edges, merges, connections, Lookup and operation waits. All blocking operations are cancellable. Use an independent bounded cleanup context after producers/tasks stop. Scope connections and secrets by tenant, identity and resource version. Connection tests are explicit bounded actions, separate from catalog availability.
12. Reuse the existing API, SQLite stores, OTel and Designer. Report attempted, committed and acknowledged separately; no sensitive or unbounded default metric labels. UI configuration/preview must preserve exact numbers and time semantics. No login/IdP, marketplace, general workflow, arbitrary script runtime or unrequested distributed services.

## Consequences and migration

The task expressly authorizes the necessary previously frozen internal/public-contract changes and synchronized consumers/tests. This is not permission to erase unrelated local changes. Canonical rules and applicable repo locks are amended before implementation; workspace mirrors are mechanically synchronized. Component-domain configuration validation is allowed in Engine, while API/Resolver/Executor remain opaque to component business configuration.

Migrate business code, tests, schemas, examples and licenses together. After the replacement is verified, retire official external wrappers and duplicate release/build prerequisites. Preserve external regression fixtures. Review local obsolete artifacts/repositories before final cleanup; remote archival, push/release and production data changes remain owner operations. The original brief is kept byte-for-byte with SHA-256 `e10ffbb3f01e277b80e50db4065da13008d32089652de79cbf0ebaed2112cf13`.

Acceptance is the full M0-M7 matrix in the brief, including SQL Server, Oracle 10g views, SOAP/XML, HTTP JSON, RabbitMQ, CSV, PostgreSQL/MySQL sources and all requested targets. Real connector compatibility needs real isolated environment evidence. A passing build, mock suite or frozen document cannot close the matrix. Environment gaps block only their dependent checks.

## References

- [ADR-015 historical runtime modes](015-runtime-modes-external-grpc-not-universal-dataplane.md)
- [ADR-016 required sink completion](016-multi-sink-completion-ack.md)
- [Original approved brief](../plans/Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md)

## Evidence-backed physical representation decision, 2026-09-09

The production baseline for this milestone remains the public typed-row data
contract and row-based builtin path. The measured per-component Arrow bridge is
not adopted. This resolves the earlier measurement gate; it does not replace the
approved Typed Records semantics or establish a universal Arrow performance claim.

The isolated benchmark used the actual PostgreSQL and SQL Server Sources,
Decimal(38,18) CEL mapping, composite PostgreSQL snapshot Lookup, Validate/Filter,
and real PostgreSQL commits. Both the 8-row/batch-3 and 4096-row/batch-128 workloads
passed full independent SQL reconciliation. Every expanded chain produced 4096
source rows, 3584 committed rows and 32 source confirmations; the complete output
hash was identical across carriers and databases. Twenty-four independent measured
processes each ran exactly one selected benchmark, after correcting and retaining
the earlier selector defect.

At 4096 rows, median whole-chain times were 847.851 ms (row) versus 884.066 ms
(Arrow) for PostgreSQL input, and 999.770 ms versus 1034.485 ms for SQL Server.
The bridge added about 59.23 MB and 1.02 million allocations per chain, with roughly
40-43 ms in representation conversion. Arrays/slices were real in-memory Arrow,
not an IPC/JSON benchmark. Existing components remained row-based, so this result
does not predict an Arrow-native or vectorized redesign. The slice covers only
its explicitly supported physical types, not every public record kind.

Evidence and all raw samples are retained in
[the corrected report](../../planx-engine/benchmarks/typed-records/RESULTS-final-2026-09-08.md)
and [raw execution log](../../planx-engine/benchmarks/typed-records/results-corrected-2026-09-08.txt).
Client heap sampling, OS RSS, database-server exclusions, component costs, sample
count and overlapping memory ranges are explicitly distinguished there. All
experimental Arrow/gRPC/SQLite dependency selections remain in the nested
benchmark module and do not upgrade production dependencies.

## 2026-09-09 temporal precision metadata refinement

The real source-preview and target-compatibility integration exposed a missing
piece of the approved typed contract: DateTime/Timestamp values preserve
nanoseconds, but their Schema has no fractional-second precision metadata.
Consequently a known microsecond source cannot establish static compatibility
with a microsecond target. Returning `unknown_precision` is correct for the old
schema; filling Decimal Precision/Scale with a temporal value is not.

Within the original brief's type-preservation and compatibility scope, add
`TimePrecision *int32` (`json:"timePrecision,omitempty"`) to public record.Field.
It applies only to DateTime and Timestamp, in the inclusive range 0..9. Nil
means unknown, not zero; an explicit zero means whole-second alignment. Date
has no fractional-second precision. Values keep the existing civil-time versus
UTC-instant semantics and nanosecond representation. A known precision requires
actual values to be aligned; validation must reject rather than round them.

Native source metadata may set this field only when the driver/type contract
actually supplies the bound. In particular, legacy SQL Server temporal types
must not be assigned a decimal precision from a misleading metadata slot.
Copy/projection/rename preserve the field, cloning must not alias the pointer,
and the shared typed wire/schema boundary preserves it. Explicit conversions
must preserve or re-establish a sound bound, not infer it permanently from the
first sampled value. Public schemas without the field remain valid and unknown.

Static target checks can establish temporal precision compatibility when the
known source bound is no finer than the supported target bound. Unknown remains
unknown for narrower targets, and a known narrowing is rejected. Existing
per-value target guards remain required. Designer displays source metadata and
issues; it does not invent precision to make a reference example pass.

This is metadata in the existing typed contract, not a second temporal type,
codec, Resolver, or Runtime. The unreleased shared codec is revised in place;
external SDK regression must use the matching public record revision. Persisted
cursor fingerprints that include a changed schema must fail closed rather than
resetting or silently assuming an old checkpoint is valid. Existing checkpoint
bytes and target evidence must be retained.

## 2026-09-09 owner correction: Oracle acceptance target

The owner supplied the actual priority server version: Oracle Database 11g
Enterprise Edition Release 11.2.0.4.0, 64-bit. Current Oracle implementation and
acceptance work targets this version and its view-reading scenario.

The earlier Oracle 10g wording above records the original approved brief; the
brief remains unchanged. This explicit version correction does not declare
either 10g or 11g verified, remove other required connector scenarios, add an
Oracle-specific runtime or authorize access to the clinical production database.
Real Oracle compatibility still requires an approved isolated environment and
actual typed-data/delivery evidence. Current limitations are maintained in
[database integration](../db-connectors-design.md).


## 2026-09-09 owner clarification: Connection lifecycle and database views

The owner clarified the unified integration plan after its review:

1. Keep one structured Connection product model. Current dsnEnv references are
   an interim implementation, not a reason for permanent dual modes. Migrate
   existing local configuration once without discarding user references/data,
   then remove the old product path. Do not invent a released compatibility
   obligation without evidence.
2. Users create and configure database and HTTP/service credentials through the
   UI. No per-connection redeployment, restart or deployment-operator secret
   provisioning is required. Deliver encrypted local persistence, safe key
   handling and secret-free read/export/log paths with that workflow. This is
   connection authentication, not a new Planx login, IdP, RBAC or Vault system.
3. No connection parameter or credential changes while dependent work can use
   it. Identify all same-tenant users, block new dependent starts, stop active
   dependent executions and confirm quiescence before saving atomically. All
   referencing tasks are affected and use the new version on new runs. Failed
   stopping blocks modification; stop requests alone are insufficient. New runs
   do not authorize target clearing, checkpoint resets or replay of uncertain
   commits without reconciliation. Historical execution evidence stays intact.
4. Views are standard source objects for every supported SQL Source database,
   not an Oracle-only feature. Cover discovery, fields, configuration, bounded
   samples, exact types and actual reads in each real acceptance environment.
   Writable-view support remains a separate Sink capability, not an inference.

These clarifications replace the review's proposed dual-mode compatibility,
deployer-provisioned credential UX and hot-change handling. Necessary model and
consumer changes remain within this ADR's approved scope; the single Catalog,
Resolver, Runtime, public typed data, tenant isolation and external protocol
remain unchanged. Current runtime does not gain these capabilities from this
text; implementation and objective gates are still required.

## 2026-09-09 reviewed connection/workflow implementation refinement

These refinements follow the owner-requested repeated review of the existing
implementation plan and recent discussion. They specify the approved workflow's
necessary safety and acceptance behavior; they are not runtime verification or
a new architecture/connector-selection exercise. Current detailed ownership is
in [database integration](../db-connectors-design.md),
[exploration](../discover-schema-design.md) and
[workbench](../unified-ui-design.md).

### Current clauses amended, historical text retained

- ADR-009 keeps the two-field component identity. Only display-label renaming is
  transparent; changing component_id is not a descriptor-only compatibility
  change. It requires explicit reference migration, not automatic aliases.
- ADR-010 keeps ConfigSchema, nested field descriptions and SECRET. For builtin
  configuration/draft validation, no live resource I/O is implied; connection and
  discovery operations are explicit. Managed authentication does not persist as
  plaintext PipelineSpec or draft history. Existing external protocol behavior
  is preserved until a compatible capability/consumer change is implemented and
  regression-tested.
- ADR-013 keeps the optional external DiscoverSchema RPC and current API route.
  Official builtin uses direct domain hooks. Query mode is not removed; tables
  and views use domain-quoted identifiers and bound values. Operation capabilities,
  not field-name conventions, control actions. Empty older external responses do
  not establish support or an empty database. Do not restore the historical unsafe
  SELECT construction or process-per-call official implementation.

### Required lifecycle and delivery rules

1. One structured tenant-scoped Connection, with user-configured credentials and
   working authenticated-encryption/key persistence. No per-connection deployment
   or Engine restart. Connection kind/protocol is stable; a kind change uses a new
   resource and explicit rebinding. Same-kind runtime-parameter changes use the
   stop/change lifecycle; display labels and no-ops do not stop work.
2. Trusted local management is the default. Validate trusted Host for the whole
   management entry, including reads, and apply Origin/CSRF protection to mutations.
   Non-local operation needs an explicit TLS/access-control entry protecting reads
   and writes without an Engine bypass; trust forwarding headers only from that
   configured entry. Encryption and tenantId are not access control. No new Planx
   login/RBAC/Vault.
3. Component/resource ownership declares dependencies before I/O. Admission binds
   a consistent resource set and non-secret execution/configuration revision
   snapshot. Old running definitions and independent operations remain in the
   impact set even after an editable task changes or is deleted.
4. Reject stale connection edits inside the admission boundary before any stop or
   cancellation. A valid change blocks new users, stops/cancels related work and
   confirms release before atomic metadata/ciphertext/version commit. Failure,
   cancellation, disconnect or crash cannot imply rollback, invisible hot change
   or automatic restart. Keep unrelated work running.
5. New/existing draft save is non-executing and permits bounded incomplete business
   configuration with separate validation status. It cannot read resources or
   persist authentication secrets. Runs bind confirmed saved/resource revisions
   and a durable tenant-scoped request intent before resource work. A repeated
   intent returns the same execution outcome, never automatic business replay.
6. Only one active writer owns a shared tenant/pipeline/source/checkpoint scope
   from admission through source confirmation and actual cleanup. A different
   request ID is not an independent checkpoint. Late released-owner writes fail.
   Within an owner preserve a non-regressing contiguous confirmation frontier:
   higher completed batches cannot skip unresolved earlier deliveries. Preserve
   existing ordered SQL ACK rejection/duplicate handling, rather than replacing
   it with a maximum-key checkpoint.
7. High-water-mark recovery requires a stable, non-NULL, unique cursor in the
   final selected SQL Source result and the same strict order for read/confirm/
   resume. A base-table key does not prove uniqueness after a join/view/query.
   Also require supported publication order: no newly visible lower/equal key or
   retrospective mutation of eligible records/keys. Keep bounded reads but reject
   unsupported cursor recovery; do not add CDC or composite cursors here.
8. A configuration revision is not recovery identity. Principal, source namespace,
   read/processing/dimension contract and required targets determine eligibility.
   Pure secret rotation does not automatically reset state or prove compatibility.
   Existing local state without sufficient binding cannot borrow today's spec as history.
9. Resume requires reconciliation or verified whole-path replay conditions for
   ANY delivery after the confirmed checkpoint with a committed OR possibly
   committed required target. Known partial commits and commit-before-source-ACK
   need this gate, not only Unknown outcomes. Preserve independent commit, source
   confirmation, checkpoint and InFlight facts; no implicit target clearing.
10. Views remain required across supported SQL Source databases. Oracle priority
    is 11.2.0.4.0; capability/large-value probes need the actual approved isolated
    environment. The full original matrix and external regressions remain required.
11. Independent probes/discovery/previews/compatibility operations require finite
    aggregate admission, not just per-request limits. Reuse existing budget and
    ownership facilities; reject excess without unbounded queues, and retain
    resource charges until actual completion/cleanup.

These rules amend the recent blanket treatment of every connection field as an
ordinary editable parameter and complete, rather than replace, the original
stop-before-change and typed-delivery decisions. Implementation follows existing
modules/SQLite/runtime ownership, with necessary synchronized consumers/tests.
No general recovery service, second Catalog/Resolver/Runtime or dual DSN product
mode follows from this refinement.

## Owner clarification: preserve committed results during continuation (2026-09-11)

The owner approved preserving already-committed records, including their original
Lookup values, and continuing remaining data. Continuation is not an implicit
request to replay the unconfirmed range with current dimension values. Update
acceptance assertions explicitly to distinguish these operations; retain negative
coverage for missing evidence, partial/unknown commits and uncertain cleanup.

The first bounded implementation may retain one source-owned local-checkpoint
candidate only after every batch and required Sink in the builtin delivery has
confirmed its commit, the local Source confirmation failed, and all workers and
cleanup joined successfully. Store that evidence separately from the actual
checkpoint under the existing tenant/pipeline/source scope and whole-path binding.
It is not a successful ACK, not a business-record journal, and not permission to
rewrite targets. Before continuation, revalidate the same bound contract and
actual source namespace/schema, complete the local checkpoint, then read remaining
data. An absent receipt, incompatible identity, partial/unknown target outcome,
uncertain cleanup or a crash before that bounded receipt is durable remains
blocked. No generic retry service, forced unlock, historical Lookup reconstruction
or distributed recovery mechanism is authorized by this clarification.
