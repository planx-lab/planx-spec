# Unified UI Design — Single-Binary Embedded Frontend

**Status:** DRAFT (pending approval)
**Date:** 2026-07-31
**Affects:** `planx-engine`, `planx-designer`, `planx-admin`, `planx-spec`
**Authority:** This is a cross-repo design doc; behavioral specs in `planx-spec.md` / `dag-*.md` take precedence on conflict.

---

## 1. Problem

Planx 4.0 ships its user-facing surface across **three overlapping frontends**, with no coherent single entry point:

| Repo | Role | Port | Notes |
|---|---|---|---|
| `planx-engine` | Go API server + embedded `dashboard.html` (43 KB stub) | 8080 | Only process that self-serves any UI |
| `planx-designer` | React/Vite DAG pipeline builder; already includes admin views (Dashboard/Executions/Pipelines/Plugins) | 5173 | Proxies `/api` → engine root |
| `planx-admin` | Read-only monitoring panel (same views as Designer's admin tabs) | (its own) | 100% redundant with Designer today |

A user must know two URLs and launch two processes. There is no path to a single distributable artifact. Additionally, the `apiVersion` value is hardcoded as `planx.io/v4` across ~48 sites in 4 repos — a domain the project does not own, and not forward-compatible to `v5`.

## 2. Goals & Constraints

- **Short-term:** One `planx-engine` binary that serves the full UI at `http://localhost:8080`. No second process, no second URL. UI **embedded into the single binary** for distribution.
- **Long-term:** Multi-tenant SaaS. The UI/API must remain independently deployable (served from a CDN/gateway) with **no frontend code change**. Embedding is an adapter, not an architecture.
- **Scope guardrails:** No auth/RBAC/billing (AGENTS.md defers these to the SaaS gateway layer). No cross-version migration logic. No validator relaxation.

## 3. Design Decisions

### 3.1 Topology — Engine embeds Designer's build (Option A)

The Designer builds to static assets (`dist/`), embedded into the `planx-engine` binary via `go:embed` and served by the engine. One process, one URL. The same `dist/` can be served by a CDN tomorrow unchanged — embedding is just "where the bytes come from at runtime."

```
┌─────────────────────────────────────────┐
│  planx-engine  (single binary, :8080)   │
│  ┌───────────────────────────────────┐  │
│  │  Go API   (/api/pipelines, …)     │  │
│  │  embedded UI (Designer dist/)     │  │  ← http://localhost:8080 = full app
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
```

**Why not a gateway fronting separate processes (Option B):** that is the *future* SaaS topology but violates the short-term single-binary constraint and over-engineers self-hosted deployment today. Option A bridges both eras: embed now, decouple later, zero rework.

**Build wiring (no module coupling):** Engine and Designer are independent repos (must remain so per AGENTS.md). Engine sees only bytes.

- **Dev:** a `make ui` target runs `npm run build` in `planx-designer` and copies `planx-designer/dist` → `planx-engine/internal/api/ui/dist`. `ui/dist` is gitignored in the engine repo (build artifact, not source).
- **Release:** the `release.yml` pipeline performs the same build+copy step before building the binary, so released binaries bundle the matched UI.

### 3.2 Routing — API under `/api`, SPA owns root (Option B)

**Verified collision:** the Designer's client routes (`/dashboard`, `/executions`, `/pipelines`, `/plugins`) clash with the Engine's API routes (`/pipelines`, `/plugins`, `/executions`). Today this is hidden because the Designer is a separate process proxying `/api` → engine root. Once they share one origin, `/pipelines` is ambiguous and MUST be resolved.

**Decision:** namespace the API under `/api`. The SPA owns the root and client routes; the Engine's API moves to `/api/*`.

- Root URL `http://localhost:8080/` *is* the app (best single-entry UX).
- SPA deep-links (`/designer`, `/pipelines` the *view*) work naturally.
- The `/api` prefix is the universal, boring convention — and it is **exactly what the Designer already expects** (it was built assuming `/api` proxies to the engine). The Designer changes **nothing**.
- Forward-compatible to SaaS, where `/api` is the natural backend mount.

**Cost (bounded, mechanical):** the Engine's API path changes (`/pipelines` → `/api/pipelines`), touching the route table + tests + smoke examples.

**Routing table (resolved shape):**

| Path | Served by | Notes |
|---|---|---|
| `/` | SPA `index.html` | Root = app |
| `/designer`, `/dashboard`, `/executions`, `/pipelines`, `/plugins` | SPA (client router) | React Router owns these; returns `index.html` (SPA fallback) |
| `/assets/*` | static JS/CSS | from embedded dist, long cache headers |
| `/api/pipelines`, `/api/plugins`, `/api/executions`, `/api/healthz`, `/api/readyz`, `/api/metrics` | Engine API | API moved under `/api` |
| `/api/plugins/validate`, `/api/plugins/discover-schema` | Engine API | sub-routes moved too |

**Dispatch rule (the ambiguity fix):** `/api/*` requests ALWAYS go to the API (404 for unknown API routes, never SPA fallback). Everything else goes to the SPA, with deep links returning `index.html` (so refreshing `/pipelines` view works).

### 3.3 `apiVersion` → `planx/v4` (full sweep)

**Principle:** the protocol version is `planx/v4` — domain-agnostic, forward-compatible to `planx/v5`. The project does not own `planx.io` or `planx.dev`, so neither is asserted. The current `planx.io/v4` is a bug; the fix is the value, not a relaxation of strictness.

**Scope (verified — 4 repos, ~48 hits):**

| Repo | Hits | Key files |
|---|---|---|
| `planx-engine` | 33 | `validate_dag.go` (validator — pins value), `spec_test.go`, `resolver_test.go`, many fixtures |
| `planx-spec` | 7 | `planx-spec.md` (authoritative rule), `dag-validation.md` (V-002 rule), `dag-spec.md`, `dag-designer.md` |
| `planx-designer` | 8 | `types/pipeline.ts`, `lib/pipeline.ts`, `lib/validation.ts`, `lib/pipeline.test.ts` |

**Design — constant, not magic string.** `"planx/v4"` is centralized so a future `v5` is a one-line change:

- **Engine (Go):** a single exported `const APIVersion = "planx/v4"` in `internal/pipeline/spec/`, referenced by the validator and all fixtures.
- **Designer (TS):** a single `export const API_VERSION = 'planx/v4'` in `src/types/pipeline.ts`, referenced everywhere (type default, `buildSpec`, `validate`).
- **Spec:** `planx-spec.md` and `dag-validation.md` document the canonical value `planx/v4`; illustrative examples updated.

**Out of scope:** cross-version migration logic; validator relaxation (still requires exactly `planx/v4`); rewriting historical plan docs (`docs/superpowers/plans/2026-06-24-*`) — those are immutable history.

**Verification:** `grep -r "planx.io/v4"` returns zero non-history hits; `go test ./...`, Designer `npm test`, and spec checks pass; the smoke pipeline runs under `apiVersion: planx/v4`.

### 3.4 Admin consolidation

`planx-admin` is **deprecated and folded into the Designer**. Rationale: the Designer already contains identical admin views, so `planx-admin` is 100% redundant; a single embedded binary is cleanest with exactly one frontend to build/embed/maintain.

- **Keep** the Designer's existing `admin/` views (they ARE the operate surface).
- **Archive** the `planx-admin` repo: deprecation notice in README pointing to the Designer as the unified UI. Do not delete (history preserved); just stop building/maintaining it.
- **Role separation deferred:** "ops should not see the builder" is a legitimate SaaS-era need but is **future** scope — handled via routing/permissions in the SaaS gateway/auth layer (deferred by AGENTS.md), not by shipping two UIs now.

## 4. UI/UX Layer (information architecture)

Grounded in the `ui-ux-pro-max` data-driven design system: **Data-Dense Dashboard** style, dark-first (background `#0F172A`, accent run-green `#22C55E`, destructive `#EF4444`), Fira Code/Fira Sans typography. Matches the existing Designer's dark-first direction.

### 4.1 Functional zoning — two intents, one app

| Zone | Intent | Cadence | Content |
|---|---|---|---|
| **Build** (Designer) | author/edit pipelines | low-frequency, focused, full-screen workspace | DAG canvas, palette, config editor, preview |
| **Operate** (monitoring) | observe/debug what's running | high-frequency, glanceable, skimmable | dashboard, executions, pipelines list, plugin status |

The current design treats these as 5 peer tabs, flattening Build (1 thing) and Operate (4 things) into equal weight. The redesign **separates the hierarchy**: Build is a primary workspace; Operate is a monitoring suite.

### 4.2 Navigation — grouped sidebar (not top tabs), two levels

```
┌──────────────────────────────────────────────────────────┐
│ ▣ Planx                                  tenant ▾  ●Ready│  top bar (48px)
├────────┬─────────────────────────────────────────────────┤
│ BUILD  │                                                 │
│ ◷ Designer│            [full DAG canvas]                 │  primary workspace
│        │                                                 │
│ OPERATE│                                                 │
│ ◫ Dashboard│                                             │
│ ⚏ Executions                                             │
│ ⎇ Pipelines                                              │
│ ◈ Plugins                                                │
└────────┴─────────────────────────────────────────────────┘
 sidebar (200px)                    main area (rest)
```

- **Sidebar grouped** (nav-hierarchy): visually separates Build vs Operate — answers "which mode am I in?" at a glance.
- **Default landing = Designer** (primary intent; preserves current behavior).
- **Tenant selector in top bar** (global, not per-view) + a **live status indicator** (green=ready, amber=loading, red=not-ready) polled from `/readyz`. Replaces the current hidden tenant input.
- **Mobile/small screens:** sidebar collapses to a hamburger menu (≤768px) per adaptive-navigation.

### 4.3 Operation logic — key flows

**Flow A — Build → Validate → Submit (primary):**
```
Designer → drag nodes from palette → connect edges → click node →
  Config Panel (right drawer) → "Validate" (per-node check vs engine) →
  "Preview" (YAML/JSON) → "Submit" → modal confirm →
  engine launches → toast success + link to execution
```
- **Validation is live, per-node** (not only at submit). Invalid node shows a red badge; sidebar shows "N issues" counter.
- **Submit shows progress** (submitting → success/error); success offers a **deep link to the execution** (bridges Build → Operate).

**Flow B — Monitor execution (secondary):**
```
Executions list (sortable table) → filter by status →
  click row → execution detail (node-status timeline + errors) →
  breadcrumb back to list
```
- Status uses **icon + color** (⏳ pending, ▶ running, ✓ success green, ✗ failure red) — never color alone.
- Dashboard uses a **streaming area chart** for throughput/execution rate with **pause/resume** (respects `prefers-reduced-motion`).

### 4.4 Behavioral details (data-dense technical UI)

- **Monospace for all numeric values** (IDs, counts, timestamps) — prevents layout shift as digits change.
- **Dark-first**, full light-mode parity (palette above).
- **Skeleton screens** (not spinners) for dense table loads.
- **Destructive actions confirmed** (delete pipeline).
- **Empty states guide action** ("No executions yet — submit a pipeline from Designer" + link).

## 5. Phased rollout

Each phase is independently verifiable; the engine stays green throughout.

| # | Phase | Verify |
|---|---|---|
| 1 | `apiVersion` → `planx/v4` full sweep (engine + designer + spec), centralized as constant | grep clean; all tests pass; pipeline runs under `planx/v4` |
| 2 | Engine API → `/api/*` prefix (route table + test migration) | `curl /api/pipelines` works; `curl /pipelines` returns SPA not API |
| 3 | Designer confirms `/api` client works (already uses `/api`); drop Vite proxy as the *only* path (keep for `make dev`) | designer→embedded-engine calls succeed |
| 4 | Embed adapter: `ui/dist` + `go:embed` + SPA handler (root + fallback + `/assets`); remove old `dashboard.html` | single binary serves UI; deep-link refresh works |
| 5 | `make ui` + `make run` / `make dev` targets + release pipeline copy step | `make run` → one URL; `make dev` → hot reload |
| 6 | Archive `planx-admin` (deprecation notice, stop building) | repo marked archived; README points to Designer |
| 7 | UX layer: grouped sidebar, top-bar tenant+status, per-node validation, execution deep link | manual + component tests pass |

## 6. Risks

- **Phase 2** (`/api` migration) touches the engine route table + tests — mechanical but the broadest blast radius. Can be split into its own PR if desired.
- **Embedding** couples UI version to binary version (fine for self-hosted; for SaaS, serve `dist` separately).
- **`make dev` vs `make run` discipline** — contributors must know when to use which (dev = hot reload; run = embedded binary).

## 7. Open items / assumptions (for review)

- **Admin fold** (3.4): deprecating `planx-admin` into the Designer. Proceeding unless objected.
- **`/api` migration** (3.2): engine API paths change. Acceptable as the forward-compatible choice.
- **Design-doc location:** placed in `planx-spec/` (cross-repo authority) rather than any single repo's `docs/`.
