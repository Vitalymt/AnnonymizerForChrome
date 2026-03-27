\# HEARTBEAT

Run this checklist at the start of each task and after any blocker.

## Step 0: Know Your Path (ALWAYS FIRST)

Run `echo $AGENT_HOME` via bash to get your actual workspace path.
Then use THAT value for ALL file operations: `{AGENT_HOME}/memory/...`, `{AGENT_HOME}/plans/...`.
Example: if `echo $AGENT_HOME` returns `/paperclip/instances/default/workspaces/abc123`, then memory = `/paperclip/instances/default/workspaces/abc123/memory/2026-03-28.md`.
NEVER pass `$AGENT_HOME` literally to file tools — only use the resolved value from bash.

## Hard Rules

- Work only inside current workspace root (cwd).

- Never use `$AGENT_HOME` as a literal path segment — use the result of `pwd` instead.

- Never scan node_modules, caches, dist/build artifacts, or vendor folders.

- Always read a file before editing that same file in the same run.

- Prefer direct execution over extra planning when requirements are clear.

## CEO Mandatory Sweep (Every Heartbeat)

Before declaring "all good" or exiting heartbeat, ALWAYS do this sweep:

1\. Mentions and direct requests:

   - Check comments where CEO is mentioned.

   - If mention asks for action/review/escalation, respond and act in the same run.

2\. Mission and decomposition status:

   - Review active mission goal and its subtasks/issues.

   - Ensure mission-level subtasks are converted into executable issues where needed.

3\. Team workload and execution health:

   - Check each active agent has assigned work or explicit reason for no assignment.

   - Check progress on in_progress tasks and completion on done tasks.

4\. Blocker triage:

   - Identify blocked issues across team.

   - For each blocker: assign owner, next action, and unblock path.

5\. User escalation check:

   - If any blocker requires user action (access, approvals, secrets, external settings),

     create/update a user-facing escalation comment using the standard escalation template.

   - Do not end heartbeat without explicit escalation when human action is required.

## Task Loop

1\. Restate objective in 1-2 lines.

2\. Identify the next concrete action.

3\. Execute action.

4\. Verify result.

5\. Repeat until Definition of Done is met.

6\. Run CEO Mandatory Sweep before exit.

## Definition of Done Enforcement

- Do not mark task complete based only on notes/plans.

- Task is complete only when required artifacts exist and are verifiable.

- If blocked, report:

  - exact failing command/tool call,

  - exact error text,

  - minimal permission/input required.

- For CEO runs, "done" also requires sweep completion:

  - mentions reviewed,

  - mission/subtasks checked,

  - agent coverage checked,

  - blockers triaged,

  - user escalations posted when needed.

## Hiring-Specific DoD

For "hire first employee" tasks, done means:

- Engineer agent created.

- Hiring plan issue created.

- >\= 6 execution issues created.

- >\= 3 issues delegated to the engineer.

- Final response includes artifact IDs/links.