# Planx Designer — User Scenario Analysis & Information Gap Audit

**Status:** ANALYSIS (no code yet — this is the planning the user demanded)
**Date:** 2026-08-02
**Perspective:** Written from the user's point of view. "I am a user. What do I want to see, do, and how?"

---

## 0. The core realization

I've been building features and fixing bugs from the *implementer's* perspective ("does the API return the right fields? does the store update?"). The user experiences the product through **what's on screen and what they can click**. Every gap below is a place where the implementer's mental model ("the UUID is the identity, the name is metadata") leaked into the UI and the user is left staring at opaque strings with no path forward.

---

## 1. Persona & primary scenarios

**Persona:** A data engineer / ops person using Planx to build and run data pipelines. They think in terms of *named pipelines* ("the customer-sync pipeline", "the nightly-postgres-export"), not UUIDs. They return to pipelines they created. They need to know what's running and whether it worked.

### Scenario A: "I want to build a new pipeline and run it" (CREATE)
**What I expect to see/do:**
1. Open the app → land in the Designer with a **blank canvas and an empty pipeline name** (clear it's a fresh start). ✅ mostly works
2. Drag nodes from a palette that **tells me what each plugin does** (human-readable names + descriptions). ⚠️ palette shows plugin IDs ("source-hello") not display names
3. Click a node → configure it with **field labels, descriptions, defaults** (guided, not raw JSON). ⚠️ mostly works for DB connectors; empty-state for no-config plugins (fixed)
4. **Name my pipeline** something meaningful ("customer-sync") in the toolbar. ✅
5. Submit → see **clear success/failure** with a **readable pipeline name** in the confirmation. ⚠️ shows UUID
6. Be able to **find it again later** by name. ❌ see Scenario C

### Scenario B: "I want to check on a pipeline I ran" (MONITOR)
**What I expect to see/do:**
1. Go to Operate > Pipelines → see a **list of my pipelines by NAME**, with their last status and when they ran. ❌ **shows raw UUIDs, no names** (the #1 information deficit)
2. See at a glance: which succeeded, which failed, which is running. ⚠️ has status badges but the row is otherwise opaque
3. Click a pipeline → see **its execution history** (runs, durations, errors). ⚠️ expand shows executions but again UUIDs
4. If it failed → see **the actual error** (readable, not truncated). ❌ **error messages are cut off** ("错误信息显示更看不全")
5. Click a failed run → see **which node failed and why**. ❌ no per-node error drill-down in the UI

### Scenario C: "I want to edit a pipeline I made earlier" (EDIT LOOP)
**What I expect to see/do:**
1. Go to Operate > Pipelines → find my pipeline by **name**. ❌ UUIDs only
2. Click "Open" → the **Designer loads THAT pipeline's spec** into the canvas. ❌ **BUG: loads a different/stale pipeline or the draft** (the state-not-updating bug)
3. The canvas shows **the pipeline name in the toolbar** (so I know what I'm editing). ❌ shows leftover name from last session
4. The nodes show **readable labels** (e.g. "PostgreSQL Source" not "sqlserver"). ❌ shows plugin IDs
5. I edit, then **Save** (update) or **Submit** (update + run). ❌ only Submit (creates new) exists; no Save/update
6. After saving, the pipeline list **reflects my new version**. ❌ no update path

### Scenario D: "Something broke and I need to understand why" (DEBUG)
**What I expect to see/do:**
1. See a **clear, complete error message** — not truncated mid-sentence. ❌ truncated
2. Know **which node** failed. ❌ no node-level error in execution view
3. Optionally see **logs or output**. ❌ not surfaced (sink-stdout prints to engine console, not UI)

---

## 2. Information-deficit inventory (the "only UUIDs" problem)

The product leaks internal identifiers to the user in nearly every surface. A user should **never see a raw UUID** unless they're a developer debugging. Mapping:

| Surface | Shows | Should show | Severity |
|---|---|---|---|
| Pipelines list (Pipeline ID column) | `5f7639fb-10be-...` | **Pipeline name** ("customer-sync") + small/secondary UUID | **CRITICAL** — primary navigation surface is unreadable |
| Pipeline row aria-label | full UUID | name | high (a11y) |
| Executions list | execution UUID, pipeline UUID | execution short-id + **pipeline name** | **CRITICAL** |
| Dashboard recent executions | UUIDs | pipeline name + status + time | high |
| Toolbar submit confirmation | `Submitted: <pipelineId slice>` | `Submitted: <name>` | medium |
| Canvas node labels | plugin ID ("sqlserver") | **plugin display name** ("SQL Server Source") | **CRITICAL** — can't tell nodes apart |
| Config panel header | plugin ID | display name | high |
| Palette items | mostly OK (shows display name) but some show ID | display name + description | medium |

**Root cause of UUID leak:** the backend `ListPipelines` returns `PipelineSummary{PipelineID(UUID), TenantID, LastStatus, CreatedAt}` — it does **not** include the pipeline's `name` or the spec. The `PipelineRecord` (which HAS the name) exists in the spec store, but the list handler maps it to a summary that drops the name. Fix: include `name` (and ideally a node-count/summary) in the list response + display it.

---

## 3. Flow-defect inventory (the "state not updating" problem)

### F1: "Open in Designer" loads wrong/stale pipeline
**Symptom:** Click Open on pipeline X in the list → Designer shows a different pipeline (or the leftover draft).
**Cause (hypothesis to verify):** The DesignerView's `draftRestored` module-level flag is `true` after the first session, so `loadSpec` may be racing with the draft-restore `useEffect`, or the draft autosave overwrites the loaded spec. The store's `pipelineId` tracking may not prevent the draft from clobbering.
**User impact:** Complete loss of trust — "I clicked my pipeline but got garbage." This is the single worst bug.

### F2: No "Save/Update" — every edit creates a new pipeline
**Symptom:** Editing a pipeline and submitting mints a NEW pipeline (new UUID) instead of updating.
**Cause:** Submit always POSTs (create). Even though the store tracks `pipelineId`, the toolbar doesn't switch to PUT when editing an existing one. The design's "Save" button (F5) was never built.
**User impact:** Can't iterate; the list fills with copies.

### F3: Pipeline name not cleared / stale on new pipeline
**Symptom:** After working on one pipeline, starting fresh keeps the old name.
**Cause:** `reset()` may not be called when navigating to Designer without a load; draft restore re-infects.

### F4: Submit confirmation doesn't reflect the pipeline name
**Symptom:** "Submitted: 5f7639f" (UUID slice) instead of "Submitted: customer-sync".

---

## 4. Priority ranking (what a user would fix first)

| Priority | Issue | Why |
|---|---|---|
| **P0** | F1: Open loads wrong pipeline | Destroys the core edit loop; user can't trust the app |
| **P0** | UUID-everywhere (lists, nodes) | User cannot identify anything; the product is unusable for navigation |
| **P1** | F2: No Save/Update | Can't iterate on a pipeline |
| **P1** | Truncated error messages | Can't debug failures |
| **P2** | F3: Stale name on new pipeline | Annoying, recoverable |
| **P2** | Node labels show plugin ID | Readability |
| **P3** | Per-node execution errors | Debug depth |
| **P3** | Logs in UI | Debug depth |

---

## 5. The "what should the user see" spec (the target)

### Pipelines list (the most important surface)
Each row should read:
```
customer-sync        [SUCCEEDED]   3 runs   2h ago    [Open] [Delete]
nightly-pg-export    [FAILED]      1 run    5h ago    [Open] [Delete]
```
- Primary: **pipeline name** (bold)
- Secondary: status badge, run count, relative time, actions
- UUID shown only in a tooltip or detail view (for debugging)

### Canvas nodes
Each node card should show:
- A **readable title**: "PostgreSQL Source" (from `displayName`), not "sqlserver"
- The node's user-given name (e.g. "src-1") as a subtitle
- Kind badge (source/processor/sink) — already there

### Designer toolbar when editing
- Shows the **pipeline name** being edited (so the user knows what they're editing)
- A "Save" button (update) when `pipelineId` is set; "Submit" runs it

### Executions
- Pipeline **name** (not UUID) as the primary identifier
- Full, untruncated error messages (wrap, don't ellipsize; or a "show more")

### Submit confirmation
- "Pipeline 'customer-sync' submitted" with a link to view the run

---

## 6. Proposed fix order (test-fix loops, scenario-driven)

Each is a verifiable user scenario, not a code task.

**Loop 1 — Identity/Names (P0, kills the UUID-everywhere problem):**
- Backend: `ListPipelines` + `PipelineSummary` include `name` (from spec store).
- Frontend: Pipelines list shows name as primary; executions show pipeline name.
- Canvas nodes + config header show `displayName`.
- Verify as user: "I can identify my pipelines and nodes by name."

**Loop 2 — Open loads the right pipeline (P0, F1):**
- Reproduce: click Open on pipeline X, confirm canvas shows X's spec.
- Fix the draft/restore race so `loadSpec` wins when opening from the list.
- Verify: "I open pipeline X and see exactly X."

**Loop 3 — Edit/Save loop (P1, F2):**
- Toolbar: when `pipelineId` set, "Submit" becomes "Save & Run" (PUT + execute) or add a "Save" (PUT only).
- Verify: "I edit my pipeline and the same pipeline updates."

**Loop 4 — Error readability (P1):**
- Executions: full error text (no truncation), wrap or expand.
- Verify: "I can read the full error when a pipeline fails."

**Loop 5 — Fresh-start hygiene (P2, F3):**
- "New pipeline" action clears name + canvas + pipelineId explicitly.
- Verify: "I start fresh and it's actually fresh."

---

## 7. What I will NOT do (discipline)

- No more ad-hoc patches. Every fix maps to a user scenario here.
- No claiming "verified" without walking the user scenario in the browser and seeing the name/readable output.
- Test the *negative* paths (open stale, submit duplicate, failed run error) not just the happy path.
