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
- Connection configuration has one structured product form with user-managed
  credentials and encrypted backend persistence. No per-connection redeployment
  or external secret provisioning is required. Interim DSN references migrate
  once; do not maintain a second long-term configuration mode.
- Connection parameters and credentials cannot change while dependent work can
  use them. Block dependent starts, stop every active dependent execution and
  confirm quiescence before an atomic change. Invalidate all dependent evidence
  and require new runs; do not erase commit/checkpoint history.
- Views are required source objects across supported SQL databases, with
  database-specific real acceptance. Read support does not imply write support.

## Control plane contract

CreatePipelineRequest carries required tenantId, optional projectId and an
embedded specification. Tenant/project access scope belongs to the API wrapper.

Pass the specification to the Resolver unchanged: no reordering, injected
fields or implicit topology rewrites. Component config stays opaque to generic
control-plane scheduling; the builtin factory or external plugin validates it.
The Resolver alone derives RuntimePipelinePlan.

Do not put paths, sessions, protocol addresses or execution identity into the
authoring specification. Saving configuration and starting execution must not be
confused.

## Data and delivery

Preserve exact numeric and temporal semantics and distinct missing/NULL/empty/
zero states. Use the public Typed Records contract, CEL and Lookup selected by
ADR-017. Do not introduce private copied codecs or another expression runtime.

Keep target commit, source confirmation, checkpoint/recovery state and resource
release distinct. Unknown outcomes remain unknown. An upsert label, ACK call,
passing build or sample is not an end-to-end delivery guarantee.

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
