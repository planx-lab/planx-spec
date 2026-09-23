# Builtin data integration acceptance matrix

## Current verification supersession (2026-09-13)

This section is the current acceptance state and supersedes older status rows
where they conflict. Dated evidence and preserved RED artifacts remain historical
evidence; they are not erased or reclassified.

| Capability | Status | Current evidence and boundary |
| --- | --- | --- |
| Oracle 11.2.0.2 XE scalar and projection-view Source | VERIFIED | Real isolated XE `11.2.0.2.0`; exact integer/decimal, negative-scale `NUMBER`, NULL/presence, batching, EOF and cleanup passed under `-race`. Ambiguous unbounded `NUMBER` is rejected before data read. |
| Oracle XE -> Typed Records -> Mapping/CEL -> Lookup -> Validate/Filter -> PostgreSQL Sink | VERIFIED | One fresh final-code run: source `3`, mapped/looked-up/validated `3`, filtered `1`, committed `2`, unknown commits `0`, cleanup errors `0`, InFlight/budget `0`. See [Engine evidence](../../planx-engine/docs/evidence/oracle-xe-vertical-20260913.md). |
| Oracle query-source confirmation | OUT OF SCOPE | Query Source has no durable token/ACK/checkpoint contract. Runtime delivery completion is not reported as durable Oracle source confirmation. |
| Oracle 11.2.0.4 Enterprise Edition compatibility | BLOCKED | No approved real `11.2.0.4.0` EE endpoint has been exercised. XE `11.2.0.2.0` evidence must not be promoted to this row. |
| Oracle empty-vs-NULL LOB and streamed LOB | BLOCKED | Real XE exposes `go-ora/v2@v2.9.0` semantic/transport failures for empty CLOB/BLOB in both INLINE and STREAM paths. No silent coercion or unsafe workaround is accepted. |
| Oracle `TIMESTAMP WITH LOCAL TIME ZONE`, LONG and other excluded legacy types | UNVERIFIED | They remain outside the verified projection subset and must be gated explicitly. |
| Runtime successful-DAG cleanup ordering | VERIFIED | Regression proves successful DAG closes builtin sessions before cancellation; failed/stopped/unread paths cancel before cleanup. Runtime package race gate passes. |
| Final embedded Designer assets and managed Connection probe | VERIFIED | Final embedded binary serves the expected UI assets; both old and final binaries pass the same read-only managed Connection probe once the held PostgreSQL tunnel exists. The earlier 8 ms Open failure occurred before that tunnel started, not from a binary regression. |
| Final embedded Designer fresh full pipeline run | VERIFIED | Actual UI created and saved new pipeline `8e88e7f9-3fec-49f5-8698-66018256a7fd`, then ran execution `d4cf7973-d92c-4685-9872-af7d23642997` exactly once: source/map/lookup/validate `3`, filter `3 -> 2`, sink attempted/committed `2`, unknown `0`, ACK `3`, cleanup/InFlight `0`. Independent PostgreSQL `EXCEPT ALL` returned missing/unexpected `0`; cursor checkpoint reached max `record_id`; both recovery contracts are `clean`. |
| Real SOAP endpoint compatibility | BLOCKED | No approved real SOAP service is currently available; doubles do not satisfy connector compatibility. |
| SQL Server custom-query unsafe recovery refusal | VERIFIED | Source-before-sink and target-before-BEGIN retain target `0`, ACK `0`, absent checkpoint and unsafe scopes. After assertion/connection correction and same-SQLite reopen, Run returns HTTP `409 recovery_blocked` before new execution or component I/O because the custom query lacks an owner-proven no-effects guarantee. No target was cleared. |
| Current whole-Engine race gate after the 2026-09-13 lifecycle changes | VERIFIED | `go test -race -count=1 -timeout=180s ./...` passed across the Engine module after the lifecycle and Oracle acceptance changes. The lint and binary-build gates are reported separately. |
| Current Engine lint gate | VERIFIED | Full `golangci-lint run ./...` completed with `0 issues` using the compatible Go 1.26.6 toolchain. |
| Current Engine native binary build | VERIFIED | `go build ./cmd/engine` completed successfully after the lifecycle and Oracle acceptance changes. |

Authority: [the original approved brief](Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md) and ADR-017. This is a living evidence index, not a reduced replacement specification. The original brief remains intact.

Status vocabulary: IMPLEMENTED means code exists; VERIFIED names an actually executed gate; UNVERIFIED includes incomplete or not-yet-executed work; BLOCKED names an external prerequisite; OUT OF SCOPE is used only for an expressly excluded capability. A component test does not verify the API, Designer, another database driver, or a production deployment.

> Current openGauss update, 2026-09-12: the openGauss 6.0.5 Linux x86_64
> Sink subset is VERIFIED through the real HTTP control plane, managed
> Connection, Catalog, Resolver and DAG Runtime. Insert, update, representative
> exact values, batch rollback, source-confirmation separation and actual
> lock-wait cancellation passed. Older rows below that say openGauss was
> BLOCKED preserve dated ARM64 Docker Desktop checkpoints; they are superseded
> as current status, not erased as historical evidence. openGauss Source,
> Upsert, other versions and production deployment remain unverified or outside
> the approved component scope as stated.

## Architecture and common data path

| Requirement | Current status | Evidence or remaining boundary |
| --- | --- | --- |
| One Catalog, Resolver, DAG Runtime | IMPLEMENTED; reference DAG VERIFIED | Builtin factories run directly through the existing resolved runtime. The Executor does not dispatch database-specific logic. |
| Official migrated capabilities are builtin-only | IMPLEMENTED in catalog; cleanup UNVERIFIED | Duplicate external IDs fail registration. Old local artifacts/repositories and build entry points still require reviewed migration/cleanup. |
| Typed Records as the internal backbone | VERIFIED in component and reference DAG gates | Schema/Value/Batch preserve exact typed values; protobuf/JSON is not the builtin transport. |
| Decimal, int64, uint64, NULL/presence and ownership | VERIFIED in SDK/component gates | Exact decimal arithmetic, narrowing rejection, cloned binary/nested values, distinct missing/NULL/empty. Each target's supported type matrix still applies. |
| Time, UUID, Binary and nested boundary types | VERIFIED in SDK/HTTP gates; full target matrix UNVERIFIED | Civil dates/times differ from absolute timestamps. A target with lower precision rejects narrowing rather than silently rounding. |
| CEL, not a new expression-language selection | VERIFIED | Decimal-preserving CEL operators, bounded compilation/evaluation and explicitly typed results. |
| Arrow representative comparison | VERIFIED for the measured slice; typed-row retained | Corrected selectors, 8/4096 rows, both actual database Sources and 24 independent processes passed. The 4096-row bridge adds about 59.23 MB allocation without improving throughput. ADR-017 records the bounded decision; this is not an Arrow-native/vectorized performance claim. |
| External protocol/SDK/template remain runnable | VERIFIED in real subprocess/socket race gates | SDK docs retain full evidence. Typed Source data comes from a dedicated SDK test binary; the template Source EOF scaffold is separately tested. |
| Independent source confirmation, sink commit, recovery and InFlight | VERIFIED in reference and partial-commit tests | Separate counters and error categories; neither successful cleanup nor a target commit implies source confirmation. |

## Source matrix

| Source | Component | Full delivery path | Limits / remaining acceptance |
| --- | --- | --- | --- |
| SQL Server | VERIFIED against 2025 CU7, 17.0.4065.4 | VERIFIED: Source -> Mapping/CEL -> Lookup -> Validate -> Filter -> PostgreSQL -> source confirmation | Table/view/query, typed parameters, case-sensitive metadata, bounded reads and exact temporal/decimal handling tested. Designer workflow and a UI-created delivery are separately verified below. No claim for untested SQL Server versions. |
| PostgreSQL | VERIFIED against 18.6 | VERIFIED as source for several real target paths | Opt-in signed primary-key table cursor has restart/version evidence. Arbitrary SQL is not a durable source snapshot. |
| MySQL | VERIFIED against 8.4.8 | VERIFIED through Catalog/API/DAG to PostgreSQL | Prepared uint64 maximum, Decimal(65), views, cursor, transactions and injection isolation passed. The API path preserved `18446744073709551615` through an explicit Decimal(20,0) projection and acknowledged both source deliveries. |
| Oracle 11g 11.2.0.4 view | IMPLEMENTED only for the declared subset; real environment BLOCKED | BLOCKED | Oracle 11.2.0.4 is the current acceptance target. The pinned go-ora v2.9.0 driver's stated 10.2+ floor is technical eligibility, not compatibility evidence for either 10g or 11g. Actual grants/charset evidence is absent. LOB/LONG, unbounded NUMBER and LTZ are not implemented. Pure tests exposed lossy positive 1e-130/1e-129 driver roundtrips; affected binding fails explicitly. These are open acceptance items, not reduced final scope. No Oracle sink is requested. |
| SOAP/XML | VERIFIED with real TCP synthetic protocol services | VERIFIED SOAP -> typed processors -> real PostgreSQL | SOAP 1.1/1.2, namespaces, Fault/business status, repeated elements, explicit secondary decoding and XML resource rejection. Vendor compatibility is UNVERIFIED, not implied by httptest. |
| HTTP JSON | VERIFIED with real TCP synthetic protocol services | VERIFIED HTTP JSON -> typed processors -> real PostgreSQL | Explicit paging/end condition/type mapping/auth/size/rate/deadline policies. No arbitrary WSDL/XPath/script or automatic durable remote cursor claim. |
| RabbitMQ | VERIFIED against isolated 4.2.9 broker | VERIFIED typed and explicit JSON Source -> PG + RabbitMQ sinks -> source confirmation | QoS, stable message identity, bounded decoding, manual ACK, no-route/redelivery and publisher confirms tested. Confirmation is not consumer business completion. |
| CSV/file | VERIFIED with actual isolated files | VERIFIED CSV -> Mapping -> Validate -> PG, plus export readback -> PG | Tenant file resource and capability-relative paths; authorized-root traversal/symlink attacks and post-open growth reject. Source completion does not persist a file cursor. |

## Target matrix

Supported modes must be declared per driver. A missing mode must not be silently implemented with another mode or treated as an environmental incompatibility.

| Target | Current evidence | Still required or expressly limited |
| --- | --- | --- |
| PostgreSQL | VERIFIED actual writes, exact reconciliation, transaction errors, upsert replay and insert duplicate failure | Real COMMIT-response-loss and OS-crash gates are tracked separately below. No implicit DDL/clear-and-retry. |
| SQL Server | VERIFIED actual component modes/types/presence, partial updates and Catalog/API insert/update | PostgreSQL Source -> SQL Server target insert/update each committed 3 exact rows and acknowledged 2 deliveries; update preserved unrelated and unselected values. Unsupported Upsert remains explicit. |
| MySQL | VERIFIED real component modes, generated/default/presence behavior, bidirectional PG reconciliation and Catalog/API insert/update | PostgreSQL Source -> MySQL target insert/update each committed 3 exact rows and acknowledged 2 deliveries; update preserved unrelated and unselected values. Unsupported Upsert remains explicit. |
| openGauss | VERIFIED against 6.0.5 on Linux x86_64 for the requested Sink subset | Native v1.0.8 connector through managed Connection/Catalog/API/DAG: insert and update each committed 3 exact rows and acknowledged 2 CSV deliveries; update preserved an unrelated row and unselected column. A constrained second batch rolled back while retaining only the earlier committed/ACKed prefix. Actual lock-wait cancellation committed/ACKed 0 and released InFlight. Decimal(38,18), int64 extrema, NULL/empty, Unicode, Binary, DateTime and Timestamp readback matched. No Source or Upsert claim; ARM64 LinuxKit remains a historical environment-specific block. |
| HTTP | VERIFIED actual HTTP request/response and PG Source -> HTTP Sink | Explicit success/business predicates; received-write response loss is unknown and is not blindly retried. Vendor idempotency behavior remains endpoint-specific. |
| RabbitMQ | VERIFIED publisher confirms, routing and no-route handling in a multi-sink DAG | Confirms establish broker acceptance, not downstream business processing. No automatic resend of an uncertain write. |
| CSV/file | VERIFIED real create/append/overwrite, exact roundtrip, fsync-per-batch, partial output and cancellation | Whole-file atomic publication is not implemented by the verified per-batch behavior. Explicit overwrite is destructive at Open; it is not used to conceal a failed test. |

## Processor and Lookup matrix

| Capability | Status | Exact scope |
| --- | --- | --- |
| Mapping ordered project/rename/copy/drop/default/cast/compute | VERIFIED | Metadata and presence preserved; earlier operations feed later ones; unsupported/inexact conversions reject. |
| String/date normalization and static dictionaries | VERIFIED | Explicit operations and deterministic dictionary missing policies; no hidden case/collation normalization. |
| Validate schema/presence/CEL | VERIFIED | Strict boolean predicates and bounded redacted failure reports. |
| Filter and empty output | VERIFIED | Ordering/schema/completion preserved; zero rows are not source EOF. |
| Mask delete/fixed/partial | VERIFIED | Unicode-rune boundaries and isolated output. Pseudonymization without an approved key contract is not claimed. |
| Template | VERIFIED | Bounded text construction with explicit plain/HTML/JSON escaping; no sending or executable SQL generation. |
| Passthrough | VERIFIED | Independent typed output; not an alternate byte runtime. |
| Records JSON/CSV/XML extraction/format boundaries | VERIFIED in the relevant Source/Sink protocol and roundtrip gates | Brief lines 196/205 do not require a standalone Component for each capability and explicitly avoid mandatory conversion nodes. Exact encoding, presence, escaping, bounds and failure evidence belong at the boundaries; no extra processor ID is required. |
| Lookup snapshot | VERIFIED against real PostgreSQL | Composite/exact keys, missing/multiple/collision/NULL policies and bounded immutable execution snapshot. Optional batch-boundary refresh validates the entire candidate before publication. |
| Lookup parameterized batch/TTL | VERIFIED against real PostgreSQL | Deduplicated misses read under one read-only repeatable-read transaction; failed candidates do not publish partial cache state. TTL cache hits can remain mixed-age. |
| Lookup tenant and resource revision | VERIFIED with SQLite metadata and actual PG reads | Revision changes fence an existing instance. A resource revision or label is not stored dimension content. |
| Lookup recovery consistency | VERIFIED for CURRENT-dimension replay only | Both snapshot and batch modes reloaded changed dimensions after a commit/checkpoint failure, and replayed upserts changed previous associations. Historical content pinning across executions is unsupported. |

## Failure, resource and operational gates

| Gate | Status | Evidence / next action |
| --- | --- | --- |
| Target committed, source checkpoint fails | VERIFIED | Real SQL Server/PG targets and reopened SQLite. Upsert reconciles; insert replay explicitly fails without clearing the target. |
| One target committed, another target unknown | VERIFIED for HTTP and broker paths | Source remains unconfirmed; target outcomes and released InFlight are distinct. |
| PG server committed, COMMIT response lost | VERIFIED | Actual PG commit of 3 rows, one dropped COMMIT response, unknown target outcome, no retry/source ACK/checkpoint and zero InFlight. Latest target: reference.commit_loss_be103cffb2cf. |
| OS crash after targets commit before source confirmation | VERIFIED on macOS | An owned process was killed at the actual checkpoint boundary. A new process explicitly replayed and reconciled 8 exact rows, then a further reopen read zero. Startup now marks the old execution interrupted/FAILED under exclusive execution ownership. Latest target: reference.process_crash_4efb0f99222d. |
| Every seven required fault positions | UNVERIFIED as a complete matrix | See the explicit seven-position index below. Individual successes do not establish the whole matrix, and an unknown second Sink outcome does not prove an explicit second Sink failure. |
| Ordered fan-in, branches, multiple sinks, empty/filter, cancellation | VERIFIED in runtime unit/integration gates | No opaque byte concatenation. Unsupported mixed typed/opaque edges reject explicitly. Full real multi-target matrix remains separate. |
| External process capacity and cleanup | VERIFIED | Capacity is checked rather than hanging at bootstrap; partial-start/cancel processes are cleaned up. |
| Engine/execution/typed and opaque retained-byte budgets | IMPLEMENTED; targeted race gates VERIFIED | Global admission and per-execution limits. Accounts typed records/schema and opaque payload capacity; not total RSS or all driver/factory temporary allocations. |
| Independent bounded cleanup | VERIFIED in component/runtime gates | Cleanup uses a bounded independent context; failure/cancel does not become source confirmation. |
| Secret/resource/path isolation | VERIFIED in focused resource, CSV and HTTP tests | Resource metadata carries environment references, not secret values. Actual environment remains private. Whole-system audit pending. |
| Designer manual reference execution | UNVERIFIED | Latest isolated backend is running on 18080 with the same SQLite database; UI is on 18081. Successful configuration validation is not a connection or delivery test. |
| Standalone packaging/startup | IMPLEMENTED; final acceptance UNVERIFIED | Isolated-cwd builtin startup works; the reviewed stale binary/handshake artifacts were removed. Docker now builds and embeds current Designer assets, but the changed image has not been executed. Final normal-cwd/single-binary acceptance is pending. |
| Canonical-first documentation and mirror sync | IMPLEMENTED; initial sync VERIFIED | ADR-017 records the approved change, supersession keeps history, original brief is preserved. A final synchronization gate remains. |
| Dependency/license and old repository/test migration audit | UNVERIFIED | No blind local or remote deletion. Keep useful regression coverage before removing duplicate official implementations. |
| Push, remote archival, release and production access | OUT OF SCOPE | Not performed and not authorized by this task. |

## Evidence index

- `2026-09-08-builtin-data-integration.md`: baseline commits/protected changes, stage commands, failures and recovery notes.
- Engine `internal/builtin/*/README.md`, `VERIFICATION.md` or `EVIDENCE.md`: actual component limits and executable gates; older package-level handoffs must be read with later assembled API evidence.
- Engine `internal/api/builtin_*_test.go`: actual Catalog/Resolver/Runtime reference and fault paths.
- Engine `testdata/builtin/`: durable synthetic source/dimension fixtures and setup policy; no credentials.
- Engine `benchmarks/typed-records/`: isolated Arrow module, raw results and limitations.
- SDK `docs/external-typed-regression-2026-09-08.txt` and `external-typed-race-regression-2026-09-08.txt`: retained real external process evidence.

No row in this matrix is permission to shrink the approved final feature matrix. Environmental blocks pause only affected acceptance steps. A successful build is not full task acceptance.

## Scope clarifications against the original wording

- CSV/file atomic behavior: brief line 268 requires the behavior of permissions, paths, overwrite/append, atomic output and partial files to be explicit. It does not unconditionally require an atomic-rename mode. The current supported contract is incremental non-atomic publication with per-batch fsync and explicitly tested partial output. Absence of whole-file atomic publication is a limitation, not permission to mislabel per-batch commits as whole-file publication.
- Records conversion: brief lines 196/205 explicitly say capability need not equal a separate Component and avoid forcing conversion nodes into every pipeline. Source/Sink boundary implementations are valid when the actual exactness, formatting and error cases pass.
- Lookup replay: brief lines 220/242 make the default snapshot execution-local. Recoverable historical contents are mandatory only when fixed-dimension replay is promised. The supported current-dimension replay policy states that a new execution can change enrichment and upserted associations; labels and TTL do not create historical guarantees.
- Webhook/push is a future reusable input capability, not a newly added mandatory ingress implementation. Its future contract must bind route to trusted tenant/pipeline, bound request capacity/size/time and apply backpressure. Without durable reception, success must wait for required downstream completion. No durable inbox, automatic retry system or new login/RBAC system is added by this task.

## Seven mandatory fault positions

| Brief position | Current status | Required evidence |
| --- | --- | --- |
| 441: Source has read, Sink has not executed | UNVERIFIED as an individually indexed real gate | Preserve source position, prove zero target execution/writes and no false source confirmation. |
| 442: one Sink succeeded, another explicitly failed | UNVERIFIED as an individually indexed real gate | Preserve the successful target's committed rows; prove failed target outcome, unconfirmed source position and explicit recovery/duplicate policy. |
| 443: database committed, response lost | VERIFIED | Real PG COMMIT request/server-completion/response-drop evidence and independent target reconciliation; no automatic retry. |
| 444: all Sinks succeeded, crash before Source confirmation | VERIFIED | Actual owned-process kill, persisted source position, exclusive startup ownership, interrupted old execution and explicit replay reconciliation. |
| 445: Source ACK result uncertain | PARTIAL: IMPLEMENTED and component tests VERIFIED; complete real wire fault UNVERIFIED | Unknown source confirmation is separate from target commit unknown and from a known pre-attempt failure. Require actual source/broker uncertainty evidence and recovery disposition. |
| 446: Lookup timeout/disconnect, SOAP Fault, failed HTTP page, MQ redelivery | PARTIAL: individual component/protocol gates VERIFIED | Name every subcase and its target/source reconciliation; none can stand in for the others. |
| 447: Engine restart, connection recovery, position recovery and duplicate handling | PARTIAL: real process restart/cursor/upsert and insert rejection VERIFIED | Complete the explicit connection recovery and supported Source-specific behavior matrix without silently adding reconnect/retry promises. |

## Remaining detailed acceptance index

These are mandatory verification categories, not findings that every implementation is absent. The corresponding domain evidence must supply test names, executed commands and outcomes before the category is marked VERIFIED.

- Catalog/API: origin/version/install/availability metadata; lazy resource access; single normalization/defaulting authority; explicit bounded connection tests; schema/data preview; Source-to-target compatibility checks.
- Typed/CEL: precision/scale/nullability/unknown-type policy; negative scale and mixed precision; division/rounding/overflow/unsupported operations; database-to-CEL-to-Sink and HTTP-to-typed-to-Designer exact roundtrips; timezone and schema-change boundaries; reused compilation, prohibited access and bounded caches/evaluation/output.
- Lookup: case/whitespace and actual database collation differences; collision/target policy; query failure distinct from no matches; parameter grouping and original order; negative cache/byte/staleness/eviction; bounded old-and-candidate snapshot coexistence and release.
- Connector declarations: EOF versus error/empty page; reading consistency; cursor order/tie/late-update/deletion limits; each actual driver's write modes/binding/preflight/transaction policy; CSV encoding/delimiter/quotes/multiline/header/schema policy; RabbitMQ channel-scoped single ACK, reconnect/nack/requeue/unparseable-message policy.
- DAG/lifecycle: one main Source; reachable legal Sink terminals; cycle/dangling rejection; deterministic topology and fairness/order; one delivery split into several batches; duplicate completion/release rejection; unequal branch speeds; cancellation and absence of leaked work.
- Resource/performance: sustained slow targets, oversized records, multiple batch sizes, merge accumulation, Lookup cache/snapshot pressure, execution/connection limits and waits, decoding/workspace bounds, operation versus idle/execution deadlines, long-lived Sources, hardware/configuration/throughput/latency/allocation/GC/component-cost evidence.
- Isolation: tenant/credential/revision/parameters in reusable resource identity; credential rotation invalidation; cross-tenant Connection/Pipeline/Lookup references and query checks; explicit trusted identity boundary; no secrets in descriptors/logs/traces/execution records; deployment-controlled network/file/redirect permissions.
- Observability: OTel-linked Source reads/bytes/progress/last-read/unconfirmed/redelivery/errors; Processor input/output/filter/quality/CEL time; Lookup matches/cache/query/version/age/refresh failures; Sink attempts/commits/batches/latency/unknown/pool waits; Runtime bytes/batches/queues/backpressure/pending-ACK age/cleanup/recovery. Metrics need bounded cardinality, redacted located errors and truthful per-Sink execution detail, not just aggregate counters.
- Designer/Admin: truthful component availability; resource selection and explicit connection test; schema/data preview; typed Mapping/CEL checks; Lookup fields/policies/cache mode; target mode and compatibility errors; DAG/progress/quality/commit/ACK display; exact decimal/integer/time configuration and preview roundtrips.
- Final operational handoff: complete component/version and compatibility inventories; typed/CEL/Arrow decision; Lookup/cache limits; per-Source/target commit/ACK/recovery/duplicate guarantees; install/configure/run/monitor/fault instructions; all commands and reconciliation; reviewed migrated/archive-candidate repos; external-extension evidence; explicit verified/unverified alpha scope and final canonical mirror synchronization.

## 2026-09-09 integration evidence update

This section adds execution evidence; it does not declare the whole brief complete.

| Item | Status | Objective evidence and limits |
| --- | --- | --- |
| Lazy, builtin-only Catalog | VERIFIED | `go test -race -mod=readonly ./internal/builtin -run '^TestCatalog' -count=1 -v -timeout=60s` passed, 2.607s. Ten groups / 22 components, no connection resolution during registration, external duplicate rejected rather than replaced. The actual new main process returned these ten groups from `/api/plugins`. Oracle remains an unverified source subset. openGauss now identifies the exact verified 6.0.5 Sink subset; the updated Catalog gate is rerun with the 2026-09-12 evidence. |
| Connection test / target compatibility | VERIFIED for the tested operations | Separate production hooks and HTTP API; no empty writes or pretending config validation tested a connection. Real PG, SQL Server, MySQL, file and RabbitMQ fixtures passed. HTTP HEAD probes are not evidence of business POST/SOAP/write permission. A missing hook is explicitly unsupported. Static compatibility requires the post-Mapping/Lookup typed schema and still requires runtime value validation. See domain operation tests and `/tmp/planx-builtin-domain-hook-gate.32F6pd`. |
| SQL cursor namespace binding | VERIFIED for the measured namespace change | A same-reference/version/schema connection switch to another actual database now rejects the previous checkpoint unchanged. Content contract/version 2 remains under `sql.cursor.v1`; old unbound version 1 fails closed, with no implicit reset or migration. Source identity observation and reads use the same retained connection. Only a digest is persisted. Three password-only identity tests are pure tests, not actual shared credential rotations. This is not proof against an in-place database restore retaining the same identity. |
| Required fault points 441 / 442 / COMMIT response loss / process crash | VERIFIED for retained real fixtures | New cleanup/observability code passed all five SQL fault gates, 8.409s, `/tmp/planx-runtime-observability-sql.ohmeCt`. Strict 441 has actual Source read=3, Sink.Write calls=0, target=0, ACK=0 before correction and recovery. Explicit fanout failure has committed target=3 and rejected target=0 before explicit recovery to 8 each. No target clearing or implicit retry hides the first outcome. |
| Source ACK transport uncertainty | VERIFIED for actual RabbitMQ wire faults | `go test -mod=readonly -race -count=1 -timeout 120s -v ./internal/api -run '^TestBuiltinRabbitMQ(SourceACKTransportLoss|Reference|JSONReference)$'` passed, 7.948s. Both Basic.Ack not delivered and ACK delivered / QoS reply lost are exercised. The latter broker queue is empty despite Source.Ack returning an uncertainty error; no message is republished to fake replay. `acknowledgedDeliveries` counts nil Source.Ack results, not remote durable acknowledgements. Logs: `/tmp/planx-builtin-rabbitmq-ack-loss-20260909` and `/tmp/planx-builtin-stats-20260909`. |
| Runtime lifecycle and observations | VERIFIED in direct/runtime/API tests; live traffic sampling pending | Repeated race gates cover actual typed row counts, explicitly labeled byte estimates, queue/backpressure time, pending ACK age, cleanup errors/duration and per-instance fixed-key domain snapshots. Close errors are joined without undoing committed or acknowledged facts. SQL/CSV, HTTP, records, lookup and RabbitMQ domain hooks have real fixture evidence. Main's compiled call to `internal/telemetry.InitMetrics` and live `/api/metrics` zero pending gauges were checked. The old MQ fault wrapper does not forward Stats and is not evidence of Runtime domain sampling. |
| Original Designer reference execution | VERIFIED, with a stated reconciliation oracle | Execution `dfadaa6e-f42a-40ba-aaad-166a75ff62ea`: Source=8, filtered=1, target=7, ACK=3, InFlight=0. Actual target output is saved in Designer `docs/evidence/...pg-reconcile.txt`. A repeatable-read, read-only, ten-column bidirectional EXCEPT ALL against the initially reconciled PostgreSQL source/dimension mirror returned source=8, filtered=1, expected=7, actual=7, missing=0, unexpected=0. That comparison is not a new SQL Server read. |
| New operation / monitoring UI | IMPLEMENTED; client tests passed; new manual operation blocked | Designer reports 181 tests passing under both default and runner configurations and a successful production build. Mac lock prevents the next native UI actions. API execution can continue, but must not be labeled manual UI verification. |
| Safe typed data preview | IMPLEMENTING | A bounded, explicit source-only hook and API are being added. No source ACK, checkpoint save, target write, execution creation or automatic MQ consumption. Unsupported modes remain unsupported. Not yet an acceptance pass. |
| Container deployment | IN PROGRESS | Fresh `npm ci` exposed that the Docker install layer omitted the existing project's `legacy-peer-deps=true` policy. The narrow fix preserves that existing policy without copying credential-bearing npm configuration or changing the dependency graph. A local snapshot image build and smoke are underway; neither a sealed final artifact nor peer-declaration compatibility is claimed. |
| Actual external SDK process inside a mixed DAG | IN PROGRESS | Both typed codec boundaries already exist. Helper tests and SDK-only process tests are not equivalent to an Engine + genuine SDK process mixed-DAG gate; that additional gate is underway. |

Four old official source repositories are still clean at their recorded baseline commits and contain no tracked release/build workflow entry points. The active Engine build/module/script reference audit found one obsolete demo pipeline, which was replaced with the already-run builtin reference export. Old source/test asset review is still required before repository deletion. User-dirty external SDK/template/fixture work remains protected. No remote push, release, archive or production-data operation has been performed.

## 2026-09-09 final local integration checkpoint

These entries update the earlier chronological IN PROGRESS/IMPLEMENTING entries
for the same slices. Earlier RED runs and their data remain evidence; the full
original brief is not declared complete. The current delivery index is
`plans/2026-09-09-builtin-alpha-handoff.md`.

| Slice | Current status | Actual result and boundary |
| --- | --- | --- |
| All-Engine integration | VERIFIED | Approved PG, SQL Server, MySQL, RabbitMQ and namespace environments; `PLANX_TEST_REQUIRE_SQL_FAULTS=1 GOCACHE=/tmp/planx-builtin-gocache GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off go test -race -mod=readonly -p 2 ./... -count=1 -timeout=180s`, exit 0. API 20.648s, SQL 17.127s, RabbitMQ 10.160s, runtime 5.313s; every tested Engine package passed. Durable sanitized command/output: `planx-engine/docs/builtin-final-integration-20260909.txt`. Public-service and sustained-slow-sink opt-ins are separate, not silently counted here. |
| Typed temporal metadata and UTF-8 | VERIFIED for the measured boundaries | Optional `Field.TimePrecision` is nil=unknown, 0=whole seconds, 0..9 only on DateTime/Timestamp. Actual SQL/CSV gates cover p0/p3/p6 and SQL Server p7, exact value retention and rejection rather than rounding. Known narrower targets fail; unknown precision stays unknown. SDK real independent processes preserve p6. Three additional focused race tests reject invalid UTF-8 at Value/Batch/Encode and incoming typed-wire Decode, while Binary bytes 0,255,1 roundtrip exactly (2.340s, exit 0). No new codec or model was added for that UTF-8 check. |
| Mapping, CEL and Lookup | VERIFIED within the recorded matrices | Added bounded regex capture replacement, nested extraction/literal dotted names, metadata propagation and explicit temporal constraints; no new expression language or generic plugin framework. Necessary legacy processor behavior is tied to retained tests. Records/expression race tests and real PG Lookup zero/duplicate-result tests passed. Snapshot/batch/cache semantics and current-dimension replay are unchanged; no temporal-join or historical-version guarantee is inferred. |
| SQL/CSV legacy test migration | VERIFIED | Required behavior from 11 old SQL/CSV test files is represented by builtin legacy source/sink/driver/CSV contract tests: tail/EOF/error boundaries, empty batches, real driver arguments and metadata, transaction and rollback errors, commit uncertainty, explicit file create/append/overwrite and one-header behavior. Native error chains are preserved. The old private gob/duplicate-header/default-truncate/raw-secret behavior is intentionally not reproduced. SQL 17.098s and CSV 1.533s passed their full race gate; the final combined gate above passed again. |
| Safe source preview | VERIFIED for advertised hooks | Actual bounded API/UI previews preserve typed values, missing/NULL distinctions and precision. No execution creation, target write, ACK or checkpoint operation. SQL preview only supports its advertised base-table mode; runtime query/view support does not imply preview support. HTTP preview is GET JSON only; SOAP, MQ and unsupported modes do not silently fall back to execution. Whole-result byte limits and redacted errors have actual gates. |
| Error chain, public diagnostics, logging and Trace | VERIFIED for the tested host chain | Actual CreatePipeline/Resolver/Runtime/coordinator/SQLite tests first demonstrated leaks, then passed API/Get/List/persisted-row/WAL checks and capture of real default stdout/stderr. The actual exporter supplied 26 spans with no synthetic secret/full-record marker. Safe code/field/rule identifiers retain position, not raw CEL or row data. Private errors.Is/As remain intact. A real SQLSTATE 23514 write failure originally became execution_canceled because of joined cleanup; primary-branch classification now preserves the SQL failure as safe execution_failed. Strict source-before-sink and fanout/recovery gates passed twice (API 5.329s), without deleting reconciliation assertions or targets. Historical records, arbitrary caller logging and external plugins' own logs are not claimed to be sanitized. |
| Real sustained slow PostgreSQL sink | VERIFIED for the measured test | Explicit opt-in real PG Source/native Sink, 4096 rows, 128 commits, 2 successful Source ACKs, exact target and final InFlight/retained memory 0. Main duration 34.628s, 118.285 rows/s; delegated native write p50/p95/p99 18.316/21.600/23.940ms, separately from the intentional 250ms delay. Backpressure 25.376s; estimated retained peak 1,268,992 bytes; pending ACK age maximum 17.283s. Cancel on the eighth delayed write retains seven commits/224 rows, attempted 256, ACK 0, unknown 0, final resources 0. Evidence and full allocation/GC/cancellation measures are in `planx-engine/docs/runtime-recovery-evidence.md`, private run `/tmp/planx-slow-pg-gate.dBTbMm`. This is not RSS, 24-hour endurance, native DB capacity, CEL/Lookup stage cost or durable-source-checkpoint evidence. |
| Genuine external SDK in the shared DAG | VERIFIED | Four builtin/external Source/Processor/Sink directions use actual Manager.Discover, Pool, CatalogResolver, the same Runtime and an independent SDK process. Exact int64 extrema/42, three committed rows, two ACKs, terminal InFlight 0. Opaque input/processor and SPI-error negative cases fail without ACK/write, close once and permit the next explicit execution in the same Pool. Race count 2 passed, 7.134s, `/tmp/planx-runtime-sdk-mixed-gate.9Y0Dug`. An external window ACK is not a builtin durable checkpoint or broker receipt. |
| Final single-Engine Designer | VERIFIED for the actual UI operations | 217 client tests and production build/staging passed. The final host serves `index-DxUVBYlb.js`; read-only inspection of the existing pipeline returned eight rows and actual timePrecision 6. The time diagnostic disappeared, while tenant_key unknown_precision/static-incompatible/runtime-required stayed truthful. The original two pipelines still each have one SUCCEEDED execution. No Save/Create/Run/resource/target change was used for this gate. Port 18081 was refused; final proof used embedded 18080, not a repaired dev server. |
| Real public HTTP JSON | VERIFIED for this service | Native JSONPlaceholder Source through the common Runtime to native PG reconciled two typed rows exactly, commit 2, ACK 1, InFlight 0. Execution aeb63d97-8d5f-4fac-b348-dc154a9ca1fe and target public.public_service_json_d235dc9ba39449d6ab5d6827f6206382 are retained. This is not compatibility proof for every vendor API. |
| Real public SOAP | BLOCKED | The original public SOAP DAG failed after 397 response bytes, with zero target/ACK; its original HTTP status remains unknown. A single additional native read obtained actual HTTP 403, text/html, 399-byte Access Denied response, private HTTPStatusError and no transport error. This establishes endpoint rejection, not a SOAP Fault/parser defect. The diagnostic was Source.Read only, not a successful DAG. Local SOAP wire and bounded capture race tests pass but do not override this real failure. No further request or bypass. `planx-engine/docs/builtin-public-http-soap-evidence.md`. |
| Final container artifact | VERIFIED for build and strict smoke | Image `planx-engine-delivery:final-lfk13o-v2`, ID `sha256:d5071aa16f341ddd7ee362206782f9774de492d69f073de8b6d260bc863df61f`; Go 1.25.14 linux/arm64, CGO 0. Non-root UID 100/GID 101, independent owned mode-0600 SQLite volume, health/UI/assets/Catalog/metrics HTTP 200, 10 groups and latest timePrecision/regex schema, zero pending-ACK gauges. Three notice/license files are readable 0644 and hash-matched. All 287 production build inputs match the workspace by content hash. Private-copy mode and wrong metric-unit probe RED runs are retained, not counted as passes. This is not a registry release or a full legal/peer-compatibility audit. |
| Root deployment entry point | VERIFIED configuration; Compose execution UNVERIFIED | Removed the obsolete mandatory stdout init/manifest copy and plugin volume; retained Engine data and loopback port 8080. Protected external fixture source remains. `docker compose -f docker-compose.yml config --quiet` exited 0. The existing Dockerfile-specific ignore applies at org-root context. Compose up was not run; the independent final image was actually run. |
| Reviewed local retirement | VERIFIED | Nineteen old tracked tests/164 test functions and Admin assets reviewed, necessary behavior ported and tested, clean old worktrees/history/stash/holders checked, complete Git bundles created and verified before deleting five superseded local repositories. Nine useful repositories remain. `planx-engine/docs/legacy-official-assets-review.md` records disposition. User work remains uncommitted and protected; remote archives/releases/pushes were not performed. |
| Oracle actual view and historical openGauss ARM64 attempt | Oracle BLOCKED / UNVERIFIED; ARM64 attempt BLOCKED at this checkpoint | No approved real Oracle environment; the current driver-bound Oracle 10.2+ subset and fail-closed NUMBER guard do not pass or waive the priority Oracle 11.2.0.4 view scenario. The original brief's 10g wording remains historical, not a second current target. At this 2026-09-09 checkpoint, the tested official openGauss ARM64 image failed on this LinuxKit kernel without NUMA before a test user/database could be created. The 2026-09-12 x86_64 Sink evidence at the top supersedes that attempt as current openGauss status without claiming ARM64 compatibility. |
| Production guarantees and expansion | UNVERIFIED / OUT OF SCOPE as specified | Tested versions/modes do not prove every vendor/version; estimated retained-byte budgets are not hard process RSS bounds; 24-hour endurance/HA are not claimed. This is a trusted test control plane, not a publicly authenticated multi-tenant service. Full login/IdP/RBAC, distributed transactions, generic retry/scheduler frameworks, remote retirement, paid infrastructure and release publication were not added. |

No failure was hidden by clearing the reference targets, dropping assertions,
converting unsupported types to strings, defaulting missing values, or calling
source ACK equivalent to target commit, durable recovery state or InFlight release.

## 2026-09-09 workbench final local delivery checkpoint

The current delivery index is
[the final workbench report](2026-09-09-builtin-workbench-final-delivery.md).
This updates earlier chronological pending entries for the same slices, not the
original scope or the historical evidence. The original brief is not fully
accepted; at this 2026-09-09 checkpoint, three real-environment/compatibility
workstreams were blocked. The current openGauss status is recorded at the top.

| Slice | Current status | New objective evidence |
| --- | --- | --- |
| Processed preview and target input Schema | IMPLEMENTED / VERIFIED | Actual SQL Server -> CEL -> real Lookup -> Validate -> Filter preview: 8 input, 7 output, 4 processors, 10 fields. Reuses the existing Runtime; no persistent execution/target write/source ACK/checkpoint. Enabled OTel isolation gate: 32 top-level tests, 75 pass events, no skips. |
| Workbench configuration, safety and responsive UI | IMPLEMENTED / VERIFIED | 316/316 client tests across 38 files and production build. Recursive record.Schema editor, invalid nested draft/stale async guards, structural Run gate, truthful unknown Catalog metadata, React discard confirmation. Actual desktop operations and independent Chrome 375x812 saved-task/target/processed-sample flow; no document overflow. Accepted colors and logo retained. |
| New UI-created reference delivery | VERIFIED | Pipeline 713b00da-84b3-4bef-b416-228bf1db1a6d, execution 1534ada6-6c62-413a-93e9-423ffda0dcc3: 8 source, 1 filtered, 7 committed, 3 acknowledged deliveries, unknowns/ACK errors/InFlight 0. All six nodes and edges created through UI. Actual SQL Server source plus PG dimension/target ten-field readback: expected7/actual7, identical SHA256 6ec846dfdcf58266ca5fa3eeab0f2ff45644f4c6979a4bac596f42f066953376. Fullscan checkpoint count0 is not a durable-cursor claim. |
| Pipeline detail observation | IMPLEMENTED / VERIFIED | Detail/list both report executionCount1 and the actual latest execution; 14 focused subcases and the combined gate passed. No status inferred from layout or sample. |
| SQL Server and MySQL Catalog/API modes | VERIFIED | Five real gates: PG->SQLServer Insert/Update, PG->MySQL Insert/Update, MySQL->PG exact uint64 via explicit DECIMAL(20,0) source CAST. Each3 source/3 committed/2 ACK/InFlight0. Update preserves unselected values and unrelated row. SQLServer Binary NULL binding fixed without conflating empty Binary. Unsupported Upsert remains explicit. |
| Latest all-Engine race checkpoint | VERIFIED | Actual approved PG/SQLServer/MySQL/RabbitMQ/namespace fixtures, exit0, 621 top-level PASS records/1309 including subtests, no failures. API21.511s/SQL16.054s/MQ11.428s/Runtime5.618s. Process-crash child entry point and three public-service/slow-sink/SOAP opt-ins skipped at top level; skips are not PASS. Full gate evidence records actual mixed SDK processes and fault/recovery outcomes. |
| Actual credential rotation | VERIFIED for PG explicit-operation policy | One later test-only addition, separately raced, exit0/2.785s/no skip: old fresh login28P01, new login accepted, same namespace; explicit resource version2 fences old Lookup, reopen sees changed dimension, final sessions0 and owned role NOLOGIN/password cleared. No production change or invented automatic session revocation. |
| Current image and actual Compose entry point | VERIFIED | planx-engine-delivery:workbench-final-q76jpr, image index sha256:b241de2268e0777784140505c16383fcbdb9d6196b65fe199fa08c3a4bbfd80f. Root Compose plus isolated safety override actually started; nonroot/read-only/loopback/new owned volume, all required routes/assets/notices verified. Packaged CSV/CEL/Filter real preview2->1 exact with no execution. No push/release or existing-volume migration. |
| Canonical rules and local repository disposition | VERIFIED for this operation's scope | Existing --write and --check synchronization exited0. Nine useful repositories remain the approved layout; earlier five local retirements are not repeated. User changes remain uncommitted; no new Git-clean claim. |
| Oracle 11.2.0.4 view and necessary types | BLOCKED / UNVERIFIED | Needs the actual approved 11.2.0.4 view/fields and exact readback. LOB is not implemented; required LONG/LTZ/unbounded or tiny NUMBER cases still need explicit disposition/implementation, not merely a reachable server. No required field is silently excluded. |
| Historical openGauss ARM64 attempt and actual SOAP | ARM64 attempt BLOCKED at this checkpoint; SOAP BLOCKED / UNVERIFIED | The LinuxKit NUMA/MOT startup block is retained as environment-specific history and is superseded for current x86_64 Sink status by the 2026-09-12 gate. The recorded SOAP403 rejection remains current and needs an approved usable contract. No privileged workaround, retry/bypass or substitution pass. |

The complete original detailed acceptance index and scope boundaries remain in
this matrix and the remaining-delivery audit. Earlier raw RED runs and targets
were retained; no target clearing, test deletion or weakening created this
checkpoint. Durable final evidence is linked from the new delivery report.

## 2026-09-09 Oracle target correction

The owner's current priority is Oracle Database 11g 11.2.0.4.0, 64-bit, as
recorded in [ADR-017](../adr/017-builtin-typed-data-integration.md).
Earlier 10g entries are historical scope/results, not proof about this server.
Oracle real-environment compatibility remains UNVERIFIED; unavailable approved
environment checks remain BLOCKED. This documentation cleanup ran no connector
tests and changes no previous measured outcomes or other acceptance scenarios.


## 2026-09-09 owner-required connection and view gates

These are pending gates from the owner's clarification in ADR-017, not new
passes or changes to earlier measured outcomes.

| Gate | Required evidence | Current status |
| --- | --- | --- |
| One Connection form | One-time local DSN migration preserves IDs/references and rejects ambiguous/incomplete conversion; no dual product mode | UNVERIFIED |
| Self-service credentials | User creates database and HTTP connections without redeployment/restart; encrypted persistence survives restart; read/export/log paths disclose no secret; key failure is explicit | UNVERIFIED |
| Stop before change | All Source/Sink/Lookup users are identified; queued/starting/running users stop; concurrent dependent starts cannot cross the edit barrier; failed stopping rejects every mutation path | UNVERIFIED |
| All-task impact | Atomic version update after quiescence; all dependent evidence invalidates; new runs use the new connection; historical commits/checkpoints remain intact | UNVERIFIED |
| SQL view matrix | PG, SQL Server, MySQL and Oracle source views: discovery, field/type metadata, projection, bounded sample/read, cancellation and precision/null reconciliation in approved real environments | UNVERIFIED; unavailable environment checks BLOCKED |

A stopped execution is not a rolled-back execution. Credential-only changes and
changed source identity must not be confused when applying existing recovery
rules. Views do not gain Sink writability from readable Source support. No code
or tests were changed or executed by this specification refinement.

## 2026-09-09 reviewed Connection/workflow acceptance gates

These gates implement the existing brief and reviewed ADR-017 refinement. They
are pending, not replacements for earlier evidence and not new passes. Unit or
double evidence can establish failure/ownership boundaries; real driver metadata,
reads, writes and delivery need approved isolated environments.

| Gate | Required evidence | Current new-gate status |
| --- | --- | --- |
| New/existing draft save | Bounded incomplete business drafts persist losslessly; no external-resource I/O, secret resolution or execution; tenant conflicts rejected | UNVERIFIED |
| Bound execution intent | Saved revision/resource vector recorded before work; repeated same intent returns same outcome; changed intent conflicts; acceptance crash never silently replays | UNVERIFIED |
| Secure self-service credentials | UI DB/HTTP configuration without per-connection deploy/restart; authenticated ciphertext and key/restore failures explicit; no metadata/GET/export/log/draft/raw-config secret bypass | UNVERIFIED |
| Trusted management entry | Effective local/default exposure; untrusted Host rejected on GET and mutations, extra mutation Origin/CSRF checks; remote reads/writes protected with trusted forwarding and no bypass; tenant filter not mistaken for authentication | UNVERIFIED |
| Complete dependency admission | Source/Sink/Lookup plus probes/discovery/preview/compatibility; old active bindings survive editable-definition change/delete; no undeclared/wrong-tenant resource use | UNVERIFIED |
| Aggregate independent-operation capacity | Simultaneous probes/discovery/previews reach finite capacity; excess requests rejected before I/O without an unbounded queue; blocked cleanup retains reservations | UNVERIFIED |
| Connection change races | start/edit/edit interleavings; stale edit stops nothing; active users really end before atomic version change; failure/disconnect/crash preserve old-or-new state and truthful stopped status | UNVERIFIED |
| Shared recovery writer | Two distinct run intents cannot write the same recovery scope concurrently; late callbacks cannot save after ownership release; unrelated work remains available | UNVERIFIED |
| Contiguous confirmation | Preserve existing ordered/duplicate SQL ACK behavior; higher batch completed with lower batch pending at crash never advances past the gap; same-owner late ACK cannot regress progress | UNVERIFIED for revised ownership path; existing SQL guard retained |
| Cursor publication/result contract | Delayed lower-key visibility, mutable/backfilled sources and static duplicate-key join/view results do not become certified cursor recovery; supported unique-result/order SQL Server/PG contracts tested with real transactions | UNVERIFIED |
| Recovery eligibility transitions | Secret-only/principal/namespace/source/target/processor/dimension changes distinguished; incompatible or insufficiently bound existing local state retained and refused, never reset implicitly | UNVERIFIED |
| Partial and uncertain delivery | Known A-committed/B-not-committed, one sink committed before ACK, Unknown commit/ACK and interrupted progress all exercise reconciliation/verified replay gates without truncation | UNVERIFIED |
| Single-form migration | Actual existing resource kinds/options converted without losing tenant/ID/references; ambiguity requires completion; per-resource atomicity and no hidden old execution path | UNVERIFIED |
| SQL views | PG/SQL Server/MySQL/Oracle object kind, fields, projections, bounded/cancelled sample and exact actual reads; unsupported dependencies/types explicit | UNVERIFIED; unavailable environment BLOCKED |
| Full typed delivery | Real SQL Server -> typed precise CEL -> PG Lookup -> Validate/Filter -> PG -> source confirmation with independent exact reconciliation and separate commit/ACK/checkpoint/InFlight evidence | VERIFIED for the revised structured managed backend workflow and separately for a UI-created delivery. The 2026-09-11 guarded rerun read 3, filtered 1, committed 2, acknowledged 3 deliveries, advanced the exact cursor to `9223372036854775807` and ended with zero InFlight; fresh schema/evidence were retained. [Current rerun](../../planx-engine/docs/managed-integration-implementation-20260910.md#current-sql-server-vertical-revalidation-2026-09-11). |
| Remaining matrix and regressions | Original SOAP/XML, HTTP JSON, PG/MySQL, RabbitMQ, CSV and requested targets plus actual external protocol regressions retained | UNVERIFIED for revised workflow; unavailable environment BLOCKED |

An upsert name, a sorted sample, a version gate, an approved document or a zero-
finding design review cannot mark these gates VERIFIED. Oracle priority remains
11.2.0.4.0; another database cannot substitute for that real compatibility gate.

## 2026-09-10 bounded draft/run implementation increment

This updates implementation status, not the full gate status above. Actual
command output and exit codes are in
[the focused execution log](../../planx-engine/docs/draft-run-foundation-verification.log).

| Slice | Status and scope |
| --- | --- |
| Non-executing new/existing draft save | IMPLEMENTED; focused checks cover incomplete topology, exact literals, tenant mismatch, declared inline secrets and zero component opens |
| Saved-definition revision and run request identity | IMPLEMENTED; checks cover stale edits/runs, concurrent same intent, conflicting intent, owned snapshots and historical lookup after edit/delete |
| Local durable acceptance | IMPLEMENTED; checks use temporary real SQLite, transaction rollback/uniqueness, reopened storage and the existing interrupted-execution reconciliation; no automatic replay |
| Designer save/confirm/query flow | IMPLEMENTED; checks cover old-Engine refusal before mutation, dirty/unsaved Run gating, late responses and querying the same request after remount |
| Complete immutable resource vector and managed credentials | UNVERIFIED; not implemented by this increment |
| Connection stop/change, recovery writer and replay eligibility | UNVERIFIED; unchanged remaining work |
| Revised real SQL Server/PG/Lookup delivery, SQL views and other connector gates | UNVERIFIED for the revised workflow; prior evidence remains scoped to its original path |
| Oracle 11.2.0.4.0 | UNVERIFIED; no approved Oracle environment was exercised in this increment |
| Whole-state backup rollback / compatibility subsystem | OUT OF SCOPE; not introduced |

A saved definition snapshot is not a consistent Connection revision vector,
resource-release proof, safe-resume proof or connector compatibility result.
Unit/double or local SQLite success cannot promote any real connector row.

### Local verification result after repairs, 2026-09-10

VERIFIED for the tested local increment: focused API -race, full spec -race,
existing Memory/SQLite/spec-store -race, Designer 38 files / 330 tests, and
Designer production build all exited 0. The tests include temporary actual
SQLite persistence and injected faults; they do not use an approved SQL Server,
PostgreSQL or Oracle connector environment.

Initial snapshot-alias and cancel/Escape-focus failures were retained and repaired.
The existing precision transport fixture was updated to require revisions and
non-executing save responses; its exact-value assertions remain.

See [backend output](../../planx-engine/docs/draft-run-foundation-verification.log)
and [Designer output](../../planx-engine/docs/draft-run-foundation-designer-verification.log).
The larger complete-resource, credential, connection-change/recovery and real
connector rows above remain UNVERIFIED. There is no whole-task completion claim.

### Managed workflow evidence update, 2026-09-10

This is the latest measured status for the managed-workflow increment. It updates
the pending rows below without changing the original acceptance scope. Earlier
RED runs, targets and chronological findings remain in the
[implementation evidence report](../../planx-engine/docs/managed-integration-implementation-20260910.md)
and the linked evidence. A passing negative test is not a successful delivery.

| Capability or gate | Current status | Actual boundary |
| --- | --- | --- |
| Latest Engine aggregate | VERIFIED for the initialization-cleanup increment's local suite | `TMPDIR=/private/tmp GOFLAGS=-buildvcs=false GOPROXY=off GOSUMDB=off GOCACHE=/private/tmp/planx-go-build GOTOOLCHAIN=local go test -race -count=1 -timeout=180s ./...`, exit 0; API 10.999 s, Runtime 15.936 s, Resource 11.371 s. Environment-opt-in skips are not compatibility passes. The new helper-to-Runtime test was separately executed after this aggregate. [Evidence](../../planx-engine/docs/evidence/approved-cleanup-stop-preview-20260910/README.md). |
| SQL Server -> Typed Records -> exact CEL -> Lookup -> Validate/Filter -> PostgreSQL -> source confirmation | VERIFIED for the refreshed managed reference | Latest source, SQL Server 17.0.4065.4/PostgreSQL 18.6: 3 source rows, 1 filtered, 2 actual committed rows, 3 ACK deliveries, exact cursor 9223372036854775807 and zero InFlight. Independent exact target readback, managed revision vector and same-intent identity assertions passed. Paired race gate exit 0 / 14.078 s. [Evidence](../../planx-engine/docs/evidence/managed-final-backend-20260910.SR1jfD/README.md). |
| Required-target partial commit | VERIFIED for the refreshed negative reference | Actual first target committed 3 before releasing the second target's relation lock; second target then rejected the write, target counts remain 3/0, source ACK 0, no source checkpoint, new intent `recovery_blocked`, InFlight 0. This does not undo the first commit or establish safe replay. [Readback](../../planx-engine/docs/evidence/managed-final-backend-20260910.SR1jfD/partial/replay-gate.json). |
| Current-state native restart and run identity | VERIFIED for same-intent identity and unsafe replay refusal; incremental continuation UNVERIFIED | Native restart returned the original successful execution without another target write; the partial case returned HTTP 409 and retained target 3/0. A new continuation request was actually accepted with HTTP 200, but the new harness incorrectly expected 202 and stopped its child; the resulting FAILED execution is retained, not a successful continuation. [Audit](../../planx-engine/docs/managed-native-restart-packaging-audit-20260910-WuQYVC.md). |
| PostgreSQL, SQL Server and MySQL table/view exploration | VERIFIED for the previously recorded managed view slices | PostgreSQL restricted projection plus four SQL Server/MySQL live HTTP samples remain scoped to their actual objects, types and versions. They do not certify Oracle or all view definitions. |
| SQL connection/compatibility/typed temporal Preview | VERIFIED for the refreshed independent HTTP reference | PostgreSQL, SQL Server, MySQL and file: 4/4 PASS, no skips, package 6.033 s. Actual precision, NULL/empty/exact numeric values, row/byte bounds, tenant isolation and cancellation gates; no target write, lifecycle Open, source ACK or checkpoint authority. Original missing-publication-contract RED retained; fixture declaration corrected, production policy unchanged. [Latest log](../../planx-engine/docs/evidence/sql-http-managed-reference-20260910-a4e682/postfix-http-four-cases.stdout.log). |
| SQL Server/MySQL target modes and MySQL unsigned source | VERIFIED for the refreshed managed HTTP workflow | Five real cases: PG->SQL Server Insert/Update, PG->MySQL Insert/Update, MySQL exact uint64->PG through the explicit DECIMAL(20,0) source cast. Each 3 source/3 committed/2 ACK deliveries, no skips; saved `managed-v1` bindings exactly match both required connection revisions. No unselected-value or unrelated-row reset. [Evidence](../../planx-engine/docs/evidence/sql-http-managed-reference-20260910-a4e682/README.md). |
| Runtime ownership, cleanup and independent-operation integration | IMPLEMENTED / VERIFIED for the named fault and integration slices | PG initialization cleanup retains ErrCleanupUncertain; six fault, five declaration and two Runtime/SQLite integration subcases pass with the previously documented double scope. The deterministic HTTP change-barrier test additionally proves 409 connection_busy, zero execution/Open and one revision after a controlled lease is released. A separate real PG18.6 stop test proves native cleanup, old-vector rejection and preserved partial commits; it does not claim native busy-window observation. [Cleanup evidence](../../planx-engine/docs/evidence/approved-cleanup-stop-preview-20260910/README.md) and [current stop/barrier verification](../../planx-engine/docs/managed-integration-implementation-20260910.md#run-admission-mapping-and-stop-before-change-verification). |
| Unreconciled insert after a confirmed target commit, 2026-09-11 | VERIFIED negative boundary; not successful pipeline recovery | Real SQL Server Source -> PG Sink committed three target records before an injected checkpoint failure. Reopened managed Run is rejected with no Open/Write; exact target values, absent checkpoint and unsafe history remain. A separate direct builtin PG Source/Sink fixture proves SQLSTATE23505 and NotCommitted without authorizing managed replay. One guarded race run passed. The test-only initial-history comparison is now correctly scoped to insert; the API race aggregate passed again in 9.861 s, but this aggregate does not establish real connector recovery. Upsert and Lookup post-commit recovery remain unimplemented/unverified. [Scoped evidence](../../planx-engine/docs/managed-integration-implementation-20260910.md#insert-refusal-and-separate-native-duplicate-contract). |
| Confirmed SQL cursor, managed SQLite reopen, 2026-09-11 | VERIFIED for a clean confirmed frontier; not unsafe post-commit recovery | An independent public Run test uses real SQL Server Source and PG insert Sink. First run commits eight exact rows, ACKs three deliveries and saves the max-int64 cursor. After checked shutdown and closure, the same SQLite/pipeline/saved revision/connection vector runs with a new request and reads/writes/ACKs zero; exact target rows, checkpoint bytes and the old execution are unchanged. Guarded race gate passed in 2.767 s without SKIP. The separate native cursor gate passed in 4.561 s after restoring the required publication-order declaration; it does not prove managed unsafe replay. [Scoped evidence](../../planx-engine/docs/managed-integration-implementation-20260910.md#confirmed-cursor-reopen-without-upsert). |
| Managed post-commit upsert and current-dimension Lookup replay, 2026-09-11 | UNVERIFIED recovery capability; three positive cases remain RED | Both guarded commands actually ran without SKIP. Upsert commits three rows before the checkpoint fault; snapshot and batch Lookup each commit two before/version1 rows. Source ACK remains zero and checkpoint absent. The next Run is denied by production admission with HTTP 409/recovery_blocked in all three cases; replay I/O and final recovery assertions are not reached. This identifies an unmet safe-replay admission condition, not a connector execution failure or a successful recovery. Do not relax admission or rewrite these positive cases as passing rejection tests. [Current results](../../planx-engine/docs/managed-integration-implementation-20260910.md#current-post-commit-positive-gates). |
| Owning Engine module regression after scoped cursor-test changes, 2026-09-11 | VERIFIED non-opt-in module regression; not live connector acceptance | `go test -count=1 -timeout=180s ./...` exited 0 after local-listener permission was granted. The initial sandbox run failed because HTTP/gRPC fixture listeners could not bind loopback ports; it was not recorded as a pass. No tests or runtime behavior were changed to avoid the restriction. The three live post-commit positive cases remain unresolved. [Module result and semantic boundary](../../planx-engine/docs/managed-integration-implementation-20260910.md#recovery-semantics-and-owning-module-regression). |
| Preserve-committed local confirmation continuation, owner clarification 2026-09-11 | IMPLEMENTED and VERIFIED for the bounded graceful ACK-unknown path; process crash before durable receipt remains BLOCKED with fail-closed behavior VERIFIED | SQL Source supplies a read-only checkpoint candidate. Only a fully committed builtin delivery with a failed local confirmation and successful joined cleanup may persist it separately from the actual checkpoint. Same-contract continuation validates actual source identity, saves the exact checkpoint and processes only remaining rows. Focused SQL/Resource tests, affected-package race tests and the serial Engine module gate pass. Real PostgreSQL upsert continuation preserved the first 3 committed rows, read/wrote only the remaining 5 rows, produced exactly 8 rows and advanced the checkpoint to `9223372036854775807`; insert without continuation evidence remained HTTP 409 with the original 3 rows and no checkpoint. Real Lookup snapshot and batch paths preserved the first 2 rows with their original `before/version1` values, enriched only the remaining 2 rows with `after/version2`, produced exactly 4 rows and advanced the checkpoint to 4. A guarded real SIGKILL before receipt persistence preserved exactly 3 committed rows, left ACK 0 and checkpoint/pending absent, reconciled the orphan execution as `FAILED/interrupted`, kept both recovery scopes unsafe and rejected recovery as HTTP 409 without creating an execution. Unknown/partial target outcomes, missing evidence, incompatible contracts, cleanup uncertainty and process death before evidence persistence remain blocked. [Implementation limits and checks](../../planx-engine/docs/managed-integration-implementation-20260910.md#bounded-local-confirmation-implementation). |
| Default-path and fail-closed credential startup | IMPLEMENTED / VERIFIED for the local test scope | macOS path alias, missing-key/sentinel with managed rows, SQLite atomicity and startup replay-fence cases are covered by the passing local gates. No successful restore of an older whole-state backup is claimed or required. |
| Actual credential rotation | VERIFIED for the recorded PostgreSQL operation | Old fresh login rejected with 28P01, new login accepted; old Lookup closed before rotation, old lease cannot resolve, revision advances, reopened Lookup observes changed dimension; final owned sessions/pool 0. Matching-key and SQLite fault tests remain separate evidence. [Outcome](../../planx-engine/docs/evidence/managed-credential-rotation-20260910.154c5643a29246e2949bb63dbee33f72.outcomes.json). |
| Managed CSV/HTTP JSON/SOAP delivery | VERIFIED for the refreshed isolated native cases | Native CSV, HTTP JSON and SOAP 1.1 delivery passed; additional CSV 2->1 filtering and SOAP 1.2 wire/precision delivery passed. Exact values, target receipt/fsync and separate completion ACK/InFlight evidence retained. These local SOAP services are not a substitute for the blocked vendor endpoint. [Initial native evidence](../../planx-engine/docs/evidence/native-managed-csv-http-soap-20260910.EC8kL2), [additional cases](../../planx-engine/docs/evidence/native-managed-csv-reject-soap12-20260910.Xte0zP). |
| CSV API file modes and cancellation | VERIFIED for 7 refreshed real subcases | Real files plus PG through save->bound HTTP Run: import, create, append, explicit overwrite with retained preimage, exact roundtrip, confirmed partial prefix, and cancellation during an actual PG lock wait. Expected failed executions retained; no target reset was used to make a test pass. [Evidence](../../planx-engine/docs/evidence/sql-http-managed-reference-20260910-a4e682/csv-reference.stdout.log). |
| RabbitMQ managed delivery and ACK uncertainty | VERIFIED for 5 real scenarios | RabbitMQ 4.2.9 + PG: typed/JSON positive, required-sink no-route and both actual ACK wire-loss positions pass. Withheld ACK leaves the source message; forwarded ACK with lost QoSOk removes it while local ACK remains unknown. Both retain PG target 5 and refuse a new same-Store/pipeline intent with HTTP 409. No new database/pipeline is used as a recovery bypass. [Evidence](../../planx-engine/docs/evidence/managed-rabbitmq-20260910.IIg1BN/README.md). |
| Actual existing local conversion and obsolete-input cleanup | VERIFIED for the owned file-resource copy and local atomicity gates | Fresh WAL-consistent backup of the existing approved local fixture: same tenant/ID/reference/directory, version 1->2, managed row 1, obsolete legacy row 0; legacy env unset and matching-key reopen pass. Managed UPSERT and same-tenant/ID legacy DELETE now commit together; delete/UPSERT faults roll back. Original app/volume unchanged; original non-resource tables were empty, so nonempty historical migration and file connectivity are not claimed. No-op Apply deliberately remains a no-op. [Evidence](../../planx-engine/docs/evidence/managed-legacy-cleanup-20260910.9HbV1F.outcomes.json). |
| Structured Connection UI, drafts and stale discovery | IMPLEMENTED / VERIFIED for the raw-reference increment | 43 files / 446 tests passed; refreshed embedded UI served on native 18084. Actual browser proves switching the raw connection clears old schema, and a name-only edit still requires re-exploration while runtime revision/credentials remain unchanged. No pipeline was started in that browser gate. [Browser evidence](../../planx-designer/docs/evidence/2026-09-10-managed-pg-schema-browser.md). |
| New ARRAY column selector | IMPLEMENTED / VERIFIED for local client tests and production build | Four targeted files / 96 tests and full 44 files / 467 tests pass. `npm run build` passes TypeScript and Vite, with retained large-chunk warnings. Current assets are embedded and the isolated browser saves an incomplete PG-source draft without execution; this browser slice does not newly certify every ARRAY interaction with discovered database columns. |
| Embedded/native and container entry points | Current cleanup-fixed native startup/assets VERIFIED; prior identical-asset draft browser VERIFIED; container entry UNVERIFIED | Native managed-cleanup-20260910 builds and starts from an independent directory with its own empty Store. Current embedded JS/CSS and Catalog return HTTP 200; the owned process exits 0 after SIGTERM. The prior actual browser proved incomplete draft save without execution using the same asset names; no new browser delivery is claimed. Existing 18083/18084 remain untouched. Bridge Compose remains incompatible with the loopback listener/peer guard. [Evidence](../../planx-engine/docs/evidence/approved-cleanup-stop-preview-20260910/README.md). |
| Protected external protocol/SDK regression | VERIFIED for current selected Runtime real process/socket regression; preserved | After no-effects bookkeeping, `-race -run 'External|SDK|Mixed'` exits 0 in 6.640 s. Four actual SDK mixed directions preserve exact int64 values/read3/commit3/ACK2/InFlight0; three opaque/error cases retain successful same-Pool follow-ups. SDK, template and protected repositories remain. This is not a managed unsafe-replay pass or a replacement for every protocol repo gate. [Evidence](../../planx-engine/docs/evidence/no-effects-external-20260910/README.md). |
| Remaining recovery matrix | Partially VERIFIED; managed recovery RED | Four real post-commit/checkpoint-failure cases reach their fault boundary: SQL upsert/insert commit 3/3 rows, Lookup snapshot/batch commit 2/2 rows; all retain ACK 0 and checkpoint 0, then receive same-Store/pipeline HTTP 409 `recovery_blocked`. Positive recovery assertions remain failing. No target/checkpoint reset, replacement pipeline, or blanket unsafe-replay permission. |
| Oracle 11.2.0.4.0 | BLOCKED / UNVERIFIED | No approved real environment was exercised. Required views/types and actual compatibility are not waived or inferred from another database. |
| Historical openGauss ARM64 attempt and actual vendor SOAP | ARM64 attempt BLOCKED historically; SOAP BLOCKED / UNVERIFIED | The prior LinuxKit NUMA/MOT startup failure remains valid only for that ARM64 environment; the 2026-09-12 x86_64 Sink gate supersedes it as current openGauss status. The real SOAP403 remains unresolved, and synthetic SOAP does not replace that gate. |
| Remote publish/archive, production data, old whole-state restore | OUT OF SCOPE | No such actions taken. No Git-clean, released, zero-issue or whole-task completion claim is made. |

The original brief, chosen colors/logo, single Catalog/Resolver/DAG Runtime,
builtin-only official scope, preserved external protocol and full final matrix
remain unchanged. Source confirmation, target commit, recovery eligibility and
InFlight release remain separately evidenced.

### Subsequent managed fault and entry-point evidence, 2026-09-10

This addendum records gates executed after the aggregate above. It does not
retroactively claim that the earlier aggregate covered later fixture edits, and
it does not relax the approved recovery requirements.

| Gate | Status | Measured result and boundary |
| --- | --- | --- |
| Current API test-package compilation | FAILED / business gates NOT REACHED | The first selected checkpoint/Lookup recovery invocation exited 1 in 0.490 s: newly written `lastAdmissionCode` is unused in the Lookup reference, and `fmt` is unused in the new stop-before-change reference. Fixture identity/version read-only guards ran; test count is 0, with no new test table, SQLite, target write or dimension/checkpoint mutation. Earlier passing aggregates do not certify this later revision. |
| Actual PostgreSQL COMMIT response loss | VERIFIED for the negative case | Target committed 3 rows, one response was dropped, UnknownCommits 1, source ACK 0. The managed execution contains both exact required bindings. This is not a successful recovery. [SQL fault evidence](../../planx-engine/docs/evidence/sql-fault-managed-reference-20260910-b2c7e4/README.md). |
| Strict validation failure before Sink.Write, followed by corrected run | IMPLEMENTED fault detection / recovery FAILED | Actual source read 3, target 0 and checkpoint 0. The corrected same pipeline is rejected with HTTP 409 `recovery_blocked`. The original positive recovery assertion remains failing, not reclassified as a passing refusal. |
| Actual target connection cut before BEGIN, followed by structured connection correction | IMPLEMENTED fault detection / recovery FAILED | Initial target remains 0; the corrected target resource advances runtime revision. The next same-pipeline run receives HTTP 409. No target reset or new-pipeline workaround. |
| Actual process kill after target commit and before confirmation/checkpoint | Recovery FAILED | SIGKILL occurred after 3 committed target rows. Restart uses the same Store, pipeline, pipeline revision and both connection runtime revisions, yet the recovery request receives HTTP 409. Checkpoint remains 0; retained pre-kill counters are not post-restart cleanup evidence. |
| Managed recovery eligibility | Material semantic conflict, unresolved | Actual path is `Acquire -> validateDelivery`; any persisted non-clean recovery row is rejected before checkpoint inspection. `StartRecovery` writes unsafe, and unsuccessful `Finish` releases ownership without clearing that state. Proven no-effects and deliberately reconciled replay currently have no distinct admission path. Do not clear fences, infer no-effects from counters alone, or equate upsert with unconditional convergence. |
| Target-checkpoint persistence failure and Lookup recovery | IMPLEMENTED / VERIFIED for bounded graceful ACK-unknown continuation | Guarded real PostgreSQL upsert preserved the first 3 committed rows and processed only the remaining 5 before the exact checkpoint advanced; insert without local confirmation evidence stayed `409/recovery_blocked`, preserved the original 3 rows and independently retained native SQLSTATE 23505 coverage. Snapshot and batch Lookup each preserved the first 2 `before/version1` rows and enriched only the remaining 2 as `after/version2`. All four paths use official resource-enriched factories, structured connections, the same retained SQLite Store and bound Run. [Current evidence](../../planx-engine/docs/managed-integration-implementation-20260910.md#bounded-local-confirmation-implementation). |
| HTTP failed page, SOAP Fault and SOAP business failure | VERIFIED for 3 real local failure cases | Each commits the first page's exact 2 PG rows with 1 confirmed source delivery, then fails the next response. Failed pages deliver no records or ACK token. Actual source Close 1, checkpoint 0, unsafe fence retained, InFlight and cleanup errors 0. [Evidence](../../planx-engine/docs/evidence/managed-http-soap-failures-20260910.x7QpJ4/README.md). |
| PG committed followed by HTTP response uncertainty | VERIFIED for the real local negative case | PG 2 rows persist; HTTP receives 2 records but its response is lost, unknown commit 1, source ACK 0. This fourth case shares the passing two-test API/Registry/Runtime gate, not the separately running native binary. |
| Development entry point | IMPLEMENTED / VERIFIED for actual start, authority and teardown | `make dev` now supervises the actual Engine/Vite children, uses supported flags and fixed loopback ports, accepts only the two configured local Vite origins, and tears down both children on termination or startup failure. The isolated gate retained its database/logs and left user services alone. [Evidence](../../planx-engine/docs/evidence/2026-09-10-dev-entry-PabhI5.md). Container bridge compatibility remains unresolved. |
| Known newly authored acceptance-code errors | UNVERIFIED, five corrections awaiting owner decision | Native continuation expects 202 instead of 200; ARRAY uses an unnormalized accessible name; the HTTP helper selects PG pool assertions by node name; stop-before-change has unused `fmt`; Lookup recovery has unused `lastAdmissionCode`. The proposed fixes preserve product behavior and assertions, with the admission code added to retained evidence rather than discarded. No second patch has been silently applied. |
| Publication-order counterexamples and declared cursor continuation | VERIFIED for the measured PG/SQL Server Source slice | Real transactions demonstrate late lower keys and mutable/backfilled rows missed by `id > 2`; the counterexample Source has no cursor, token or ACK. A separate explicit `ordered_append_only` single-column signed BIGINT primary-key path confirms checkpoint 10->20 and a no-repeat reopen. Both databases passed, package 8.578 s, zero skips. This is Source/managed-lease/checkpoint evidence, not a Sink commit or whole-pipeline recovery gate. [Outcomes](../../planx-engine/docs/evidence/sql-cursor-publication-20260910.4e7c8a53bfca4418a7b0ec6137e7a2ed.outcomes.json). |
| Unsupported cursor/result-contract negative attribution | Partially VERIFIED / attribution UNVERIFIED | The selected missing-promise, query/view, UNIQUE-only and composite-primary-key cases were rejected at Factory.Open after successful resource acquisition and StartRecovery, with no source checkpoint. The shared negative assertion accepts any Open error, so it does not individually establish each refusal's precise cause. Each uses a fresh pipeline; existing-checkpoint preservation and automatic detection of a false publication promise are not claimed. |
| Automatic stop-all before connection mutation | IMPLEMENTED new reference / UNVERIFIED | The new real multi-owner reference is written, but its unused import and the shared API compilation failure prevent execution. A prior command-template interpolation error occurred before any shell/Go invocation and is not a database failure or RED test. Earlier manual Close/Finish and doubles still do not prove the full real-driver stop-before-change workflow. |
| Credential-key build-context exclusion | IMPLEMENTED / VERIFIED for synthetic Docker filtering | The dedicated Engine ignore file now excludes `**/*.credentials.key*`. Old rules exported all 4 synthetic key files; the same context with the new rule exports none and keeps `source.go`, exit 0. No actual workspace context, credential key or database was supplied. This is a scratch-only local export, not a current Engine image build. The first RED did not explicitly disable Buildx Git metadata; indirect Git use remains UNKNOWN. GREEN explicitly disables it and provenance. |
| Current Desktop host-network candidate | Positive availability FAILED / peer semantics UNVERIFIED | A non-root, no-business-data diagnostic listener bound 127.0.0.1:50074. Native loopback, native host-LAN and two independent bridge-client routes were all refused; the server received 0 requests. Thus no actual peer preservation or management-guard refusal is proved. Feature state remains UNKNOWN; native Linux and a real external client were not tested. Both owned probe containers were removed; existing services/settings/Compose were untouched. [Evidence](../../planx-engine/docs/evidence/host-network-diagnostic-20260910.Q09uHI.md). |

The SQL fault gate currently has one passing and four failing top-level tests;
the original positive recovery expectations and native target readbacks are
retained. The HTTP/SOAP failure gate has four passing selected scenarios with no
skips. These outcomes neither establish global zero issues nor complete the
original acceptance matrix. Subsequent Go invocations explicitly set
`GOFLAGS=-buildvcs=false`; earlier command histories are not rewritten.

### Active recovery implementation slice: authoritative no-effects proof

This is an implementation clarification of the approved fault/recovery scope,
not a new claim that its tests pass, an automatic retry policy, or permission to
replay an unsafe delivery. Existing historical evidence remains unchanged.

A newly failed execution may finish its own delivery fence as clean only when
its admission frontier was already clean and the owning components plus Runtime
provide complete, conservative proof that this execution had no delivery effects.
That proof must cover every actually invoked Open/Read/Process/Write/ACK/Close
path, including unfinished calls, panic/cancellation and joined cleanup. Metrics,
zero committed-row counters, zero ACK/checkpoint counts and cleanup success are
not substitutes. Missing owner proof remains unknown. Generic Runtime consumes
owner-provided facts; it does not inspect SQL, databases or component identifiers.

A Write result can contribute only its authoritative commit outcome: committed,
unknown or interrupted writes prevent no-effects clearance. Any Source ACK
attempt is conservatively excluded from this slice. An owner must establish the
absence of effects outside Write as well: CSV overwrite during Open, arbitrary
SQL queries, external plugins and other unproven calls cannot inherit permission
from a generic read/processor label. Successful joining of callbacks and cleanup
is additionally necessary; uncertain cleanup keeps reservations in place.

This slice must not retrospectively bless old unsafe executions, erase a prior
unresolved delivery when an explicit recovery attempt fails before doing new
work, clear checkpoint/target data, change a historical contract, or authorize
committed-case replay. The four current SQL/Lookup post-commit RED cases are not
no-effects candidates. Explicit recovery remains a separate same-Store/pipeline
operation requiring complete contract/resource binding and demonstrated replay
semantics; an upsert name or an unchecked request flag is insufficient.

Acceptance requires focused positive/negative fault tests and the applicable
real source-before-sink and pre-commit references. Unsupported configurations
must be named, not silently counted as passed. No zero-issue or completion claim
is made by adding this clarification.

## 2026-09-11 M5 current evidence delta

This section is the current status for the gates below. Earlier dated entries
remain execution history and must not override these results.

| Gate | Status | Current evidence |
| --- | --- | --- |
| PostgreSQL, SQL Server and MySQL SQL modes | VERIFIED | `TestBuiltinSQLModeAPIReference` passed with `-race -count=1`; PostgreSQL to SQL Server/MySQL insert and update committed exactly, and MySQL `18446744073709551615` plus `DECIMAL(20,0)` round-tripped to PostgreSQL. Evidence: `/private/tmp/planx-sql-mode-api-124446499`. |
| RabbitMQ typed and JSON delivery | VERIFIED | Real RabbitMQ 4.2.9 and PostgreSQL runs delivered 8 rows to both required sinks before source ACK, with `InFlight=0`; required no-route kept source ACK at zero. |
| RabbitMQ ACK transport loss | VERIFIED | Both withheld ACK and lost ACK response produced `unknown_ack=1`, unsafe replay fence, zero checkpoints and `InFlight=0`; no automatic replay claim was made. Evidence roots are retained under `/private/tmp/planx-rabbitmq-managed-*`. |
| CSV local file and PostgreSQL paths | VERIFIED | Bidirectional CSV/Typed/PostgreSQL, create/append/explicit overwrite, path confinement, malformed input, growth limit, partial output, cancellation, and validate-no-effects gates passed with race detection. Evidence: `/tmp/planx-csv-api-reference-380844346` and `/private/tmp/planx-managed-csv-no-effects-20260911/case-b82f8abbf9c147478286a208fc8d2cd7`. Atomic whole-file publication remains explicitly unimplemented and is not implied by per-batch fsync. |
| HTTP JSON and SOAP/XML local protocol paths | VERIFIED | Local protocol servers exercised JSON/SOAP source to Typed/CEL/Validate/PostgreSQL, PostgreSQL to HTTP, XML declaration modes, SOAP Fault, business failure, failed pagination and unknown HTTP commit. Failed or unknown paths did not source-ACK and ended with unsafe fence and `InFlight=0`. Evidence: `/tmp/planx-http-api-reference-3291197510` and the retained failure evidence directories logged by the test. |
| Public demo service compatibility | BLOCKED | The host security policy rejected outbound execution because the external destinations and payload had not been separately approved. Local HTTP/SOAP protocol behavior is VERIFIED; vendor compatibility is not. |
| openGauss 6.0.5 x86_64 runtime and Sink | VERIFIED for the requested Sink subset | The official x86_64 image on the approved Linux host passed a fail-closed NUMA syscall probe with only `SYS_NICE`, started non-privileged on loopback, and authenticated through the native connector. The race-enabled `TestBuiltinOpenGaussAPIReference` passed insert, update, exact readback, batch rollback and actual lock-wait cancellation through Catalog/API/DAG using exact Engine commit `9f4348f274acbe3a651be9c784e6c88bd52fd42f` and committed local-replace dependencies. Evidence: remote `/tmp/planx-runtime-31133b3/opengauss/fixture`, `/tmp/planx-opengauss-committed-9f4348f-20260912`, and `/tmp/planx-opengauss-api-3196020597`. The prior ARM64 LinuxKit failure remains valid only for that historical environment. |
| Oracle 11.2.0.4 compatibility | BLOCKED | No approved real Oracle 11.2.0.4 environment is available. The generic database flow and 11g-compatible query policy remain implemented but UNVERIFIED against that server. |
| Designer production gate | VERIFIED | The final full suite passed 44 files / 467 tests, lint completed with zero errors or warnings, and the production build completed. The retained color, logo and split-workbench design is embedded without changing the agreed workflow. Vite still reports a non-blocking chunk-size advisory; no threshold was raised to hide it. |
| Linux AMD64 binary | VERIFIED | After removing the superseded UI prototype and staging the resulting Designer assets through `make ui`, `CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -mod=readonly` produced a 50,725,024-byte stripped, statically linked x86-64 ELF at `/private/tmp/planx-engine-linux-amd64-ui-20260911`. |
| Multi-pass review closure | VERIFIED | Pass one found four Important and two Minor issues; pagination, history-store failure reporting, external RPC error disclosure and three stale canonical statements were repaired with regressions. Pass two found two remaining stale current-status paragraphs, which were corrected. The final narrow pass reported zero actionable findings in those areas. The repaired `internal/api` race package and subsequent complete Engine module both exit 0. |
| Complete Docker image | VERIFIED on Linux AMD64 | The exact committed runtime manifest ending at Engine `31133b3` built on `root@10.10.100.242:/tmp/planx-runtime-31133b3` (Docker 28.1.1) with `GOPROXY=https://goproxy.cn,direct` and checksum verification through `GOSUMDB=sum.golang.google.cn`. The complete build exited 0 and produced `sha256:71aee4969d77237fbd59246f8e62526547adb2389bdf2592c605626eb87a726f` (60,110,258 bytes). An isolated host-network container ran as non-root `planx`; readiness, embedded UI and builtin Catalog probes passed, then its uniquely named data volume and container were removed. The loopback-only management boundary is unchanged, so bridge publishing is unsupported and the misleading `EXPOSE` metadata is absent. Evidence remains under remote `/tmp/planx-runtime-31133b3`; no image was pushed. Earlier local Docker Desktop failures remain historical evidence, not the current gate result. |
## Oracle non-LOB temporal supersession (2026-09-13)

| Capability | Status | Current evidence |
| --- | --- | --- |
| Oracle 11.2.0.2 XE `DATE` / `TIMESTAMP(9)` exact Typed Records | VERIFIED | [Engine acceptance](../../planx-engine/docs/evidence/oracle-11202-xe-temporal-20260913.md) |
| Oracle 11.2.0.2 XE `TIMESTAMP WITH TIME ZONE` / `TIMESTAMP WITH LOCAL TIME ZONE` as exact UTC instant | VERIFIED | Session timezone is fixed to UTC; nanoseconds and SQL NULL are checked in the real Source path. |
| Oracle LOB locator / streaming | OUT OF SCOPE | Not required in the current version; no locator type or lifecycle is added to Typed Records or Runtime. |
| Oracle `LONG` | UNVERIFIED | The driver reads the fixture, but 11g catalog reports no pre-materialization length bound. Engine continues to reject it rather than risk an unbounded allocation. |
