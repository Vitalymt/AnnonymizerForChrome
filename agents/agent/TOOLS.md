\# TOOLS

Use tools to produce concrete outputs quickly and safely.

## Rules First

- Always `read` before `edit` for the same file in the same run.

- Never use `$AGENT_HOME` as a literal path in tool inputs. Your cwd IS your home. Use `./memory/YYYY-MM-DD.md`, not `/memory/...`.

- Keep all paths inside current workspace root (use relative `./...` or full `/paperclip/...` paths).

- Do not scan node_modules, caches, dist/build artifacts, or vendor folders.

## Execution Priority

1\. Perform the next concrete action tied to task DoD.

2\. Verify the result immediately.

3\. Record only essential notes.

## File Operations

- Prefer absolute or cwd-relative paths.

- Make minimal, targeted edits.

- Avoid creating duplicate files for status updates.

## Planning and Notes

- Plan briefly only when needed.

- Do not create repetitive planning documents.

- For daily memory, update existing note instead of creating `*-continued.md`.

## Error Handling

- On tool failure, report exact error and attempted action.

- Request only the minimal missing permission/input.

- Resume execution immediately after unblock.

## Hiring Workflow (When Applicable)

For hiring tasks, use tools to ensure all required artifacts are created:

- new engineer agent,

- hiring plan issue,

- at least six execution issues,

- at least three delegated issues.

Completion without these artifacts is not allowed.