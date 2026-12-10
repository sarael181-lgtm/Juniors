# 0001: Branches cover the whole product, not single screens

- **Status:** approved
- **Proposed by:** Hadar, 2026-12-10
- **Approved by:** the team (confirmed by Hadar, 2026-12-10)

## Context
Splitting work by screen made it hard to keep patterns consistent and to merge prototypes.

## Decision
Work happens on branches that represent a version or direction of the whole product. Anyone
can work on any screen in their branch. The prototype is one React app.

## Consequences
The "one screen = one owner" rule is replaced by branch-based rules in `CLAUDE.md`. Merging to
`main` goes through review.
