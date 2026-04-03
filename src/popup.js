const genMapName = async () => {
  const resp = await chrome.runtime.sendMessage({ command: 'getMapCounter' });
  const counter = resp.ok ? resp.counter : 1;
  return `map_${counter.toString().padStart(5, '0')}`;
};

const $ = id => document.getElementById(id);
function setStatus(msg, isError = false) {
  const s = $('status');
  clearTimeout(s._timer);
  s.textContent = msg || '';
  s.classList.toggle('error', isError);
  if (msg && !isError) {
    s._timer = setTimeout(() => { s.textContent = ''; }, 5000);
  }
}

function updateCustomNamesCount() {
  const lines = getCustomNames();
  const badge = $('customNamesCount');
  const ta = $('customNames');
  const warning = $('customNamesWarning');
  if (!badge) return;
  if (lines.length > 0) {
    badge.textContent = `${lines.length} ${lines.length === 1 ? 'имя' : 'имён'}`;
    badge.classList.add('active');
    if (ta) ta.classList.add('has-content');
    if (warning) warning.classList.add('active');
  } else {
    badge.textContent = '';
    badge.classList.remove('active');
    if (ta) ta.classList.remove('has-content');
    if (warning) warning.classList.remove('active');
  }
}

function setCustomNamesOpen(open) {
  const body = $('customNamesBody');
  const arrow = $('customNamesArrow');
  if (body) body.classList.toggle('open', open);
  if (arrow) arrow.classList.toggle('open', open);
}

$('customNamesToggle').addEventListener('click', () => {
  const body = $('customNamesBody');
  if (!body) return;
  setCustomNamesOpen(!body.classList.contains('open'));
});

(async () => {
  $('mapName').value = await genMapName();
  const { customNames, options } = await chrome.storage.local.get(['customNames', 'options']);
  if (customNames && typeof customNames === 'string') $('customNames').value = customNames;
  if (options && options.darkTheme) document.body.classList.add('dark-theme');
  updateCustomNamesCount();
  // Авторасрытие секции если есть загруженные имена
  if (customNames && customNames.trim()) setCustomNamesOpen(true);
})();

$('customNames').addEventListener('input', updateCustomNamesCount);

$('clearCustomNames').addEventListener('click', () => {
  $('customNames').value = '';
  chrome.storage.local.set({ customNames: '' });
  updateCustomNamesCount();
});

const TYPE_LABELS = {
  FIO: 'ФИО', EMAIL: 'Email', PHONE: 'Телефон', INN_UL: 'ИНН (юр.л.)',
  INN_FL: 'ИНН (физ.л.)', KPP: 'КПП', OGRN: 'ОГРН', OGRNIP: 'ОГРНИП',
  SNILS: 'СНИЛС', COMPANY: 'Компания', ADDRESS: 'Адрес',
  BANK_ACCOUNT: 'Банк. счёт', CORR_ACCOUNT: 'Корр. счёт', BIK: 'БИК',
  PASSPORT_SERIES: 'Серия паспорта', PASSPORT_NUMBER: 'Номер паспорта',
  BIRTHDATE: 'Дата рождения', INITIALS: 'Инициалы',
  CONTRACT_NUMBER: 'Номер договора', POLICY_NUMBER: 'Полис',
  CAR_NUMBER: 'Номер авто', OKTMO: 'ОКТМО',
  ЗАКАЗЧИК: 'Заказчик', ИСПОЛНИТЕЛЬ: 'Исполнитель', CUSTOM: 'Своё'
};

function showStats(total, statsByType) {
  const container = $('stats');
  if (!container) return;
  if (total === 0) {
    container.className = 'stats';
    container.textContent = 'Чувствительных данных не найдено';
    return;
  }
  const lines = Object.entries(statsByType)
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `  ${TYPE_LABELS[type] || type}: ${count}`);
  container.className = 'stats';
  container.innerHTML =
    `<div class="stats-count">Заменено фрагментов: ${total}</div>` +
    lines.map(l => `<div class="stats-row">${l}</div>`).join('');
}

function formatDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

async function loadMaps() {
  try {
    const resp = await chrome.runtime.sendMessage({ command: 'getMappings' });
    const sel = $('mapSelect');
    sel.innerHTML = '';
    if (resp.ok && Array.isArray(resp.names) && resp.names.length > 0) {
      const details = resp.details || {};
      resp.names.forEach(n => {
        const opt = document.createElement('option');
        opt.value = n;
        opt.textContent = details[n]?.createdAt ? `${n} (${formatDate(details[n].createdAt)})` : n;
        sel.appendChild(opt);
      });
      sel.value = resp.names[resp.names.length - 1];
    } else {
      const opt = document.createElement('option');
      opt.textContent = 'Нет сохраненных словарей';
      opt.disabled = true;
      sel.appendChild(opt);
    }
  } catch (e) {
    console.error('Ошибка загрузки словарей:', e);
  }
}
loadMaps();

function getCustomNames() {
  const raw = ($('customNames').value || '').trim();
  return raw ? raw.split(/\n/).map(s => s.trim()).filter(s => s.length >= 3) : [];
}

$('anonBtn').addEventListener('click', async () => {
  $('anonBtn').disabled = true;
  try {
    const name = ($('mapName').value || await genMapName()).trim();
    if (!name) {
      setStatus('Введите имя словаря', true);
      return;
    }
    const text = await navigator.clipboard.readText();
    if (!text) {
      setStatus('Буфер обмена пуст', true);
      return;
    }
    const customNames = getCustomNames();
    await chrome.storage.local.set({ customNames: $('customNames').value });
    const res = await chrome.runtime.sendMessage({
      command: 'anonymize',
      mapName: name,
      text,
      customNames
    });
    if (res.ok) {
      await navigator.clipboard.writeText(res.result);
      setStatus(`Заменено ${res.replaced} фрагментов, результат скопирован в буфер`);
      showStats(res.replaced, res.statsByType || {});
      if (res.mapName) $('mapName').value = res.mapName;
      loadMaps();
    } else {
      setStatus(`Ошибка: ${res.error}`, true);
    }
  } catch (e) {
    setStatus('Ошибка: ' + e.message, true);
  } finally {
    $('anonBtn').disabled = false;
  }
});

$('deanonBtn').addEventListener('click', async () => {
  $('deanonBtn').disabled = true;
  try {
    const name = $('mapSelect').value;
    if (!name) {
      setStatus('Нет выбранного словаря', true);
      return;
    }
    const text = await navigator.clipboard.readText();
    if (!text) {
      setStatus('Буфер обмена пуст', true);
      return;
    }
    const res = await chrome.runtime.sendMessage({ command: 'deanonymize', mapName: name, text });
    if (res.ok) {
      await navigator.clipboard.writeText(res.result);
      setStatus('Текст восстановлен и скопирован в буфер');
    } else {
      setStatus(`Ошибка: ${res.error}`, true);
    }
  } catch (e) {
    setStatus('Ошибка: ' + e.message, true);
  } finally {
    $('deanonBtn').disabled = false;
  }
});

$('deleteBtn').addEventListener('click', async () => {
  const name = $('mapSelect').value;
  if (!name) {
    setStatus('Выберите словарь для удаления', true);
    return;
  }
  try {
    const res = await chrome.runtime.sendMessage({ command: 'deleteMapping', mapName: name });
    if (res.ok) {
      setStatus('Словарь удалён');
      loadMaps();
    } else {
      setStatus(`Ошибка: ${res.error}`, true);
    }
  } catch (e) {
    setStatus('Ошибка: ' + e.message, true);
  }
});

$('deleteAllBtn').addEventListener('click', async () => {
  const sel = $('mapSelect');
  if (!sel.options.length || sel.options[0]?.disabled) {
    setStatus('Нет словарей для удаления', true);
    return;
  }
  if (!confirm('Удалить ВСЕ сохранённые словари?\nДеанонимизация ранее обработанных текстов станет невозможной.')) return;
  try {
    const resp = await chrome.runtime.sendMessage({ command: 'getMappings' });
    if (resp.ok && resp.names.length > 0) {
      await Promise.all(resp.names.map(n =>
        chrome.runtime.sendMessage({ command: 'deleteMapping', mapName: n })
      ));
      setStatus(`Удалено словарей: ${resp.names.length}`);
      loadMaps();
    } else {
      setStatus('Нет словарей для удаления', true);
    }
  } catch (e) {
    setStatus('Ошибка: ' + e.message, true);
  }
});

$('exportBtn').addEventListener('click', async () => {
  const name = $('mapSelect').value;
  if (!name) {
    setStatus('Выберите словарь для экспорта', true);
    return;
  }
  try {
    const res = await chrome.runtime.sendMessage({ command: 'exportMapping', mapName: name });
    if (!res.ok) {
      setStatus(res.error || 'Ошибка экспорта', true);
      return;
    }
    const blob = new Blob([JSON.stringify({ mapName: res.mapName, meta: res.meta }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `anonymizer_${(res.mapName || name).replace(/[^\w\-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setStatus('Словарь экспортирован');
  } catch (e) {
    setStatus('Ошибка: ' + e.message, true);
  }
});

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const meta = data.meta ?? data;
    const mapName = data.mapName || file.name.replace(/\.json$/i, '') || `import_${Date.now()}`;
    const res = await chrome.runtime.sendMessage({ command: 'importMapping', mapName, meta: Array.isArray(meta) ? meta : [] });
    if (res.ok) {
      setStatus('Словарь импортирован: ' + res.mapName);
      loadMaps();
    } else {
      setStatus(res.error || 'Ошибка импорта', true);
    }
  } catch (err) {
    setStatus('Ошибка: неверный файл или формат', true);
  }
  e.target.value = '';
});

$('importBtn').addEventListener('click', () => $('importFile').click());

$('optionsLink').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage?.();
});
$('pdfLink').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('pdf.html') });
});
