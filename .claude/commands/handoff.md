---
description: Write a handoff note so a teammate (or a new session) can continue this branch
---

Write a handoff note for the current branch so that someone else can continue the work in a
**new** Claude session. This is a context-based continuation, not the original session: say so
at the top of the note.

Extra notes from the user (may be empty): $ARGUMENTS

Steps:
1. Find the branch with `git rev-parse --abbrev-ref HEAD`, and today's date and time.
2. Gather the facts. Do not invent anything; write "unknown" when you can't tell.
   - `git log --oneline main..HEAD` and `git diff --stat main...HEAD` for published and committed work.
   - `git status --short` for changes that are only on this Mac (not published yet).
   - `.workspace/session-log.jsonl`, if it exists, for this branch's prompts and edited files.
   - The conversation so far, for decisions, open issues and intent.
3. Ask the user once: "Include your prompts in the handoff, so teammates can see them?" Only
   include prompts if they say yes.
4. Write the note to `handoffs/<branch-with-slashes-replaced-by-dashes>/<YYYY-MM-DD-HHMM>.md`
   using exactly this structure:

   ```markdown
   # Handoff: <branch> — <date time>

   > Context-based continuation written by Claude for <git user.name>.
   > It is a summary, not the original Claude session.

   ## Goal of this branch
   ## Current state
   (what works now, what the preview shows; list unpublished local changes separately)
   ## Completed changes
   (screens and components touched, with file paths)
   ## Decisions made
   (mark each "proposed": only the team approves decisions, in context/decisions/)
   ## Unresolved issues
   ## Relevant files
   ## Recommended next steps
   ## Prompts (shared with permission)
   (omit this section if the user said no)
   ```

5. Show the user the note's path and a three-line summary. Commit it only if they confirm
   (`git add` the note, commit with the message `Add handoff for <branch>`). Do not push.

To continue from a handoff in a new session, a teammate starts Claude in the branch and asks:
"Read handoffs/<branch>/<file>.md and continue from the recommended next steps."
