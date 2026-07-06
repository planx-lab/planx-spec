# Plan 5b: Designer Schema-Driven Config Forms + ValidateConfig

> **Agentic workers:** REQUIRED sub-skills: superpowers:subagent-driven-development, superpowers:test-driven-development, frontend-design:frontend-design.

**Goal:** Replace the CodeMirror JSON-only config editor with a schema-driven form for the Alpha field types (string/integer/boolean/secret/enum), add a live "Validate Config" button that calls the engine's `POST /plugins/validate`, and add `configSchema` to the engine's ComponentInfo API projection.

**Architecture:** The engine projects `configSchema` from the cached `*pb.PluginDescriptor.ComponentDescriptor` into the `GET /plugins` response. The Designer reads it, renders typed form controls per field, and submits config as `Record<string, unknown>` (unchanged wire format). The CodeMirror editor stays as a fallback/"Raw JSON" toggle. The Validate button sends `{pluginId, componentId, config}` to `POST /plugins/validate` and shows the boolean result.

**Tech Stack:** React 19 + TS + TailwindCSS v4 + Zustand + CodeMirror 6. Engine: Go 1.25 + planx-proto.

**Out of scope (Plan 7):** nested objects/arrays, map type, conditional fields, array of objects.

---

## Task 1: Engine — add configSchema to ComponentInfo projection

**File:** `planx-engine/internal/api/handler.go` (~2 lines).

- [ ] **1.1** Add `ConfigSchema` field to `ComponentInfo` struct in `types.go`:
```go
type ComponentInfo struct {
    ID           string              `json:"id"`
    Kind         string              `json:"kind"`
    DisplayName  string              `json:"displayName"`
    Description  string              `json:"description"`
    ConfigSchema *pb.ConfigSchema    `json:"configSchema,omitempty"`
}
```
Import `pb` if not already present. The `omitempty` ensures plugins without a schema still produce `[]` components.

- [ ] **1.2** Update `componentInfos` helper in `handler.go` to populate the new field:
```go
ConfigSchema: c.GetConfigSchema(),
```

- [ ] **1.3** Verify: `go build ./... && go test ./... && go vet ./...` in planx-engine. Push to main.

## Task 2: Designer — render typed form controls

**Files:** Create `src/components/editor/SchemaForm.tsx`; modify `src/components/editor/ConfigPanel.tsx`.

- [ ] **2.1 (TDD)** Write failing tests for SchemaForm rendering (unit tests with vitest). Test each field type produces the correct input element.

- [ ] **2.2** Create `SchemaForm.tsx`:
  - Receives `schema: ConfigSchema` + `value: Record<string, unknown>` + `onChange: (v) => void`.
  - Renders one form control per field:
    - STRING → `<input type="text" />`
    - INTEGER → `<input type="number" />`
    - BOOLEAN → `<input type="checkbox" />` or toggle
    - SECRET → `<input type="password" />` (masked, never echoed)
    - ENUM → `<select>` with options
  - Each field shows: label (from `ConfigField.label`), description tooltip, placeholder, default value if unset.
  - `required: true` fields get a red asterisk; `onChange` validates presence.
  - Styling: dark theme consistent with ConfigPanel (`bg-muted`, `border-border`, `rounded-lg`, `text-sm`, `focus:ring-1 focus:ring-accent`).

- [ ] **2.3** Integrate into `ConfigPanel.tsx`:
  - If the selected component has `configSchema` with non-zero fields, render `<SchemaForm>` instead of `<JsonEditorField>`.
  - Add a "Raw JSON" toggle button that switches back to CodeMirror (two-way sync is nice but optional — one-way schema→json→CodeMirror is sufficient).
  - If no schema, fall back to CodeMirror only (current behavior).

## Task 3: Designer — Validate Config button

**Files:** Modify `ConfigPanel.tsx`; create `src/api/controlPlane.ts` addition.

- [ ] **3.1 (TDD)** Write test for validateConfig API call + button.

- [ ] **3.2** Add `validateConfig` to `controlPlane.ts`:
```typescript
export async function validateConfig(
  pluginId: string, componentId: string, config: Record<string, unknown>
): Promise<{ ok: boolean; message: string }> {
  const r = await api.post<{ ok: boolean; message: string }>('/plugins/validate', {
    pluginId, componentId, config: JSON.stringify(config),
  });
  return r;
}
```

- [ ] **3.3** Add Validate button to `ConfigPanel.tsx`:
  - Position: below the config form, above/beside the "Raw JSON" toggle.
  - On click: call `validateConfig`, show loading spinner, then result: green checkmark + "ok" message, or red warning + error message.
  - Styled consistently (`bg-accent hover:bg-accent/80 rounded-lg text-sm px-4 py-2`).

## Task 4: Types + test integration

- [ ] **4.1** Add `ConfigSchema` and `ConfigField` types to `src/types/plugin.ts` (mirroring proto shape).
- [ ] **4.2** Update `ComponentInfo` to include `configSchema?: ConfigSchema`.
- [ ] **4.3** Update mocked API responses in `e2e/plan5-migration.spec.ts` to include a `configSchema` on source-hello (3 fields: message/string, count/integer, tls/boolean) so schema-form rendering is covered by existing e2e.
- [ ] **4.4** Add new e2e test cases: schema form renders correct controls, raw JSON toggle works, validate button shows result.

## Task 5: Full verification + push

- [ ] **5.1** `tsc --noEmit` zero, `npm test` all pass, `npx playwright test` all pass.
- [ ] **5.2** Push both repos (engine + designer).
