# Junior (Jr.) — Design Project

A small team of designers builds one shared, interactive prototype of Junior together, with Claude, in this repo and in one shared Figma file. Work happens on **branches that cover the whole product** (see `context/decisions/0001-whole-product-branches.md`). These rules exist to prevent collisions. Follow them.

## Shared context (read first)
@context/product.md
@context/users-and-journeys.md
@context/ux-principles.md
@context/design-system.md
@context/navigation.md
@context/business-logic.md
@context/architecture.md
@context/known-issues.md
@context/open-questions.md

Approved and proposed decisions are in `context/decisions/`. Treat only `approved` ones as settled. Never mark a decision `approved` yourself; add new ones as `proposed`.

## Figma file
[Masterclass Digital Products 2026](https://www.figma.com/design/r6aossGhr5J8onYcJJGnSZ/Masterclass-Digital-Products-2026)

Figma file key: `r6aossGhr5J8onYcJJGnSZ`. Use this file for all Junior screens and the shared library.

## Repo structure
```
index.html, package.json, vite.config.ts   ← the prototype app (Vite + React + TS)
src/            app shell, router, src/components/ (shared), src/styles/
screens/        01-home-discovery/ … 09-company-briefs/, home/  ← one folder per screen
                (README.md + index.tsx + <name>.css)
design-system/
  tokens/       colors.json, typography.json, layout.json   ← shared
  components/   README.md (component registry)              ← shared
context/        shared project context + decisions/         ← shared
handoffs/       handoff notes per branch (written by /handoff)
.claude/        hooks (local session log) and the /handoff command
CLAUDE.md
```
Run the prototype: `npm install` once, then `npm run dev`.

## Working rules
1. **Branches cover the whole product.** A branch is a version or direction of the entire prototype, not a set of screens. Anyone can change any screen in their branch.
2. **Never overwrite a teammate's work.** Before working on a branch someone else also uses, get their latest published changes first. Never force-push, and never resolve a conflict by deleting someone else's changes; ask them instead.
3. **`main` is the approved version.** Changes reach `main` only through a reviewed merge request (pull request) that the team approves.
4. **Shared files are changed carefully.** `design-system/`, `context/`, `src/components/` and `src/styles/` affect everyone. Keep such changes in small, clearly described commits, and tell the group.
5. **No hard-coded values in screens.** Colors, fonts, spacing and radii come from the CSS variables generated from `design-system/tokens/`. If you need a value that doesn't exist, propose adding a token; don't invent a one-off.
6. **Reuse before creating.** Check `design-system/components/README.md` first. A component needed by 2+ screens belongs in `src/components/` and the registry, not duplicated in screen folders.
7. **Keep Figma and the repo in sync.** Token names here = variable names in Figma. When a token changes, update both in the same change.
8. **Update the screen's README** (status, platforms, Figma link, open questions) when you make progress on a screen. Status: `not started` → `in progress` → `in review` → `approved`.
9. **Hand off with `/handoff`.** Before someone else continues your branch, run `/handoff` so they get a written summary. A handoff is a summary, not the original Claude session.
10. **Don't rename or move** screen folders or token keys without group agreement; other files reference them.

## Figma working rules
- **One Figma page per screen** (named like the folder, e.g. `02-profile`). Work only on your own page; a separate page (or section) holds the shared components and variables.
- **Components + Auto Layout everywhere.** No loose, manually-positioned groups. Build with components and variants; use Auto Layout and constraints so mobile and desktop both hold up.
- **Layer naming:** meaningful English names (`Card / Opportunity`, `Header`, `CTA`), never `Frame 1234` or `Rectangle 5`.
- **Use variables/styles only** (colors, text, spacing) — mapped to `design-system/tokens/`. No raw hex values or detached styles.
- **Never overwrite or delete a teammate's work.** Don't edit components or frames you don't own. For shared components: duplicate to test, then propose the change to the group. Use branches in Figma for risky changes.
- Keep the file tidy: remove leftover drafts, mark work-in-progress clearly (e.g. a 🚧 prefix on the section), and leave comments for questions instead of editing others' frames.

## Design conventions
- **Language & direction:** Hebrew, **RTL** by default. Verify mirrored layouts, icons and alignment. Latin text (Junior, Jr., Just Jr. It.) must sit well inside RTL text.
- **Font:** Ploni ML v2 AAA. Don't introduce other typefaces.
- **Every screen considers both platforms:** mobile and desktop, per the product split above. State in the screen README which are done.
- **Naming:** folders `NN-kebab-case` (English); tokens `camelCase`/semantic names (`brand.primary`, not `blue`); components `PascalCase` with variants documented in the registry.
- **Copy tone:** match the brand — direct, energetic, positive. Never use "junior" in a belittling way.

## Open items (fill in, then delete from this list)
- [ ] Brand color palette (all colors in `colors.json` are `#TBD`)
- [ ] Type scale sizes/weights
- [ ] Spacing, radius, breakpoints
- [ ] Team members (names + how many designers)
