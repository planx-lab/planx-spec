# ADR-021: Publish a completed bounded read with an append-only receipt

**Status:** ACCEPTED
**Date:** 2026-12-25
**Decision:** Owner-approved first slice. Implementation and site verification have separate evidence.

## Context

A consumer importing a complete dataset needs a positive end signal, including
when there are no rows. A successful transaction for a chunk proves nothing
about later chunks. A counter or an empty input batch cannot certify EOF.
Rewriting a current-state table with upserts cannot identify the exact set
delivered by a particular execution.

## Decision

One opt-in builtin Sink appends execution-scoped rows and publishes a separate
receipt in its own transaction after a clean end. The Source owns the explicit
complete read contract. The Catalog supplies pure declarations for a complete
read without durable progress, row-preserving processing and a publishing Sink.
Validate the entire path before admission, including manual and automatic runs.
Only a linear builtin path from one such Source through zero or more declared
row-preserving processors to one publishing Sink is eligible. All other graphs
retain their existing rules. The generic Runtime knows no driver, query or
business columns. External SPI, public Typed Records and local storage stay unchanged.

Before bootstrap the Runtime fixes one UTC start instant. After genuine EOF,
all workers and ACKs have joined, with no error or observed cancellation, it
calls the enabled Sink's optional completion interface once, before reporting
that Sink complete and before cleanup. This explicit write participates in the
same effect accounting, cancellation and diagnostic rules as a data write.
Its receipt is excluded from business row counts. A lost commit reply is
unknown, including when the data count is zero. A stop cannot undo a commit.

## Alternatives and consequences

- Finalizing in Close could publish after failure. A second parallel Sink
  cannot observe all prior commits. Holding one transaction across the entire
  extraction would change resource and recovery boundaries.
- Publication isolates successive successful runs. It does not authorize
  replay, distributed atomicity or deduplication. Partial data must be invisible
  to import until its receipt exists and counts agree. Preserve failed/unsafe
  evidence and pause on ambiguity. Reconcile the existing execution first.
  Reusing its request retrieves its outcome. A fresh extraction has a fresh ID.
- The operator owns stable selection, read consistency and one writer for the
  same dataset across tasks. The consumer owns ordering, incomplete runs,
  change interpretation and deletion safeguards.

## References

[Component architecture](../planx-architecture.md) ·
[SQL contract](../db-connectors-design.md#complete-delivery) ·
[ADR-017](017-builtin-typed-data-integration.md)
