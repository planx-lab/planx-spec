# Planx 4.0 AI Contract

This is the canonical behavioral contract. The workspace AI_CONTRACT.md is a
read-only mirror synchronized only by scripts/sync-workspace-rules.sh.

## Authority

The paths in this section are relative to the canonical `planx-spec/` repository.
When reading the workspace mirror, open that repository for these references.

1. Architecture (`planx-architecture.md`) and accepted
   ADR-017 (`adr/017-builtin-typed-data-integration.md`).
2. Guardrails (`planx-ai-guardrails.md`) and
   current repository layout (`planx-repo-layout.lock`).
3. Pipeline contract (`planx-spec.md`), applicable non-superseded ADR provisions
   and the owner-approved brief (`plans/Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md`).
4. This contract and repository-specific guidance.

The approved brief authorizes necessary builtin, typed-data, delivery and
consumer/model updates. Old process-only, opaque-only and unconditional
delivery instructions do not override that scope. Dates, frozen labels,
approvals and reports are not proof that code or verification exists.

Planx is unreleased and has no historical product versions. Migration of Planx's
own stored state or configuration is not a current requirement or acceptance
gate. Retain current-schema initialization, same-version reopen and credential,
execution and checkpoint safety. Source-to-Sink business-data transformation
remains in the approved integration scope.

The owner's 2026-10-24 continuous-system completion plan
sets ongoing collection and transformation as the product completion gate.
Reuse existing Source algorithms, automatic-run intent, DAG, identity-protected
writes and recovery. Add configured-condition periodic reads and declared
time-window continuation in the owning Source, including the necessary consumers
and UI. Replace superseded branches rather than retaining parallel modes or
state. CT/CDC and automatic table creation remain deferred. Failure, unknown
outcomes and unsafe evidence still require explicit operator recovery.

The owner's 2026-10-26 completion instruction covers every currently registered
Source, not only the most recently completed connector. The same completion plan
now includes Oracle query-window continuation, append-only single-file CSV
continuation and RabbitMQ broker-owned polling rounds. Existing PostgreSQL,
SQL Server, MySQL, HTTP JSON/SOAP and InfluxDB 1.x/2.x modes remain in the
cross-round regression matrix. Snapshot re-enumeration, file offsets and broker
acknowledgements retain their distinct meanings. Unsupported file replacement,
truncation or changed source bindings must fail rather than reset progress.
The owner's 2026-10-28 release instruction supersedes the packaging pause:
freeze and commit reviewed changes, run the existing release gates, build the
Linux amd64 offline package, then validate that package on the designated
acceptance host for at least 30 minutes. Use read-only SQL Server, HTTP and
InfluxDB 1.8.10 Sources with the existing PG/TimescaleDB target. Preserve
the original packages, failures, unsafe states and checkpoints. InfluxDB 2.x
development and acceptance remain deferred. The instruction was limited to
that isolated acceptance environment. Production deployment and remote Git
publication each require separate authorization.

The owner's 2026-10-28 read-only Source instruction removes administrative
InfluxDB 1.x incarnation probes from durable continuation. Its Connection may
declare non-secret `source_instance` (Source data version); actual 1.x window
validation/Open requires it and combines it with readable selected schema and
the effective principal. Preserve it through ordinary source restarts and
retention; change it when source data is replaced or rebuilt. It binds only
checkpoint continuation, never business output or target write identity. A
same-name replacement without a changed value cannot be detected automatically.
Changed bindings reject the old checkpoint without clearing or migrating it.
InfluxDB 2.x keeps its existing observation and permission contract.

## Ownership

- Official components are builtin-only in Engine domain packages. Generic
  API/Resolver/Executor code does not interpret business fields or algorithms.
- Keep one Component Catalog, Resolver and static DAG Runtime. Builtin calls do
  not use fake processes or loopback RPC.
- Public typed data/SPI may be shared with Engine. Never import SDK internals
  or external plugin implementations into Engine.
- External protocol, SDK, template, regression fixtures and tenant isolation
  remain required. External sessions and flow control stay SDK-owned.
- Designer uses the HTTP control plane and declared component capabilities.
  Domain validation and typed/CEL execution remain backend responsibilities.
  Its single active source is Engine `web/` under ADR-020; the original Designer
  checkout is a historical snapshot, not a build input. Other repos stay separate.
- Connection configuration has one structured product form with user-managed
  credentials and encrypted backend persistence. No per-connection redeployment
  or external secret provisioning is required. Do not maintain a second
  long-term configuration mode.
- Connection parameters and credentials cannot change while dependent work can
  use them. Block dependent starts, stop every active dependent execution and
  confirm quiescence before an atomic change. Invalidate all dependent evidence
  and require new runs; do not erase commit/checkpoint history.
- Views are required source objects across supported SQL databases, with
  database-specific real acceptance. Read support does not imply write support.
- Source collection must use ordinary read/consume permissions for its selected
  resources. Do not require source administrator access for collection or its
  identity checks. Where those permissions cannot prove source replacement,
  use an explicitly reviewed source contract and state its detection limits;
  a permission failure must not silently weaken the checks.

## Control plane contract

CreatePipelineRequest carries required tenantId, optional projectId and an
embedded specification. Tenant/project access scope belongs to the API wrapper.

Pass the specification to the Resolver unchanged: no reordering, injected
fields or implicit topology rewrites. Component config stays opaque to generic
control-plane scheduling; the builtin factory or external plugin validates it.
The Resolver alone derives RuntimePipelinePlan.

The owner-approved explicit input/enrichment plan
defines `input_mode`: Processor/Sink default to `single`; multiple incoming edges
require explicit `append`. Source declares no input mode. Apply this structural
rule before resource resolution/Open on every execution route, independently of
schema knowledge or analysis budget. Draft saving remains non-executing.
Bounded Lookup enrichment belongs to the Lookup domain; it adds fields to each
original record without adding a Workflow resource, nested DAG or generic scheduler.

Do not put paths, sessions, protocol addresses or execution identity into the
authoring specification. Saving configuration and starting execution must not be
confused.

The owner-approved single-execution stop is
`POST /api/executions/{executionID}/stop?tenantId=...`. The Coordinator keeps only
an active tenant/execution cancellation index, registered after durable acceptance
and before launch, removed after final persistence attempts. HTTP 202 acknowledges
the cancellation request; existing execution reads report the actual result.
Reuse Runtime cancellation and cleanup. Do not synthesize a terminal state, release
resource leases, clear unsafe/checkpoint evidence, or assert rollback from a stop
request. Missing local cancellation ownership must be reported explicitly.

The owner-approved automatic-run scope
adds explicit, revision/Connection-bound task intent in the control plane.
Only durably successful bounded executions continue after a fixed delay through
ordinary admission and durable request deduplication. Saving never enables it;
disabling prevents the next launch without cancelling the current execution.
Failure, uncertainty or binding changes pause for an operator, except for
the separate receipt check authorized in ADR-022 below. No general scheduler
or automatic retry is authorized.
HTTP opt-in complete read-only enumeration carries stable source identity and
restarts at the configured first page; HTTP and Influx window replay remain
Source-owned assessments under the existing manual reconciliation contract.
Sources that re-enumerate require every Sink's pure repeatable-write check;
use PostgreSQL source-identity-protected upsert or the restricted single-target
completed read publication defined in ADR-021 under its
whole-path checks. [ADR-022](adr/022-window-publication.md) additionally allows
a bounded SQL Server query window on that linear path. Persist its pending
receipt before publication, then confirm the receipt before source progress.
Only the original batch may be checked in a separate, bounded recovery attempt.
No automatic retransmission or general retry is authorized. Ordinary INSERT
and other checkpointed publication remain ineligible.
Factory declarations do not prove target trigger effects or grant recovery.

The HTTP/SOAP time-window continuation slice in the current completion plan
optionally binds a complete half-open updated-time selection to each execution.
Reuse Source-owned terminal ACK/checkpoint persistence and existing manual
confirmation recovery; page cursors do not become cross-run change tokens.
Only a complete acknowledged window advances progress. Unknown checkpoint saves
may leave previous or candidate bytes and retain their pending/unsafe evidence.
The endpoint's update, pagination and lateness contract remains explicit.

The owner-approved HTTP JSON body pagination scope
adds a Source-owned query/body parameter location using existing exact JSON
Pointers and page/cursor semantics. It reuses the current complete-read identity,
repeatable-target and manual recovery contracts. It does not grant POST preview,
durable HTTP page checkpoints or automatic replay after failure.

## Data and delivery

Preserve exact numeric and temporal semantics and distinct missing/NULL/empty/
zero states. Use the public Typed Records contract, CEL and Lookup selected by
ADR-017. Do not introduce private copied codecs or another expression runtime.

Keep target commit, source confirmation, checkpoint/recovery state and resource
release distinct. Unknown outcomes remain unknown. An upsert label, ACK call,
passing build or sample is not an end-to-end delivery guarantee.

The owner-approved manual replay recovery scope
adds an explicit operator-reconciled, single-execution replay action for the same
saved definition and supported Source contract. Ordinary unsafe admission stays
blocked. A pure Source-owned assessment does not prove live identity or effects.
Keep machine evidence separate from operator assertions; missing historical
identity/cleanup evidence stays unknown. Persist the bounded recovery decision
inside the immutable execution definition in the same acceptance transaction.
Never clear unsafe/checkpoints on authorization or grant clean-admission proof to
an unsafe-admitted attempt. Existing confirmation-pending recovery stays separate.

## Changes and cleanup

Read the owning canonical clauses and relevant source for the behavior being changed.
For documentation-only work, inspect the affected text, links and instruction consistency.
Preserve unrelated and uncommitted user work. Implement ordinary details within
the approved scope without inventing a new decision for every helper or package.

Necessary approved model changes require synchronized consumers and tests;
unrelated model, tenant or protocol changes still need approval. Raise
substantive type/delivery conflicts, unsupported drivers/environments or evidence
that contradicts deployment assumptions. Pause only the affected unsafe step.

Correct obsolete current documentation. Delete reviewed redundant recipes and
replaced local repositories; do not leave them as competing active instructions.
Retain the original brief, necessary ADR history, licenses, useful tests and
acceptance evidence. Do not silently rewrite historical decisions or outcomes.

Canonical-first updates apply to contracts and repository guidance. Update the
workspace contract mirror only through the existing synchronization script.

## Collaboration and validation

Complete necessary authorized work without repeating approval requests. Make
routine reversible decisions from the approved scope and available evidence;
ask only for a substantive unresolved decision. Pause only its dependent step.
If a skill or rule would stop work, identify its exact file and clause.

Load detailed documents by subject. Read unchanged instructions once per relevant
phase; reread when they change or a conflict makes them relevant. Apply the host's
delegation policy, bounded task ownership and lead integration review.

Use focused checks during implementation and the applicable module, contract and
release gates at completion. Documentation-only edits do not require runtime
suites. Preserve all specified data, transaction and real-environment acceptance;
do not expand or repeat passing checks without a new reason.

## Safety and scope

No self-authorized push, release, remote archive/delete, paid resources,
production access or production-data changes. Local cleanup does not authorize
those operations. Do not use sensitive real data as fixtures.

Do not add Planx login/IdP/RBAC/billing, retry/circuit-breaker/scheduler
infrastructure, a marketplace, arbitrary script runtime or unrelated distributed
services. User-configured database/service authentication and its necessary
secure local credential storage are required integration functionality.
Preserve existing lifecycle, static DAG and external protocol responsibilities.

Do not delete tests, truncate targets, silently default unsupported values or
return empty success to conceal failures or duplicate delivery.

## Evidence

Distinguish implemented work, verified results, blockers, unverified checks and
out-of-scope items when present; do not emit empty status sections.
Record actual commands and outcomes without turning skips or doubles into real
connector compatibility. Preserve failure and reconciliation evidence.
Document changes are not runtime verification; unavailable environments block
only their own acceptance steps.


## Reviewed integration lifecycle requirements

The current database/exploration/workbench designs own the detailed remaining
implementation and acceptance requirements. Preserve one structured Connection;
kind/protocol changes require new resources and explicit rebinding. Runtime
parameter changes cover actual execution bindings and independent operations,
not only today's saved task definitions. Reject stale edits before stop/cancel
side effects. Confirm release and apply metadata/secrets/revision atomically.

Provide true non-executing new-draft save, immutable non-secret run bindings and
durable same-intent submission recovery. One active writer owns a shared checkpoint
scope. Cursor recovery needs a declared supported publication-order contract;
an integer primary key alone is insufficient. Known partial commits and unknown
outcomes both require reconciliation or verified replay conditions. Credential
revision, source identity and delivery eligibility are not interchangeable.

Credential inputs and recognized authentication fields must not persist in raw
node config or draft history. Secure local storage does not replace a trusted
management/TLS entry or authenticate tenantId. Do not invent Planx RBAC, an external
secret protocol, a CDC framework or a distributed recovery service to fill gaps.
Design-review closure is not implementation or real-environment verification.

Shared-writer exclusion does not replace ordered confirmation: preserve a monotonic
contiguous checkpoint frontier and existing out-of-order SQL ACK rejection.
Trusted management Host checks cover read APIs as well as mutations; mutation
Origin/CSRF checks and protected remote read/write access are additional requirements.

Do not expand credential/configuration protection into an unrequested whole-state
backup rollback, legacy-version compatibility or restore-generation subsystem.
The approved delivery/checkpoint recovery requirements remain unchanged.
Cursor uniqueness and ordering apply to the final SQL Source result, not merely
a base table key. Independently bounded probes/previews also require finite
aggregate admission held through actual cleanup.
