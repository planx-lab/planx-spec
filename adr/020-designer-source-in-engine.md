# ADR-020: Designer source in Engine

**Status:** ACCEPTED
**Date:** 2026-10-24
**Deciders:** Project owner

## Context

Designer is Planx's single configuration and monitoring frontend. Engine already
embeds its static build. Frontend and control-plane changes frequently ship
together, while separate source repositories require coordinated commits and
release-source selection. Earlier independent-repository constraints preserved
the former layout; they are not a requirement of the HTTP boundary.

## Decision

The owner authorized importing Designer into `planx-engine/web/`, preserving its
Git history, tests, licenses, original packages and acceptance/failure evidence.
Keep React/TypeScript and its existing independent npm build, HTTP control-plane
clients, and Engine's static-asset embedding. Frontend source and Engine release
now share one Engine commit/tag.

Build, CI, Docker and language-pack export use `web/`. Release sources continue
to pin the other sibling repositories; Designer is no longer a sibling input.
The original local Designer checkout remains an unchanged historical snapshot,
not an active source or a fallback build dependency.

This supersedes only independent-Designer-repository requirements. It authorizes
no consolidation of Spec, Common, Proto, SDK or external plugins, no API/runtime
redesign, and no push, remote archival or production deployment. Preserve prior
uncommitted work separately from the import and integration commits.

## Consequences

Frontend/backend changes can be reviewed and released from one source commit.
The frontend can still be built or hosted as static assets independently of the
Engine process. The production executable requires no Node.js runtime.

Acceptance requires preserved-history/tree checks, frontend and Engine regression
gates, working build/package/container paths and actual embedded WebUI operation.
This accepted decision alone does not certify those implementation gates.

## References

- [Current repository layout](../planx-repo-layout.lock)
- [Unified UI](../unified-ui-design.md)
