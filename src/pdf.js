(function () {
  const PAGE_SEP = '\x00PAGE\x00';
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
      await loadScript(base + 'pdf-lib.min.js');
      try { await loadScript(base + 'fontkit.umd.min.js'); } catch (_) { /* fontkit опционален */ }
    } catch (e) {
      setStatus('Добавьте библиотеки в папку lib/: pdf.min.js, pdf.worker.min.js, pdf-lib.min.js. См. lib/README.txt', true);
      return;
    }
    if (typeof pdfjsLib === 'undefined' || typeof PDFLib === 'undefined') {
      setStatus('Библиотеки PDF не загружены. Проверьте папку lib/.', true);
      return;
    }

    let lastAnonymizedPdfBytes = null;
    let lastMapName = null;

    function setLoading(show) {
      const el = document.getElementById('loadingOverlay');
      if (el) el.classList.toggle('active', !!show);
    }

    async function extractTextAndSizes(arrayBuffer) {
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const numPages = pdf.numPages;
      const pages = [];
      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        const text = textContent.items.map(it => it.str).join(' ');
        pages.push({ width: viewport.width, height: viewport.height, text });
      }
      return pages;
    }

    // Транслитерация кириллицы (используется только при отсутствии TTF-шрифта)
    const cyr2lat = (s) => {
      const map = {
        'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'Yo', 'Ж': 'Zh', 'З': 'Z',
        'И': 'I', 'Й': 'J', 'К': 'K', 'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O', 'П': 'P', 'Р': 'R',
        'С': 'S', 'Т': 'T', 'У': 'U', 'Ф': 'F', 'Х': 'H', 'Ц': 'C', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Shh',
        'Ъ': '"', 'Ы': 'Y', 'Ь': "'", 'Э': 'E', 'Ю': 'Yu', 'Я': 'Ya',
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'zh', 'з': 'z',
        'и': 'i', 'й': 'j', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r',
        'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'shh',
        'ъ': '"', 'ы': 'y', 'ь': "'", 'э': 'e', 'ю': 'yu', 'я': 'ya'
      };
      return String(s).replace(/[А-ЯЁа-яё]/g, (ch) => map[ch] || ch);
    };

    // Замена символов, не входящих в WinAnsi (дефисы, кавычки и т.д.)
    const toWinAnsiSafe = (s) => {
      return String(s)
        .replace(/\u2011/g, '-')   // non-breaking hyphen
        .replace(/\u2010/g, '-')   // hyphen
        .replace(/\u2012/g, '-')   // figure dash
        .replace(/\u2013/g, '-')   // en dash
        .replace(/\u2014/g, '-')   // em dash
        .replace(/\u2018|\u2019/g, "'")  // curly single quotes
        .replace(/\u201C|\u201D/g, '"')  // curly double quotes
        .replace(/\u00A0/g, ' ');  // non-breaking space
    };

    function getFontkit() {
      if (typeof window === 'undefined') return null;
      const f = window.fontkit;
      return f ? (f.default || f) : null;
    }

    async function loadCyrillicFont(doc) {
      const fontkit = getFontkit();
      if (!fontkit) return null;
      const paths = ['fonts/DejaVuSans.ttf', 'src/fonts/DejaVuSans.ttf'];
      for (const p of paths) {
        try {
          const url = chrome.runtime.getURL(p);
          const res = await fetch(url);
          if (res.ok) {
            const fontBytes = new Uint8Array(await res.arrayBuffer());
            doc.registerFontkit(fontkit);
            return await doc.embedFont(fontBytes);
          }
        } catch (_) { /* пробуем следующий путь */ }
      }
      return null;
    }

    function buildNewPdf(pages, anonymizedTexts) {
      const { PDFDocument, StandardFonts, rgb } = PDFLib;

      return (async () => {
        const doc = await PDFDocument.create();
        let font = await loadCyrillicFont(doc);
        const useCyrillic = !!font;

        if (!font) {
          font = await doc.embedFont(StandardFonts.Helvetica);
        }

        const fontSize = 11;
        const lineHeight = fontSize * 1.3;
        const margin = 50;

        for (let i = 0; i < pages.length; i++) {
          const page = doc.addPage([pages[i].width, pages[i].height]);
          const text = anonymizedTexts[i] || '';
          const lines = [];
          let remaining = text;
          while (remaining.length > 0) {
            const chunk = remaining.slice(0, 80);
            const br = chunk.indexOf('\n');
            const use = br >= 0 ? remaining.slice(0, br + 1) : chunk;
            lines.push(br >= 0 ? use.replace(/\n$/, '') : use);
            remaining = remaining.slice(use.length);
          }
          if (lines.length === 0) lines.push('');
          let y = pages[i].height - margin;
          for (const line of lines) {
            if (y < margin) break;
            const lineSafe = useCyrillic ? toWinAnsiSafe(line) : toWinAnsiSafe(cyr2lat(line));
            page.drawText(lineSafe, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
            y -= lineHeight;
          }
        }
        const bytes = await doc.save();
        return { bytes, useCyrillic };
      })();
    }

    async function processPdf(file) {
      setStatus('');
      setLoading(true);
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pages = await extractTextAndSizes(arrayBuffer);
        const fullText = pages.map(p => p.text).join(PAGE_SEP);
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
        if (!res.ok) {
          setStatus('Ошибка анонимизации: ' + (res.error || ''), true);
          setLoading(false);
          return;
        }
        lastMapName = res.mapName || mapName;
        const anonymizedTexts = res.result.split(PAGE_SEP);
        const { bytes: pdfBytes, useCyrillic } = await buildNewPdf(pages, anonymizedTexts);
        lastAnonymizedPdfBytes = pdfBytes;
        const btn = document.getElementById('downloadBtn');
        if (btn) btn.disabled = false;
        let msg = 'Готово. Заменено фрагментов: ' + (res.replaced || 0) + '. Нажмите «Скачать».';
        if (!useCyrillic) {
          msg += ' Текст в PDF транслитерирован. Для русского текста добавьте в lib/ файл fontkit.umd.min.js и в fonts/ — DejaVuSans.ttf (см. README в этих папках).';
          setStatus(msg, true);
        } else {
          setStatus(msg);
        }
      } catch (e) {
        console.error(e);
        setStatus('Ошибка: ' + (e.message || String(e)), true);
      } finally {
        setLoading(false);
      }
    }

    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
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
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove('dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file && file.type === 'application/pdf') processPdf(file);
      });
    }

    const downloadBtn = document.getElementById('downloadBtn');
    if (downloadBtn) downloadBtn.addEventListener('click', () => {
      if (!lastAnonymizedPdfBytes) return;
      const blob = new Blob([lastAnonymizedPdfBytes], { type: 'application/pdf' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'anonymized.pdf';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    (async function showFontHint() {
      const hintEl = document.getElementById('fontHint');
      if (!hintEl) return;
      const fk = getFontkit();
      if (!fk) {
        hintEl.textContent = 'Для отображения русского текста в PDF добавьте в lib/ файл fontkit.umd.min.js и в fonts/ — DejaVuSans.ttf (см. README в этих папках).';
        hintEl.style.color = 'var(--gray-700)';
        return;
      }
      const paths = ['fonts/DejaVuSans.ttf', 'src/fonts/DejaVuSans.ttf'];
      for (const p of paths) {
        try {
          const res = await fetch(chrome.runtime.getURL(p));
          if (res.ok) { hintEl.textContent = 'Шрифт для русского текста в PDF: подключён.'; return; }
        } catch (_) {}
      }
      hintEl.textContent = 'Для русского текста добавьте в папку fonts/ файл DejaVuSans.ttf (см. fonts/README.txt).';
      hintEl.style.color = 'var(--gray-700)';
    })();
  })();
})();
