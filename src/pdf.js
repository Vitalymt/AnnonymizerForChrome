(function () {
  const PAGE_SEP = '\n\n─── Страница {n} ───\n\n';
  const $ = id => document.getElementById(id);

  function setStatus(msg, isError) {
    const s = $('status');
    if (s) { s.textContent = msg || ''; s.className = isError ? 'error' : ''; }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Не удалось загрузить: ' + src));
      document.head.appendChild(s);
    });
  }

  (async function init() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getURL) {
      setStatus('Страница PDF работает только в расширении Chrome.', true);
      return;
    }
    const base = chrome.runtime.getURL('lib/');
    try {
      await loadScript(base + 'pdf.min.js');
      if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
      }
    } catch (e) {
      setStatus('Добавьте в папку lib/: pdf.min.js, pdf.worker.min.js. См. lib/README.txt', true);
      return;
    }
    if (typeof pdfjsLib === 'undefined') {
      setStatus('Библиотека pdf.js не загружена. Проверьте папку lib/.', true);
      return;
    }

    let lastMapName = null;

    function setLoading(show) {
      const el = document.getElementById('loadingOverlay');
      if (el) el.classList.toggle('active', !!show);
    }

    async function extractText(arrayBuffer) {
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        setStatus('Извлечение текста: страница ' + i + ' из ' + pdf.numPages + '…');
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        // Restore paragraph structure using Y-coordinate changes
        let text = '';
        let prevY = null;
        for (const item of tc.items) {
          const y = item.transform ? item.transform[5] : null;
          if (prevY !== null && y !== null) {
            const delta = Math.abs(y - prevY);
            if (delta > 10) text += '\n\n';
            else if (delta > 2) text += '\n';
          }
          text += item.str;
          if (y !== null) prevY = y;
        }
        pages.push(text.trim());
      }
      return pages;
    }

    async function processPdf(file) {
      setStatus('');
      setLoading(true);
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pages = await extractText(arrayBuffer);
        const fullText = pages.map((p, i) => (i === 0 ? p : PAGE_SEP.replace('{n}', i + 1) + p)).join('');
        if (!fullText.trim()) {
          setStatus('В PDF не найден текст. Поддерживаются только PDF с текстовым слоем.', true);
          setLoading(false);
          return;
        }
        const mapName = 'pdf_' + Date.now();
        const res = await chrome.runtime.sendMessage({
          command: 'anonymize',
          mapName,
          text: fullText,
          customNames: []
        });
        if (!res || !res.ok) {
          setStatus('Ошибка анонимизации: ' + ((res && res.error) || ''), true);
          setLoading(false);
          return;
        }
        lastMapName = res.mapName || mapName;
        const ta = $('resultText');
        if (ta) ta.value = res.result;
        const rc = $('resultCard');
        if (rc) rc.style.display = 'block';
        const mb = $('mapBadge');
        if (mb) mb.textContent = lastMapName;
        const dmb = $('deanoMapBadge');
        if (dmb) dmb.textContent = lastMapName;
        const dc = $('deanoCard');
        if (dc) dc.style.display = 'block';
        try { await navigator.clipboard.writeText(res.result); } catch (_) {}
        setStatus('Готово. Заменено фрагментов: ' + (res.replaced || 0) + '. Текст скопирован в буфер.');
      } catch (e) {
        console.error(e);
        setStatus('Ошибка: ' + (e.message || String(e)), true);
      } finally {
        setLoading(false);
      }
    }

    // Drop zone / file input
    const dropZone = $('dropZone');
    const fileInput = $('fileInput');
    if (dropZone) dropZone.addEventListener('click', () => fileInput && fileInput.click());
    if (fileInput) fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file && file.type === 'application/pdf') processPdf(file);
      e.target.value = '';
    });
    if (dropZone) {
      dropZone.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('dragover'); });
      dropZone.addEventListener('dragleave', (e) => { e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('dragover'); });
      dropZone.addEventListener('drop', (e) => {
        e.preventDefault(); e.stopPropagation();
        dropZone.classList.remove('dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file && file.type === 'application/pdf') processPdf(file);
      });
    }

    // Copy button
    const copyBtn = $('copyBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      const ta = $('resultText');
      if (!ta || !ta.value) return;
      try {
        await navigator.clipboard.writeText(ta.value);
        const orig = copyBtn.textContent;
        copyBtn.textContent = 'Скопировано!';
        setTimeout(() => { copyBtn.textContent = orig; }, 1500);
      } catch (_) {
        ta.select();
        document.execCommand('copy');
      }
    });

    // Deanonymize button
    const deanoBtn = $('deanoBtn');
    if (deanoBtn) deanoBtn.addEventListener('click', async () => {
      const input = $('deanoInput');
      if (!input || !input.value.trim() || !lastMapName) return;
      deanoBtn.disabled = true;
      try {
        const res = await chrome.runtime.sendMessage({
          command: 'deanonymize',
          mapName: lastMapName,
          text: input.value
        });
        if (!res || !res.ok) {
          setStatus('Ошибка восстановления: ' + ((res && res.error) || ''), true);
          return;
        }
        const out = $('deanoResult');
        if (out) out.value = res.result;
        const rb = $('deanoResultBlock');
        if (rb) rb.style.display = 'block';
        try { await navigator.clipboard.writeText(res.result); } catch (_) {}
      } catch (e) {
        setStatus('Ошибка восстановления: ' + (e.message || String(e)), true);
      } finally {
        deanoBtn.disabled = false;
      }
    });

    // Deanonymize copy button
    const deanoCopyBtn = $('deanoCopyBtn');
    if (deanoCopyBtn) deanoCopyBtn.addEventListener('click', async () => {
      const out = $('deanoResult');
      if (!out || !out.value) return;
      try {
        await navigator.clipboard.writeText(out.value);
        const orig = deanoCopyBtn.textContent;
        deanoCopyBtn.textContent = 'Скопировано!';
        setTimeout(() => { deanoCopyBtn.textContent = orig; }, 1500);
      } catch (_) { out.select(); document.execCommand('copy'); }
    });

    // Download .txt button
    const downloadTxtBtn = $('downloadTxtBtn');
    if (downloadTxtBtn) downloadTxtBtn.addEventListener('click', () => {
      const ta = $('resultText');
      if (!ta || !ta.value) return;
      const blob = new Blob([ta.value], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'anonymized.txt';
      a.click();
      URL.revokeObjectURL(a.href);
    });
  })();
})();
