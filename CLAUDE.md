# Junior (Jr.) — Design Project

Three designers (number to be confirmed) work on this project **in parallel**, in one shared Figma file. These rules exist to prevent collisions. Follow them.

## Product
Junior (Jr.) is a digital platform connecting students and juniors with industry through hands-on work: self-initiated projects, shared projects, mentoring, and real company briefs. The idea: *create* opportunities instead of only searching for them.

- **Brand concept:** Reclaiming Junior — "Junior" is not an insult.
- **Campaign slogan:** Just Jr. It.
- **Values:** initiative, collaboration, learning by doing, creating opportunities.
- **Tone:** young, bold, optimistic, energetic, challenges conventions.
- **Platforms:** mobile (discovery, networking, updates) + desktop (creating, developing, managing projects).
- **Stage:** product definition, wireframes, brand identity formation. The screen list reflects product direction, not necessarily screens already designed.

## Figma file
[Masterclass Digital Products 2026](https://www.figma.com/design/r6aossGhr5J8onYcJJGnSZ/Masterclass-Digital-Products-2026)

Figma file key: `r6aossGhr5J8onYcJJGnSZ`. Use this file for all Junior screens and the shared library.

## Repo structure
```
design-system/
  tokens/        colors.json, typography.json, layout.json   ← shared
  components/    README.md (component registry)              ← shared
screens/
  01-home-discovery/ … 09-company-briefs/                    ← one folder per screen
CLAUDE.md
```

## Working rules
1. **One screen = one owner.** Work only inside your own `screens/NN-name/` folder. Don't edit another designer's screen folder without asking her.
2. **Shared files are changed carefully.** Anything in `design-system/` affects everyone. Change it only in a small, dedicated commit/PR with a clear message, and tell the group. Never mix a shared change with screen work.
3. **No hard-coded values in screens.** Colors, fonts, spacing and radii must come from `design-system/tokens/`. If you need a value that doesn't exist, propose adding a token — don't invent a one-off.
4. **Reuse before creating.** Check `design-system/components/README.md` first. A component needed by 2+ screens belongs in the registry, not duplicated in screen folders.
5. **Keep Figma and the repo in sync.** Token names here = variable names in Figma. When a token changes, update both in the same change.
6. **Update your screen's README** (owner, status, Figma link, open questions) whenever you make progress. Status: `not started` → `in progress` → `in review` → `approved`.
7. **Branches:** one branch per designer/screen (e.g. `design/profile`). Small, frequent commits. Pull/rebase from main before starting work.
8. **Don't rename or move** screen folders or token keys without group agreement — other files reference them.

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
- [ ] Screen/component ownership per designer (names + how many designers: 3?)
