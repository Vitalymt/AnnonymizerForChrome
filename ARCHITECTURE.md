# ARCHITECTURE

Описание структуры расширения AnnonymizerForChrome и потока данных между компонентами.

---

## Структура `src/`

```
src/
├── manifest.json          # Manifest V3 — разрешения, CSP, компоненты
├── service_worker.js      # Background: вся логика anonymize/deanonymize + обработка сообщений
├── patterns.js            # Экспортирует PATTERNS (массив {type, regex}) и PII_TYPE_IDS
├── popup.html             # Основной UI: вставка текста, управление словарями
├── popup.js               # Логика popup — отправляет сообщения в service_worker
├── options.html           # Настройки: какие типы PII включены
├── options.js             # Логика options page
├── pdf.html               # PDF-сценарий: загрузка PDF, анонимизация
├── pdf.js                 # Логика PDF-страницы
├── offscreen.html         # Offscreen document для clipboard API (Manifest V3 требование)
├── lib/                   # Сторонние библиотеки (PDF.js и др.)
└── fonts/                 # Шрифты для PDF-рендеринга
```

---

## Поток данных: основной сценарий (clipboard)

```
1. Пользователь открывает popup.html
        ↓
2. popup.js получает текст из clipboard / ввода
        ↓ chrome.runtime.sendMessage({ command: 'anonymize', text, mapName })
3. service_worker.js
   ├── import patterns из patterns.js
   ├── anonymize(text) → заменяет PII маркерами [PII_ТИП_N]
   ├── сохраняет mapping в chrome.storage.local: { mapName: { meta, createdAt } }
   └── возвращает { ok, result, replaced, mapName }
        ↓
4. popup.js показывает анонимный текст, пользователь копирует
        ↓
5. Пользователь вставляет в облачный ИИ вручную, получает ответ с маркерами
        ↓
6. Пользователь вставляет ответ в popup
        ↓ chrome.runtime.sendMessage({ command: 'deanonymize', text, mapName })
7. service_worker.js
   ├── достаёт meta из chrome.storage.local по mapName
   ├── deanonymize(text, meta) → восстанавливает оригинал
   └── возвращает { ok, result }
        ↓
8. popup.js показывает восстановленный текст
```

---

## Поток данных: PDF-сценарий

```
1. pdf.html / pdf.js — пользователь загружает PDF-файл
        ↓
2. PDF.js (из lib/) рендерит текстовый слой
3. pdf.js извлекает текст → отправляет на anonymize
        ↓ (аналогично основному сценарию)
4. Пользователь получает обезличенный текст для копирования в ИИ
```

---

## Поток данных: keyboard shortcut / контекстное меню

```
chrome.commands.onCommand ('anonymize-clipboard')
        ↓
service_worker.js
├── ensureOffscreenDocument() — создаёт offscreen.html
├── sendMessage({ target: 'offscreen', command: 'readClipboard' })
│         ↓ offscreen.html читает clipboard через navigator.clipboard
├── anonymize(text) → meta сохраняется в storage
├── sendMessage({ target: 'offscreen', command: 'writeClipboard', text: result })
└── chrome.notifications.create() — уведомление пользователю
```

---

## Хранилище (`chrome.storage.local`)

| Ключ | Тип | Описание |
|------|-----|----------|
| `mapName` (динамический) | `{ meta: [{marker, original, entityType}], createdAt }` | Маппинг для конкретной операции |
| `mapCounter` | `number` | Счётчик для генерации уникальных имён |
| `customNames` | `string[]` | Пользовательские фразы для замены |
| `options` | `{ enabledTypes: string[] }` | Настройки — какие типы PII включены |

---

## Ключевые функции в `service_worker.js`

| Функция | Описание |
|---------|----------|
| `anonymize(text, options)` | Применяет паттерны из `patterns.js`, возвращает `{ result, meta }` |
| `deanonymize(text, meta)` | Обратная замена маркеров по meta-массиву |
| `genMarker(type, idx)` | Генерирует маркер вида `[PII_TYPE_N]` |
| `sanitizeMapName(name)` | Очищает имя словаря от спецсимволов |
| `ensureOffscreenDocument()` | Создаёт offscreen document для clipboard |

---

## Разрешения Manifest V3 (используются)

| Разрешение | Зачем |
|-----------|-------|
| `storage` | `chrome.storage.local` для маппингов и настроек |
| `scripting` | Инъекция скриптов при клике по контекстному меню |
| `offscreen` | Clipboard API (readText/writeText) в background context |
| `contextMenus` | Правая кнопка → «Анонимизировать выделение» |
| `commands` | Клавиатурный шорткат для анонимизации clipboard |
| `notifications` | Уведомление после анонимизации через шорткат |

---

## Ограничения и правила (обязательно для инженеров)

1. **Нет DOM в service worker** — service_worker.js не имеет доступа к DOM
2. **chrome.storage.local** в content scripts (не `session` — сбрасывается при закрытии вкладки)
3. **Offscreen только для clipboard** — не использовать для долгих вычислений
4. **Нет eval(), нет unsafe-inline CSP** — ломает Chrome Web Store review
5. **Маркеры стабильны** — формат `[PII_ТИП_N]` не менять без миграции существующих словарей
