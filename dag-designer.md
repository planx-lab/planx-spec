# Planx 4.0 DAG Designer Constraints

**Status:** FROZEN
**Version:** v4
**Scope:** UI architecture constraints for the Visual Pipeline Designer

---

## 1. Purpose

This document defines the **non-negotiable UI constraints** for the Planx Pipeline Designer.
It does NOT define implementation details, styling, or component trees.
It defines what the Designer MUST and MUST NOT do.

---

## 2. Technology Constraints

### 2.1 Canvas Library

The Designer MUST use **ReactFlow** (`@xyflow/react`) as its graph rendering library.

| Aspect | Constraint |
|--------|-----------|
| Library | `@xyflow/react` (v12+) |
| Node rendering | Custom ReactFlow nodes |
| Edge rendering | Default or custom ReactFlow edges |
| Layout | Manual drag-and-drop (NOT auto-layout) |
| Zoom/Pan | ReactFlow defaults |
| Minimap | Optional |

### 2.2 Framework

| Aspect | Constraint |
|--------|-----------|
| Framework | React 19+ |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS 4 |
| Build | Vite |

---

## 3. Layout

### 3.1 Fixed Layout

```
┌──────────────────────────────────────────────────────────┐
│  Header: Pipeline Name | Tenant ID | Undo/Redo | Actions │
├──────────┬───────────────────────────┬───────────────────┤
│          │                           │                   │
│ Palette  │      Canvas               │  Property Panel   │
│ (Left)   │      (Center)             │  (Right)          │
│          │                           │                   │
│          │                           │                   │
├──────────┴───────────────────────────┴───────────────────┤
│                    YAML Preview (Bottom)                   │
└──────────────────────────────────────────────────────────┘
```

### 3.2 Regions

| Region | Position | Width | Behavior |
|--------|----------|-------|----------|
| Header | Top | Full width | Fixed height, always visible |
| Palette | Left | ~240px | Collapsible. Shows Source/Processor/Sink tabs |
| Canvas | Center | Flexible | ReactFlow graph. Primary interaction surface |
| Property Panel | Right | ~320px | Collapsible. Shows selected node/edge config |
| YAML Preview | Bottom | Full width | Collapsible. Real-time YAML of PipelineSpec |

---

## 4. Palette

### 4.1 Structure

The Palette lists available plugins grouped by kind:

```
┌─────────────────┐
│ 🔍 Filter...    │
├─────────────────┤
│ [Sources] [Processors] [Sinks] │  ← tab-style filter
├─────────────────┤
│ source-hello    │  ← draggable
│ source-mysql    │
│ source-kafka    │
└─────────────────┘
```

### 4.2 Filter Tabs

| Tab | Shows |
|-----|-------|
| Sources | All plugins where kind = source |
| Processors | All plugins where kind = processor |
| Sinks | All plugins where kind = sink |

A text filter above the tabs filters by plugin name (case-insensitive substring).

### 4.3 Drag Source

Each Palette item is a drag source. Dragging onto the Canvas creates a new node
at the drop position.

The Palette item carries:
- `plugin` name (e.g., `source-hello`)
- `kind` (source / processor / sink)

The Canvas handler creates the node with a generated ID (e.g., `src-1`, `proc-1`, `snk-1`).

---

## 5. Canvas

### 5.1 Node Rendering

Each node on the canvas renders as:

```
┌─────────────────┐
│ SOURCE           │  ← kind badge (uppercase, colored)
│ source-hello     │  ← plugin name
│ src-1            │  ← node id
├─────────────────┤
│ ●──────────────● │  ← source handle (right only)
└─────────────────┘
```

Handle positions by kind:

| Kind | Input Handle | Output Handle |
|------|-------------|---------------|
| source | None | Right side |
| processor | Left side | Right side |
| sink | Left side | None |

### 5.2 Node Creation

Nodes are created by:
1. Dragging from Palette → Canvas (primary)
2. Keyboard shortcut (future, NOT required)

### 5.3 Node Deletion

Nodes are deleted by:
1. Selecting node → pressing Delete/Backspace
2. Context menu → Delete

Deleting a node also deletes all edges connected to it.
Deleting the source or sink is NOT allowed when it would violate cardinality.

### 5.4 Node Selection

Clicking a node selects it. The Property Panel updates to show the node's config.
The selected node has a visible focus ring.

### 5.5 Node Movement

Nodes are draggable on the canvas. Movement does NOT affect topology.
Node position is a visual-only property, not persisted in PipelineSpec.

### 5.6 Edge Creation

Edges are created by:
1. Dragging from a source handle to a target handle
2. Dropping onto a valid target

The Designer MUST enforce:
- Source out-edges connect to processor or sink handles only
- Processor out-edges connect to processor or sink handles only
- Sink has no out-handle (enforced by Handle absence)
- Source has no in-handle (enforced by Handle absence)

### 5.7 Edge Deletion

Edges are deleted by:
1. Selecting edge → pressing Delete/Backspace
2. Context menu → Delete

### 5.8 Zoom Controls

```
[+] [-] [⊡]  ← Zoom in, Zoom out, Fit view
```

---

## 6. Property Panel

### 6.1 Node Config Mode

When a node is selected:

```
┌──────────────────────────┐
│ SOURCE                   │
│ source-hello             │
│ src-1                    │
├──────────────────────────┤
│ Node Name                │
│ [src-1_______________]   │
│                          │
│ Plugin                   │
│ [source-hello ▼]         │
│                          │
│ Config (JSON)            │
│ ┌──────────────────────┐ │
│ │ {                    │ │
│ │   "interval": "5s"   │ │
│ │ }                    │ │
│ └──────────────────────┘ │
└──────────────────────────┘
```

### 6.2 Edge Config Mode

When an edge is selected (future: NOT required in initial freeze):

```
Edge: src-1 → proc-1
┌──────────────────────────┐
│ Edge                     │
│ from: src-1              │
│ to: proc-1               │
└──────────────────────────┘
```

Edges carry NO configurable properties.

### 6.3 Empty State

When no node or edge is selected:

```
┌──────────────────────────┐
│ Select a node to edit    │
│ its configuration        │
└──────────────────────────┘
```

---

## 7. YAML Preview

### 7.1 Content

The YAML Preview shows the **live PipelineSpec** for the current canvas state.
It updates in real-time as nodes and edges are added, removed, or reconfigured.

### 7.2 Representation

```yaml
apiVersion: planx.io/v4
kind: Pipeline
metadata:
  name: my-pipeline
  tenantId: default-tenant
spec:
  nodes:
    - id: src-1
      kind: source
      plugin: source-hello
    - id: snk-1
      kind: sink
      plugin: sink-stdout
  edges:
    - from: src-1
      to: snk-1
```

### 7.3 Behavior

- Read-only display (NOT editable)
- Syntax highlighting (YAML)
- Copy button to copy PipelineSpec to clipboard
- Collapsible panel

---

## 8. Header

### 8.1 Fields

```
┌──────────────────────────────────────────────────────────────┐
│ [Pipeline Name________] [Tenant ID________]  ↩ ↪  ✓  👁  ↑  │
└──────────────────────────────────────────────────────────────┘
```

| Element | Type | Description |
|---------|------|-------------|
| Pipeline Name | Text input | Maps to `metadata.name` |
| Tenant ID | Text input | Maps to `metadata.tenantId` |
| Undo | Button | Undo last canvas action |
| Redo | Button | Redo last undone action |
| Validate | Button | Run structural validation, show results |
| Preview | Button | Toggle YAML Preview panel |
| Submit | Button | Submit pipeline to Control Plane API |

### 8.2 Submit Behavior

Submit sends `POST /api/pipelines` with the PipelineSpec as the request body.
Success: redirect or show confirmation.
Failure: display API error message.

---

## 9. Validation UI

### 9.1 Manual Validation

The "Validate" button triggers structural validation (as defined in `dag-validation.md`).

### 9.2 Real-Time Validation

The Designer SHOULD perform lightweight validation in real-time:
- Gray out palette items that violate cardinality (e.g., no more sources after one exists)
- Show inline warnings for disconnected nodes
- Show error badge on nodes/edges involved in cycles

### 9.3 Error Display

Validation errors display as:

```
┌──────────────────────────────────────────────┐
│ ⚠ Validation Failed                          │
│                                              │
│ V-005: Pipeline must have exactly 1 sink     │
│ V-014: Source node 'src-1' has in-degree 1   │
│                                              │
│ [Dismiss]                                    │
└──────────────────────────────────────────────┘
```

Errors MUST reference their rule code (e.g., V-005) for traceability.

---

## 10. Undo/Redo

### 10.1 Scope

Undo/Redo tracks canvas operations:
- Add node
- Delete node
- Add edge
- Delete edge
- Move node (optional — position is not persisted)
- Edit node config
- Rename node

### 10.2 Stack

- Unlimited undo stack (bounded by memory)
- Redo stack clears on new action after undo
- Undo/Redo buttons show enabled/disabled state

---

## 11. Forbidden Features

The Designer MUST NOT implement:

| Feature | Reason |
|---------|--------|
| Runtime execution | Designer is authoring only |
| Plugin discovery at design time | Plugin list is static for now |
| Pipeline templates or wizards | Not in scope |
| Multi-pipeline editing | Single pipeline per Designer session |
| Collaboration / multi-user | Not in scope |
| Dark mode toggle | Not in scope (dark mode is default) |
| Mobile / responsive layout | Desktop only |
| Pipeline execution history | Admin panel concern |
| Metrics / monitoring display | Admin panel concern |
