# Исходный код расширения

Папка `src/` содержит рабочие файлы Chrome-расширения.

## Ключевые файлы

- `manifest.json` - манифест расширения (версия, permissions, точки входа).
- `service_worker.js` - основная логика анонимизации/восстановления.
- `patterns.js` - централизованные паттерны поиска PII.
- `popup.html`, `popup.js` - интерфейс popup и обработчики действий.
- `options.html`, `options.js` - экран настроек типов PII.
- `pdf.html`, `pdf.js` - анонимизация PDF.
- `offscreen.html` - вспомогательная страница для операций буфера.
- `lib/` - внешние JS-библиотеки для PDF.
- `fonts/` - шрифты для интерфейса.

## Поток данных

```text
popup.js -> service_worker.js -> chrome.storage.local
```

## Для разработки

1. Вносите изменения в файлы `src/`.
2. Обновляйте расширение в `chrome://extensions/`.
3. Проверяйте результат в `tests/final_verification.html`.