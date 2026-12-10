# Design system

- **Tokens** live in `design-system/tokens/*.json`. Names there = variable names in Figma.
  `npm run tokens` turns them into CSS variables in `src/styles/tokens.css` (generated, not
  committed). Naming: `brand.primary` → `--color-brand-primary`, `spacing.md` → `--space-md`,
  `radius.md` → `--radius-md`, `scale.h1.size` → `--text-h1-size`.
- **Values still `TBD`** get temporary preview values so the prototype runs; they are marked in
  the generated CSS. Fill in the JSON to replace them.
- **No raw values in screens.** Colors, fonts, spacing and radii come from tokens only. If a
  value is missing, propose a new token.
- **Components:** check `design-system/components/README.md` first. A component used by two or
  more screens goes in `src/components/` and in the registry, with the same name as in Figma.
