# Prototype architecture

- **Stack:** Vite + React + TypeScript. Hebrew RTL is set on `<html>`.
- **Run it:** `npm install` once, then `npm run dev` (opens on port 5173; set `PORT` to change).
- **Screens:** `screens/<NN-name>/index.tsx` exports the screen as default; its styles sit next
  to it (`<name>.css`). Screens are discovered automatically (`src/screens.ts`), so there is
  no shared route list to edit.
- **Routing:** hash routes (`#/screens/<folder>`) so the build works on any static host.
- **Shared code:** `src/components/` (shared components), `src/styles/` (global styles and
  generated tokens).
- **Deploy:** pushing to `main` builds the app and publishes it to GitHub Pages.
- **Claude Code hooks** (`.claude/settings.json`) log prompts and edited files to
  `.workspace/session-log.jsonl` on your own Mac (git-ignored) for the team workspace.
