import { PATTERNS, PII_TYPE_IDS } from './patterns.js';

console.log('Service worker starting...');

chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension installed');
  chrome.contextMenus.create({
    id: 'anonymize-selection',
    title: 'Анонимизировать выделение',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'anonymize-selection' || !info.selectionText || !tab?.id) return;
  const text = info.selectionText.trim();
  if (!text) return;
  const mapName = `sel_${Date.now()}`;
  const opts = await chrome.storage.local.get('options');
  const enabledTypes = opts.options && Array.isArray(opts.options.enabledTypes) ? opts.options.enabledTypes : null;
  const { result, meta } = anonymize(text, { enabledTypes });
  await chrome.storage.local.set({ [mapName]: meta });
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (anonText) => navigator.clipboard.writeText(anonText),
      args: [result]
    });
  } catch (e) {
    console.warn('AnnonymizerForChrome: не удалось скопировать текст в буфер обмена', e);
  }
  chrome.notifications?.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/anon48.png'),
    title: 'AnnonymizerForChrome',
    message: 'Текст анонимизирован и скопирован в буфер'
  });
});

async function ensureOffscreenDocument() {
  const existing = await chrome.offscreen.hasDocument?.();
  if (existing) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['CLIPBOARD'],
    justification: 'Read/write clipboard for shortcut anonymization'
  });
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'anonymize-clipboard') return;
  try {
    await ensureOffscreenDocument();
    const clipboardPromise = chrome.runtime.sendMessage({ target: 'offscreen', command: 'readClipboard' });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Таймаут чтения буфера (5 сек)')), 5000)
    );
    const { text } = await Promise.race([clipboardPromise, timeoutPromise]);
    if (!text || typeof text !== 'string') {
      chrome.notifications?.create({ type: 'basic', title: 'AnnonymizerForChrome', message: 'Буфер обмена пуст' });
      return;
    }
    const mapName = `kb_${Date.now()}`;
    const opts = await chrome.storage.local.get('options');
    const enabledTypes = opts.options && Array.isArray(opts.options.enabledTypes) ? opts.options.enabledTypes : null;
    const { result, meta } = anonymize(text, { enabledTypes });
    await chrome.storage.local.set({ [mapName]: { meta, createdAt: Date.now() } });
    await chrome.runtime.sendMessage({ target: 'offscreen', command: 'writeClipboard', text: result });
    chrome.notifications?.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/anon48.png'),
      title: 'AnnonymizerForChrome',
      message: `Готово: заменено ${meta.length} фрагментов`
    });
  } catch (e) {
    chrome.notifications?.create({
      type: 'basic',
      title: 'AnnonymizerForChrome',
      message: 'Ошибка: ' + (e.message || 'не удалось прочитать буфер')
    });
  } finally {
    await chrome.offscreen.closeDocument?.();
  }
});




function genMarker(type, idx) {
  return `[PII_${type}_${idx}]`;
}

function sanitizeMapName(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  return name.trim().replace(/[^\w\u0400-\u04FF\-_\s]/g, '_').replace(/\s+/g, '_').slice(0, 200) || 'map';
}

function anonymize(text, options = {}) {
  if (text.length > 500_000) {
    throw new Error(`Текст слишком большой (${Math.round(text.length / 1000)} КБ). Максимум 500 КБ.`);
  }
  let meta = [];
  let replacements = [];
  const customNames = options.customNames || [];
  const enabledTypes = options.enabledTypes;
  const patterns = enabledTypes && enabledTypes.length > 0
    ? PATTERNS.filter(p => enabledTypes.includes(p.type))
    : PATTERNS;

  // Пользовательский список подстановок (точное совпадение, регистронезависимое)
  customNames.forEach((phrase, i) => {
    const p = String(phrase).trim();
    if (!p) return;
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(esc, 'gi');
    let match;
    re.lastIndex = 0;
    while ((match = re.exec(text)) !== null) {
      const startIndex = match.index;
      const matchText = match[0];
      const overlaps = replacements.some(r =>
        (startIndex < r.end && startIndex + matchText.length > r.start)
      );
      if (!overlaps) {
        const marker = genMarker('CUSTOM', i + 1);
        replacements.push({
          start: startIndex,
          end: startIndex + matchText.length,
          original: matchText,
          marker,
          entityType: 'CUSTOM'
        });
      }
    }
  });

  patterns.forEach(({ type, regex }) => {
    let idx = 1;
    let match;
    regex.lastIndex = 0;
    
    while ((match = regex.exec(text)) !== null) {
      // Для паттернов с группами захвата, используем правильную часть match
      let matchText = match[0];
      let startIndex = match.index;
      
      // Для паттернов с группами захвата (начинающихся с (^|...))
      if (match[1] !== undefined && (match[1] === '' || /^[\s\n\r\t.,;!?]/.test(match[1]))) {
        matchText = match[0].substring(match[1].length);
        startIndex = match.index + match[1].length;
      }
      
      const overlaps = replacements.some(r => 
        (startIndex < r.end && startIndex + matchText.length > r.start)
      );
      
      if (!overlaps) {
        const marker = genMarker(type, idx++);
        replacements.push({ 
          start: startIndex, 
          end: startIndex + matchText.length, 
          original: matchText, 
          marker: marker, 
          entityType: type
        });
      }
    }
  });

  // Сортируем по позиции для O(n) сборки результата
  replacements.sort((a, b) => a.start - b.start);

  // Собираем результат за один проход — O(n) вместо O(n²)
  const parts = [];
  let cursor = 0;
  replacements.forEach(({ start, end, marker, original, entityType }) => {
    parts.push(text.slice(cursor, start), marker);
    cursor = end;
    meta.push({ marker, original, entityType });
  });
  parts.push(text.slice(cursor));
  const result = parts.join('');

  return { result, meta };
}



function deanonymize(text, meta) {
  let restored = text;
  meta.forEach(({ marker, original }) => {
    const esc = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    restored = restored.replace(new RegExp(esc, 'g'), original);
  });
  return restored;
}

chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
  if (req && req.target === 'offscreen') return false;
  (async () => {
    try {
      if (req.command === 'getMapCounter') {
        const counterData = await chrome.storage.local.get('mapCounter');
        const currentCounter = counterData.mapCounter || 1;
        await chrome.storage.local.set({ mapCounter: currentCounter + 1 });
        sendResponse({ ok: true, counter: currentCounter });
        return;
      }

      if (req.command === 'anonymize') {
        if (!req.text) {
          sendResponse({ ok: false, error: 'Нет текста для анонимизации' });
          return;
        }
        const mapName = sanitizeMapName(req.mapName) || `map_${Date.now()}`;
        const customNames = req.customNames && Array.isArray(req.customNames) ? req.customNames : [];
        const opts = await chrome.storage.local.get('options');
        const enabledTypes = opts.options && Array.isArray(opts.options.enabledTypes) ? opts.options.enabledTypes : null;
        const { result, meta } = anonymize(req.text, { customNames, enabledTypes });
        try {
          await chrome.storage.local.set({ [mapName]: { meta, createdAt: Date.now() } });
        } catch (_) {
          sendResponse({ ok: false, error: 'Ошибка сохранения словаря: превышена квота хранилища. Удалите старые словари.' });
          return;
        }
        const statsByType = meta.reduce((acc, { entityType }) => {
          acc[entityType] = (acc[entityType] || 0) + 1;
          return acc;
        }, {});
        sendResponse({ ok: true, result, replaced: meta.length, mapName, statsByType });
        return;
      }

      if (req.command === 'deanonymize') {
        if (!req.text) {
          sendResponse({ ok: false, error: 'Нет текста для деанонимизации' });
          return;
        }
        const stored = await chrome.storage.local.get(req.mapName);
        const raw = stored[req.mapName];
        const meta = Array.isArray(raw) ? raw : (raw && raw.meta);
        if (!meta) {
          sendResponse({ ok: false, error: 'Словарь не найден' });
          return;
        }
        const restored = deanonymize(req.text, meta);
        sendResponse({ ok: true, result: restored });
        return;
      }

      if (req.command === 'getMappings') {
        const all = await chrome.storage.local.get(null);
        const reserved = ['mapCounter', 'customNames', 'options'];
        const isMeta = (v) => {
          if (Array.isArray(v)) return v.length === 0 || (v[0] && 'marker' in v[0] && 'original' in v[0]);
          return v && Array.isArray(v.meta) && (v.meta.length === 0 || (v.meta[0] && 'marker' in v.meta[0]));
        };
        const names = Object.keys(all)
          .filter(key => !reserved.includes(key) && isMeta(all[key]))
          .sort();
        const details = {};
        names.forEach(n => {
          const v = all[n];
          details[n] = { createdAt: Array.isArray(v) ? null : (v.createdAt || null) };
        });
        sendResponse({ ok: true, names, details });
        return;
      }

      if (req.command === 'deleteMapping') {
        if (!req.mapName) {
          sendResponse({ ok: false, error: 'Не указано имя словаря' });
          return;
        }
        await chrome.storage.local.remove(req.mapName);
        sendResponse({ ok: true });
        return;
      }

      if (req.command === 'exportMapping') {
        if (!req.mapName) {
          sendResponse({ ok: false, error: 'Не указано имя словаря' });
          return;
        }
        const stored = await chrome.storage.local.get(req.mapName);
        const raw = stored[req.mapName];
        const meta = Array.isArray(raw) ? raw : (raw && raw.meta);
        if (!meta || !Array.isArray(meta)) {
          sendResponse({ ok: false, error: 'Словарь не найден' });
          return;
        }
        sendResponse({ ok: true, meta, mapName: req.mapName });
        return;
      }

      if (req.command === 'getOptions') {
        const stored = await chrome.storage.local.get('options');
        const options = stored.options || {};
        sendResponse({ ok: true, options, typeIds: PII_TYPE_IDS });
        return;
      }

      if (req.command === 'setOptions') {
        if (req.options && typeof req.options === 'object') {
          await chrome.storage.local.set({ options: req.options });
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: 'Неверный формат настроек' });
        }
        return;
      }

      if (req.command === 'importMapping') {
        if (!req.mapName || !req.meta) {
          sendResponse({ ok: false, error: 'Не указано имя или данные словаря' });
          return;
        }
        const mapName = sanitizeMapName(req.mapName) || `map_${Date.now()}`;
        const meta = Array.isArray(req.meta) ? req.meta : [];
        if (meta.length && (!meta[0].marker || meta[0].original === undefined)) {
          sendResponse({ ok: false, error: 'Неверный формат данных словаря' });
          return;
        }
        await chrome.storage.local.set({ [mapName]: { meta, createdAt: Date.now() } });
        sendResponse({ ok: true, mapName });
        return;
      }

      sendResponse({ ok: false, error: 'Неизвестная команда' });
    } catch (error) {
      sendResponse({ ok: false, error: error.message });
    }
  })();

  return true;
});
