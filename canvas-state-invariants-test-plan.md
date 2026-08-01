# Canvas State Invariants — Test Plan & Fix Strategy

**Status:** DRAFT (analysis + test design, in progress)
**Date:** 2026-08-02
**Trigger:** User reports "refresh shows stale graph + submit fails: dangling edges + cycle" — a state-corruption bug surviving across refresh. Prior fixes were ad-hoc patches; this doc establishes systematic use-case-driven testing.

---

## 1. Root-cause analysis

The dangling-edge + stale-graph bug has **two reinforcing causes**:

### Cause A — Dangling edges can enter state (mostly fixed, gaps remain)
Three node-deletion paths existed; only two cascaded edges:
- `removeNode` (trash button) — cascades ✓
- `onNodesDelete` (ReactFlow multi-select delete) — cascades ✓
- `applyNodeChanges` (Backspace/Delete key, internal RF removal) — **did NOT cascade** → fixed in `2567dec`

**Remaining gap:** any path that mutates `edges` without checking node existence can reintroduce a dangling edge. The store currently has NO invariant guard — `set()` accepts whatever the action computes.

### Cause B — Draft persistence is unconditional + never validated (THE surviving cause)
`saveDraft` (DesignerView debounced autosave) writes `nodes + edges` verbatim on every change — **including corrupted state**. On reload, `loadDraft` → `restoreDraft` restores it verbatim — **no validation, no cleanup**. So a dangling edge created by any momentary bug persists forever in localStorage and re-infects every session.

This is why the user's refresh still shows the error: their localStorage draft contains the dangling edges from an earlier (pre-fix) session. My fix prevents *new* dangling edges, but **does not heal existing corrupted drafts**.

### The deeper design flaw
There is **no central invariant**: nothing guarantees "every edge references an existing node." Each action is trusted. The fix must be (1) a defensive invariant at the store boundary + (2) draft validation on load + (3) buildSpec defensive filtering.

---

## 2. Use-case decomposition

Canvas operations grouped by user scenario. Each lists the normal path + the corruption/edge cases that must be covered.

### UC-1: Author a new pipeline (fresh session)
- UC-1.1 Add source → exactly 1 source present
- UC-1.2 Add processor → N processors
- UC-1.3 Add sink → exactly 1 sink
- UC-1.4 Connect source→processor → 1 edge
- UC-1.5 Connect processor→sink → 2 edges
- UC-1.6 **Anomaly:** connect node to itself → rejected
- UC-1.7 **Anomaly:** connect sink→X (sink has no output) → rejected
- UC-1.8 **Anomaly:** duplicate edge → rejected/ignored

### UC-2: Delete nodes (ALL three paths)
- UC-2.1 Delete processor via trash button (`removeNode`) → node + its edges gone
- UC-2.2 Delete via multi-select+Delete key (`onNodesDelete`) → cascade ✓
- UC-2.3 Delete via Backspace on selected node (`applyNodeChanges` remove) → **cascade** (fixed `2567dec`)
- UC-2.4 **Anomaly:** delete source → source gone, its edge gone, validate reports "no source"
- UC-2.5 **Anomaly:** delete a node mid-edge → **the edge MUST disappear** (the bug)
- UC-2.6 **Anomaly:** undo a delete → node + edges restored consistently

### UC-3: Edit node properties
- UC-3.1 Rename node → spec.id changes; **edges must follow** (edge.from/to track the node, not a stale id)
- UC-3.2 Change config → undo restores
- UC-3.3 Swap component → undo restores
- UC-3.4 **Anomaly:** rename a node to clash with another's name → ?

### UC-4: Reconnect edge
- UC-4.1 Drag edge endpoint to new node → old edge gone, new edge valid
- UC-4.2 **Anomaly:** reconnect to form a cycle → rejected by onConnect validation
- UC-4.3 undo reconnect → restored

### UC-5: Load an existing pipeline (Open in Designer)
- UC-5.1 Open → nodes laid out (vertical), edges restored
- UC-5.2 **Anomaly:** open a spec with an edge referencing a missing node → ??? (buildSpec/fromSpec must handle)
- UC-5.3 Open, edit, submit → works

### UC-6: Refresh / persistence (THE reported bug)
- UC-6.1 Refresh with a valid pipeline in progress → draft restores, graph intact
- UC-6.2 **Anomaly (reported):** refresh with a CORRUPTED draft (dangling edges) → must NOT restore corruption; must heal or reset
- UC-6.3 Submit successfully → draft cleared (so next session starts fresh)
- UC-6.4 **Anomaly:** loadDraft parse-failure / missing fields → reset cleanly

### UC-7: Validate / Submit output integrity
- UC-7.1 buildSpec on a clean graph → valid spec, no dangling refs
- UC-7.2 **Anomaly (reported):** buildSpec on a graph that momentarily has a dangling edge → MUST filter it out (defensive), so submit never sends corruption
- UC-7.3 validate reports real structural issues (unreachable, cycle) but NEVER "node not found" (that's corruption, not user error)

---

## 3. Test-case matrix (normal + anomaly)

| ID | Scenario | Type | Expected | Status |
|---|---|---|---|---|
| T1 | addNode each kind, buildSpec clean | normal | edges valid | ✅ works |
| T2 | connect self-loop / sink-output / duplicate | anomaly | rejected | needs test |
| T3 | delete via trash → cascade | normal | node+edges gone | ✅ works |
| T4 | delete via keyboard → cascade | anomaly | cascade (was bug) | ✅ fixed 2567dec |
| T5 | delete node, undo | anomaly | node+edges restored | needs test |
| T6 | rename node → edges follow | anomaly | edges track new id | **needs investigation** |
| T7 | reconnect edge | normal | old gone, new valid | needs test |
| T8 | open pipeline → layout + edges | normal | clean load | ✅ works |
| T9 | **refresh with corrupt draft** | anomaly | heal/reset | **BUG (reported)** |
| T10 | submit → draft cleared | normal | fresh next session | needs test |
| T11 | **buildSpec with dangling edge** | anomaly | filtered out | **BUG (defensive gap)** |
| T12 | validate never says "node not found" | anomaly | corruption impossible | **needs guard** |

---

## 4. Fix strategy (layered defense, not patches)

Three layers, each independently sufficient to prevent the bug; together they're robust.

### Layer 1: Store invariant — `_sync` rejects dangling edges
Every state mutation goes through `_sync(nodes)` for nodes, but edges are set directly. Add a **`sanitizeEdges(nodes, edges)`** helper used in EVERY action that sets edges (removeNode, onNodesDelete, applyNodeChanges, onConnect, onReconnect, loadSpec, restoreDraft): drop any edge whose source/target isn't in the node set. This makes dangling edges **impossible to enter the store** regardless of which path computed them.

### Layer 2: Draft validation on load
`loadDraft` / `restoreDraft` must sanitize (Layer 1 handles it if restoreDraft routes through sanitize). Also: `saveDraft` could sanitize before writing, but Layer 1 makes that redundant. Key: a corrupted localStorage draft cannot survive a reload.

### Layer 3: buildSpec defensive filtering
`buildSpec` already maps `nameById`; change the edge filter so edges with an unmapped source/target are DROPPED (currently they fall back to the raw UUID). So even if Layers 1–2 somehow miss, submit never sends a dangling-edge spec.

Plus: **T6 (rename)** — investigate whether renaming a node orphans its edges (edge.from/to is the node's `.id`, but buildSpec maps by `data.name`; if name changes, the edge still points to the right `.id`, so it's fine — but verify).

---

## 5. Execution order (test-fix loop)

1. **Implement Layer 1 (sanitizeEdges in store) + Layer 2 (loadDraft sanitizes) + Layer 3 (buildSpec drops unmapped)** — one cohesive commit.
2. **Clear the user's corrupted draft** (provide instructions or a one-time migration that detects+heals).
3. **Run the test matrix T1–T12 in the browser**, each: reproduce → verify → if fails, fix → re-verify.
4. **Refresh/regression**: with a clean draft, do UC-6.1 (refresh restores), then deliberately corrupt localStorage and confirm UC-6.2 heals.
5. Zero issues → done.

## 6. Out of scope
- B3 (legacy execution.pipeline_id migration).
- Node-replacement feature.
- Optimistic concurrency on PUT.
