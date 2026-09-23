# Builtin workbench: final local delivery, 2026-09-09

> Current Oracle correction: the only priority acceptance target is 11g
> 11.2.0.4.0. References to 10g below preserve this dated report's historical
> state, not a second current target; see
> [ADR-017](../adr/017-builtin-typed-data-integration.md#2026-09-09-owner-correction-oracle-acceptance-target).

> Current openGauss update, 2026-09-12: the openGauss 6.0.5 Linux x86_64
> Sink subset is VERIFIED through real Connection/Catalog/API/DAG insert,
> update, exact-type, batch-rollback and lock-wait cancellation gates. The
> ARM64 LinuxKit BLOCKED statements below are dated evidence, not current status.

## 1. Result and authority

This report records the 2026-09-09 local delivery checkpoint, not completion of
all work on the current branch. The original implementation brief is **not fully
accepted**. Use the current acceptance matrix for implementation, complete
workbench, continuation and quality-gate status instead of assuming only two
environment prerequisites remain. Oracle has unresolved required-field/type
adaptation as well as missing real-server evidence; supplying a server alone
does not finish that work. Historical results below retain their original scope.

Authority remains ADR-017 and the original owner-approved
[implementation brief](Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md),
which is retained in the project. This is an evidence checkpoint, not a new
architecture or a replacement specification. The complete scope remains in the
[acceptance matrix](2026-09-08-builtin-acceptance-matrix.md) and
[remaining-delivery audit](2026-09-09-remaining-delivery-audit.md).

| Workstream | Current status | Evidence and boundary |
| --- | --- | --- |
| Operation workbench, Schema authoring and processed samples | IMPLEMENTED / VERIFIED | 316 client tests, actual desktop and 375px operations, real SQL Server/Lookup processed preview and explicit target check |
| SQL Server/MySQL product paths | IMPLEMENTED / VERIFIED | Five named real Catalog/API/Resolver/Runtime gates, exact target readback and independent commit/ACK/InFlight assertions |
| New six-node UI-created delivery | VERIFIED | Eight source rows, seven target rows, three acknowledged deliveries; independent ten-field reconciliation matches |
| Shared Runtime, external SDK and failure/recovery regressions | VERIFIED within the existing matrices | Final all-Engine race checkpoint passes; this does not promote unavailable environments to PASS |
| Preview observation isolation | IMPLEMENTED / VERIFIED | Enabled OTel snapshots unchanged during successful/failed preview; normal executions still emit delivery metrics and execution spans |
| Real PostgreSQL credential rotation | VERIFIED for the documented explicit-operation policy | Fresh old login rejected, new login accepted, stable namespace, resource-version fencing, explicit Lookup reopen and zero final sessions |
| Current Engine image and Compose launch | VERIFIED for local delivery | New image built and actually started through isolated root Compose; actual packaged CSV/CEL/Filter preview passes |
| Oracle 10g view and required types | BLOCKED / partly UNVERIFIED | Actual approved view, version and fields absent; LOB and conditional NUMBER/LONG/LTZ work cannot be waived |
| openGauss 6.0.5 real Sink | VERIFIED for the requested Linux x86_64 subset | Real insert/update, representative exact values, batch rollback and lock-wait cancellation passed through Connection/Catalog/API/DAG; Source, Upsert and other versions are not claimed |
| Actual SOAP service delivery | BLOCKED / UNVERIFIED | Recorded endpoint rejection; local protocol fixtures are not vendor compatibility evidence |

## 2. What changed and why

- Kept the approved green/cream visual direction and existing Planx logo. The
  workbench keeps configuration navigation separate from actual DAG edges and
  gives typed evidence its own expandable, horizontally scrollable data area.
- Added recursive public record.Schema authoring, including nullable fields,
  Decimal precision/scale and temporal precision. A sample is never inferred to
  be the complete source contract. Unknown component metadata no longer claims
  that no configuration is needed; exact raw configuration remains available.
- Added explicit processed preview using the existing builtin factories,
  Resolver and DAG Runtime. Mapping/CEL, actual bounded Lookup, Validate and
  Filter are not reimplemented in JavaScript or in a second executor.
- Connected the actual processed output Schema to the selected target's static
  compatibility hook. Source Schema is not substituted for transformed Schema.
- Added cancellation/staleness and invalid nested-JSON draft guards, structural
  Run checks, and an accessible React New/discard confirmation instead of a
  browser-native confirmation that blocked the in-app browser.
- Kept preview separate from durable execution and delivery telemetry. Private
  preview adapters do not publish real source ACK, sink commit, execution span
  or delivery counters; resource limits and cleanup still apply.
- Corrected pipeline detail observation: its execution count and latest
  execution now agree with the tenant-scoped list and persisted history.
- Corrected SQL Server Binary NULL binding. The pinned driver's untyped nil
  parameter was bound as text; typed nil bytes preserve SQL NULL without
  collapsing a present, empty binary value into NULL.
- Corrected the new MySQL test helper's collation handshake configuration and
  asserted the resulting charset/collation/UTC session. Endpoint guards and
  precision assertions were not relaxed. This last fix changed tests only.

Detailed implementation evidence is in
[backend preview](../../planx-engine/docs/transformed-preview-backend-evidence.md),
[observation isolation](../../planx-engine/docs/transformed-preview-telemetry-evidence.md),
[frontend workbench](../../planx-designer/docs/evidence/2026-09-09-workbench-processed-samples-and-schema-authoring.md),
[SQL modes](../../planx-engine/docs/builtin-sql-mode-api-verification-20260909.md)
and [credential rotation](../../planx-engine/docs/postgres-credential-rotation-verification-20260909.md).

## 3. Actual UI-created vertical delivery

Native embedded UI: `http://127.0.0.1:8080/`. Tenant:
`workbench-final-Q76jPR`. All six nodes, component configurations and five edges
were created through visible controls, not injected through a store or API.

```text
SQL Server reference.source_records / src-1
  -> public Typed Records
  -> processors/mapping / proc-1: exact Decimal(38,18) CEL negation
  -> lookup/enrich / proc-2: real PostgreSQL composite-key snapshot lookup
  -> processors/validate / proc-3: required fields
  -> processors/filter / proc-4: exclude record_id 44
  -> postgres/sink / snk-1: explicit record_id upsert
  -> successful source delivery acknowledgements
```

The actual execution follows CreatePipeline/coordinator -> CatalogResolver ->
the shared Runtime.Start/DAG -> builtin domain components. The generic Executor
does not contain database behavior. The preview follows the explicit preview
API -> safe source hook -> the same Runtime with private bounded input/output
adapters and real processor/Lookup hooks; it does not start the source's normal
runtime or write the target.

| Observation | Actual result |
| --- | --- |
| Processed preview | 8 input, 7 output, 4 processors, 10 output fields; not truncated |
| Static target compatibility | `tenant_key / unknown_precision`; still static-incompatible/runtime-required, not falsely green |
| Run confirmation cancelled with Escape | No executions and target still 0 rows |
| Pipeline | `713b00da-84b3-4bef-b416-228bf1db1a6d` |
| Execution | `1534ada6-6c62-413a-93e9-423ffda0dcc3`, SUCCEEDED |
| Actual source | 8 rows in 3 deliveries |
| Mapping / Lookup / Validate | 8 input and 8 output rows at each node |
| Filter | 8 input and 7 output rows |
| PostgreSQL target | `reference.workbench_final_q76jpr`; attempted 7, committed 7, unknown commits 0 |
| Source acknowledgements | 3 successful Source.Ack returns; ACK errors/unknown ACKs/pending ACKs all 0 |
| Terminal resources | InFlight batches/bytes 0/0; cleanup errors 0; SQL pool open connections 0 |
| Pipeline detail | executionCount 1, latest execution matches the list and actual execution |
| SQLite source_checkpoints | 0, as expected for this full-scan source, not a durable-cursor claim |

Independent readback used the actual SQL Server source, PostgreSQL dimension
and PostgreSQL target, not just an earlier PostgreSQL source mirror. Expected
rows used exact integer/Decimal operations and explicit UTC microsecond text.
All seven rows and ten fields matched, including int64 extrema, values above
JavaScript's safe integer range, Decimal(38,18), Unicode, NULL and empty text.
The unchanged synthetic fixtures support this reconciliation; this is not a
claim of an atomic snapshot across two databases.

```text
expected rows = 7
actual rows   = 7
expected SHA256 = 6ec846dfdcf58266ca5fa3eeab0f2ff45644f4c6979a4bac596f42f066953376
actual SHA256   = 6ec846dfdcf58266ca5fa3eeab0f2ff45644f4c6979a4bac596f42f066953376
```

Durable credential-free evidence:
[execution](../../planx-engine/docs/workbench-final-20260909/ui-execution-detail.json),
[saved specification and detail](../../planx-engine/docs/workbench-final-20260909/ui-pipeline-detail.json),
[cancel proof](../../planx-engine/docs/workbench-final-20260909/ui-cancel-proof.json),
[reconciliation](../../planx-engine/docs/workbench-final-20260909/reconciliation.json),
[actual SQL Server readback](../../planx-engine/docs/workbench-final-20260909/sqlserver-source.json),
[dimension](../../planx-engine/docs/workbench-final-20260909/dimension.json),
[expected](../../planx-engine/docs/workbench-final-20260909/expected.json),
[target](../../planx-engine/docs/workbench-final-20260909/target.json) and
[checkpoint observation](../../planx-engine/docs/workbench-final-20260909/checkpoint-count-after.json).

## 4. Commands, tests and non-passes

The fixture runner obtains only the approved local synthetic fixture credentials
in memory. It does not print credentials or connect to production. The recorded
full-suite command ran inside `planx-engine` with PG, SQL Server, MySQL, RabbitMQ
and the existing namespace fixture configured, GOTOOLCHAIN=local, GOPROXY=off,
GOSUMDB=off, GOCACHE=/tmp/planx-builtin-gocache and GOMAXPROCS=2:

```sh
go test -race -v -mod=readonly -p 2 ./... -count=1 -timeout=180s
npm --prefix planx-designer test -- --reporter=dot
npm --prefix planx-designer run build
```

All tested Engine packages passed: 621 top-level PASS records, 1309 including
subtest PASS records, zero failure records. API 21.511s, SQL 16.054s, RabbitMQ
11.428s, Runtime 5.618s. The frontend passed 316/316 tests in 38 files (5.79s);
TypeScript/Vite build passed with the existing large-chunk warning.
[Full gate summary](../../planx-engine/docs/workbench-final-20260909/gate-summary.json)
also retains named real SQL/MQ/recovery/external-SDK observations.

The full-suite top-level skips were the process-crash child entry point and
three opt-ins: public-service reference, sustained slow PostgreSQL measurement
and public SOAP diagnostic. The child is an entry point for its parent gate,
not an independently successful crash test. Previous public JSON and slow-sink
evidence remains separately indexed; no new public SOAP request was made and
no skipped test is counted as a pass.

After that full-suite checkpoint, only a credential-rotation test and evidence
document were added. Its separate real PG race command passed (2.785s, no skip):

```sh
PLANX_TEST_REQUIRE_CREDENTIAL_ROTATION=1 \
go test -race -mod=readonly -p 2 ./internal/builtin/sql \
  -run '^TestPostgresRealCredentialRotationReference$' \
  -count=1 -timeout=100s -json
```

Actual old fresh login failed with 28P01; new fresh login succeeded. Namespace
stayed stable. Environment replacement alone correctly left resource version 1
and the existing cache intact; explicit version 2 fenced the old Lookup, and
Close/reopen read the changed dimension. The task-owned role ended NOLOGIN with
its password cleared and zero server sessions. This is not a new rotation API
or automatic revocation of already-authenticated sessions.

The independent preview observation gate previously passed 32 top-level tests,
75 JSON test/subtest pass events and zero skips with enabled OTel. Normal
control executions still recorded rows, ACKs and execution spans. The full
Engine gate above subsequently covered those source changes again.

Actual browser checks included New/Escape focus restoration, Run/Escape with
zero side effects, configuration and real execution, execution-detail expansion,
and the 375x812 workbench. At 375px, saved-task navigation, target selection,
data expansion and actual processed preview worked; document width was 369px
with the scrollbar, and the 1923px table scrolled inside its 299px container.
Temporary Chrome viewport and test tab were reset/closed. The in-app viewport
override did not take effect and was not counted as mobile evidence; the actual
375px result came from the independent Chrome test session. Nested draft and
async boundary cases are covered by the named client regressions, not claimed
to have all been manually exercised.

RED results remain available in the private task evidence directory
`/tmp/planx-workbench-final-20260909.Q76jPR`: initial combined fixture vhost/
collation and SQL Server NULL-expectation failures; the later MySQL helper
handshake failure; and the offline image-cache failure. The readback wrapper's
mutually exclusive sqlcmd `-h`/`-y` options were corrected before readback.
No target was cleared or execution repeated to repair that wrapper.

## 5. Current packaged artifact and Compose

```sh
docker build --pull=false -f planx-engine/Dockerfile \
  -t planx-engine-delivery:workbench-final-q76jpr \
  --iidfile /tmp/planx-workbench-final-20260909.Q76jPR/image.iid .
docker compose -p planx-final-q76jpr -f docker-compose.yml \
  -f /tmp/planx-workbench-final-20260909.Q76jPR/compose.override.yml \
  up --no-build -d
node /tmp/planx-workbench-final-20260909.Q76jPR/image-smoke.cjs
sh planx-spec/scripts/sync-workspace-rules.sh --write
sh planx-spec/scripts/sync-workspace-rules.sh --check
```

All commands above exited 0. The earlier cache-only/offline build did not pass;
the successful build downloaded declared build dependencies. No registry push
or release was performed. The credential test added afterwards does not change
the production binary or frontend assets in this image.

| Artifact property | Observed result |
| --- | --- |
| Local image tag | `planx-engine-delivery:workbench-final-q76jpr` |
| Image index identity | `sha256:b241de2268e0777784140505c16383fcbdb9d6196b65fe199fa08c3a4bbfd80f` |
| Platform | linux/arm64 |
| Container | `planx-final-q76jpr-engine-1`, isolated Compose project |
| Endpoint | `http://127.0.0.1:55011` |
| Isolation | UID 100 / GID 101, read-only root, all capabilities dropped, no-new-privileges, owned data volume, loopback-only random port |
| Persistent SQLite | Owned independent volume `planx-final-q76jpr_engine-data`, database mode 0600 |
| Health, HTML, JS, CSS, lazy editor, Catalog, metrics | Actual HTTP 200 |
| Catalog | 10 groups / 22 components |
| Main UI asset | `index-B5rhesI3.js` |
| Packaged real processed preview | CSV -> exact CEL negation -> Filter: 2 input, 1 output; exact int64/Decimal(38,18)/timePrecision 6; no persistent execution |
| LICENSE and two THIRD_PARTY_NOTICES files | Present, readable, mode 0644; recorded hashes |
| Pending ACK gauges | 0 |

The [image smoke record](../../planx-engine/docs/workbench-final-20260909/image-smoke-summary.json)
contains exact assets, binary/license hashes, container identity and responses.
This tests the real root Compose entry point with an isolated safety override,
not a migration of an existing data volume or a public authenticated deployment.
The native UI on port 8080 retains the completed database reference execution;
the isolated image UI has its own separate data store and synthetic CSV fixture.

## 6. Remaining work and limits

| Remaining workstream | Required evidence / implementation condition | Why it cannot be completed locally now |
| --- | --- | --- |
| Oracle 10g actual view -> typed -> PostgreSQL | Approved actual minor version, view columns, character sets, permissions, exact NUMBER/time/NULL/RAW/required LOB readback. Resolve required LOB and any LONG/LTZ/unbounded NUMBER fields without loss. Current pinned-driver tiny positive NUMBER failures are fail-closed, not repaired compatibility; 10.1 is unsupported. | No approved real view contract/server. Real required types may still require implementation or an explicitly validated conversion; neither removing those columns nor testing a newer Oracle is a pass. |
| Actual SOAP service -> typed -> PostgreSQL | Approved callable test endpoint, operation/action/authentication and response paths/types, then real execution and complete target reconciliation | Recorded native diagnostic returned HTTP 403 Access Denied. No further retry, identity switch or bypass. Local SOAP wire fixtures do not prove the inaccessible service's contract. |

See audit sections 5, 6 and 9 for the precise conditional work. Unknown required
Oracle/SOAP fields are not silently OUT OF SCOPE. Existing tested versions/modes
do not prove all vendors or the Cartesian product of every source and sink mode.
Arrow's representative comparison and typed-row decision are already recorded
in ADR-017; no second Arrow Runtime was added to manufacture completion.

OUT OF SCOPE remains: public login/IdP/RBAC, distributed transactions or
exactly-once, HA, arbitrary stream joins/history snapshots, a generic retry/
scheduler framework, universal SQL Upsert or every Oracle type, remote repository
administration, paid resources, registry publication and production-data access.
Retained-byte accounting is not a hard RSS guarantee; the prior measured slow
sink gate is not 24-hour endurance. Necessary packaged notices were checked,
not a complete legal release opinion or supply-chain certification.

## 7. Workspace disposition

The existing approved nine-repository layout remains. Five previously reviewed
local official/Admin repositories stay retired; protected SDK/template/external
regression repositories were not deleted or recreated as official alternatives.
No monorepo migration or duplicate product Runtime was added. The historical
review and private baseline backup remain the authority for that earlier cleanup.

Existing uncommitted work is preserved. This turn performed no Git operation,
fetch, reset, commit, push, remote archive, release or production operation;
therefore it does not claim a new clean-Git/HEAD baseline. Useful credential-free
acceptance evidence is retained under `planx-engine/docs/workbench-final-20260909`;
build binaries, private runners and raw failures are not copied into source
repositories. Canonical contract synchronization completed using only the
existing --write/--check script; the read-only mirror was not edited manually.
