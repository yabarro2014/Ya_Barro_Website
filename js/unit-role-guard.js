// ... existing code ...
    // Helper: cetak / simpan PDF langsung dari modal preview (seragam lintas browser & HP)
    function printFormHtmlWithFallback(nama, formHtml) {
      window.__YB_PRINT_DOCUMENT__(`Formulir PPDB - ${nama}`, formHtml, {
        pageSize: 'A4 portrait',
        margin: '12mm'
      });
    }

    // Mesin cetak seragam lintas browser (Microsoft Edge, Chrome, Firefox, dan browser HP)
    function buildUnifiedPrintDocument(title, bodyHtml, opts = {}) {
      const pageSize = opts.pageSize || 'A4 portrait';
      const margin = opts.margin || '12mm';
      const safeTitle = String(title || 'Dokumen Cetak').replace(/[<>]/g, '');

      return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    @page { size: ${pageSize}; margin: ${margin}; }
    * {
      box-sizing: border-box !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      max-width: 100% !important;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Plus Jakarta Sans', Arial, Helvetica, sans-serif !important;
      font-size: 11.5pt !important;
      line-height: 1.45 !important;
      overflow: visible !important;
    }
    .yb-print-sheet {
      width: 190mm;
      max-width: 100%;
      margin: 0 auto;
      background: #ffffff;
    }
    .yb-print-sheet table {
      width: 100% !important;
      border-collapse: collapse !important;
      table-layout: fixed !important;
      word-wrap: break-word !important;
      overflow-wrap: anywhere !important;
    }
    .yb-print-sheet th,
    .yb-print-sheet td {
      border: 1px solid #cbd5e1 !important;
      padding: 6px 8px !important;
      vertical-align: top !important;
    }
    .yb-print-sheet img {
      max-width: 100% !important;
      height: auto !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .yb-print-sheet tr,
    .yb-print-sheet .page-break-avoid {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .no-print { display: none !important; }
  </style>
</head>
<body>
  <div class="yb-print-sheet">${bodyHtml}</div>
</body>
</html>`;
    }

    function triggerUnifiedPrint(title, bodyHtml, opts = {}) {
      const docHtml = buildUnifiedPrintDocument(title, bodyHtml, opts);
      let frame = document.getElementById('yb-unified-print-frame');
      if (!frame) {
        frame = document.createElement('iframe');
        frame.id = 'yb-unified-print-frame';
        frame.setAttribute('aria-hidden', 'true');
        frame.style.cssText =
          'position:fixed;left:-9999px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none;';
        document.body.appendChild(frame);
      }

      const win = frame.contentWindow;
      if (!win || !win.document) {
        window.print();
        return;
      }

      win.document.open();
      win.document.write(docHtml);
      win.document.close();

      let printed = false;
      const runPrint = () => {
        if (printed) return;
        printed = true;
        try {
          win.focus();
          win.print();
        } catch (_) {
          try {
            window.print();
          } catch (_) {}
        }
      };

      frame.onload = () => {
        const imgs = Array.from(win.document.images || []);
        if (!imgs.length) {
          setTimeout(runPrint, 180);
          return;
        }
        let pending = imgs.length;
        const done = () => {
          pending -= 1;
          if (pending <= 0) setTimeout(runPrint, 180);
        };
        imgs.forEach((img) => {
          if (img.complete) return done();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
        setTimeout(runPrint, 1200);
      };

      setTimeout(runPrint, 900);
    }

    window.__YB_PRINT_DOCUMENT__ = triggerUnifiedPrint;

    // Ekstrak isi Buku Induk (cover / lembar / gambar print) agar tidak membawa style layar HP
    function extractBukuIndukPrintPayload(targetEl) {
      const container =
        (targetEl && targetEl.closest && targetEl.closest('#bi-print-area, #buku-induk-print, .buku-induk-sheet, .bi-sheet, .modal.show .modal-body, #admin-content')) ||
        document.querySelector('#bi-print-area, #buku-induk-print, .buku-induk-sheet, .bi-sheet') ||
        document.getElementById('admin-content');

      if (!container) return null;

      const clone = container.cloneNode(true);
      clone.querySelectorAll('button, input, select, textarea, .no-print, .btn, .modal-footer, .modal-header .btn-close').forEach((el) => {
        el.remove();
      });

      // Normalisasi lebar/overflow inline yang sering bikin berantakan di browser HP
      clone.querySelectorAll('*').forEach((el) => {
        if (el.style) {
          el.style.maxWidth = '100%';
          el.style.overflow = 'visible';
          el.style.overflowX = 'visible';
          if (el.style.width && /px|vw|rem/.test(el.style.width) && parseFloat(el.style.width) > 900) {
            el.style.width = '100%';
          }
        }
      });

      const title =
        clone.querySelector('h1, h2, h3, h4, .doc-title')?.textContent?.trim() ||
        'Buku Induk Siswa - Yayasan Ya-Barro';

      return { title, html: clone.innerHTML };
    }

    // Bungkus fungsi cetak Buku Induk bawaan jika ada
    ['printBukuInduk', 'printBukuIndukCover', 'printBukuIndukLembar', 'cetakBukuInduk', 'exportBukuIndukPDF'].forEach((fnName) => {
      wrapFunction(fnName, (orig) => {
        return function (...args) {
          try {
            const payload = extractBukuIndukPrintPayload(document.getElementById('admin-content'));
            if (payload && payload.html && payload.html.trim().length > 40) {
              const isLandscape = /lembar|rekap|tabel/i.test(fnName);
              triggerUnifiedPrint(payload.title, payload.html, {
                pageSize: isLandscape ? 'A4 landscape' : 'A4 portrait',
                margin: '10mm'
              });
              return;
            }
          } catch (_) {}
          return orig.apply(this, args);
        };
      });
    });

    // Cegat klik tombol cetak/PDF/gambar print khusus di area Buku Induk Siswa
    document.addEventListener('click', (ev) => {
      try {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button, a, [role="button"]') : null;
        if (!btn) return;

        const hint = [
          btn.textContent || '',
          btn.title || '',
          btn.getAttribute('aria-label') || '',
          btn.getAttribute('onclick') || '',
          btn.className || ''
        ].join(' ').toLowerCase();

        const inBukuInduk = Boolean(
          btn.closest('#buku-induk-section, #bi-section, [id*="buku-induk" i], [id*="buku_induk" i]') ||
          /buku.?induk|bi-print|cover.?bi|lembar.?bi/i.test(hint) ||
          (btn.closest('#admin-content, .modal') &&
            /buku induk/i.test(document.getElementById('admin-page-title')?.textContent || ''))
        );

        if (!inBukuInduk) return;
        if (!/cetak|pdf|print|gambar|cover|lembar/i.test(hint)) return;
        if (/ppdb|rekap|csv|excel|hapus|edit/i.test(hint)) return;

        const payload = extractBukuIndukPrintPayload(btn);
        if (!payload || !payload.html || payload.html.trim().length < 40) return;

        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();

        const isLandscape = /lembar|landscape|tabel/i.test(hint);
        triggerUnifiedPrint(payload.title, payload.html, {
          pageSize: isLandscape ? 'A4 landscape' : 'A4 portrait',
          margin: '10mm'
        });
      } catch (_) {}
    }, true);
// ... existing code ...
```eof

Saya menambahkan mesin cetak terpusat (`triggerUnifiedPrint`) di `js/unit-role-guard.js` yang memakai iframe A4/F4 dengan normalisasi lebar dan gambar agar hasil cetak **Buku Induk Siswa** (cover, lembar, maupun gambar print) tetap konsisten di Microsoft Edge maupun browser HP. Jika ingin cetak lembar tabel Buku Induk selalu memanjang (landscape) atau memakai kertas F4/Legal, beri tahu saja.
