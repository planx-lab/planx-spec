# Plugin Discovery Protocol — Plan 5: Designer Protocol Migration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate `planx-designer` (React 19 + TypeScript + Vite) to the Plugin Discovery Protocol — update types to the new API shapes (`PluginInfo`/`ComponentInfo`, `plugin_id`+`component_id`), restructure the palette from "connectors grouped by manifest connector-field" to "components grouped by kind, annotated with owning plugin", and wire the config panel to the new component references. The pipeline must submit and execute against the migrated engine (`planx-engine/main`, Plan 3).

**Architecture:** The Designer consumes the engine API (`GET /plugins`, `POST /pipelines`, `GET /executions/{id}`) which was rewritten in Plan 3. The key data-model change: a **plugin** is a self-describing package (`PluginInfo`) containing one or more **components** (`ComponentInfo[]`, each with a `kind`). The palette presents components (not plugins/connectors) as the selectable units; each component is grouped by kind into the existing Source/Processor/Sink tabs, with a small badge showing its owning plugin. `NodeSpec` gains `plugin_id`+`component_id` (Plan 6/ADR-009, already in engine). The CodeMirror JSON config editor is **preserved** — schema-driven forms are deferred to Plan 5b (ADR-010 Alpha).

**Tech Stack:** React 19, TypeScript, Vite 7, TailwindCSS v4, Zustand, React Flow (XYFlow), CodeMirror 6.

**After this plan:** `planx-designer` builds (`tsc --noEmit`, `npm run build`), all existing tests pass, and the submit-then-poll flow works end-to-end against the migrated engine.

**ADRs implemented:** None new — this plan adapts the Designer to already-implemented ADRs 008 (manifest gone, self-describing), 009 (component model, plugin_id+component_id).

**Out of scope (Plan 5b):** schema-driven config forms (StringField/IntegerField/BooleanField/SecretField/EnumField from `ConfigSchema`), `POST /plugins/validate` call, Designer-to-Designer node-status polling polishing.

---

## File Structure

All paths relative to `planx-designer/` (branch `feat/designer-dag`). No files are deleted — all changes are modifications.

| File | Status | Responsibility |
|------|--------|----------------|
| `src/types/plugin.ts` | **Modify** | `PluginDescriptor` → `PluginInfo` + `ComponentInfo` |
| `src/types/pipeline.ts` | **Modify** | `NodeSpec.plugin` → `plugin_id` + `component_id` |
| `src/api/controlPlane.ts` | **Modify** | `getPlugins()` returns `PluginInfo[]` (not `Record<string, PluginDescriptor>`) |
| `src/stores/usePaletteStore.ts` | **Modify** | Store `PluginInfo[]`, serve `getByKind` list, `getComponent(pluginId, componentId)` |
| `src/lib/connectors.ts` | **Rewrite** | `groupPluginsByConnector` → `groupComponentsByKind` (flat list of `PaletteItem`s, each referencing a Component + owning Plugin) |
| `src/components/palette/PluginPalette.tsx` | **Modify** | Palette cards = components (not connectors); drag/drop data carries `plugin_id`+`component_id` |
| `src/components/editor/ConfigPanel.tsx` | **Modify** | Plugin selector = component picker (by kind); `setPlugin` → `setComponent` |
| `src/stores/usePipelineStore.ts` | **Modify** | `addNode`/`setPlugin` → use `plugin_id`+`component_id`; node data shape update |
| Pipeline store types (in pipeline store file) | **Modify** | `PipelineNode.data` gains `pluginId`+`componentId` instead of `plugin` string |
| `src/lib/pipeline.ts` + tests | **Modify** | `computeEdges`, `validateSpec`, `toPipelineSpec` → use `plugin_id`+`component_id` |
| `src/components/canvas/PipelineNode.tsx` | **Modify** | Read `pluginId`+`componentId` (or `pluginLabel`) for node display |
| Any test file referencing old types | **Modify** | Update type references + assertions |

---

## Task 1: Types — PluginInfo + ComponentInfo + pipeline spec

Update the shared type definitions so all code above them compiles when rewritten in subsequent tasks.

**Files:**
- Modify: `src/types/plugin.ts`
- Modify: `src/types/pipeline.ts`

- [ ] **Step 1: Rewrite `plugin.ts`**

```typescript
/** Plugin types — must match planx-engine POST /plugins/validate response
 *  and the new PluginDiscoveryProtocol (ADR-008/009, Plan 3 engine). */

export type ComponentKind = 'source' | 'processor' | 'sink';

/** One component of a plugin (runtime unit). Returned by GET /plugins. */
export interface ComponentInfo {
  id: string;           // e.g. "source" (Plan 3 single-component convention)
  kind: ComponentKind;
  displayName: string;
  description?: string;
}

/** A self-describing plugin (package). Returned by GET /plugins. */
export interface PluginInfo {
  id: string;           // e.g. "source-hello"
  version: string;
  displayName: string;
  description?: string;
  components: ComponentInfo[];
}

// ── Legacy aliases (removed) ──
// PluginType → ComponentKind; PluginDescriptor → removed.
```

**CRITICAL:** Remove the old `PluginType`, `PluginDescriptor` types entirely. All imports of these types across the codebase will fail to compile until each consuming file is updated in subsequent tasks — that is expected (same approach as Plan 3: intermediate non-compilation is by design).

- [ ] **Step 2: Update `pipeline.ts` — `NodeSpec.plugin` → `plugin_id` + `component_id`**

```typescript
/** PipelineSpec v4 DAG types. FROZEN — matches planx-spec (ADR-001, ADR-009). */

export type NodeKind = 'source' | 'processor' | 'sink';

export interface NodeSpec {
  id: string;
  kind: NodeKind;
  /** Plugin that owns the component (replaces the old `plugin` string). Plan 6 / ADR-009. */
  plugin_id: string;
  /** Component within the plugin to invoke (ADR-009). */
  component_id: string;
  config?: Record<string, unknown>;
}

// EdgeSpec, PipelineSpec, ValidationResult unchanged.
```

- [ ] **Step 3: Verify that `tsc --noEmit` fails on expected files only**

Run:
```bash
cd planx-designer && npx tsc --noEmit 2>&1 | head -30
```
Expected: compile errors from files that import the old `PluginType`/`PluginDescriptor`/`NodeSpec.plugin`. The type files themselves should compile clean. Confirm the errors are ONLY in the expected consumer files (palette, stores, connectors, canvas, config, api, tests) — not in unrelated files.

- [ ] **Step 4: Commit**

```bash
cd planx-designer
git add src/types/plugin.ts src/types/pipeline.ts
git commit -m "designer(types): PluginInfo/ComponentInfo + plugin_id/component_id (ADR-009)

BREAKING: Remove PluginType/PluginDescriptor; NodeSpec.plugin → plugin_id+component_id.
Consumer files broken until subsequent tasks — this is expected."
```

---

## Task 2: API layer — getPlugins returns PluginInfo[]

Update the API call to match the new engine response shape.

**Files:**
- Modify: `src/api/controlPlane.ts`

- [ ] **Step 1: Rewrite `getPlugins`**

```typescript
import type { PluginInfo } from '@/types/plugin';
import type { CreatePipelineResponse } from '@/types/api';
import type { PipelineSpec } from '@/types/pipeline';
import { api } from './client';

/** Raw response shape from GET /plugins (Plan 3 engine). */
interface PluginsResponse {
  plugins: PluginInfo[];
}

/** Fetch all registered plugins from the Control Plane. */
export async function getPlugins(): Promise<PluginInfo[]> {
  const { plugins } = await api.get<PluginsResponse>('/plugins');
  return plugins;
}
```

Remove the old `Record<string, PluginDescriptor>` return type and the `byName` indexing — the palette store now owns that lookup.

- [ ] **Step 2: Verify `controlPlane.ts` compiles**

Run: `npx tsc --noEmit src/api/controlPlane.ts 2>&1 | head`

Expected: compile errors only from `controlPlane.test.ts` (test file still references old types). The production file compiles.

- [ ] **Step 3: Commit**

```bash
git add src/api/controlPlane.ts
git commit -m "designer(api): getPlugins returns PluginInfo[] (new engine shape)"
```

---

## Task 3: Pipeline store — plugin_id + component_id in node data + addNode/setPlugin

The pipeline store owns node construction and mutation. Update node data shape and the `addNode`/`setPlugin` actions.

**Files:**
- Modify: `src/stores/usePipelineStore.ts`

> **Read the full current file first.** The exact store shape, action signatures, and node data interface may differ slightly from the plan's assumptions. Adapt to the real code, preserving all existing undo/redo, validation, and edge-computation logic.

- [ ] **Step 1: Update node data interface**

Replace `plugin: string` with `pluginId: string; componentId: string` in the node data type (likely `PipelineNodeData` or inline in the store's `Node` type). Keep `pluginLabel` (for display) and `name` (user-assigned node name). Keep `nodeType` (kind).

- [ ] **Step 2: Update `addNode`**

Change signature from `addNode(kind, pluginName, label)` to `addNode(kind, pluginId, componentId, label)`. In the node construction, set `pluginId`/`componentId` instead of `plugin`. The `pluginLabel` keeps `label` for display.

- [ ] **Step 3: Update `setPlugin`** (renamed to `setComponent` for clarity)

Change signature to `setComponent(nodeId, pluginId, componentId, label)`. Update `pluginId`/`componentId`/`pluginLabel` fields on the target node.

- [ ] **Step 4: Update `toPipelineSpec` (or equivalent spec generation)**

In the function that constructs the `PipelineSpec` for submission, change:
```typescript
// OLD:
{ id: node.id, kind: node.data.nodeType, plugin: node.data.plugin, config: node.data.config }
// NEW:
{ id: node.id, kind: node.data.nodeType, plugin_id: node.data.pluginId, component_id: node.data.componentId, config: node.data.config }
```

- [ ] **Step 5: Verify store compiles**

Run: `npx tsc --noEmit src/stores/usePipelineStore.ts 2>&1 | head`

- [ ] **Step 6: Commit**

```bash
git add src/stores/usePipelineStore.ts
git commit -m "designer(store): plugin_id+component_id in node data + addNode/setComponent"
```

---

## Task 4: Palette store + connectors logic

Restructure the palette from "connectors grouped by connector field" to "components flattened from plugins, grouped by kind."

**Files:**
- Modify: `src/stores/usePaletteStore.ts`
- Rewrite: `src/lib/connectors.ts`

- [ ] **Step 1: Rewrite `connectors.ts` → component palette helpers**

```typescript
import type { ComponentKind, PluginInfo, ComponentInfo } from '@/types/plugin';

/**
 * A palette item represents one selectable Component, annotated with its
 * owning Plugin for display. Replaces the old Connector model.
 */
export interface PaletteItem {
  /** Owning plugin id (e.g. "source-hello"). */
  pluginId: string;
  /** Owning plugin display name (e.g. "Hello Source"). */
  pluginDisplayName: string;
  /** Component id (e.g. "source"). */
  componentId: string;
  /** Component display name (e.g. "Hello Source"). */
  componentDisplayName: string;
  kind: ComponentKind;
  description?: string;
}

/**
 * Given a list of PluginInfo, flatten all components into PaletteItems
 * and group them by kind. Stable return order.
 */
export function groupComponentsByKind(
  plugins: PluginInfo[],
): Record<ComponentKind, PaletteItem[]> {
  const groups: Record<ComponentKind, PaletteItem[]> = {
    source: [],
    processor: [],
    sink: [],
  };
  for (const p of plugins) {
    for (const c of p.components) {
      const kind = c.kind as ComponentKind;
      groups[kind].push({
        pluginId: p.id,
        pluginDisplayName: p.displayName || p.id,
        componentId: c.id,
        componentDisplayName: c.displayName || c.id,
        kind,
        description: c.description || p.description,
      });
    }
  }
  // Stable sort within each group by display name.
  for (const k of Object.keys(groups) as ComponentKind[]) {
    groups[k].sort((a, b) =>
      a.componentDisplayName.localeCompare(b.componentDisplayName)
    );
  }
  return groups;
}
```

Remove all old `Connector`, `groupPluginsByConnector`, `connectorCapabilityList`, `KINDS` exports. The file now only exports `PaletteItem` and `groupComponentsByKind`.

- [ ] **Step 2: Rewrite `usePaletteStore`**

```typescript
import { create } from 'zustand';
import type { PluginInfo } from '@/types/plugin';
import type { PaletteItem } from '@/lib/connectors';
import { getPlugins } from '@/api/controlPlane';
import { groupComponentsByKind } from '@/lib/connectors';

interface PaletteState {
  plugins: PluginInfo[];
  loading: boolean;
  error: string | null;
}

interface PaletteActions {
  fetchPlugins: () => Promise<void>;
  /** All palette items grouped by kind. */
  getItemsByKind: () => ReturnType<typeof groupComponentsByKind>;
  /** Look up a single PluginInfo by id. */
  getPlugin: (id: string) => PluginInfo | undefined;
  /** Look up a single PaletteItem by (pluginId, componentId). */
  getComponent: (pluginId: string, componentId: string) => PaletteItem | undefined;
}

export const usePaletteStore = create<PaletteState & PaletteActions>(
  (set, get) => ({
    plugins: [],
    loading: false,
    error: null,

    fetchPlugins: async () => {
      set({ loading: true, error: null });
      try {
        const plugins = await getPlugins();
        set({ plugins, loading: false });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to load plugins';
        set({ error: msg, loading: false });
      }
    },

    getItemsByKind: () => groupComponentsByKind(get().plugins),

    getPlugin: (id) => get().plugins.find((p) => p.id === id),

    getComponent: (pluginId, componentId) => {
      for (const p of get().plugins) {
        for (const c of p.components) {
          if (p.id === pluginId && c.id === componentId) {
            return {
              pluginId: p.id,
              pluginDisplayName: p.displayName || p.id,
              componentId: c.id,
              componentDisplayName: c.displayName || c.id,
              kind: c.kind as PaletteItem['kind'],
              description: c.description || p.description,
            };
          }
        }
      }
      return undefined;
    },
  }),
);
```

- [ ] **Step 3: Verify palette store compiles**

Run: `npx tsc --noEmit src/stores/usePaletteStore.ts src/lib/connectors.ts 2>&1 | head`

- [ ] **Step 4: Commit**

```bash
git add src/stores/usePaletteStore.ts src/lib/connectors.ts
git commit -m "designer(palette): groupComponentsByKind replaces groupPluginsByConnector"
```

---

## Task 5: PluginPalette — component cards grouped by kind

Update the palette UI to render `PaletteItem`s (components annotated with owning plugin).

**Files:**
- Modify: `src/components/palette/PluginPalette.tsx`

- [ ] **Step 1: Rewrite `PluginPalette`**

Key changes:
- Import `PaletteItem` instead of `Connector`.
- Use `getItemsByKind()` instead of `groupPluginsByConnector()`.
- Each palette card is a **component** (not a connector). The card shows the component display name + owning plugin label as a small badge.
- `handleAdd` calls `addNode(kind, pluginId, componentId, label)`.
- `handleDragStart` sets `{ kind, plugin_id: item.pluginId, component_id: item.componentId, label }`.

Read the current file before applying. **Preserve** the tab UI, search, loading/error states, drag-and-drop, and styling. The changes are:
- Replace the `connectors`/`filtered` memo with palette-items grouped by `activeTab` kind.
- Each card renders the component's display name and a small "(owning-plugin)" badge.
- Plumbing: `handleAdd` + `handleDragStart` → new signature + new field names.

- [ ] **Step 2: Verify `PluginPalette` compiles**

Run: `npx tsc --noEmit src/components/palette/PluginPalette.tsx 2>&1 | head`

- [ ] **Step 3: Commit**

```bash
git add src/components/palette/PluginPalette.tsx
git commit -m "designer(palette): component cards grouped by kind (ADR-009)"
```

---

## Task 6: ConfigPanel — component selector instead of plugin selector

Replace the plugin `<select>` dropdown with a component picker filtered to the node's kind.

**Files:**
- Modify: `src/components/editor/ConfigPanel.tsx`

- [ ] **Step 1: Rewrite the plugin selector section**

Replace the `<select>` with a component picker that:
- Gets `PaletteItem[]` for the node's kind from the palette store.
- Shows `pluginDisplayName / componentDisplayName` for each option.
- When changed, calls `setComponent(nodeId, item.pluginId, item.componentId, label)`.

Keep the Name field, Config JSON editor, and header section unchanged.

- [ ] **Step 2: Verify `ConfigPanel` compiles**

Run: `npx tsc --noEmit src/components/editor/ConfigPanel.tsx 2>&1 | head`

- [ ] **Step 3: Commit**

```bash
git add src/components/editor/ConfigPanel.tsx
git commit -m "designer(config): component selector (plugin_id+component_id)"
```

---

## Task 7: Canvas + pipeline lib + remaining consumers

Update the canvas node display and the pipeline spec generation library.

**Files:**
- Modify: `src/components/canvas/PipelineNode.tsx` (or wherever node display reads `plugin`/`pluginLabel`)
- Modify: `src/lib/pipeline.ts` (spec generation, validation, edge computation)

- [ ] **Step 1: Update canvas node display**

If `PipelineNode` renders `node.data.plugin` or `node.data.pluginLabel`, change to `node.data.pluginLabel` (preferred display, already set by `addNode`). If it shows `plugin`, switch to `pluginLabel`.

- [ ] **Step 2: Update pipeline lib**

Update `computeEdges`, `validateSpec`, and any function that constructs `PipelineSpec` nodes or reads `plugin`. Replace `plugin` with `plugin_id`/`component_id`.

- [ ] **Step 3: Update pipeline store tests** (if any)

Fix test files that reference `plugin` on node data or `addNode` with old signature. Use the new `plugin_id`/`component_id` fields.

- [ ] **Step 4: Verify remaining files compile**

Run: `npx tsc --noEmit 2>&1 | head -50`

Expected: errors ONLY from test files that haven't been updated yet, OR from files identified above. Fix any remaining production-file errors. If a test file references the old `PluginDescriptor`/`plugin` shapes in its assertions, update it.

- [ ] **Step 5: Commit**

```bash
git add src/components/canvas/ src/lib/
git commit -m "designer(canvas,lib): plugin_id+component_id in spec, canvas, edges"
```

---

## Task 8: Tests + whole-app verification

Update all remaining test files + run the full verification suite.

**Files:**
- All `*.test.ts`/`*.test.tsx` files that reference old types.

- [ ] **Step 1: Find and fix all broken test files**

```bash
cd planx-designer
npx tsc --noEmit 2>&1 | grep "\.test\." | cut -d'(' -f1 | sort -u
```

For each test file:
- Replace `PluginType` → `ComponentKind`.
- Replace `PluginDescriptor{ name, type, connector, ... }` → `PluginInfo / ComponentInfo` builders.
- Replace `p.plugin` on `NodeSpec` → `plugin_id`/`component_id`.
- Replace `addNode(kind, 'pluginName', ...)` → `addNode(kind, 'pluginId', 'componentId', ...)`.
- Replace `setPlugin(nodeId, 'name', ...)` → `setComponent(nodeId, 'pluginId', 'componentId', ...)`.
- Replace `groupPluginsByConnector(...)` → `groupComponentsByKind(...)`.
- Replace `Connector` type assertions → `PaletteItem`.

If a test asserts against the OLD `getPlugins()` return type (`Record<string, PluginDescriptor>`), update to `PluginInfo[]`.

- [ ] **Step 2: Run full type-check**

```bash
npx tsc --noEmit
```
Expected: zero errors.

- [ ] **Step 3: Run build**

```bash
npm run build
```
Expected: `✓ built in ...`.

- [ ] **Step 4: Run tests**

```bash
npm test
```
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "designer(tests): update all tests to new protocol types"
```

---

## Task 9: End-to-end smoke test + finalize

Run the full stack to confirm end-to-end flow.

- [ ] **Step 1: Build plugin binaries**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab
for p in planx-plugin-source-hello planx-plugin-processor-passthrough planx-plugin-sink-stdout; do
  (cd "$p" && go build -o plugin ./cmd/plugin)
done
```

- [ ] **Step 2: Start engine**

```bash
cd planx-engine && PLANX_PLUGIN_DIR=../ go run ./cmd/engine --port 8080 &
```
(Use the workspace root as the plugin dir — each plugin is at `<workspace>/<plugin-id>/plugin`.)

- [ ] **Step 3: Start designer + verify**

```bash
cd planx-designer && npm run dev &
```

Manual checks (or via Playwright):
- Palette loads and shows components grouped by kind.
- Clicking a component adds a node with the correct plugin_id+component_id.
- Config panel shows the component label, JSON editor works.
- Submit → engine returns an execution ID.
- Polling shows status (source completes → pipeline succeeds).

- [ ] **Step 4: Stop engine, commit any final fixes**

If the smoke test reveals any issues, fix them (small edits only) and commit.

- [ ] **Step 5: Push the branch**

```bash
git push origin feat/designer-dag
```

---

## Out of scope (Plan 5b)

- **Schema-driven config forms** (StringField/IntegerField/BooleanField/SecretField/EnumField → UI components for each, replacing CodeMirror when a schema exists). ADR-010 Alpha types.
- **`POST /plugins/validate` call** from the config panel → live connectivity check button.
- **Component-list page** for browsing a plugin's components outside the palette.
- **Node status polling improvements** (per-node progress in the canvas, currently pipeline-level only).

---

## Self-Review notes

- **Type consistency:** `ComponentKind` = `'source' | 'processor' | 'sink'` matches `NodeKind` in pipeline.ts — they are semantically the same, kept separate to avoid coupling spec types to UI types. `PaletteItem.kind: ComponentKind` links them.
- **Compile boundaries:** Tasks 1-2 break types + API (no downstream compiles until Tasks 3-7 catch up — same as Plan 3). Task 8 is the integration point where `tsc --noEmit` goes green. This is by design (the type changes ripple, and fixing all consumers at once would be a single huge commit).
- **No deleted files.** The old `PluginDescriptor`/`Connector` types are removed from source but no files are deleted. The CodeMirror JSON editor stays (it works with the opaque `config: Record<string, unknown>` which is unchanged).
- **Plugin ID convention:** The palette shows components grouped by kind — a plugin with two components (e.g. mysql with source+sink) appears in both Sources and Sinks tabs. This is the ADR-009 multi-component behavior that the old "connector" model couldn't express cleanly.
