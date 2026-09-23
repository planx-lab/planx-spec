# Builtin integration: alpha delivery index

Status: this is the dated alpha handoff for its verified subset, not proof that
the current branch has completed the brief. Use the current tables in the
[acceptance matrix](2026-09-08-builtin-acceptance-matrix.md) for remaining
implementation, real-environment and quality gates. Oracle still has missing
type adaptation as well as unavailable 11.2.0.4 evidence; external SOAP
compatibility is not established by synthetic services. The openGauss 6.0.5
Linux x86_64 Sink subset was subsequently VERIFIED on 2026-09-12. Older blocked
rows, service addresses, artifacts and test counts below describe their observed
checkpoint and must not be used as the current running-state inventory.

## 2026-09-09 local delivery checkpoint

- The current host Engine runs at `http://127.0.0.1:18080`, with test tenant
  `reference`, the existing SQLite store, and both original reference executions.
  The owned old process was stopped gracefully; the new owner reconciled zero
  interrupted executions. No pipeline was re-executed for the upgrade or final
  UI inspection. The host listener is `:18080`; this is a trusted test control
  plane, not an authenticated public deployment.
- Host binary: `/tmp/planx-builtin-ui/engine-final`, SHA-256
  `0fc6ac1e2a42ff86b48976d2c193ba1de02c466edd63d170623c9f470718d1e5`.
  Actual health is HTTP 200; embedded UI is `assets/index-DxUVBYlb.js`.
- Final image: `planx-engine-delivery:final-lfk13o-v2`, image ID
  `sha256:d5071aa16f341ddd7ee362206782f9774de492d69f073de8b6d260bc863df61f`.
  The independent smoke instance is `planx-engine-final-lfk13o-v2`, published at
  `http://127.0.0.1:54194`. It passed strict non-root UID 100 / GID 101 checks,
  health, main/lazy UI assets, CSS, Catalog and metrics. All three license/notice
  files are readable at mode 0644 and match their recorded hashes; the owned
  SQLite file is mode 0600 in the independent `/data` volume.
- The final image uses Go 1.25.14, linux/arm64, CGO disabled. Binary SHA-256:
  `ffa39c625d7e7dd2aa6f3e104cc15632f698dd51fadf92d93179fdab720ae5ce`.
  The 287 production build inputs match the current workspace by content hash;
  aggregate SHA-256 is
  `fc330a469b8fa3b88ef64c1ac6e61109679622cf10b9023bf903207c7c5fb4fc`.
  See the [container evidence](../../planx-engine/docs/docker-image-verification-20260909.md)
  for the retained permission/probe RED results, corrected strict GREEN, frozen
  source manifest and precise scope. This was not a release or registry push.
- The [root Compose entry point](../../docker-compose.yml) now starts only the
  builtin Engine, keeps `engine-data:/data`, and publishes port 8080 on loopback.
  Its obsolete external stdout init dependency and `manifest.yaml` copy were
  removed without modifying the protected external regression repository.
  `docker compose -f docker-compose.yml config --quiet` passed. Compose `up`
  itself was not run; actual container execution was the independent image smoke.
  The existing `planx-engine/Dockerfile.dockerignore` applies to the org-root
  build context and limits it to the five required modules.
- The final all-Engine race gate passed with the approved PostgreSQL, SQL Server,
  MySQL, RabbitMQ and cursor-namespace environments. The actual command/output
  is retained in [the final test log](../../planx-engine/docs/builtin-final-integration-20260909.txt).
  Public-service and sustained-slow-sink opt-in runs have separate evidence.
  A later test-only public SOAP capture helper also passed its local race gate;
  it made no production-code change.
- The final embedded UI inspection returned eight untruncated SQL Server rows
  with actual `timePrecision: 6`. The `occurred_at` compatibility diagnostic is
  gone; `tenant_key / unknown_precision` remains, together with static-incompatible
  and runtime-validation-required notices. No string-length guarantee was
  invented. See [the final UI evidence](../../planx-designer/docs/evidence/4aba08be-9e09-4b60-99f0-f88a6dbee937.md).
  The old port-18081 dev server stopped listening; the single Engine UI, not a
  repaired dev proxy, was used for this final gate.
- The real JSONPlaceholder Source-to-PostgreSQL run passed exact typed/readback
  reconciliation: two rows, two committed rows, one successful Source ACK and
  zero terminal InFlight. The first external W3Schools SOAP DAG remains failed,
  with 397 response bytes and no proven original HTTP status. One additional
  bounded native SOAP read obtained HTTP 403 and 399 bytes of Access Denied HTML,
  with a private HTTPStatusError and no transport error. This establishes an
  endpoint-rejection BLOCKED result, not a SOAP-parser defect or a passed DAG.
  No further public request or access-control bypass was attempted. See
  [the public HTTP/SOAP evidence](../../planx-engine/docs/builtin-public-http-soap-evidence.md).
- The five reviewed retired local repositories are gone and nine useful
  repositories remain. User-dirty work and the complete verified Git histories
  remain protected. A clean local layout does NOT mean an empty `git status`;
  this task has not committed, pushed, released or archived remote repositories.

## Authority and current implementation

- The unchanged [original approved brief](Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md)
  is retained in this canonical repository. SHA-256:
  `e10ffbb3f01e277b80e50db4065da13008d32089652de79cbf0ebaed2112cf13`.
- [ADR-017](../adr/017-builtin-typed-data-integration.md) records builtin-only
  ownership, the common typed delivery contract, the measured row/Arrow decision,
  and the dated optional temporal-precision refinement. Historical decisions
  have not been silently rewritten.
- [The implementation ledger](2026-09-08-builtin-data-integration.md) contains
  M0 repository/commit/dirty-work baselines, actual paths and chronological gates.
- [The acceptance matrix](2026-09-08-builtin-acceptance-matrix.md) distinguishes
  IMPLEMENTED, VERIFIED, BLOCKED, UNVERIFIED and OUT OF SCOPE.

## 1. Builtin inventory

The actual Catalog contains ten groups and 22 components, currently reporting
`4.0.0-dev`. Registration is lazy and rejects a conflicting external identity.

| Group | Components |
| --- | --- |
| csv | source, sink |
| http | json-source, soap-source, sink |
| lookup | enrich |
| mysql | source, sink |
| opengauss | sink; 6.0.5 Linux x86_64 verified subset |
| oracle | source, unverified Oracle 10.2+ subset |
| postgres | source, sink |
| processors | mapping, validate, filter, mask, template, passthrough |
| rabbitmq | source, sink |
| sqlserver | source, sink |

The production path is the existing API/coordinator, one Catalog/Resolver/Plan,
one DAG Runtime, and direct builtin Source/Processor/Sink calls. Builtins do not
start plugin processes or use loopback gRPC. External components retain their
actual process/protocol boundary and shared typed codec.

## 2. Source and target compatibility

See the acceptance matrix and each Engine builtin domain README for exact
modes, schema constraints and recovery capabilities. The measured real versions
include PostgreSQL 18.6, SQL Server 2025, MySQL 8.4.8 and RabbitMQ 4.2.9. These
results do not establish compatibility with every historical server version.

PostgreSQL supports explicit Insert/Update/keyed Upsert. Other SQL targets have
an explicit supported-mode matrix; an unsupported mode is not a verified mode.
The original brief does not require pretending every driver has identical
Upsert semantics. Native temporal narrowing, numeric inexactness and unsupported
types are rejected instead of silently coerced.

## 3. Typed Records, CEL and Arrow

The public SDK record package distinguishes precision/scale, temporal meaning,
NULL, presence, empty values and structured values. CEL uses the shared exact
host adaptation; ordinary builtin SQL/processor paths do not serialize payloads
through JSON or protobuf. The optional `timePrecision` metadata is unknown when
omitted, and zero explicitly means whole seconds; it never causes rounding.

The isolated Arrow comparison covered 32 retained real targets and two bounded
sizes. It did not justify an Arrow bridge at every component: the measured
4096-row median was 4.27% slower for PG and 3.47% slower for SQL Server, with
additional allocations. The physical baseline remains typed rows. See
`planx-engine/benchmarks/typed-records/RESULTS-final-2026-09-08.md`; its measured
snapshot and limited Arrow type slice are not a benchmark of all later edits.

## 4. Lookup contract

Snapshot mode is fixed within a bounded execution by default. Optional refresh
publishes a bounded candidate atomically; failures do not silently serve an
unbounded series of snapshots. Batched lookup uses deduplicated parameterized
queries and bounded TTL/negative caching with resource-version isolation.

The real recovery tests explicitly demonstrate current-dimension replay,
including changed enrichment results. No temporal join or historical-snapshot
recovery is promised merely because a snapshot revision exists.

## 5. Commit, acknowledgement and recovery

Source delivery, runtime batches, target commit, source confirmation/checkpoint
and memory release are distinct. All required sinks must satisfy their commit
contract before source acknowledgement. Partial multi-sink success is not an
atomic rollback. Unknown commit is not proof of failure without side effects.

`acknowledgedDeliveries` counts nil Source.Ack results. It is not a universal
durable broker receipt or checkpoint counter. Bounded queries/HTTP/file reads
without implemented durable positions do not gain an unconditional at-least-once
guarantee from this counter. Runtime batch IDs are not persistent business keys.

Supported SQL cursor modes bind positions to the resource/configuration/schema
and actual connection namespace. Unbound old checkpoint versions and mismatched
fingerprints fail closed, without automatic reset. Main startup exclusively owns
the SQLite execution store, reconciles interrupted records, and does not silently
replay a pipeline. Stop an older non-locking process before the first upgrade.

See `planx-engine/docs/runtime-recovery-evidence.md` for actual source-before-write,
fanout, COMMIT-response-loss, process-kill, recovery, cancellation and cleanup
gates; the RabbitMQ domain evidence separates both real ACK uncertainty cases.

## 6. Installation, configuration and operations

- Engine includes the built Designer; see
  `planx-engine/docs/docker-image-verification-20260909.md` for actual image,
  non-root/read-only-container and HTTP smoke evidence, including snapshot limits.
- The local test Engine uses port 18080 and the retained task-only SQLite store;
  its health route is `/api/healthz`, Catalog `/api/plugins`, and Prometheus route
  `/api/metrics`. The Designer development entry is port 18081.
- Connection resources contain tenant-scoped environment references, not exposed
  DSNs. Updating resource metadata changes its version, even if the submitted
  content looks identical. Do not repost connection metadata just to inspect it.
- Config validation, an explicit connection probe, bounded source preview and
  static target compatibility are separate operations. Probe success is not
  business-write permission. Unsafe/unsupported preview modes return unsupported.
- Static unknown precision remains visible. Temporal metadata does not invent
  String/Binary length bounds, and an unknown static result is not proof that
  the already-measured aligned values were corrupted. Runtime guards remain.
- New public/persisted execution diagnostics use safe summaries and explicitly
  declared field/rule locations, not arbitrary cause text. Internal callers must
  treat raw error chains as sensitive. This is not historical-record scrubbing.

This is a private, trusted-control-plane alpha. Client-provided tenantId is not
authentication. Do not expose it to untrusted networks and call it a secure
multi-tenant service. A production trusted-identity boundary is a deployment
prerequisite, not an implemented login/IdP feature.

## 7. Objective verification

The first real Designer-created SQL Server -> Mapping/CEL -> Lookup ->
Validate/Filter -> PostgreSQL execution is
`dfadaa6e-f42a-40ba-aaad-166a75ff62ea`. Source=8, filtered=1, committed=7,
Source.Ack nil=3 and InFlight=0. Its actual target and ten-column bidirectional
reconciliation are in `planx-designer/docs/evidence/`.

The separate monitoring execution `4aba08be-9e09-4b60-99f0-f88a6dbee937`
was created/run through the real API, then inspected through the actual UI.
It must not be relabeled UI-created. Its new target also reconciles 7/7 with
zero differences. Actual main-process counters are retained in
`planx-engine/docs/runtime-main-metrics-20260909.prom`.

An explicit sustained slow-sink gate ran 34.63 seconds in the main path:
4096 exact rows, 128 real PG commits, two delivery acknowledgements, bounded
retained bytes, and zero terminal budgets. Cancellation retained 224 committed
rows and acknowledged none. The artificial delay, percentile/Go allocation/GC
measurements and lack of a 24-hour or RSS-hard-bound claim are documented.

An all-Engine race integration checkpoint passed with the approved real SQL/MQ
environments at `/tmp/planx-engine-integration-gate-20260909.WbYWKt`.
Later temporal, diagnostic and migration refinements require their own final
combined gate; this earlier pass is not silently promoted to a final seal.

## 8. Repository migration and cleanup

The workspace now has nine useful repositories. The five reviewed retired local
repositories (Admin and the old CSV/PostgreSQL/processors/SQL Server connectors)
were removed only after asset review and behavioral test ports. Complete branch
histories were bundled and verified outside the workspace in the private M0
baseline backup. See `planx-engine/docs/legacy-official-assets-review.md` and the
canonical `planx-repo-layout.lock` for the dated disposition.

The five remote repositories are still pending separately authorized retirement.
No remote push/archive/delete or release was performed. Existing user-dirty
SDK/template/external fixture/Designer/Engine/spec work remains uncommitted and
preserved; a cleaned layout is not a claim of zero Git changes.

## 9. Real external extension regression

SDK integration tests use real sockets/processes. Four actual Engine + independent
SDK-process mixed-DAG shapes also passed, with exact values, commit/ACK counts,
opaque-boundary failures, cleanup and subsequent pool reuse. The template Source
is still its documented EOF scaffold, not the data-generating test binary.
The external count/window acknowledgement protocol is not a builtin durable
checkpoint or a broker durability guarantee.

## 10. Remaining boundaries

- Oracle actual 11.2.0.4-view compatibility remains BLOCKED. The selected driver's
  legal small-NUMBER loss boundary is guarded, not hidden; LOB/LONG and other
  unsupported Oracle types are not presented as complete.
- The openGauss ARM64 Docker LinuxKit NUMA/MOT failure remains historical
  environment evidence. The current 6.0.5 Linux x86_64 Sink subset is VERIFIED;
  Source, Upsert, other versions and ARM64 compatibility are not inferred. See
  `planx-engine/docs/opengauss-environment.md`.
- Local HTTP/SOAP wire fixtures do not establish a hospital/vendor endpoint's
  compatibility. Any independent public-service gate has its own evidence and
  does not broaden that claim.
- Production identity, HA/distributed recovery, arbitrary legacy server versions,
  long-duration production endurance, full legal/peer compatibility review, and
  any unimplemented mode remain outside the claimed verified alpha surface.

The acceptance matrix retains every required scenario and its actual status.
An unavailable environment or unsupported mode is never converted into a pass
by deleting tests, empty implementations, clearing targets, or documentation.

## Latest local delivery: processed workbench and packaged artifact

Use [2026-09-09-builtin-workbench-final-delivery.md](2026-09-09-builtin-workbench-final-delivery.md)
for the current implementation, actual commands and evidence. Earlier artifact
identities and UI counts in this document describe their historical checkpoints.

The current embedded UI is http://127.0.0.1:8080/ with tenant
`workbench-final-Q76jPR`; pipeline `713b00da-84b3-4bef-b416-228bf1db1a6d` has one
UI-created successful execution `1534ada6-6c62-413a-93e9-423ffda0dcc3` and exact
7-row/10-field SQL Server-to-PostgreSQL reconciliation. Source ACK3, commit7 and
InFlight0 are separate observed facts. Processed preview, Schema authoring,
actual output-schema target checks, safe confirmation/draft guards, 375px
interaction and detail/list history have new evidence.

Final frontend: 316 tests/38 files plus production build. Final all-Engine race
checkpoint: exit0, 621 top-level PASS records; the later real PG credential
rotation addition passed separately without production changes. Five named
SQLServer/MySQL Catalog/API mode gates passed. Current local image:
`planx-engine-delivery:workbench-final-q76jpr`, index
`sha256:b241de2268e0777784140505c16383fcbdb9d6196b65fe199fa08c3a4bbfd80f`.
It actually runs under isolated root Compose at http://127.0.0.1:55011/ and passed
a real packaged CSV/CEL processed preview, nonroot/read-only/data-volume and
notice/asset checks. This image store is separate from the native reference UI.

The original brief is still not fully accepted: actual Oracle 11.2.0.4 view/type
work and actual SOAP compatibility remain blocked. The openGauss 6.0.5 Linux
x86_64 Sink subset is verified without broadening to Source, Upsert or other
versions. Oracle's required LOB and conditional NUMBER/LONG/LTZ issues are not
just missing test access.
No new Git-clean, production-readiness, release or remote-retirement claim is
made. The original brief and accepted design remain in the canonical project.
