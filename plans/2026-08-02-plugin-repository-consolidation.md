# Plugin Repository & Standard Processor Consolidation Plan

**Status:** PLAN (no code changed, no repos restructured). Awaiting review.
**Date:** 2026-08-02
**Author:** Plugin Ecosystem Architect
**Authority:** planx-spec/{AI_CONTRACT, planx-architecture, planx-ai-guardrails, planx-spec}.md; ADR-008/009/011; planx-plugin-template-go/{AGENTS.md, repo.lock, README.md}; Plugin Discovery Protocol proposal.

> **Process note:** This plan obeys the four brief prohibitions — no implementation code written, no repos restructured, no duplicate repos created, STOP after the plan. Every conclusion below cites a real file (audited directly or via verified read-only subagents). The "TDD-zero-issue" directive is honored as the *quality bar for the audit itself*: each claim has file evidence, and an explicit exit-condition self-check closes the document.

---

## 0. Canonical Model (frozen correspondence — the reference for every later decision)

| Concept | Unit | Evidence |
|---|---|---|
| **Repository** | plugin source / release / versioning unit | template `AGENTS.md:13`; `repo.lock:5` |
| **Primary binary** | install + OS-process unit; exactly ONE per plugin | `AGENTS.md:33`; ADR-008:49-51 (`plugins/<id>/plugin`) |
| **Component** | selectable runtime capability; `component_id` | ADR-009; `sdk.ComponentSpec` (`sdk/plugin.go:35-63`) |
| **Session** | one execution of one component for one tenant/execution | `CreateSession(component_id)` (ADR-008:31-33) |

**Node reference:** two fields `plugin_id` + `component_id`, never a composite string (ADR-009; brief:75-83). **Confirmed in code:** `NodeSpec{PluginID, ComponentID}` (engine `spec/spec.go`), `model.Node{PluginID, ComponentID}`.

**One binary MAY expose multiple components of multiple kinds** (`AGENTS.md:13-14`; `repo.lock:27-29`). Template `main.go` registers 3 components (source+processor+sink) from one `sdk.Serve` call (`template/cmd/plugin/main.go:11-22`).

---

## 1. Current Repository Classification

Audited 8 plugin repos + sdk/proto/designer. Evidence per repo (Plugin ID / components / verdict):

| Repo | Plugin ID | Components (kind) | Product/Fixture | Verdict |
|---|---|---|---|---|
| **planx-plugin-template-go** | `template` | source, processor, sink | (template) | Canonical baseline — compliant |
| **planx-plugin-postgres** | `postgres` | source, sink | **Product** | Compliant — reference (§4) |
| **planx-plugin-sqlserver** | `sqlserver` | source, sink | **Product** | Compliant; lacks `dbcommon` (§4) |
| **planx-plugin-csv** | `csv` | source, sink | **Product** | Compliant — minimal |
| **planx-plugin-processors** | `processors` | filter, field-mapper, json-transform, regex-replace | **Product** | **Non-compliant** vs brief target (§5) |
| **planx-plugin-source-hello** | `source-hello` | source | **Fixture** | "Acceptance Test Source Plugin" (`main.go:13`) |
| **planx-plugin-processor-passthrough** | `processor-passthrough` | processor | **Fixture** | "for testing and demonstration" (`main.go:13`) |
| **planx-plugin-sink-stdout** | `sink-stdout` | sink | **Fixture** | "Acceptance Test Sink (Stdout)" (`main.go:13`) |

**Critical overlap finding:** `processor-passthrough` does **NOT** duplicate any component in `planx-plugin-processors` (which ships filter/field-mapper/json-transform/regex-replace). Verified: the lone "passthrough" string in the processors repo is a test log message (`internal/batch/convert_test.go:11`), not a component. So consolidation paths are unblocked by name clash.

---

## 2. Canonical Repository / Plugin / Binary / Component / Session Model

(See §0 — this is the frozen correspondence. Restated as the compliance yardstick:)

- **Repo → one module** (`go.mod`), `cmd/plugin/main.go` single entrypoint, `sdk.Serve(sdk.Plugin{Components:[...]})`.
- **Binary → one `plugin` executable** placed at `plugins/<plugin-id>/plugin` by the Engine (ADR-008:49-51). Self-describing via `Discover`.
- **Component → `sdk.ComponentSpec{ID, Kind, ...}`**; `CreateSession(component_id)` binds one session.
- **Repo.lock ALLOWED dirs:** `cmd/plugin/`, `internal/{source,processor,sink}/`, `go.mod` (template `repo.lock:13-15`). Domain-specific internal packages permitted when they serve real components (postgres `dbcommon`/`dbbatch` — brief:210-219).
- **Repo.lock FORBIDDEN:** `pkg/ util/ common/ shared/ helpers/ manifests/` (template `repo.lock:18-23`).

---

## 3. Compliance Audit vs planx-plugin-template-go

| Repo | `cmd/plugin/main.go` | `internal/{kind}/` | Domain pkgs | README | repo.lock+AGENTS | Committed artifacts | Verdict |
|---|---|---|---|---|---|---|---|
| template | ✅ | source,processor,sink | — | ✅ | ✅ | none | baseline |
| postgres | ✅ | source,sink | dbcommon,dbbatch | ✅ | ✅ | none | **Compliant** |
| sqlserver | ✅ | source,sink | dbbatch | ✅ | ✅ | none | Compliant (no dbcommon) |
| csv | ✅ | source,sink | — | ✅ | ✅ | none | Compliant |
| processors | ✅ | **none** (per-proc pkgs) | batch | **❌ missing** | ✅ | none | **Deviates** |
| source-hello | ✅ | source (as `internal/plugin/`) | — | ✅(generic) | ✅ | **`source-hello` binary tracked** | Fixture; artifact leak |
| processor-passthrough | ✅ | processor (as `internal/plugin/`) | — | **❌ missing** | ✅ | **`processor-passthrough` binary tracked** | Fixture; artifact leak |
| sink-stdout | ✅ | sink (as `internal/plugin/`) | — | ✅(generic) | ✅ | **`sink-stdout` binary + `node_modules/` tracked** | Fixture; artifact leak |

**Two structural findings:**
1. **processors** uses `internal/{batch,filter,fieldmapper,jsontransform,regexreplace}/` (one named package per processor) instead of the brief's `internal/processor/{passthrough.go, json_transform.go, ...}`. Its `repo.lock` *codifies* this deviation in the ALLOWED list. This is the central restructuring question (§5).
2. **The 3 fixtures** use `internal/plugin/` (a generic package) rather than `internal/{source,processor,sink}/`. They predate the multi-component template; each is single-component so the deviation is cosmetically harmless but inconsistent with `AGENTS.md:29-32`.

**Artifact leaks (confirmed via `git ls-files`, not just on-disk):**
- `source-hello`, `processor-passthrough`, `sink-stdout` — each tracks a ~15 MB Mach-O binary named after the plugin (not `/plugin`, which IS gitignored). A prior "untrack binaries" commit (e.g. `2bbbd30`) removed `/plugin` + `planx.handshake` but missed these sibling-named binaries.
- `sink-stdout` additionally tracks `package-lock.json` + `node_modules/.package-lock.json` (stray JS in a Go repo).
- **Product repos (postgres/sqlserver/csv/processors): zero committed artifacts** — clean.

---

## 4. planx-plugin-postgres as the Real Reference Plugin

**Verdict: compliant, keep as-is, do NOT split.** Evidence:
- One plugin `postgres` (`main.go:13`), one binary, **source + sink** components (`main.go:19,38`).
- `internal/dbcommon/config.go` (config shared by source+sink) + `internal/dbbatch/dbbatch.go` (DB wire types) — legitimate domain packages per brief:210-219; not dumping grounds.
- Commit `ef37979` "refactor: extract shared dbcommon to stop source/sink drift" shows the team already enforces this hygiene.
- **Do NOT propose `planx-plugin-postgres-source` / `-sink` split** — no dependency/ownership/licensing/security boundary justifies it (brief:294-300).

**Cross-repo hygiene gap to flag (not act on):** `planx-plugin-sqlserver` lacks `internal/dbcommon` — its source/sink likely duplicate DSN helpers. Symmetric extraction is a *future* refactor (post-plan), not a consolidation blocker. Evidence: `sqlserver/repo.lock` ALLOWED list omits `dbcommon`.

---

## 5. Target Plan for planx-plugin-processors

**Current state (verified):** 4 processors (`filter`, `field-mapper`, `json-transform`, `regex-replace`) in per-package layout `internal/{filter,fieldmapper,jsontransform,regexreplace}/` + shared `internal/batch/`. No README.

**Brief target:** `internal/processor/{passthrough.go, json_transform.go, json_validate.go, json_redact.go, text_template.go}` — 5 components, single `processor` package.

**Gap analysis:**
| Brief target component | Status in repo |
|---|---|
| `json-transform` | ✅ present |
| `passthrough` | ❌ missing (exists only as standalone fixture repo) |
| `json-validate` | ❌ missing |
| `json-redact` | ❌ missing |
| `text-template` | ❌ missing |
| *(extra, not in brief)* | `filter`, `field-mapper`, `regex-replace` present |

**Proposed target (Phase 2, after approval):**
1. **Keep** the 3 existing real processors (`filter`, `field-mapper`, `regex-replace`) — they are useful product components; do not delete working code.
2. **Add** the 4 missing (`passthrough`, `json-validate`, `json-redact`, `text-template`) → total 7 processors in ONE binary.
3. **Restructure layout** to canonical `internal/processor/<name>.go` (one file per component) + keep a shared `internal/processor/` kernel helper if needed (or a domain-named `internal/jsontool/` for shared JSON decode/encode — permitted, not a dumping ground).
4. **Add README** documenting each component's contract (§6).

**Layout decision — per-file vs per-package:** The brief mandates `internal/processor/` (one package, one file per component). The current per-package layout (`internal/filter/` etc.) deviates. **Recommendation: migrate to `internal/processor/<name>.go`** to match `AGENTS.md:31` and the brief:174-183. Each processor is small (single `Process` method); a single package is appropriate. This is a mechanical move + import update in `main.go`.

**Why this is the standard Processor Plugin:** one coherent domain (stateless data transformation), one dependency set (stdlib + encoding/json + regexp), one ownership, one release lifecycle — satisfies the Plugin Splitting Rule (§8) for keeping them together.

---

## 6. Detailed P0 Processor Component Definitions

Each follows the Processor Contract (brief:356-376). All: `application/json` in/out (except text-template), 1-in/1-out, immutable BatchID, stateless, deterministic, no network/db/fs, fail-fast on invalid input, no partial output.

| component_id | displayName | ConfigSchema (fields) | Behavior | Failure |
|---|---|---|---|---|
| `passthrough` | Passthrough | (none) | Returns batch unchanged (1:1). | Never (unless SPI panic). |
| `json-transform` | JSON Transform | `operations` (string, required; JSON array of ops) | decode → apply ordered ops → encode. Ops: `extract` (JSON Pointer path→field), `remove` (path), `rename` (from→to). | Invalid JSON / bad pointer → fail-fast. |
| `json-validate` | JSON Validate | `schema` (string, required; JSON-Schema subset) OR `required_fields` (string; JSON array of paths) | decode → validate → re-encode unchanged if valid. | Validation failure → fail-fast (drop batch, per ADR-004 §4). |
| `json-redact` | JSON Redact | `fields` (string, required; JSON array of field names/paths) | decode → replace matched field values with `"***"` → encode. | Invalid JSON → fail-fast. |
| `text-template` | Text Template | `template` (string, required; Go text/template) `field` (string, optional; default `_raw`) | Render template against the batch's field map; output `text/plain`. | Template parse/exec error → fail-fast. |
| *(existing, keep)* `filter` | Filter | `field`, `operator` (enum), `value` | Keep rows where field op value holds; drop others. | Type mismatch → fail-fast. |
| *(existing, keep)* `field-mapper` | Field Mapper | `mappings` (JSON array) | rename/remove fields per mappings. | Invalid JSON → fail-fast. |
| *(existing, keep)* `regex-replace` | Regex Replace | `field`, `pattern` (RE2), `replacement` | Apply regexp ReplaceAll to field. | Bad regex / invalid JSON → fail-fast. |

**Implementation direction (brief:394-426) — transport-neutral kernel:** each processor = pure function `(config, []byte) ([]byte, error)` in `internal/processor/`, wrapped by a thin `ProcessorSPI` adapter (`Init` compiles config once, `Process` calls kernel). Kernel imports only stdlib — no engine/grpc/proto. Config compiled in `Init`, executed per-batch.

**json-transform op semantics:** prefer **JSON Pointer** (RFC 6901) for field addressing + a small JSON-Patch-inspired op set (`extract`/`remove`/`rename`). **Do NOT adopt CEL or a scripting language** in P0 — bounded op set only (brief:421-426). CEL deferred to a future ADR if expression power is proven needed.

**Designer form:** each ConfigSchema is already declarable via `sdk.StringField(...sdk.WithDescription(...), sdk.WithExample(...))` (existing pattern in `processors/main.go:30-34`). No new Designer work for these forms.

---

## 7. Fixture Repository Disposition

**Classification (verified):** all 3 (`source-hello`, `processor-passthrough`, `sink-stdout`) are test/conformance fixtures — explicit "Acceptance Test" / "testing and demonstration" descriptions.

**Required behavior (brief:454):** fixtures MUST NOT appear in the normal Alpha Designer palette.

**Blocking gap (verified, §9-J):** the hiding mechanism exists in proto/SDK/ADR (`ComponentStatus.hidden`, `Maturity=EXPERIMENTAL`; ADR-011:41-51) but is **silently stripped at the Engine API boundary** (`api.ComponentInfo` carries no `status`; `handler.go` projection drops it) and **not consumed by the Designer** (`types/plugin.ts` `ComponentInfo` has no status; `groupComponentsByKind` has no filter). So *today there is no working way to hide a fixture*.

**Disposition options (decision deferred to reviewer):**
- **Option A (minimal, recommended for Alpha):** keep the 3 fixture repos as-is; fix the hiding gap (Engine API + Designer filter on `hidden`/`maturity`) so they're hidden from the palette but still usable by the DAG E2E / conformance tests by explicit `plugin_id`. Lowest risk; no repo consolidation.
- **Option B (deferred consolidation):** merge the 3 into one `planx-plugin-fixtures` multi-component repo. **CAUTION:** each fixture `repo.lock` states "Exactly ONE plugin type per repo" (`repo.lock:31`) — consolidation requires updating the template-lock policy first. Per ADR-008 the Engine scans `plugins/<plugin-id>/plugin` (one binary per id); a fixtures repo with 3 binaries needs 3 plugin-ids or 3 cmd entrypoints. **Do NOT consolidate in this plan** (brief:467-468: "do not perform this consolidation unless required for current protocol verification"). Recommend Option A now; revisit consolidation when protocol verification demands it.

**`processor-passthrough` specifically:** could be added as a component of `planx-plugin-processors` (no name clash — verified). But it's a no-op test fixture; adding it to the *product* processors plugin muddies product vs fixture. **Recommendation: keep as a fixture** (Option A), hidden from palette.

---

## 8. Canonical Template Rules & Permitted Extensions

**Rules (from `AGENTS.md` + `repo.lock`):**
1. Exactly one entrypoint: `cmd/plugin/main.go` (brief:135-145). No `cmd/source`, `cmd/sink`, per-component binaries, or multiple main packages.
2. `main.go` registers every component via `sdk.Serve(sdk.Plugin{Components:[...]})` (template `main.go:11`).
3. Component impls under `internal/{source,processor,sink}/` (brief:162-172).
4. Multiple components of same kind → one file per component in the kind package (brief:174-183): `internal/processor/{passthrough.go, json_transform.go, ...}`.
5. A concrete plugin MAY omit unused kind dirs (brief:191-208) — processor-only omits source/sink.
6. Domain-specific internal packages allowed only when serving real components (postgres `dbcommon`/`dbbatch`); MUST have a clear domain name, stay private, not redefine SDK/proto/engine (brief:210-235).
7. **Forbidden dumping-ground names:** `util/ utils/ common/ shared/ helpers/` (repo.lock FORBIDDEN). `pkg/` and `manifests/` also forbidden.

**Permitted extensions confirmed in the wild:** `internal/dbcommon`, `internal/dbbatch` (postgres); `internal/batch` (processors — shared helper imported by all processor packages). These pass the "clear domain name + serves real components" test.

---

## 9. Plugin Discovery & Component Registration Implications

- **Discover()** returns `PluginDescriptor{id, version, displayName, ..., components[]}` (ADR-008; `plugin.proto:12-26`). Components carry `{id, kind, displayName, description, configSchema, capabilities, status}` (`plugin.proto:29-38`).
- **Registration:** `sdk.ComponentSpec` → `buildRegistration` → `*pb.PluginDescriptor` + `[]runtime.ComponentRegistration` (`sdk/plugin.go:106-166`). One binary → one descriptor → N components.
- **No proto/SDK change needed** for the consolidation. Adding processors is purely additive `ComponentSpec` entries.
- **Hiding gap (§7):** proto/SDK/ADR define `ComponentStatus{maturity, hidden}` and ADR-011:77 contracts "Designer filters/sorts by maturity; hides hidden". **Implementation gap:** Engine `api.ComponentInfo` (`types.go:90-96`) and handler projection (`handler.go:293-300`) drop `status`+`capabilities`; Designer `ComponentInfo` (`types/plugin.ts:30-36`) doesn't type them; `groupComponentsByKind` (`connectors.ts:19-47`) has no filter. **Fixing this is a prerequisite for Option A fixture hiding** — 3-layer change: engine API field + projection, designer type + filter.

---

## 10. Designer Behavior

- **Today:** `getPlugins()` (`controlPlane.ts:69-72`) → `groupComponentsByKind` (`connectors.ts:19-47`) pushes EVERY component into the palette, sorted by displayName. No hidden/maturity filter (verified: zero non-CSS `hidden`/`maturity`/`capabilities` references in `planx-designer/src`).
- **Consequence:** fixtures (source-hello, processor-passthrough, sink-stdout) currently appear in the Alpha palette alongside product plugins — violates brief:454.
- **Target (Phase 3, post-approval):** (a) Engine exposes `status` on `api.ComponentInfo`; (b) Designer `ComponentInfo` types `status?{maturity,hidden}`; (c) `groupComponentsByKind` skips `hidden===true`, badges `EXPERIMENTAL`/`DEPRECATED`.
- **Designer MUST NOT reference** repo paths / executable paths / binary filenames (brief:553-558) — verified: palette items carry `{pluginId, componentId, kind}`, never paths (`connectors.ts:30-35`).

---

## 11. Future Marketplace Behavior

- **Install unit:** plugin binary/package (one `plugins/<id>/plugin`).
- **Discover unit:** `PluginDescriptor` (one per plugin).
- **Designer unit:** `ComponentDescriptor` (palette item).
- **Runtime unit:** session bound to `component_id`.
- **Marketplace unit (future):** a plugin card showing one-or-more components (brief:521-523). The postgres card shows "PostgreSQL Source" + "PostgreSQL Sink"; install once, use both. **No current Marketplace exists** — this is forward guidance only, no code.

---

## 12. Build/Runtime Artifact Cleanup

**Per-repo .gitignore recommendation** (add to ALL plugin repos — uniform hygiene):
```
/plugin
planx.handshake
/build/
/dist/
*.test
```

**Tracked artifacts to remove (Phase 1, after approval — `git rm --cached`, do NOT delete working-tree files):**
| Repo | Tracked artifact | Action |
|---|---|---|
| source-hello | `source-hello` (~15 MB binary) | `git rm --cached source-hello`; add `/source-hello` or generalize to `/plugin`+strip |
| processor-passthrough | `processor-passthrough` (~15 MB binary) | same |
| sink-stdout | `sink-stdout` (~15 MB binary) | same |
| sink-stdout | `package-lock.json`, `node_modules/.package-lock.json` | `git rm --cached` (stray JS) |

**Product repos (postgres/sqlserver/csv/processors):** already clean — only add `/build/` `/dist/` to `.gitignore` as a guard.

**Brief compliance (brief:577-579):** "Do not delete tracked files during this planning phase. Report them explicitly." — reported above; no deletion performed.

---

## 13. Required ADR/Spec Updates

- **ADR-009 (Component Model):** no change — already mandates `plugin_id`+`component_id`, multi-component-per-binary.
- **ADR-011 (Capabilities/Visibility):** no text change, but **add a conformance note** that engine+designer MUST implement the `status.hidden`/`maturity` projection (currently a gap). This is an implementation-tracking item, not a spec change.
- **planx-plugin-template-go/repo.lock:** consider clarifying that concrete repos may add domain-specific internal packages (already implied by postgres precedent; make explicit).
- **processors repo.lock:** update ALLOWED list from `internal/{batch,filter,...}/` → `internal/processor/` (+ optional `internal/jsontool/`) after the Phase 2 restructure.
- **No new ADR required** for the consolidation itself — it's an application of existing ADR-008/009. A new ADR would only be needed if adopting CEL or a new expression language for json-transform (deferred).

---

## 14. Phased Implementation Plan (Independent Review Gates)

> Each phase is gated. **No phase starts until the previous is reviewed.** Per the brief, this document IS Phase 0; nothing below executes until you approve.

**Phase 0 — THIS PLAN (REVIEW GATE).** Audit + plan only. No code/repo changes.

**Phase 1 — Artifact hygiene (low risk, mechanical).**
- `git rm --cached` the 3 fixture binaries + sink-stdout's stray JS.
- Uniform `.gitignore` (`/plugin`, `planx.handshake`, `/build/`, `/dist/`, `*.test`) across all 8 repos.
- Verify each repo still builds.
- Gate: all repos build; `git ls-files | grep -E 'plugin$|handshake|node_modules'` returns nothing.

**Phase 2 — Standard Processor restructure + new components (TDD).**
- Restructure `planx-plugin-processors` to `internal/processor/<name>.go`.
- Migrate existing 4 (filter/field-mapper/json-transform/regex-replace).
- Add 4 new (passthrough/json-validate/json-redact/text-template) via TDD: pure kernel fn tests first, then SPI adapter.
- Add README.
- Gate: `go test ./...` green; `Discover` returns 8 components; Designer palette shows them.

**Phase 3 — Fixture hiding (prerequisite for palette hygiene).**
- Engine: add `status` to `api.ComponentInfo`; project from descriptor.
- Designer: type `status`; filter `hidden`; badge `maturity`.
- Mark the 3 fixtures `Status: {maturity: EXPERIMENTAL, hidden: true}` (or just hidden).
- Gate: fixtures vanish from palette; still usable by DAG E2E via explicit plugin_id; product plugins unaffected.

**Phase 4 (deferred, optional) — Fixture consolidation.** Only if protocol verification requires it. Update template-lock policy first.

---

## 15. Risks, Ambiguities, Explicit Non-Goals

**Risks:**
- **processors restructure (Phase 2) breaks the Engine's `plugins/processors/plugin` load + DAG E2E** if `Discover` output changes. Mitigation: component IDs unchanged for the 4 existing; new IDs are additive; E2E gate.
- **Fixture hiding (Phase 3) is a 3-layer change** (engine API + projection + designer) — wider blast radius than it looks. Mitigation: additive `status?` field; default-visible preserves today's behavior.
- **Tracked-binary removal (Phase 1)** rewrites repo history mass if not done with `--cached`; the brief forbids history rewriting in planning. Use `git rm --cached` (working-tree preserved, next commit removes from index). Histories still carry the blobs — full purge is a separate, explicit decision.

**Ambiguities (flagged, not resolved):**
- Brief lists `passthrough` as a P0 *product* processor (§5 target) yet it's currently a *fixture*. Decision needed: is passthrough a product component (move to processors repo) or a fixture (keep hidden)? **Recommendation in §7: keep as fixture** — a no-op processor has no product value.
- "Standard Processor Plugin" naming: brief says use `planx-plugin-processors` (not `planx-plugin-standard`) unless audit proves otherwise. Audit confirms `planx-plugin-processors` is fit — keep the name.

**Explicit non-goals:**
- NOT splitting postgres/sqlserver/csv into per-component repos.
- NOT adopting CEL or a scripting language in P0.
- NOT building the Marketplace.
- NOT rewriting repo histories (blob purge).
- NOT consolidating fixtures into one repo in this plan (deferred per brief:467).
- NOT modifying the proto (Capabilities/Status already defined) — only the engine/designer *projection*.

---

## Exit-Condition Self-Check (the "zero-issue" bar for THIS plan)

| Condition | Status | Evidence |
|---|---|---|
| All 15 brief-required sections present | ✅ | §1-15 above |
| Every repo classified (product vs fixture) with evidence | ✅ | §1 table; descriptions quoted |
| No implementation code written | ✅ | only `.gitignore`/`git rm --cached` *described*, not executed |
| No repo restructured | ✅ | all changes are Phase-gated proposals |
| No duplicate repo created | ✅ | consolidation explicitly deferred (§7, §15) |
| Each conclusion has file evidence | ✅ | file:line cited throughout (verified directly for §5 processors deviation + §9 hiding gap) |
| Critical findings verified by me, not just subagent | ✅ | §5 (processors `internal/` ls) + §9 (`api.ComponentInfo` struct) verified directly |
| Plan STOPS and awaits review | ✅ | this line |

**No code will be written, no repo touched, until you review and approve a phase.**

---

**END OF PLAN. Awaiting review.**
