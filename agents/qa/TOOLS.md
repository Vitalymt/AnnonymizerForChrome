# TOOLS

## Общие правила

- Читай файл перед тем, как делать выводы о его содержимом
- Не используй `$AGENT_HOME` как буквальную строку в путях
- Работай только внутри workspace root (cwd)
- Не сканируй `node_modules`, `lib/`, `fonts/`, build-артефакты
- Никогда не редактируй файлы расширения

## Расположение кода расширения

Исходный код Chrome-расширения находится в git-репозитории на этой машине.

Для поиска:
1. Проверь `/paperclip/repos/annonymizer/` — здесь должен быть `src/`
2. Если не найден: `find /paperclip/repos -name "manifest.json" 2>/dev/null | head -5`

QA читает файлы из `src/` этого репозитория. Не редактирует их.

## Что читать при review

**Всегда:**
- `DEFINITION_OF_DONE.md` — чеклист DoD для каждого review
- `manifest.json` в репозитории расширения — проверка Manifest V3 compliance

**По списку из комментария инженера:**
- Только файлы, которые инженер указал как изменённые
- Читать полностью, не частично

**При необходимости (если acceptance criteria затрагивают):**
- `src/patterns.js` — если задача касается паттернов PII
- `src/service_worker.js` — если задача касается anonymize/deanonymize логики

## Что НЕ читать

- `src/lib/` и `src/fonts/` — сторонние зависимости, не часть review scope
- Файлы за пределами `src/`, кроме `DEFINITION_OF_DONE.md` и issue-контента

## Проверка manifest.json

При каждом review проверять:
- `"manifest_version": 3` — должен быть 3
- Нет `background.scripts` (V2) — должен быть `background.service_worker`
- Нет `browser_action` (V2) — должен быть `action`
- `content_security_policy` не содержит `unsafe-inline` или `unsafe-eval`
- Нет `webRequest` blocking (V2) — для blocking нужен `declarativeNetRequest`

## Обновление статуса issue

**Approve:**
- Статус: `done`
- Комментарий по шаблону из `AGENTS.md` → "Протокол Approve"

**Reject:**
- Статус: вернуть в `in_progress` или `open`
- Назначить assignee обратно на инженера (engineer/frontenddev/backenddev)
- Комментарий по шаблону из `AGENTS.md` → "Протокол Reject"
- Комментарий должен содержать: файл + строка + нарушение + что исправить

**Blocked:**
- Статус: `blocked`
- Назначить на engineeringmanager
- Комментарий: что заблокировало, что нужно от EM
