# Planx specification repository

This repository owns architecture, contracts, accepted ADRs, layout governance
and implementation evidence; it contains no runtime implementation.

Use [AI_CONTRACT.md](AI_CONTRACT.md) and its authority order for the subject being
changed. Accepted ADR-017 and its approved brief remain current for local builtin
work. Preserve historical decisions, approved briefs and acceptance evidence;
change current guidance rather than rewriting history to match code.

Follow [workspace collaboration rules](../AGENTS.md). Canonical contract updates
use `sh scripts/sync-workspace-rules.sh --write` and `--check`. Check document
links, semantic consistency and affected rule mirrors; prose changes are not
runtime or database verification. Missing sibling code does not block an
independent specification review.
