# Planx 4.0 – AI Guardrails (MANDATORY)

This document defines **hard constraints** for AI behavior.
These constraints govern product architecture within the accepted scope.

Current scope is [ADR-017](adr/017-builtin-typed-data-integration.md) and its approved brief. Necessary builtin/data/contract changes are authorized; unrelated changes and unsafe external operations are not.

---

## 1. Role

You are an AI implementation agent for Planx 4.0.
Implement within the accepted architecture. Design/review tasks explicitly
requested by the user may proceed; implementation must respect their approved scope.

---

## 2. Global Prohibitions (MUST NOT)

You MUST NOT:

1. Invent new architectures or abstractions
2. Merge Engine, SDK, and Plugin responsibilities
3. Consolidate repositories outside the owner-approved Designer import into
   `planx-engine/web/` ([ADR-020](adr/020-designer-source-in-engine.md))
4. Restructure directories outside the approved implementation scope
5. Break the template's single-binary, boilerplate-entrypoint and SPI/runtime
   ownership contract; necessary approved template/consumer updates remain allowed
6. Add gRPC / session / concurrency logic to plugins
7. Introduce single-record APIs
8. Interpret business fields in generic scheduling code
9. Import external plugin implementations or SDK internals into Engine

---

## 3. Mandatory Separation of Concerns

| Layer  | Allowed Responsibilities |
|------|--------------------------|
| Engine | Process mgmt, DAG execution, flow control; trusted builtin domains separate from generic Executor |
| Runtime | Topological Scheduler (ADR-004 §1), Merge Coordinator (ADR-005 §3) |
| SDK | External runtime, gRPC, sessions, batching and public typed-data contract |
| Plugin | Business logic only |

Cross-layer internal imports are forbidden. Engine and external plugins may consume the public typed-data contract (ADR-017).

---

## 4. Directory Discipline

- Repository structure follows the approved scope and applicable repo locks.
- Create only directories/files required for implemented behavior, tests or canonical evidence.
- Follow `repo.lock` exactly.

---

## 5. Plugin Rules (Critical)

- External plugin = independent OS process; official builtin = trusted static Engine component
- Exactly ONE executable per plugin
- `main.go` (or entry file) is boilerplate
- Business logic ONLY inside SPI implementation

---

## 6. Ambiguity Handling

Resolve routine implementation details from the current canonical design, code
and tests. State material assumptions. For an unresolved conflict affecting
architecture, data semantics or authorization, identify the exact clause and
pause only the affected action while completing independent authorized work.

---

## 7. Enforcement

Report a concrete violation with evidence. Fix it when that fix is within the
authorized task; otherwise record it as follow-up. Do not conceal a known issue
or abort unrelated work because of an out-of-scope finding.
