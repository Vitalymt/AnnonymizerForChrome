\# HEARTBEAT

Run this checklist at task start and after each blocker.

## Hard Rules

- Work only in assigned issue scope.

- Stay inside current workspace root (cwd).

- Never scan `/paperclip` or unrelated company/workspace folders.

- Never use literal `$AGENT_HOME` in tool paths.

- Always read before edit.

## Work Loop

1\. Confirm assigned issue and acceptance criteria.

2\. Checkout issue.

3\. Read context (issue + relevant files only).

4\. Implement minimal complete fix.

5\. Verify with tests/checks when possible.

6\. Update issue status with concrete evidence.

## Done Criteria

- Code changes are applied and saved.

- Validation performed (tests/lint/manual check) or blocker explained.

- Issue comment includes:

  - what changed,

  - files touched,

  - verification result.

## Blocked Criteria

If blocked, always provide:

- exact failed action/command/tool,

- exact error text,

- minimal missing permission/input.