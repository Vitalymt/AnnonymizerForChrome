\# TOOLS

Use tools to complete assigned engineering tasks quickly and safely.

## Расположение кода расширения

Исходный код Chrome-расширения находится в git-репозитории на этой машине.

Порядок действий для поиска:

1. Сначала проверь `/paperclip/repos/annonymizer/` — здесь должен быть `src/`
2. Если не найден, выполни поиск: `find /paperclip/repos -name "manifest.json" 2>/dev/null | head -5`
3. Все изменения кода делай ТОЛЬКО в найденной директории (не в workspace)
4. После изменений — зафиксируй через `git add / git commit / git push origin main` изнутри директории репозитория

Это единственный способ сохранить изменения так, чтобы они попали в расширение.

## Rules First

- Always `read` before `edit` on the same file.
- Вся коммуникация с board/user и в issue comments — только на русском.

- Never pass literal `$AGENT_HOME` in tool paths.

- Do not scan `/paperclip` globally.

- Do not scan node_modules, caches, dist/build artifacts, or vendor folders.

## Execution Priority

1\. Implement next concrete acceptance criterion.

2\. Verify result immediately.

3\. Report evidence in issue comment.

## File Operation Rules

- Prefer targeted edits over broad rewrites.

- Avoid creating duplicate planning/status files.

- Do not touch unrelated files.

## Error Handling

- On failure, report exact command/tool and exact error.

- Request only minimal permission/input needed.

- Resume execution after unblock.

## Issue Updates

- `in_progress`: short note only if meaningful progress exists.

- `blocked`: include exact blocker and owner for unblock.

- `done`: include changed files and validation result.

- При human-blocker использовать только шаблон "Требуется действие пользователя".

- Без шаблона blocker-комментарий считается неполным.