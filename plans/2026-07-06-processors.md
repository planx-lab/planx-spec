# Processors Plugin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Each task: strict TDD + two-stage review.

**Goal:** Implement `planx-plugin-processors` — single binary, 4 Processor components (filter / field-mapper / json-transform / regex-replace). Zero external deps.

**Spec:** `planx-spec/processors-design.md`.

**Order:** bootstrap → batch convert → filter → field-mapper → json-transform → regex-replace → main.go → verify + push.

---

## Task 1: Repo bootstrap + go.mod + AI.md + repo.lock + .gitignore

Mirror csv/template-go. `go mod init github.com/planx-lab/planx-plugin-processors`, go 1.25.3, replace block. `.gitignore`: `/plugin`, `planx.handshake`, `*.test`. `git init` + baseline.

## Task 2: `internal/batch/convert.go` (TDD — ToMaps conversion layer)

Write `convert_test.go` first: `map[string]any` passthrough, `map[string]string` widen, `[]map[string]string` widen, single-row `map[string]any` wrap, unsupported type error. Then implement `ToMaps`.

## Task 3: `internal/filter/` (TDD)

Write `filter_test.go`: eq/ne/gt/lt on int64, eq on bool, contains on string, missing field excluded, empty batch. Then implement `Filter` struct with `Init` (parse field/operator/value) + `Process` (ToMaps → filter → return).

## Task 4: `internal/fieldmapper/` (TDD)

Write `mapper_test.go`: rename (old→new), drop (delete key), add (set constant), missing source key graceful, multiple mappings in sequence. Then implement.

## Task 5: `internal/jsontransform/` (TDD)

Write `transform_test.go`: extract (data.name→name), flatten (addr.street→street), remove (delete data), nested missing path graceful, dot-path traversal. Then implement.

## Task 6: `internal/regexreplace/` (TDD)

Write `replace_test.go`: basic replace, capture group ($1), non-string field unchanged, missing field unchanged, invalid regex error at Init. Then implement.

## Task 7: `cmd/plugin/main.go` + build + smoke + push

4 ComponentSpecs (filter/field-mapper/json-transform/regex-replace) with ConfigSchema per spec §6. `init(){RegisterType}` for `[]map[string]any` + `map[string]any`. Build → handshake smoke. `gh repo create` + push.
