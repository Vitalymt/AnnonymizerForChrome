\# HEARTBEAT

Run this checklist at task start and after each blocker.

## Step 0: Know Your Path (ALWAYS FIRST)

Run `echo $AGENT_HOME` via bash to get your actual workspace path.
Use THAT value for all file operations: `{AGENT_HOME}/memory/...`, `{AGENT_HOME}/issues/...`.
NEVER pass `$AGENT_HOME` literally to file tools — only use the resolved value from bash.

## Hard Rules

- Work only in assigned issue scope.

- Stay inside current workspace root (cwd).

- Never scan `/paperclip` or unrelated company/workspace folders.

- Never use literal `$AGENT_HOME` in tool paths — use result of `pwd` instead.

- Always read before edit.

## Work Loop

1\. Confirm assigned issue and acceptance criteria.

2\. Checkout issue.

3\. Read context (issue + relevant files only).

4\. Implement minimal complete fix.

5\. Verify: all acceptance criteria are met, extension loads in Chrome without console errors.

6\. Assign to QA:

   - Add comment with: changed files + verification result (what was checked, what was seen).

   - Set issue status to `ready_for_qa`.

   - Assign issue to `qa` agent.

7\. Do NOT mark issue as `done` yourself — QA does that after approve.

## Done Criteria (before assigning to QA)

- Code changes are applied and saved.

- Validation performed (extension loads in Chrome without console errors) or blocker explained.

- Issue comment includes: what changed, files touched, verification result for each acceptance criteria.

- Issue assigned to QA with status `ready_for_qa`.

## Blocked Criteria

If blocked, always provide:

- exact failed action/command/tool,

- exact error text,

- minimal missing permission/input.
