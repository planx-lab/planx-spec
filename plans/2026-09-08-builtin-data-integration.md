# Builtin Data Integration Implementation Plan and Acceptance Ledger

**Goal:** Implement the complete owner-approved [original brief](Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md), continuously through M0-M7.
**Architecture:** [ADR-017](../adr/017-builtin-typed-data-integration.md). One catalog/resolver/DAG, trusted builtin-only official domains, typed business data and separate source/commit/release ownership. External protocol, SDK and template remain supported.
**Execution:** Dependency-ordered parallel work in disjoint paths; preserve the original working trees. Stage gates are tests, not repeated approval requests. This document records implementation evidence and is not a replacement product specification.

> Current Oracle correction: the only priority acceptance target is 11g
> 11.2.0.4.0. References to 10g below are dated execution history, not a second
> current target; see [ADR-017](../adr/017-builtin-typed-data-integration.md#2026-09-09-owner-correction-oracle-acceptance-target).

> Current openGauss update, 2026-09-12: the requested openGauss 6.0.5 Sink
> subset is VERIFIED on an approved Linux x86_64 host for insert, update,
> representative exact types, batch rollback and real lock-wait cancellation
> through the Catalog/API/DAG path. Older BLOCKED lines preserve the dated
> ARM64 LinuxKit result and are not the current status. See the
> [acceptance matrix](2026-09-08-builtin-acceptance-matrix.md).

## M0 baseline, 2026-09-08

Workspace `/Users/mw/workspace/repo/github.com/planx-lab` maps a GitHub organization, not one repository. No fetch/reset/stash/commit/push was performed for this implementation. Existing unstaged/index patches and untracked files were independently backed up under `/tmp/planx-builtin-baseline-20260908.ygh6wd` with private permissions; the working trees remain in place.

| Repository | Baseline HEAD | Existing changes |
|---|---|---|
| planx-admin | 2780aeecf9c997a0474f61e83674b8cc6e59f244 | clean; README marks folded into Designer |
| planx-common | 1ca8536c54ab824c4f4e5e14fec9fcb0461e8338 | clean |
| planx-designer | feb9cc115087ecb883d7c8a5d582f3927aea2e82 | 24 tracked paths, four untracked; API/editor/status/UI work |
| planx-engine | 58d18b1dbae41818e45658ad4204427d6153b11e | nine tracked paths: API/coordinator/model/AGENTS/Serena |
| planx-plugin-csv | 675e6afadbd8466b81d99566305fe0be144f241a | clean |
| planx-plugin-postgres | 67f64501e888dd7fb56e043fd33416f7f0f1e7ba | clean |
| planx-plugin-processor-passthrough | f8e87d87a69e55610bbc079e16bda1de9c1c2318 | Dockerfile/go.mod/go.sum, untracked README |
| planx-plugin-processors | 2563d6a8aad68029c144392ed818e99aea343152 | clean |
| planx-plugin-sink-stdout | d09f7d6ac72ba3697af22aa6ad9c5d3790a3058b | Dockerfile/go.mod/go.sum |
| planx-plugin-sqlserver | 4f1e4931c8e5af37892972e9be57aa938fbe1001 | clean |
| planx-plugin-template-go | c56d92c2cb01672e5d1be269a186d4d9df3b89a8 | go.mod/go.sum and three untracked SPI tests |
| planx-proto | eefaf916f2f924b711744ac8134e84fa5742176e | clean |
| planx-sdk-go | afc4937b232aa52fcfd82f0f2fb623fe2b32edb8 | go.mod/go.sum/runtime/plugin changes, five observability files |
| planx-spec | 1adfdf6b432aa1226c04646331301cae526cdf37 | architecture/spec dirty, main ahead of origin/main by one commit |

Environment: Darwin arm64, Go 1.27.1, Node 22.21.1, pnpm 11.0.9. Engine/PG go directive 1.25.3, SQL Server 1.25.7. Existing drivers: pgx/v5 5.10.0, go-mssqldb 1.10.0; decimal 1.4.0 already indirect in SQL Server. CEL-Go 0.28.0 is locally cached and will be pinned. Docker daemon access requires sandbox escalation and succeeded. Local official PG18, SQL Server2025 amd64, MySQL8.4 and RabbitMQ4.2 images exist. Existing unrelated database containers are not approved test targets and were not used. Dedicated labelled test containers and synthetic data are being prepared; SQL Server emulation is not native/platform certification. Oracle10g/openGauss lack approved real environments at baseline.

The original attachment is saved unchanged, SHA-256 `e10ffbb3f01e277b80e50db4065da13008d32089652de79cbf0ebaed2112cf13`. Canonical conflicts are explicitly handled by ADR-017. There was no existing workspace mirror sync mechanism in the inspected rule/script entrypoints; `scripts/sync-workspace-rules.sh` now mechanically writes/checks the existing root AI_CONTRACT mirror.

## Actual pre-change call path and gaps

`cmd/engine/main.go` -> registry `LoadAll`/process Discovery -> API `ExecutionCoordinator.Launch` or `RunExisting` -> Resolver.Resolve -> bridgeToRuntimeModel -> runtime.New -> Runtime.Start -> bootstrapNode (process/session/gRPC) -> existing dagExecutor -> Source.ReadBatch -> processor RPC -> sink RPC -> all-required-sinks completion ledger -> Source ACK(count=1, window=1). Resolver precedes Start; it is not inside Start.

| Capability | M0 evidence and classification |
|---|---|
| Catalog/discovery/config schema | IMPLEMENTED external descriptors; builtin factories/origin absent. Add/LoadAll silently replace duplicate IDs. Catalog contains metadata, not connected resources. |
| Pipeline/API/stores | IMPLEMENTED static spec/resolver, SQLite pipeline/execution persistence and rerun identity. Coordinator rejects nil process pool before every run. Connection/Lookup resources absent. |
| SQL source/target | IMPLEMENTED external PG/SQL Server Source/Sink. PG uses pgxpool/CopyFrom; SQL Server database/sql. Both source paths convert driver values -> dbbatch tagged strings -> decoded values -> sdk.Rows maps. Real compatibility remains UNVERIFIED by these unit tests. |
| Typed data | MISSING canonical schema/precision/scale/presence. dbbatch is Columns plus byte tags/string values, not a usable exact typed contract. PG Numeric/UUID are rejected; SQL Server decimal/money bytes become binary; missing sink fields become NULL. Both dbbatch packages register identical gob names for distinct Go types and cannot be linked unchanged. |
| Processing/Lookup | External filter/map/JSON validate/redact/regex/template implementations exist. CEL exact host and dimensional Lookup are MISSING. |
| DAG completion | Required multi-sink ledger IMPLEMENTED. Fan-in concatenates opaque bytes; source tokens/restart positions/commit-unknown are MISSING. BatchID is newly generated per execution. |
| Lifecycle/resources | CONFLICT: failed-state deferred cleanup skips sessions; cancellation may return nil; Stop does not cancel/wait workers. Fixed edge/InFlight counts do not establish byte bounds. A fifth node using one external plugin can exhaust the default four-process pool during bootstrap. |
| UI | IMPLEMENTED dynamic components, generic configuration and lifecycle views. Initial schema discovery is gated on populated results; numeric/YAML roundtrip loses precision; polling failure fabricates execution failure. Mapping/Lookup/resource/preview/commit metrics are MISSING. |
| External support | Existing protocol/SDK/template/example regressions must remain executable. Current byte/any path is not evidence of typed or durable source acknowledgment. |

Read-only audits covered repo-specific AGENTS/repo.lock/README/module entries and relevant actual source/tests in all 14 repositories. Canonical architecture, guardrails, spec, contract, ADR index and the relevant DAG/discovery/component/runtime decisions were read; ADR statements are decisions, not code completion evidence.

## Baseline commands and observed results

- Engine: `GOCACHE=/tmp/planx-builtin-gocache GOTOOLCHAIN=local go test ./internal/api -run 'Test(Pipeline|RunPipeline|CreatePipeline|ListPlugins)' -count=1 -timeout=45s`: exit 0, 1.402s.
- Runtime audit: 52 focused existing tests, two commands, both exit 0. Failure gaps above were not covered by that passing baseline; new regression cases are required.
- Four official connector repositories: internal-package tests, 10 package suites and 164 top-level tests, exit 0. No real database connections were made by that audit.
- Designer: `npm test -- --no-cache`: exit 1; 94 tests across nine suites passed, toolbar suite collection failed (`localStorage` undefined). Alternate `--configLoader runner`: exit 1 (`__dirname`). No tests were removed or skipped to conceal this.
- New API precision reproduction: `go test ./internal/api -run TestPipelineExactConfigRoundTrip -count=1 -timeout=45s`: exit 1 on both memory and SQLite stores. `9223372036854775807` became `9223372036854776000`; long Decimal and uint64 also changed.
- First M1 repair: NodeSpec JSON decoding retains `json.Number` centrally, including persistent reload. `go test ./internal/api ./internal/pipeline/spec -run 'Test(PipelineExactConfigRoundTrip|Pipeline|CreatePipeline|RunPipeline|Validate)' -count=1 -timeout=45s`: exit 0 for both packages. VERIFIED only for this exact API/storage regression, not the complete typed-data gate.
- `sh planx-spec/scripts/sync-workspace-rules.sh --write` followed by `--check`: exit 0.

## Dependency-ordered implementation and gates

1. M1 data/precision: add SDK `record` public schema/value/batch and versioned external boundary, exact CEL host in Engine, JSON/YAML numeric preservation and immutable clone/append. Validate decimal/int/time/NULL/presence/unsupported cases. Run the representative row/Arrow real-DB comparison; an incomplete Arrow gate stays UNVERIFIED.
2. M2 builtin: extend existing `internal/plugin/registry`, add `internal/component` direct interfaces; adapt existing `internal/pipeline/runtime` call sites and completion ownership; migrate SQL/CSV/domain tests into `internal/builtin`. Wire actual `cmd/engine` and API. Verify builtin with no pool/process/RPC, duplicate-ID rejection, external SDK fixtures and cleanup/cancellation.
3. M3 processors/Lookup: Engine record mapping, validate, filter, mask, dictionary, format conversion, template, passthrough, bounded snapshot and batched-query cache. Verify exact composite keys, duplicates/missing/collisions, isolation, TTL/version and cancellation using real dimensional tables.
4. M4 reference delivery: SQL Server -> Typed Records -> ordered mapping/CEL -> Lookup -> Validate/Filter -> PostgreSQL -> source confirmation through Runtime.Start and API. Reconcile source attempted, per-sink committed, source acknowledged and remaining InFlight separately. Inject partial/unknown commit, ACK failure and restart; persist supported cursors in existing SQLite. No target clearing to hide duplicates.
5. M5 sources/targets: preserve the full matrix below and verify each available real environment; isolate Oracle10g/openGauss blockers. Add HTTP/SOAP/MQ/file boundaries with explicit policies, bounded resources and no arbitrary script runtime.
6. M6 manual entry: reuse Designer/API for tenant-scoped connection resources, bounded tests, schema/preview, typed mapping/CEL/Lookup/sink settings, truthful live progress. Verify exact configuration roundtrip and a human-style UI-configured real execution, without unrelated redesign.
7. M7 acceptance/cleanup: fault/resource/tenant/installation/performance matrix, raw reconciliation, external regression, migration/test/license traceability. Retire verified official external release/build wrappers; remove reviewed obsolete local artifacts/repos and list owner-only remote archive candidates. Keep no unnecessary duplicate implementation, publish nothing remotely.

## Full acceptance matrix (status must be earned per scenario)

| Requirement | M0/current scope status | Required evidence |
|---|---|---|
| SQL Server -> processing/Lookup -> PG | UNVERIFIED | real reference chain, exact values, commits/source confirmation |
| Oracle 10g actual view -> PG | BLOCKED environment | exact server/driver/version/privilege/NUMBER/DATE/LOB evidence |
| SOAP/XML -> PG | UNVERIFIED | real local HTTP service, namespace/Fault/repeated rows/secondary decode |
| HTTP JSON -> PG | UNVERIFIED | exact JSON numbers, paging/errors/cancel/limits |
| RabbitMQ -> PG | UNVERIFIED | real broker delivery-tag, split delivery, nack/redelivery/ACK ordering |
| CSV/file -> database | UNVERIFIED | multiline/escaping/null/encoding/schema/bounds |
| PG and MySQL sources | UNVERIFIED | real driver/type/read/EOF/cancel evidence |
| PG, SQL Server, MySQL sinks | UNVERIFIED | per-dialect insert/update/upsert, presence, transaction uncertainty |
| openGauss sink | VERIFIED 6.0.5 Linux x86_64 subset | independent authentication/type/write compatibility, insert/update, rollback and cancellation through Catalog/API/DAG |
| RabbitMQ sink | UNVERIFIED | real routing returns and publisher confirms |
| HTTP sink | UNVERIFIED | explicit success/side-effect/unknown-result policy |
| CSV/file sink | UNVERIFIED | streaming, path policy, overwrite/append/atomic partial output |
| Typed Records/CEL | IMPLEMENTED only first API precision fix | full precision/time/null/cost/ordered-operation matrix |
| Arrow decision | UNVERIFIED | same-semantic real-chain comparative raw results |
| Lookup snapshot/query/cache | UNVERIFIED | bounds/version/composite keys/missing/duplicate/isolation/replay |
| Required DAG delivery/recovery | UNVERIFIED | branch/merge/empty/cancel/partial commit/ACK/restart faults |
| Resources/observability/UI | UNVERIFIED | bounded bytes/connections/waits; distinct real data/commit/ACK counts |
| External extension regression | UNVERIFIED for new contract | real SDK process/protocol/template typed roundtrip |
| Production identity, general joins/temporal join, marketplace, new paid resources | OUT OF SCOPE | no implicit expansion or claims |

M0 findings lead directly into implementation. M1-M7 are not complete merely because this plan or ADR exists. Per-stage evidence is appended as actual commands and reconciliations finish.

## M1/M2/M3 reference gate: real SQL Server to PostgreSQL

Status: VERIFIED for the reference scenario only; not the complete connector or recovery matrix.

Executed from `planx-engine` against task-owned local SQL Server 2025 and PostgreSQL 18.6 fixtures:

```sh
. /tmp/planx-builtin-test.env
GOCACHE=/tmp/planx-builtin-gocache GOTOOLCHAIN=local go test -mod=readonly ./internal/api -run TestBuiltinSQLServerReference -count=1 -v -timeout=60s
```

Exit 0. Test duration 0.25 s; package duration 1.733 s. Execution `86daf0f9-0cd9-4646-b72e-4b8d134592cc`; retained target `reference.target_459026183993`.

Real path: existing API CreatePipeline -> canonical spec persistence -> existing Resolver -> Runtime.Start -> builtin SQL Server Source -> public Typed Records -> CEL exact decimal negation -> PostgreSQL composite-key Lookup -> Validate -> Filter -> builtin PostgreSQL transaction -> all-sink completion -> Source.Ack. No process pool or gRPC transport was involved for builtin nodes.

Reconciliation: 8 source rows, 1 NULL-amount row filtered, 7 rows committed, 3 delivery ACKs, zero remaining InFlight batches/bytes. All 10 target columns matched a deterministic independent PostgreSQL relational query, including signed int64 limits and values above 2^53, decimal(38,18) extrema and +/-1e-18, microsecond UTC timestamps, NULL versus empty string, and Unicode. This does not establish preservation of an original timezone offset, sub-microsecond target compatibility, durable source recovery, or exactly-once delivery.

The first execution retained `reference.target_d09283bb53ba` and failed its test oracle because unqualified ORDER BY resolved to the text-cast output column. The oracle was corrected to order by the table-qualified integer column. No target was truncated, deleted, or reseeded and no assertion about values was relaxed.

Additional executed gates: runtime full race suite passed (2.912 s), including typed fan-in/schema mismatch, opaque-to-builtin rejection, split-delivery all-sink ACK, unknown commit, cancellation/failure cleanup, live stats, and nil-pool builtin execution. CEL/record processors/Lookup full race run against the actual PostgreSQL fixture passed (2.981/3.710/4.790 s); details and unverified type branches are recorded in `planx-engine/internal/builtin/lookup/VERIFICATION.md`. API exact JSON/SQLite config, tenant-scoped connection metadata, progress persistence/deep-copy, and builtin API launch tests passed (4.498 s). SDK public record size/codec tests passed (2.571 s).

Next gates: persisted SQL cursor and failure/replay reconciliation; actual external-plugin subprocess compatibility and bounded process-pool startup; representative Arrow comparison; remaining real connector matrix and Designer configuration/run workflow. Oracle 10g and openGauss environment approval/location remain pending and are not counted as passed.

## Full Engine startup and recovery fault gate in progress

A real `go run ./cmd/engine -port 18080 -db-path /tmp/planx-builtin-ui/planx.db`
from the repository directory discovered the existing external CSV binary and
refused its duplicate `csv` Catalog identity. This is a visible migration
conflict, not a reason to silently load both implementations. No old artifact
was removed to hide the conflict. The same compiled Engine starts from the
isolated `/tmp/planx-builtin-ui` directory without that legacy plugin directory.
A real GET `/api/plugins` returned the six available builtin groups: csv, http,
lookup, postgres, processors, sqlserver. Independent SQLite state is used for
Designer acceptance. Connection metadata stores only test environment names.

The new actual-driver/SQLite-reopen recovery gate is initially FAILED, not
VERIFIED. `go test -race -mod=readonly ./internal/api -run
TestBuiltinSQLRecoveryAfterTargetCommit -count=1 -v -timeout=120s` exposed a typed
nil source returned on initialization error and then published into Runtime
cleanup, producing a nil-receiver panic and hiding the initial source error.
The target `reference.recovery_c5f148bfdf91` is retained. Factory error ownership
and Runtime publication/cleanup are being corrected before repeating this gate.
The intended assertions remain target-commit-before-source-checkpoint failure,
no false ACK, zero retained InFlight, configured upsert replay with exact
reconciliation, explicit duplicate failure for insert replay, persisted cursor
reopen, and incompatible connection-version rejection. No assertion is removed
to make the test pass.

### Recovery gate result after initialization fixes

The same real recovery command above now exits 0 with `-race` (test 1.13 s,
package 3.247 s). Runtime no longer publishes failed instances and rejects
nil/typed-nil successful opens without panic recovery. Factory error ownership
is explicit. No test assertions were removed.

Retained upsert evidence: `reference.recovery_9565e3c92269`. The first transaction
committed three actual rows; injected checkpoint persistence failure produced
zero successful source ACKs, one ACK error, and zero retained InFlight. After
SQLite was closed and reopened, configured primary-key upsert replayed the
unconfirmed prefix and reconciled all eight rows exactly, with three source
ACKs. The persisted signed-int64 cursor is `9223372036854775807`. A second
SQLite reopen read no consumed rows. Updating the connection resource version
caused an explicit incompatible-checkpoint error before target writes.

Retained insert evidence: `reference.recovery_92725f80caac`. The unconfirmed
prefix remained in the target. Replay failed visibly rather than deleting,
skipping, or silently deduplicating it. Three rows remain, no source checkpoint
was advanced, no successful source ACK was emitted, and no InFlight remained.

Status: VERIFIED for actual SQL Server/PostgreSQL drivers plus SQLite-store
reopen and injected checkpoint-failure boundaries. An abrupt OS-process crash,
a changed production source, distributed transactional exactly-once, and all
other connector recovery modes are NOT established by this test.

## M4/M5 execution evidence, 2026-09-08 evening

This update records observed results, not completion of the full brief.

- VERIFIED: the full PostgreSQL/SQL Server/MySQL SQL component suite passed with `go test -race -mod=readonly ./internal/builtin/sql -count=1 -v -timeout=120s` (exit 0, 7.782s). Approved private test environments were loaded; there were no skipped real-driver cases. Coverage includes typed parameters and injection isolation, table/view discovery, generated/default/presence policies, PostgreSQL negative decimal scale, exact MySQL unsigned values, and rejection of temporal precision narrowing from SQL Server to PostgreSQL.
- VERIFIED: `go test -race -mod=readonly ./internal/api -run 'TestBuiltinSQLServerReference|TestBuiltinSQLRecoveryAfterTargetCommit' -count=1 -v -timeout=120s` passed (exit 0, 3.249s). The reference path read 8 rows, filtered 1, committed 7, confirmed 3 deliveries, and released all InFlight data. Retained target: `reference.target_928d15ed8f8b`. Recovery targets `reference.recovery_e9d37c472569` and `reference.recovery_a10000d059a9` preserve, respectively, exact upsert replay and explicit insert duplicate failure. No target was cleared.
- VERIFIED: CSV path isolation and actual read-byte bounds were repaired after real red tests demonstrated cross-root access and post-open file growth bypass. File resources now use tenant-scoped environment references; a relative path is opened through an `os.OpenRoot` capability. Errors do not expose the resolved root. The API gate `go test -race -mod=readonly ./internal/api -run 'TestBuiltinCSV' -count=1 -v -timeout=120s` passed (exit 0, 2.492s), including authorized-root traversal/symlink rejection, real file growth, CSV/PG round trips, partial output, and lock cancellation. Evidence: `/tmp/planx-csv-api-reference-4086325921`, `/tmp/planx-csv-authorized-boundary-reference-2299345170`, `/tmp/planx-csv-growth-reference-3537458536/growth.json`; target `public.csv_api_ref_8867150d86134b49bd6bcbe80ea26b3d`. Whole-file atomic publication and a durable CSV source cursor are NOT claimed by these tests.
- VERIFIED: Lookup snapshot refresh publishes a completely validated candidate at a batch boundary; the default remains execution-fixed. Batch cache misses use one read-only repeatable-read transaction; TTL cache hits can still be mixed-age. Actual resource revision changes fence an existing instance. Expression/records/Lookup race suites passed (3.541s/4.218s/6.146s), and `TestBuiltinLookupRecoveryUsesCurrentDimension` passed (2.411s). Logs: `/tmp/planx-builtin-lookup-20260908/verified-packages.txt` and `api-recovery.txt`.
- Recovery boundary: both Lookup modes were tested after target commit and source-checkpoint failure, followed by a real dimension mutation and a new execution. The supported policy reloads the CURRENT dimension: replayed upserts changed the first two rows from dimension version 1 to 2. Source cursor, TTL, a snapshot label, and connection revision do not retain historical dimension contents. Fixed historical joins across executions remain unsupported; do not report them as verified. Targets `reference.lookup_recovery_221e1e21f423_target` and `reference.lookup_recovery_a32e5da980c4_target`, their first-commit copies, and checkpoint databases remain available.
- Environment incident: SQL Server's isolated container exited 137 with `OOMKilled=true`. It was restarted in place with a 4 GiB container limit instead of 3 GiB, preserving the original database. An actual SQL query confirmed version 17.0.4065.4 and the original 8 source rows before the successful reruns above. This is not a connector compatibility failure and no database was reseeded.
- UNVERIFIED: real PostgreSQL COMMIT-response loss and actual OS-process crash gates are being executed separately from callback-failure tests. A callback failure alone is not evidence of process-crash recovery.
- Historical environment checkpoint: both non-privileged openGauss 6.0.5 ARM64 startup attempts exited 1 before test user/database creation; the second attempt used reduced buffers and only `SYS_NICE`. Neither was OOM-killed, and no openGauss delivery pass existed at this checkpoint. The 2026-09-12 x86_64 Sink gate at the top supersedes this as current openGauss status. Oracle still has no approved reachable acceptance environment.
- IMPLEMENTED / awaiting manual verification: the updated Engine backend was built successfully and started on local port 18080 using the same isolated SQLite database. Designer on 18081 retains the existing draft. No reference connection resource was recreated during the restart.

## M7 real crash gates and reviewed artifacts, 2026-09-09

- VERIFIED: the real PostgreSQL COMMIT-response-loss test passed after independently observing that PostgreSQL committed 3 rows. A transparent proxy observed one COMMIT request and one server completion, then dropped the response. Runtime reported one unknown target commit, zero confirmed rows, zero source ACKs, no checkpoint and zero InFlight; no second write was attempted. Latest retained target: `reference.commit_loss_be103cffb2cf`.
- The first actual child-process kill exposed a real monitoring defect: the old execution remained RUNNING after another process reopened the database and reconciled all data. That failed test and target were retained, not skipped or softened.
- VERIFIED after repair: `OpenSQLiteExecutionOwner` acquires a local, nonblocking OS file lock before atomically marking old PENDING/RUNNING executions FAILED with an interruption diagnostic. It preserves progress and node statuses. Plain store/coordinator observers do not scan. A second compliant Engine is rejected; symlink paths are canonicalized and hard-linked database aliases are rejected. The owner lock is held until workers join or the process exits. Existing pre-lock Engine versions must be stopped before this first upgrade; this is not a distributed lease or HA implementation.
- VERIFIED: the same real OS-crash test now passed using the actual startup ownership entry point. Owned child PID 64975 was killed after the target committed 3 rows and before checkpoint persistence. A distinct recovery child PID 64978 reconciled one interrupted execution, explicitly replayed with upsert, reconciled 8 exact target rows and 3 confirmations, then proved a further reopen reads zero rows. Latest target: `reference.process_crash_4efb0f99222d`. Combined real fault command exited 0 in 5.188s. Raw evidence remains in the reported `planx-commit-loss-461896751` and `planx-process-crash-4008049118` temporary directories, including startup and old-execution snapshots.
- Native macOS ownership/concurrency/race tests passed; Linux amd64 and Windows amd64 lock wrappers cross-compiled successfully. Cross-compilation is not a claim of native platform execution.
- CLEANUP: only the 12 reviewed ignored Mach-O binaries and handshake files under Engine `plugins/{csv,postgres,processors,sqlserver,processor-passthrough,sink-stdout}` and their empty directories were removed. No tracked source, source repository or user change was removed. This removes the known stale duplicate-registration artifacts, not the need for final repository/test migration review.
- IMPLEMENTED packaging fix: Engine Dockerfile now builds Designer with its committed npm lockfile, copies fresh UI assets before embedding the executable, and carries project/Go dependency license notices. A Dockerfile-specific context filter excludes unrelated repositories, Git data and common generated/runtime artifacts. This Docker image has not yet been built or accepted; host standalone acceptance is separate.
- Go license collection: `planx-engine/THIRD_PARTY_NOTICES.txt` contains selected production dependency LICENSE/NOTICE texts plus pinned Oracle/openGauss driver notices. MySQL's license is MPL-2.0, not MIT. Arrow experiment dependencies and frontend JavaScript licenses are outside this collection; no claim of a complete legal release audit is made.

### Integrated gate and Oracle precision boundary

The first whole-Engine gate on 2026-09-09 used the approved PG, SQL Server, MySQL
and RabbitMQ environments with `go test -race -mod=readonly -p 2 ./... -count=1
-timeout=180s`. It exited 1. Evidence is retained under
`/tmp/planx-engine-full-gate-20260909.s0PGPL` (private raw log, sanitized log and
exit code). It found two failures; no test was deleted or skipped:

- `TestExecutionCoordinator_Launch_PropagatesContextCancellation` still expected
  the old asynchronous result from an already-canceled request. The new admission
  path correctly returns an error wrapping context.Canceled before creating an
  execution. The regression now strictly checks the error chain, absence of a
  fake execution and released budget. Separate post-admission cancellation tests
  verify durable background execution and explicit coordinator shutdown behavior.
  Targeted race tests repeated three times passed (3.557s).
- `TestOraclePinnedNumberRoundTripAndLossGate` exposed a real boundary distinction.
  Oracle 10.2 documents nonzero NUMBER magnitudes from 1e-130 inclusive to 1e126
  exclusive. The pinned go-ora v2.9.0 canonical encoding of positive 1e-130 is two
  bytes, but its local String decoder returns zero. A noncanonical expanded form
  had appeared to roundtrip while requiring 67 bytes, exceeding Oracle's 1..22
  byte NUMBER representation. Binding now normalizes mantissa/exponent and checks
  exact driver roundtrip; unsupported/lossy values fail explicitly. Legal-but-
  driver-limited values are not mislabeled as database range errors. This is pure
  driver evidence, not an Oracle server compatibility pass.

Oracle source implementation is partial: only the declared bounded numeric,
civil date/time, timestamp-with-zone and other supported scalar cases are
implemented. LOB/LONG, unbounded NUMBER, ambiguous query scale metadata, LTZ and
other explicitly rejected cases remain unimplemented/unverified. Real Oracle
10g delivery remains BLOCKED by the missing approved environment and must also
resolve relevant driver/type limitations. No Oracle sink or openGauss Source is
added. At this 2026-09-09 checkpoint, openGauss Sink remained unverified against
a real server; the 2026-09-12 x86_64 gate at the top supersedes that status.

## 2026-09-09 integration continuation

The acceptance matrix now records the Catalog matrix pass, actual main-process Catalog/metrics bootstrap, SQL namespace-v2 real cross-database failure-closed gate, completed required SQL/MQ failure boundaries, and the first Designer execution's actual PostgreSQL reconciliation. The original UI reference has seven exact target rows; the next monitoring run uses a new empty test-owned table, `reference.observability_c75fbb72`, rather than clearing or rewriting the first evidence target.

Actual parent commands included the targeted Catalog race test (2.607s, exit 0), `go build -mod=readonly -buildvcs=false -o /tmp/planx-builtin-ui/engine-operations ./cmd/engine` (exit 0), graceful stop of the confirmed idle owned PID 58595, and startup on the same port 18080 / SQLite path. The new exclusive owner reconciled zero interrupted executions. `GET /api/healthz` returned `ok`; `GET /api/plugins` exposed ten groups / 22 components with real operation capabilities; `GET /api/metrics` exposed initialized pending-ACK gauges. Main's old printed `/metrics` path is a misleading log string, not the actual route, and is being corrected by its owner.

The original execution's read-only SQL evidence was actually executed and saved, not merely authored. The independent mirrored-fixture comparison returned 8 source / 1 filtered / 7 expected / 7 actual / 0 missing / 0 unexpected across all ten target columns, preserving numeric, temporal, NULL, empty string and Unicode distinctions. The source mirror had been reconciled with SQL Server during fixture setup; this additional query does not substitute for a new SQL Server source read.

At this 2026-09-09 checkpoint, safe typed source preview, actual external SDK mixed-DAG regression, snapshot container smoke/frontend notices, final all-package gates and reviewed old-asset cleanup were still active. Mac lock affected only new native UI operations. Oracle compatibility and the then-current openGauss ARM64 environment were blocked as described in their evidence; the later x86_64 Sink gate supersedes only the openGauss current status. No whole-task completion claim is made.

## 2026-09-09 final local delivery checkpoint

M0 was followed by implementation and objective gates, not a plan-only stop. The
original approved brief remains unchanged in this repository. The current concise
entry point is `plans/2026-09-09-builtin-alpha-handoff.md`; the acceptance matrix
contains the final status of each completed slice and each environment blocker.

The final all-Engine command, after the temporal metadata, legacy ports, safe
field/rule diagnostics and primary-error classification fixes, was:

```sh
# In planx-engine; source only the approved private PG/MS/MySQL/MQ/namespace test env files.
PLANX_TEST_REQUIRE_SQL_FAULTS=1 GOCACHE=/tmp/planx-builtin-gocache \
  GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off \
  go test -race -mod=readonly -p 2 ./... -count=1 -timeout=180s
```

Actual exit 0, with API 20.648s, SQL 17.127s, RabbitMQ 10.160s and runtime 5.313s;
all Engine test packages passed. The sanitized command/output is retained in
`planx-engine/docs/builtin-final-integration-20260909.txt`, originating from
`/tmp/planx-engine-final-integration-20260909.oXzozg`. Explicit public-service and
sustained-slow-PG opt-ins were separate actual runs. The later public diagnostic
helper is test-only and has its own passing local race capture test; its second
and last real SOAP read failed with HTTP 403 and remains BLOCKED.

The actual production path remains API/coordinator -> one Catalog/Resolver/Plan
-> one DAG Runtime -> direct builtin SQL Server Source -> Typed Records ->
Mapping/CEL -> Lookup -> Validate/Filter -> native PostgreSQL Sink -> Source ACK.
Runtime context/retained memory, target commit, source acknowledgment and durable
checkpoint state remain distinct. The reference evidence is eight source rows,
one filtered row, seven exact target rows, three successful Source ACK callbacks
and zero terminal InFlight. Bidirectional ten-column SQL reconciliation had zero
missing and zero unexpected rows; its expected side was the originally reconciled
PG fixture mirror, not a new SQL Server read. Real SQL/MQ crash/commit/ACK failures
retain their first target outcomes and require explicit recovery without clearing.

Parent built `/tmp/planx-builtin-ui/engine-final` with
`go build -mod=readonly -buildvcs=false -o /tmp/planx-builtin-ui/engine-final ./cmd/engine`.
Build succeeded; the first following ps query was sandbox-denied and was retried
with authorized process access. Only the confirmed owned old PID 36151 was
terminated gracefully. The replacement uses the same port 18080 and SQLite file;
startup reconciled zero interrupted executions. Health and pipeline reads returned
HTTP 200, with the original two pipelines each still having one SUCCEEDED execution.
The embedded UI asset is `index-DxUVBYlb.js`. Final read-only UI preview/compatibility
confirmed actual p6 metadata and the remaining honest String-length unknown; it
created or ran nothing. Port-18081 dev-service refusal is recorded separately.

The final container artifact is `planx-engine-delivery:final-lfk13o-v2`, image ID
`sha256:d5071aa16f341ddd7ee362206782f9774de492d69f073de8b6d260bc863df61f`.
Its strict non-root health/UI/Catalog/metrics/file-permission gates passed; 287
production input hashes match the current workspace. The initial private-copy
notice-permission and metric-unit probe failures are retained. Root Compose now
has no mandatory external stdout init/manifest dependency, preserves the Engine
volume and publishes loopback 8080. Its actual config check exited 0; Compose up
was not run, and is not conflated with the independently executed container smoke.

Five obsolete local repositories were removed only after complete review, test
migration and verified complete Git-history backups. The canonical local-layout
lock and root guidance have dated retirement notes. Nine useful repositories and
all protected user work remain. No commit, push, release, remote archive/delete,
production-data mutation or paid resource was performed. Git dirtiness is not
being erased to manufacture cleanliness.

Still required: approved real Oracle 10g view evidence; a suitable real openGauss
environment rather than the current NUMA-less LinuxKit host; and an accessible
approved SOAP endpoint for actual external compatibility. The W3Schools public
endpoint's HTTP 403 is an observed blocker, not an excuse to label a local fixture
as real compatibility. Other version/vendor, endurance, identity and legal bounds
remain explicit in the matrix. The full brief is not marked complete.

Final packaging cleanup addendum: the two superseded owned smoke containers,
their image tags and their separate empty volumes were removed with six successful
non-force Docker commands after all five SQLite tables in each volume were
confirmed empty and logs/inspect/SHA/database copies retained. The final v2
container/image/volume, host reference SQLite and real test databases remain.
The actual commands and v2 build/runtime/permission RED-to-GREEN evidence are now
appended to `planx-engine/docs/docker-image-verification-20260909.md`. Unreviewed
helper artifacts and temporary evidence/build caches were not broadly pruned.
Canonical workspace-rule synchronization and its check both exited 0 after the
final matrix/index updates; no mirror was hand-edited to bypass that mechanism.

## 2026-09-09 repeated connection-plan review: remaining execution order

This is the current remaining-work refinement after the owner requested repeated
whole-plan review. Earlier phase reports retain their original evidence scope.
The source audit found that new POST /api/pipelines still saves and starts;
existing-definition PUT alone is non-executing. Complete save/run separation,
immutable execution bindings, managed credentials, per-connection stopping and
shared-checkpoint writer admission are not completed prerequisites.

The detailed current contract is [database integration](../db-connectors-design.md),
with [exploration](../discover-schema-design.md),
[workbench](../unified-ui-design.md) and the refinement in
[ADR-017](../adr/017-builtin-typed-data-integration.md). Use those documents rather
than another implementation recipe or the removed July connector plans.

### Dependency-ordered work

1. Extend existing domain resource declarations and consistent bindings, secure
   local credential persistence/trusted entry, true draft save and durable run
   request identity. Preserve exact configuration and authoring tenant consistency.
   Credential protection does not add legacy compatibility or whole-state backup
   rollback to this work.
2. Wire connection-scoped admission/stop/change and actual-use accounting across
   formal executions and independent operations, including aggregate bounded
   admission through actual cleanup. Add single writers for shared
   recovery scopes, preserve contiguous ordered confirmation, and make replay/
   publication eligibility explicit.
3. Migrate interim resources once without losing IDs/references/state; connect the
   one structured connection-first UI and table/view exploration to these backends.
4. Reconcile the real SQL Server -> Typed/CEL -> PostgreSQL Lookup -> Validate/Filter
   -> PostgreSQL -> source-confirmation slice, then the SQL view matrix. Oracle
   11.2.0.4.0 compatibility probes begin as early as its approved environment permits,
   alongside common work rather than after the entire UI.
5. Complete the unchanged SOAP/XML, HTTP JSON, PostgreSQL/MySQL, RabbitMQ, CSV and
   target matrix plus genuine external regressions. Verify replacements before
   reviewed local cleanup; do not change remotes, publish or access production.

### Review findings and design closure

The owning documents now specify the disposition of these findings. Closure here
means resolved IN THE PLAN for accepted findings; implementation/real tests remain
subject to the acceptance matrix and are not newly VERIFIED. F14 was rejected as
scope expansion, not implemented or counted as a repaired defect.

| Finding | Required resolution |
| --- | --- |
| F1 credential access/transport boundary | Trusted local/default or protected remote entry; authenticated encryption and persistent safe keys; no plaintext/config bypass |
| F2 connection revision versus resume identity | Separate audit revision from verified source/principal/read/delivery eligibility; preserve incompatible or insufficiently bound local state |
| F3 incomplete connection impact set | Bind actual runs, changed/deleted definitions and independent operations before I/O; stop and confirm release |
| F4 incorrect complete-save/run baseline | Implement non-executing new draft save and durable same-intent run acceptance with immutable binding |
| F5 kind/protocol treated as an ordinary field | Stable kind; new resource and explicit rebinding for cross-kind changes |
| F6 conflicting current ADR clauses | Explicit local amendments to ADR-010/013 and index, preserving historical/external contracts |
| F7 concurrent checkpoint writers | Exclusive shared recovery-scope admission through cleanup; distinct request IDs do not bypass it |
| F8 late lower-key visibility | Explicit supported source publication contract and real interleaved-commit negative acceptance |
| F9 known partial commits omitted from replay gate | Any committed/possibly committed required target after checkpoint needs reconciliation or verified replay, even without Unknown |
| F10 stale edit stops new work before conflict | Compare expected revision before stop/cancel effects and again at commit |
| F11 descriptor-only component ID rename claim | Clarify ADR-009: display labels differ from referenced identities; explicit migration is required |
| F12 writer exclusivity mistaken for ordered confirmation | Preserve existing ordered SQL ACK and require a non-regressing contiguous frontier; crash with a lower pending batch cannot skip it |
| F13 read-only management entry not authority-checked | Trusted Host covers all management APIs; remote access control covers reads and writes; mutation Origin/CSRF checks are additional |
| F14 hypothetical whole-state backup rollback | OUT OF SCOPE after owner scope challenge: not an observed problem or approved restoration workflow; withdraw restore-generation/legacy-compatibility expansion, retain approved credential protection and delivery recovery |
| F15 base key mistaken for result-set cursor uniqueness | Stable non-NULL unique cursor and identical strict read/confirm/resume order in the final SQL Source result; reject unsupported selections |
| F16 independent-operation lifecycle without aggregate capacity | Finite aggregate admission before I/O, excess rejection and reservations held until actual cleanup; no unbounded queue |

No runtime code, driver version, database data or test result changes merely
because this review section is added. Preserve existing successful slice evidence
without extending it to these pending requirements.

### Final plan-review result, 2026-09-09

After the owner challenged the unrequested backup-rollback expansion, the main
reviewer and an independent reviewer each completed a whole-plan review of the
same corrected design set. Neither review retained an actionable plan finding.
F1-F13 and F15-F16 are resolved in the plan (15 accepted findings); F14 is
OUT OF SCOPE and withdrawn, not an implemented fix.

The reviewed set covers database integration, workbench, exploration, AI contract,
ADR-009/010/013 current-scope amendments, ADR index, ADR-017 refinement and these
existing plan/matrix appendices. The original brief and earlier acceptance
evidence remain unchanged. Review closure does not certify unimplemented code,
real connector compatibility or end-to-end delivery. The new acceptance gates
retain their UNVERIFIED/BLOCKED status; no runtime or database test was run for
this documentation update.

## 2026-09-10 implementation increment: draft save and saved run intent

Status: IMPLEMENTED for the bounded increment below. Verification outcomes are
reported by the actual focused commands in
[Engine evidence](../../planx-engine/docs/draft-run-foundation-verification.log).
The full revised workflow and connector matrix are not VERIFIED by this increment.

- POST /api/pipelines saves a bounded incomplete draft only. PUT requires the
  editor's expectedRevision. Both preserve exact config literals and authored
  invalid edges, reject tenant/envelope conflicts, and perform no component or
  managed-resource I/O. Structural results remain invalid/unverified, not runnable.
- Saves generate a new opaque definition revision. Memory store snapshots are
  independently owned; SQLite retains actual local definitions while adding
  revision/project metadata. No execution/checkpoint rollback or legacy operating
  mode is introduced.
- Explicit POST /api/pipelines/{id}/run accepts expectedRevision and requestId.
  Under the existing coordinator admission boundary, it checks the saved revision
  and persists an immutable definition plus tenant-scoped request association
  atomically with the execution. Same intent returns the original outcome,
  including after definition edit/deletion. A changed intent conflicts.
- GET /api/executions/by-request/{requestId} resolves a lost response without
  replay. Interrupted acceptance reuses existing local ownership reconciliation.
  A failed/uncertain acceptance must not start the runtime.
- Designer exposes Save for new/incomplete drafts. Run requires the saved clean
  revision and explicit confirmation. Late saves cannot overwrite another editor
  or newer edits; non-secret pending run metadata allows querying the same request.
  The health workflow marker prevents the new Save UI from calling an old
  create-and-run Engine.
- Existing delivery/fault test callers now explicitly save then run. Their actual
  sink/source-confirmation/recovery assertions remain, not replaced by draft-only
  success. The HTTP reference harness uses two real HTTP actions.
- Public SECRET schema fields are rejected from inline draft/snapshot config.
  This is not completion of encrypted credential management, trusted entry,
  domain endpoint protection or all raw-config/export secret boundaries.

Current path: Designer Save -> draft admission -> spec store, with zero runtime
launch; confirmed Run -> saved revision/request comparison -> Resolver -> runtime
budget admission -> atomic execution/definition storage -> the same DAG Runtime.
The Executor remains domain-agnostic; component, connection and recovery owner
work remains in its existing domains.

Next dependency: shared declared resources and consistent immutable connection
bindings, secure self-service credentials/trusted management entry, then
connection-scoped stop/change and exclusive checkpoint/replay admission. The full
Source/CEL/Lookup/Sink real-environment gates, including Oracle 11.2.0.4.0, remain
required and are not certified by these local boundary tests.

### Focused gate closure, 2026-09-10

The initial tests exposed two implementation regressions: decoding a cloned
memory record into reused nested storage, and disabling the confirmation trigger
before the modal restored focus. Both were repaired after the owner requested
continued resolution. Full Designer testing then identified one existing exact-
serialization fixture still using the old update signature; its revision,
health-marker and save-only responses were synchronized without removing or
relaxing the exact numeric-literal assertions.

Actual final results:

- Focused API draft/revision/request/admission/builtin tests with go test -race:
  exit 0. The initial sandbox refusal to bind a temporary httptest loopback
  listener was resolved by the permitted local-test rerun, not by skipping it.
- Full internal/pipeline/spec tests with -race: exit 0.
- Existing MemoryStore/SQLiteStore/SpecStore regressions with -race: exit 0.
- npm test -- --reporter=dot: 38 files, 330 tests passed, exit 0.
- npm run build after the runtime UI repair: exit 0. The existing large-bundle
  advisory remains a performance warning, not a passing runtime-delivery gate.

The logs retain the original failures and the later successful commands:
[backend](../../planx-engine/docs/draft-run-foundation-verification.log) and
[Designer](../../planx-engine/docs/draft-run-foundation-designer-verification.log).
No failing assertion was deleted, no production resource was accessed, no remote
was changed, and no running deployment was switched by this increment.

These results VERIFY the tested local authoring/submission/ownership boundaries
only. They do not close the full resource-vector, credential, lifecycle, recovery
or revised real-connector gates.

### Managed resource integration and real gates, 2026-09-10

The managed resource, operation admission, saved-run binding and restricted SQL
exploration increment is IMPLEMENTED in the working tree, not wholly VERIFIED.
The [current evidence report](../../planx-engine/docs/managed-integration-implementation-20260910.md)
retains actual commands, initial failures and narrow later passes.

The approved first real chain passed on isolated SQL Server 17.0.4065.4 and
PostgreSQL 18.6: Source rows 3 -> exact CEL -> Lookup -> Validate/Filter ->
target rows 2, filtered rows 1, ACK deliveries 3, checkpoint
`9223372036854775807`, InFlight 0. Same-request dedup preserved the original
execution and target count. PostgreSQL view Preview and native SQL Server/MySQL
table/view exploration also passed at their stated restricted scopes.

A separate partial-commit ordering probe FAILED and remains failed. Its retained
target counts are 3/0, with no source ACK/checkpoint. A same-current-state Engine
exit/restart then rejected a new request with the required reconciliation error
and retained those counts. No old backup was restored and no target was reset.
This negative restart evidence does not waive the failed ordering or cleanup gate.

The new management workflow still has known code/test defects. The UI's
Connection-list response mismatch blocks reloading and Run confirmation; full
Designer testing currently has 372 passes and 2 failures. Startup path/key-sentinel,
SQL cleanup classification, profile/editor and test-compilation defects remain.
Non-SQL/full-scan replay admission and actual local migration are not complete.

Continue the existing approved dependency order:

1. Correct the identified integration defects and run full backend/Designer
   gates without deleting useful tests or weakening exact-value assertions.
2. Close checkpointless delivery/replay admission and actual partial-commit,
   source-confirmation, cleanup and connection-edit races.
3. Complete actual local resource conversion, real UI discovery/run/active-stop
   acceptance and embedded local distribution.
4. Complete the original real connector/target matrix, preserving external
   regressions. Oracle 11.2.0.4.0 waits only for its approved real environment.

This is a progress checkpoint, not completion, a new design-selection exercise
or authorization to publish, push, access production or restore old execution state.
