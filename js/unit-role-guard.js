// ... existing code ...
      // Tangkap tombol Download Rekap & Download Formulir di menu Verifikasi PPDB
      const targetEl = ev.target && ev.target.closest ? ev.target.closest('button, a, [role="button"], input[type="submit"], input[type="button"]') : null;
      const clickEl = targetEl || btn;
      const rawHint = [
        clickEl.textContent || '',
        clickEl.value || '',
        clickEl.title || '',
        clickEl.getAttribute('aria-label') || '',
        clickEl.getAttribute('data-action') || '',
        clickEl.getAttribute('onclick') || '',
        clickEl.className || '',
        clickEl.innerHTML || ''
      ].join(' ').toLowerCase();

      if (/download|unduh|rekap|cetak|pdf|export|preview|lihat|print|formulir|form|fa-file-pdf|fa-download|fa-print/i.test(rawHint)) {
        const inAdminOrPPDB = Boolean(
          clickEl.closest('#admin-content, #adminPortal, #admin-portal, .admin-content, #ppdb-admin, [id*="ppdb" i], [id*="verifikasi" i]') ||
          document.getElementById('admin-sidebar-menu')
        );
        const hasPPDBData = Array.isArray(getPPDBArray()) && getPPDBArray().length > 0;
        if (!inAdminOrPPDB && !hasPPDBData) return;

        console.info('[YB-BTN-DEBUG] Klik terdeteksi:', {
          tag: clickEl.tagName,
          text: (clickEl.textContent || '').trim(),
          onclick: clickEl.getAttribute('onclick') || '',
          cls: clickEl.className || ''
        });

        const row = clickEl.closest('tr, .card, [data-ppdb-id], [data-id]');
        const isTableRow = Boolean(clickEl.closest('tr'));

        if (/rekap|excel|csv|semua/.test(rawHint) || (!isTableRow && !/formulir|form|pdf|cetak|print/.test(rawHint))) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation?.();
          window.__YB_DOWNLOAD_PPDB_REKAP__();
          return;
        }

        const list = getFilteredPPDBForExport();
        const hintId =
          clickEl.getAttribute('data-id') ||
          clickEl.getAttribute('data-ppdb-id') ||
          row?.getAttribute?.('data-id') ||
          row?.getAttribute?.('data-ppdb-id') ||
          '';
        const onclickMatch = String(clickEl.getAttribute('onclick') || '').match(/['"]([^'"]+)['"]/);
        const targetKey = String(hintId || (onclickMatch ? onclickMatch[1] : '') || '').toLowerCase();
        const rowText = String(row?.textContent || '').toLowerCase();

        const matched =
          list.find((item) => {
            const id = String(item?.id || '').toLowerCase();
            const reg = String(item?.regNo || item?.noReg || item?.reg_no || '').toLowerCase();
            const nm = String(item?.nama || item?.name || item?.namaLengkap || '').toLowerCase();
            if (targetKey && ((id && id === targetKey) || (reg && reg === targetKey))) return true;
            return (reg && rowText.includes(reg)) || (nm && nm.length > 2 && rowText.includes(nm));
          }) || null;

        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
        window.__YB_DOWNLOAD_PPDB_FORM__(matched || list[0]);
      }
    }, true);
// ... existing code ...
    window.__YB_GUARD_STATUS__ = function () {
      return {
        email: getActiveEmail(),
        session: getRoleSession(),
        isUnitAdmin: isUnitAdmin(),
        sidebarFound: Boolean(
          document.getElementById('admin-sidebar-menu') ||
          document.querySelector('#adminPortal .sidebar, #admin-portal .sidebar, aside.admin-sidebar, .admin-sidebar')
        )
      };
    };

    window.__YB_LIST_PPDB_BUTTONS__ = function () {
      const root = document.querySelector('#admin-content, #adminPortal, .admin-content') || document;
      return Array.from(root.querySelectorAll('button, a, [role="button"]')).map((el) => ({
        tag: el.tagName,
        text: (el.textContent || '').trim().slice(0, 40),
        onclick: (el.getAttribute('onclick') || '').slice(0, 60),
        title: el.title || ''
      }));
    };
  }
// ... existing code ...
```eof

Setelah di-Commit & `Ctrl + Shift + R`, coba klik tombol Cetak/PDF di Verifikasi PPDB. Jika masih belum muncul preview, jalankan `window.__YB_LIST_PPDB_BUTTONS__()` di Console (`F12`) agar kita bisa melihat persis nama tombol/fungsi bawaan di `index.html`.
