# Processors Plugin — Design Spec

**Status:** Draft for implementation
**Date:** 2026-07-06
**Scope:** `planx-plugin-processors` — single plugin binary, 4 Processor components (filter / field-mapper / json-transform / regex-replace)

---

## 1. Overview

4 common ETL processors as one self-describing Planx plugin (`sdk.Serve` with 4 `ComponentSpec`s). Each processor operates on `[]map[string]any` (the standard JSON-row batch format). An entry-point conversion layer handles source format diversity.

**Processors:**
| Component | Function |
|---|---|
| `filter` | Keep rows where `field operator value` is true |
| `field-mapper` | Rename / drop / add fields by config |
| `json-transform` | Extract / flatten nested JSON fields by dot-path |
| `regex-replace` | Replace field values matching a regex |

---

## 2. Library Choices

| Need | Library? | Decision | Rationale |
|---|---|---|---|
| Regex replacement | Go stdlib `regexp` | **stdlib** | Zero deps; Go regexp is RE2-based, linear-time, safe |
| JSON path / dot-path | `github.com/tidwall/gjson` + `sjson`? | **stdlib only** (manual dot-path) | gjson/sjson add 1 dep for a feature expressible in ~20 lines of `strings.Split` + map traversal. Alpha YAGNI — stdlib `encoding/json` + manual path is sufficient. If users need full JSONPath later, swap in gjson without API change. |
| Filter comparison | Go stdlib | **stdlib** | `==`, `>`, `<` on `int64`/`float64`/`string`/`bool` — no library needed |
| Field mapping | Go stdlib | **stdlib** | `delete(m, key)`, `m[new] = m[old]` — trivial |

**Result: zero external dependencies beyond planx-sdk-go.**

---

## 3. Batch Conversion Layer (`internal/batch/convert.go`)

Every processor calls `ToMaps(batch)` at entry to normalize the input:

```go
package batch

// ToMaps converts any supported source batch type to []map[string]any.
func ToMaps(b any) ([]map[string]any, error) {
    switch v := b.(type) {
    case []map[string]any:
        return v, nil                           // native — no copy
    case map[string]any:
        return []map[string]any{v}, nil          // single row
    case map[string]string:
        return []map[string]any{toAnyMap(v)}, nil // widen values
    case []map[string]string:
        out := make([]map[string]any, len(v))
        for i, m := range v { out[i] = toAnyMap(m) }
        return out, nil
    default:
        return nil, fmt.Errorf("unsupported batch type %T (expected map/[]map)", b)
    }
}
```

**DBBatch handling:** processors do NOT import `dbbatch` (that's a DB-connector-specific package, different repo). Instead, DBBatch sources convert to `[]map[string]any` at the SOURCE side before returning from ReadBatch. This is a source-side change (postgres/sqlserver ReadBatch returns `[]map[string]any` instead of DBBatch). DBBatch remains the gob wire format for DB-source→DB-sink direct pipelines; but when a processor is in the chain, the source returns maps.

**CSV handling:** CSV source returns `[][]string` today. For processor compatibility, the CSV source should also convert to `[]map[string]any` (using `col_0`, `col_1`, ... as keys, or header row if configured). This is a source-side change, NOT a processor-side concern.

**Principle:** processors are source-agnostic. They ONLY handle `map[string]any`-family types. Sources are responsible for converting to the canonical processor format. This keeps the processor code clean and avoids importing DBBatch/CSV types.

---

## 4. gob Registration

```go
func init() {
    sdk.RegisterType([]map[string]any{})
    sdk.RegisterType(map[string]any{})
}
```

Registered under their natural gob names (same Go type = same gob name across repos, since both are `map[string]any` from `builtin`). No `gob.RegisterName` needed — `map[string]any` is the same type everywhere.

---

## 5. Processors

### 5.1 Filter

**Config:**
```json
{"field": "active", "operator": "eq", "value": "true"}
```
- `field`: the map key to check
- `operator`: `eq` | `ne` | `gt` | `lt` | `ge` | `le` | `contains`
- `value`: string representation (parsed to bool/int64/float64/string based on the field's actual type)

**Logic:**
1. `ToMaps(batch)` → rows
2. For each row: get `row[field]`, compare with parsed `value` using `operator`
3. Collect matching rows → return `[]map[string]any`

**Comparison rules:**
- If field value is `bool`: parse value as bool; eq/ne only
- If field value is `float64`/`int64`: parse value as float64; all operators
- If field value is `string`: string comparison; eq/ne/contains only
- If field is missing or nil: row is excluded (filter is conservative)

### 5.2 Field Mapper

**Config:**
```json
{"mappings": "[{\"from\":\"user_name\",\"to\":\"username\",\"action\":\"rename\"},{\"from\":\"temp\",\"action\":\"drop\"}]"}
```
- `mappings`: JSON array of `{from, to?, action}`
- `action`: `rename` (from→to) | `drop` (delete from) | `add` (set to=constant value)

**Logic:** For each row, apply mappings in order. Return modified rows.

### 5.3 JSON Transform

**Config:**
```json
{"operations": "[{\"op\":\"extract\",\"path\":\"data.name\",\"to\":\"name\"},{\"op\":\"flatten\",\"prefix\":\"address.\"}]"}
```
- `operations`: JSON array of `{op, path?, to?, prefix?}`
- `op`: `extract` (path→to) | `flatten` (prefix.→top-level) | `remove` (path)

**Dot-path resolution:** `data.items.name` → `row["data"]["items"]["name"]` (manual traversal via `strings.Split(path, ".")`). Handles nested maps only (not arrays — Alpha YAGNI).

### 5.4 Regex Replace

**Config:**
```json
{"field": "email", "pattern": "@.*", "replacement": "@redacted.com"}
```
- `field`: which map key to operate on
- `pattern`: Go regexp (RE2 syntax)
- `replacement`: replacement string (supports `$1` capture groups)

**Logic:** For each row, if `row[field]` is a string, apply `regexp.ReplaceAllString`. Non-string values are left unchanged.

---

## 6. ConfigSchema (Alpha types)

### filter
```go
sdk.Schema(
    sdk.StringField("field", sdk.Required(), sdk.WithDescription("Field name to filter on")),
    sdk.EnumField("operator", []string{"eq","ne","gt","lt","ge","le","contains"},
        sdk.Required(), sdk.WithDefault(sdk.StringValue("eq"))),
    sdk.StringField("value", sdk.Required(), sdk.WithDescription("Value to compare (auto-parsed: bool/number/string)")),
)
```

### field-mapper
```go
sdk.Schema(
    sdk.StringField("mappings", sdk.Required(),
        sdk.WithDescription("JSON: [{\"from\":\"old\",\"to\":\"new\",\"action\":\"rename\"}]"),
        sdk.WithExample("[{\"from\":\"name\",\"to\":\"username\",\"action\":\"rename\"}]")),
)
```

### json-transform
```go
sdk.Schema(
    sdk.StringField("operations", sdk.Required(),
        sdk.WithDescription("JSON: [{\"op\":\"extract\",\"path\":\"data.name\",\"to\":\"name\"}]"),
        sdk.WithExample("[{\"op\":\"extract\",\"path\":\"data.name\",\"to\":\"name\"}]")),
)
```

### regex-replace
```go
sdk.Schema(
    sdk.StringField("field", sdk.Required()),
    sdk.StringField("pattern", sdk.Required(), sdk.WithDescription("Go regexp (RE2 syntax)")),
    sdk.StringField("replacement", sdk.Required(), sdk.WithDescription("Replacement ($1 for capture groups)")),
)
```

---

## 7. Directory Layout

```
planx-plugin-processors/
├── cmd/plugin/main.go
├── internal/
│   ├── batch/
│   │   ├── convert.go          (ToMaps conversion)
│   │   └── convert_test.go
│   ├── filter/
│   │   ├── filter.go
│   │   └── filter_test.go
│   ├── fieldmapper/
│   │   ├── mapper.go
│   │   └── mapper_test.go
│   ├── jsontransform/
│   │   ├── transform.go
│   │   └── transform_test.go
│   └── regexreplace/
│       ├── replace.go
│       └── replace_test.go
├── go.mod
├── .gitignore
├── AI.md
├── repo.lock
└── README.md
```

---

## 8. ADR Impact

**No new ADR needed.** This design follows:
- ADR-008 (self-describing plugin, no manifest)
- ADR-009 (multi-component connector)
- ADR-010 (ConfigSchema Alpha types)

The `map[string]any` canonical processor format is an implementation convention, not a protocol change. No frozen model touched.

**Future ADR candidate (not now):** if `map[string]any` becomes the universal Planx batch format, a future ADR could formalize it as the "Standard Row Format" (ADR-016). But for Alpha it's just a processor convention.

---

## 9. Source-Side Conversion (future, noted)

For processors to work with DB/CSV sources, those sources need to return `[]map[string]any`:
- **DB sources:** ReadBatch returns `[]map[string]any` (convert DBBatch → maps using column names + Kind decode). DBBatch stays as the gob format only for DB→DB direct pipelines without processors.
- **CSV source:** ReadBatch returns `[]map[string]any` (col_0/col_1 keys or header-row names).

These source-side changes are **separate tasks** (not part of the processor plugin). The processor plugin is tested standalone with `[]map[string]any` inputs.
