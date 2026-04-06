(function () {
  const PAGE_SEP = '\n\n\u2500\u2500\u2500 \u0421\u0442\u0440\u0430\u043d\u0438\u0446\u0430 {n} \u2500\u2500\u2500\n\n';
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
      s.onerror = () => reject(new Error('\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044c: ' + src));
      document.head.appendChild(s);
    });
  }

  (async function init() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getURL) {
      setStatus('\u0421\u0442\u0440\u0430\u043d\u0438\u0446\u0430 PDF \u0440\u0430\u0431\u043e\u0442\u0430\u0435\u0442 \u0442\u043e\u043b\u044c\u043a\u043e \u0432 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043d\u0438\u0438 Chrome.', true);
      return;
    }
    const base = chrome.runtime.getURL('lib/');
    try {
      await loadScript(base + 'pdf.min.js');
      if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
      }
    } catch (e) {
      setStatus('\u0414\u043e\u0431\u0430\u0432\u044c\u0442\u0435 \u0432 \u043f\u0430\u043f\u043a\u0443 lib/: pdf.min.js, pdf.worker.min.js. \u0421\u043c. lib/README.txt', true);
      return;
    }
    if (typeof pdfjsLib === 'undefined') {
      setStatus('\u0411\u0438\u0431\u043b\u0438\u043e\u0442\u0435\u043a\u0430 pdf.js \u043d\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043d\u0430. \u041f\u0440\u043e\u0432\u0435\u0440\u044c\u0442\u0435 \u043f\u0430\u043f\u043a\u0443 lib/.', true);
      return;
    }

    function setLoading(show) {
      const el = document.getElementById('loadingOverlay');
      if (el) el.classList.toggle('active', !!show);
    }

    async function extractText(arrayBuffer) {
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        setStatus('\u0418\u0437\u0432\u043b\u0435\u0447\u0435\u043d\u0438\u0435 \u0442\u0435\u043a\u0441\u0442\u0430: \u0441\u0442\u0440\u0430\u043d\u0438\u0446\u0430 ' + i + ' \u0438\u0437 ' + pdf.numPages + '\u2026');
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
          setStatus('\u0412 PDF \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d \u0442\u0435\u043a\u0441\u0442. \u041f\u043e\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u044e\u0442\u0441\u044f \u0442\u043e\u043b\u044c\u043a\u043e PDF \u0441 \u0442\u0435\u043a\u0441\u0442\u043e\u0432\u044b\u043c \u0441\u043b\u043e\u0435\u043c.', true);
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
          setStatus('\u041e\u0448\u0438\u0431\u043a\u0430 \u0430\u043d\u043e\u043d\u0438\u043c\u0438\u0437\u0430\u0446\u0438\u0438: ' + ((res && res.error) || ''), true);
          setLoading(false);
          return;
        }
        const ta = $('resultText');
        if (ta) ta.value = res.result;
        const rc = $('resultCard');
        if (rc) rc.style.display = 'block';
        try { await navigator.clipboard.writeText(res.result); } catch (_) {}
        setStatus('\u0413\u043e\u0442\u043e\u0432\u043e. \u0417\u0430\u043c\u0435\u043d\u0435\u043d\u043e \u0444\u0440\u0430\u0433\u043c\u0435\u043d\u0442\u043e\u0432: ' + (res.replaced || 0) + '. \u0422\u0435\u043a\u0441\u0442 \u0441\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d \u0432 \u0431\u0443\u0444\u0435\u0440.');
      } catch (e) {
        console.error(e);
        setStatus('\u041e\u0448\u0438\u0431\u043a\u0430: ' + (e.message || String(e)), true);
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
        copyBtn.textContent = '\u0421\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u043e!';
        setTimeout(() => { copyBtn.textContent = orig; }, 1500);
      } catch (_) {
        ta.select();
        document.execCommand('copy');
      }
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
