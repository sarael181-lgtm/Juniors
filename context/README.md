# Shared project context

The source of truth that every Claude session reads (through the imports in `/CLAUDE.md`)
and that the team edits together. Keep each file short and current.

| File | What goes in it |
|---|---|
| `product.md` | Product overview, goals, brand concept, tone |
| `users-and-journeys.md` | User types and their main journeys |
| `ux-principles.md` | UX principles and conventions (RTL, platforms, copy) |
| `design-system.md` | How tokens and components work in code and Figma |
| `navigation.md` | Navigation structure and screen map |
| `business-logic.md` | Rules of the product (who can do what, states, flows) |
| `architecture.md` | How the prototype app is built |
| `known-issues.md` | Bugs and limitations we know about |
| `open-questions.md` | Questions still waiting for a decision |
| `decisions/` | One file per design decision, with a status |

How decisions work: anyone (or Claude) can add a decision as `proposed`. It becomes
`approved` only when the team explicitly approves it and the change is merged to `main`.
A suggestion in a chat or handoff is never an approved decision by itself.
