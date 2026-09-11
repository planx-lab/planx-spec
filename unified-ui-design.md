# Unified UI and Embedded Distribution

Status: current accepted contract, 2026-09-09.
Authority: [ADR-017](adr/017-builtin-typed-data-integration.md) and the
[approved workbench direction](plans/2026-09-09-operation-workflow-redesign.md).
Actual verification belongs in the
[acceptance matrix](plans/2026-09-08-builtin-acceptance-matrix.md).

## 1. Product ownership

Planx has one maintained frontend in planx-designer for building integrations and
observing execution. Engine embeds its built assets for local distribution.
The old Admin app and placeholder frontend are not parallel products.

This replaces the earlier three-frontend problem statement, dark-first/top-tab
proposal and completed migration checklist. It does not reopen framework,
runtime, expression-language or repository choices.

## 2. Constraints

- One Catalog, Resolver and DAG Runtime for builtin and genuine external work.
- Public Typed Records and backend CEL semantics; no browser reimplementation.
- One frontend source implementation; embedding is a distribution concern.
- Preserve tenant isolation, exact data, cancellation and safe diagnostics.
- No new Planx login/RBAC, marketplace, automatic retry, scheduler or production access.
- A simpler navigation sequence does not reduce the approved connector matrix
  or change the static DAG contract.

## 3. Distribution and routing

### 3.1 Embedded frontend

Designer produces static assets for the Engine build. Engine serves those
assets rather than importing frontend runtime logic. Development may use Vite;
packaged distribution does not require a second frontend process.

Keeping Go and frontend source in independent repositories does not require two
products or two user entry points. Repository consolidation is not a prerequisite
for the database workflow and is not authorized by this documentation cleanup.

### 3.2 Routing

Engine HTTP operations use `/api/*`. The SPA owns application routes such as
`/designer`, `/pipelines` and `/executions`. Unknown API paths must not return
SPA HTML. Static asset handling and application deep links remain separate.

Do not repeat the completed API-prefix migration, restore a proxy that strips
the required prefix or reinstate a second Admin server.

### 3.3 Pipeline version

The canonical value is `apiVersion: planx/v4`. Use existing Go/TypeScript
constants and the canonical pipeline contract. Do not restore the obsolete
domain-qualified value or weaken validators to accept it. A future protocol
version requires a real contract change, not merely changing a constant.

### 3.4 Local Admin retirement

Admin capabilities are maintained in Designer. The old planx-admin local
repository was removed after reviewed replacement and history preservation.
[Repository disposition](planx-repo-layout.lock) and the
[asset review](../planx-engine/docs/legacy-official-assets-review.md) own the
evidence. Remote archive/delete remains a separately authorized operation.

## 4. Workbench

### 4.1 Visual direction

Preserve the accepted Logo, sage/cream palette, professional step navigation,
adjustable configuration/data split and expandable wide data area. Do not
reintroduce A/B/C variants, the old dark-first palette or an additional UI
prototype as a maintained product.

### 4.2 Information architecture

Build and Operate are related activities in one app. Keep pipeline, execution,
catalog and tenant context accessible. The workbench guides a data task; users
should not need to understand OS processes, SDK internals or component IDs.

The static DAG remains the actual execution structure. Navigation order is not
permission to flatten branches or replace declared edges. Unsupported bounded
preview paths must be explained without changing full execution semantics.

### 4.3 Operation logic

The target database journey is: choose or create a Connection, explore objects
and fields, configure Source, add needed processors/Lookup, configure Sink,
check and run.

The current workbench already provides shared component forms, previews and
execution linkage. Complete connection-first entry with one structured
configuration form and user-managed credentials; adding a database or HTTP
connection must not require redeployment or Engine restart. Interim DSN
references are a one-time migration concern, not a second visible mode.

Editing a form does not stop work. Applying changed runtime connection parameters
first rejects stale expected revisions without stopping/cancelling anything, then
shows affected saved references, active execution bindings and independent resource
operations under the shared change barrier. Stop related executions, cancel/wait
for related probes/previews, and confirm release before an atomic save. Failure or
uncertain cleanup prevents it. Do not use whole-Engine shutdown or silently restart
stopped/inactive tasks.

Same-kind parameter updates follow this lifecycle. Connection kind/protocol changes
use a new resource and explicit task rebinding/validation, not reinterpretation of
old SQL or component IDs. Display-only labels and exact no-ops do not stop tasks.
Successful semantic changes invalidate all affected evidence. Restart is explicit
and subject to recovery eligibility, not rollback, checkpoint reset or proof that
a replacement target received historical data. Execution details retain the
non-secret configuration/resource binding actually used by that execution.

Table and view exploration/preview must cover every supported SQL Source database,
not only Oracle. Connection/discovery work and actual support limits are owned
by [database integration](db-connectors-design.md) and
[data exploration](discover-schema-design.md).

Saving a new or existing definition and starting execution must be distinct.
Current POST /api/pipelines and PUT save definitions without starting execution;
the explicit pipeline Run operation alone creates an execution.
Persist bounded incomplete drafts without resource I/O, preserving their authored
topology and showing validation separately. Starting requires full validation,
a confirmed saved revision/resource binding and a stable run-request identity;
a lost response must not turn a repeated intent into another execution.

Validate, test connection, read sample, process sample and check compatibility
are distinct explicit operations. Show each action's scope; successful samples
do not authorize writes or prove complete-source delivery. Current source and
historical delivery evidence remain separate from these remaining requirements.

Mapping, CEL, Lookup, Validate and Filter are reusable nodes, not a mandatory
fixed sequence for every pipeline. Lookup remains an auxiliary resource, not
another main Source.

### 4.4 Behavioral details

- The right data area shows actual current-stage input/output, exact values,
  NULL/presence, field metadata and scoped diagnostics.
- Connection, configuration and relevant upstream changes invalidate affected
  evidence; layout changes do not. Preserve drafts and reject late responses.
- Driver/role and operation support control available actions. An arbitrary
  table field or database name does not prove discovery/preview support.
- Users configure credentials in the UI. Ship the safe encrypted backend
  persistence and key lifecycle with the form, not as an indefinite deferral.
  Configuration exports, diagnostics and read responses exclude secret values;
  indicate whether a secret is set and provide explicit keep/replace/clear.
  Credential inputs must not enter global draft/undo persistence. Local management
  and any existing protected remote entry follow the trusted-boundary contract in
  the database design; a tenant selector is not authentication.
- Show failed, unsupported, stale and unknown states distinctly. Unsupported
  actions explain their limits rather than returning invented success.
- Keep keyboard/focus, responsive layout and reduced-motion behavior usable.
  Preserve the accepted palette instead of requiring a new theme project.
- Execution evidence distinguishes target commits, source confirmation,
  checkpoints/recovery conditions and InFlight release. A retry-looking button
  must not conceal uncertain delivery or imply rollback of prior commits.

## 5. Acceptance

Exercise the same user workflow with approved real database environments.
Retain existing save/run, exact-number, temporal, processed-preview and delivery
regressions. Oracle priority is 11.2.0.4.0; unavailable environments remain
BLOCKED or UNVERIFIED, not certified by another database.

Useful chronological design and delivery evidence stays in its existing plans.
Old audits describe their observed dates; they are not instructions to restore
obsolete navigation, credentials, deployments or runtime behavior.


## 6. Review-derived acceptance requirements

Implement these requirements through the existing control plane and runtime,
not a new frontend product. Exercise incomplete-draft save without execution,
same-intent response recovery, stale edits with no stop side effects, two different
run intents sharing a checkpoint, edits while old task versions or independent
previews still use a connection, and failed/cancelled edits without hidden restart.
Known partial commits, commit-before-ACK and unknown outcomes all require the
explicit replay-eligibility gate; do not replace it with a generic retry action.

Every database view operation needs its own real metadata/read evidence. Maintain
exact values, NULL/presence, keyboard/focus and responsive layout regressions.
A closed design review is not a passed runtime, usability or connector test.

Independent exploration/preview capacity errors remain explicit, without an
automatic retry queue or falsely successful empty data.
