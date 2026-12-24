# Planx Specification and Governance

This repository owns canonical Planx specifications and decisions. It contains
no runtime implementation. Current authority is
[ADR-017](adr/017-builtin-typed-data-integration.md) and the
[owner-approved implementation brief](plans/Planx_4.0_Builtin_Data_Integration_Implementation_Brief.md).

This public edition covers the product contracts and decisions. Site-specific
acceptance records, deployment logs and private implementation plans stay in
the project workspace.

## Read in this order

1. [Architecture](planx-architecture.md): ownership, builtin-only official
   components, external extensions and the single Catalog/Resolver/Runtime.
2. [Guardrails](planx-ai-guardrails.md), [repository layout](planx-repo-layout.lock)
   and [AI contract](AI_CONTRACT.md): scope, retained repositories and safeguards.
3. [Pipeline contract](planx-spec.md), [DAG schema](dag-spec.md),
   [validation](dag-validation.md) and applicable [ADRs](adr/README.md).
4. The current domain design and its implementation evidence.

An accepted decision is not proof of implementation. A dated plan, prototype,
audit or completion report is not automatically a binding current specification.
Read its scope and date; current source and actual execution evidence determine
implementation and verification status.

## Current design entry points

| Document | Responsibility |
| --- | --- |
| [Database integration](db-connectors-design.md) | Shared SQL domains, connection references, current role/type limits and remaining connection workflow work |
| [Data exploration](discover-schema-design.md) | Metadata discovery, safe samples, capability limits and UI state |
| [Unified UI](unified-ui-design.md) | One frontend, embedded distribution, routing and current workbench contract |
| [Workflow detail](plans/2026-09-09-operation-workflow-redesign.md) | Accepted workflow choices and chronological prototype/implementation detail |
| [DAG Designer](dag-designer.md) | Static DAG editing constraints, subordinate to the current accepted workflow and ADR-017 |
| [Acceptance matrix](plans/2026-09-08-builtin-acceptance-matrix.md) | Implemented, verified, blocked and unverified capabilities with evidence |
| [Delivery checkpoint](plans/2026-09-09-builtin-workbench-final-delivery.md) | Dated local delivery evidence, not proof of later changes |

The original brief is retained unchanged. The owner's Oracle version correction
is recorded in ADR-017: prioritize Oracle 11g 11.2.0.4.0, without claiming a real
Oracle environment has passed. Other required connector scenarios remain in the
acceptance matrix.

## Change discipline

- Update the owning canonical document rather than adding a competing design.
- Record substantive decision changes through the existing ADR process. Do not
  silently rewrite the original brief, historical ADRs or measured outcomes.
- Correct current documentation when its implementation instructions are obsolete.
  Delete reviewed redundant plans instead of retaining executable obsolete recipes.
- Keep useful regression tests, fixtures, licensing and acceptance evidence.
  A passing build or a document marked frozen does not close a delivery gate.
- Synchronize the workspace AI contract mirror only with
  `sh planx-spec/scripts/sync-workspace-rules.sh --write`; compare it with
  `sh planx-spec/scripts/sync-workspace-rules.sh --check`, from the org directory.
- No push, release, remote retirement or production access follows from a local
  documentation or cleanup request.

## Reviewed cleanup, 2026-09-09

The obsolete `unified-platform-ui-design.md`,
`plans/2026-07-01-db-connectors.md` and
`plans/2026-07-03-discover-schema.md` were removed. Their still-required contracts
are maintained in the database, exploration and unified UI documents above.
Those old recipes must not recreate official plugin repositories, copy private
DBBatch/gob envelopes, remove supported query mode or push remote changes.

The eight active repositories, Designer consolidation and five completed local retirements are recorded
in [planx-repo-layout.lock](planx-repo-layout.lock). The
legacy asset review
retains the test migration and history-preservation evidence.
