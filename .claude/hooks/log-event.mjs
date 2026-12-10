#!/usr/bin/env node
// Claude Code hook: appends one line per event to .workspace/session-log.jsonl.
//
// Why: the team workspace shows, per branch, which prompts were given and which files
// Claude changed, without parsing Claude Code's internal transcript files.
//
// Privacy: the log stays on this Mac (.workspace/ is git-ignored). Nothing is shared
// unless you choose to include prompts in a handoff or a publish.
//
// Safety: this hook never blocks Claude. It prints nothing (stdout from a
// UserPromptSubmit hook would be added to Claude's context) and always exits 0.
import { appendFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const git = (cwd, args) => {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    const e = JSON.parse(raw || "{}");
    const projectDir = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
    const entry = {
      time: new Date().toISOString(),
      event: e.hook_event_name,
      session: e.session_id,
      branch: git(projectDir, ["rev-parse", "--abbrev-ref", "HEAD"]),
      commit: git(projectDir, ["rev-parse", "--short", "HEAD"]),
      user: git(projectDir, ["config", "user.name"]),
    };
    if (e.hook_event_name === "UserPromptSubmit") entry.prompt = e.prompt;
    if (e.hook_event_name === "SessionStart") entry.source = e.source;
    if (e.hook_event_name === "PostToolUse") {
      entry.tool = e.tool_name;
      const file = e.tool_input?.file_path ?? e.tool_input?.notebook_path;
      if (file) entry.file = file.startsWith(projectDir) ? file.slice(projectDir.length + 1) : file;
    }
    const dir = join(projectDir, ".workspace");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "session-log.jsonl"), JSON.stringify(entry) + "\n");
  } catch {
    // Never interrupt the Claude session because logging failed.
  }
  process.exit(0);
});
