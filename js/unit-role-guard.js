// ... existing code ...
    // Preview Rekap PPDB (tidak langsung download; download CSV setelah klik tombol di preview)
    window.__YB_DOWNLOAD_PPDB_REKAP__ = function () {
      try {
        const list = getFilteredPPDBForExport();
        if (!list.length) {
          showGuardWarning('Tidak ada data PPDB untuk di-preview.');
          return;
        }
        const { headers, rows } = buildRekapRows(list);
        const unitLabel = isUnitAdmin() ? getRoleSession().unitScope : 'SEMUA';

        const previewTableHtml = `
          <div style="margin-bottom:10px;color:#475569;">Unit: <strong>${unitLabel}</strong> &bull; Total Data: <strong>${rows.length}</strong></div>
          <div style="overflow:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <thead>
                <tr>${headers.map((h) => `<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f1f5f9;text-align:left;white-space:nowrap;">${h}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${rows.map((r) => `<tr>${r.map((c) => `<td style="border:1px solid #e2e8f0;padding:6px 8px;white-space:nowrap;">${String(c || '')}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        `;

        openPPDBPreviewModal({
          title: `Preview Rekap PPDB (${unitLabel})`,
          bodyHtml: previewTableHtml,
          actionLabel: 'Download CSV / Excel',
          onAction: () => {
            const csv = [
              headers.map(escapeCSV).join(','),
              ...rows.map((r) => r.map(escapeCSV).join(','))
            ].join('\r\n');

            const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Rekap_PPDB_${unitLabel}_${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
          }
        });
      } catch (err) {
        console.error('[YB-REKAP] Error:', err);
        showGuardWarning('Gagal membuka preview rekap PPDB.');
      }
    };

    // Helper: ambil nilai field pertama yang terisi dari beberapa kemungkinan nama properti
    function pickField(item, keys) {
      if (!item || typeof item !== 'object') return '';
      for (const k of keys) {
        const v = item[k];
        if (v !== undefined && v !== null && String(v).trim() !== '' && typeof v !== 'object') {
          return String(v).trim();
        }
      }
      return '';
    }

    function pickFileObj(item, keys) {
      if (!item || typeof item !== 'object') return null;
      const filesObj = item.files && typeof item.files === 'object' ? item.files : null;
      for (const k of keys) {
        if (filesObj && filesObj[k]) {
          if (typeof filesObj[k] === 'string' && filesObj[k].startsWith('data:')) {
            return { name: k, dataUrl: filesObj[k] };
          }
          if (filesObj[k] && filesObj[k].dataUrl) return filesObj[k];
        }
        const v = item[k];
        if (typeof v === 'string' && v.startsWith('data:')) return { name: k, dataUrl: v };
        if (v && typeof v === 'object' && v.dataUrl) return v;
      }
      return null;
    }

    // Build layout Formulir PPDB sama persis dengan struktur isian formulir online
    function buildOnlineFormSheetHtml(item) {
      const regNo = pickField(item, ['regNo', 'noReg', 'reg_no', 'id']) || '-';
      const nim = pickField(item, ['nim', 'nis']) || '-';
      const status = pickField(item, ['status']) || 'Menunggu verifikasi';
      const unit = pickField(item, ['unit', 'lembaga']) || '-';
      const path = pickField(item, ['path', 'jalur']) || '-';
      const regType = pickField(item, ['regType', 'jenisPendaftaran']) || 'Siswa Baru';
      const program = pickField(item, ['program', 'asrama']) || 'Non-Mukim';
      const prevNim = pickField(item, ['prevNim', 'nimLanjutan']) || '-';

      const nama = pickField(item, ['name', 'nama', 'namaLengkap']) || 'Pendaftar';
      const genderRaw = pickField(item, ['gender', 'jk', 'jenisKelamin']);
      const gender = genderRaw === 'P' || /perempuan/i.test(genderRaw) ? 'Perempuan' : 'Laki-laki';
      const nik = pickField(item, ['nik']) || '-';
      const nisn = pickField(item, ['nisn']) || '-';
      const kk = pickField(item, ['kk', 'noKk']) || '-';
      const pob = pickField(item, ['pob', 'tempatLahir']) || '-';
      const dob = pickField(item, ['dob', 'tanggalLahir', 'tglLahir']) || '-';
      const phone = pickField(item, ['phone', 'hp', 'noHp', 'wa', 'telepon']) || '-';
      const alamatGabung = [
        pickField(item, ['address', 'alamat']),
        pickField(item, ['desa', 'kelurahan']),
        pickField(item, ['kecamatan']),
        pickField(item, ['kabupaten', 'kota']),
        pickField(item, ['provinsi'])
      ].filter(Boolean).join(', ') || '-';
      const prevSchool = pickField(item, ['prevSchool', 'asalSekolah']) || '-';

      const fatherName = pickField(item, ['fatherName', 'namaAyah', 'ayah']) || '-';
      const fatherNik = pickField(item, ['fatherNik', 'nikAyah']) || '-';
      const motherName = pickField(item, ['motherName', 'namaIbu', 'ibu']) || '-';
      const motherNik = pickField(item, ['motherNik', 'nikIbu']) || '-';
      const income = pickField(item, ['income', 'penghasilan']) || '-';
      const guardianName = pickField(item, ['guardianName', 'namaWali', 'wali']) || '-';

      const photoObj = pickFileObj(item, ['photo', 'foto', 'pasFoto']);
      const kkObj = pickFileObj(item, ['kk', 'kartuKeluarga']);
      const aktaObj = pickFileObj(item, ['akta', 'aktaKelahiran']);
      const ijazahObj = pickFileObj(item, ['ijazah', 'skl']);
      const extraObj = pickFileObj(item, ['extra', 'berkasPendukung', 'lampiran']);

      const fotoHtml = photoObj && photoObj.dataUrl && String(photoObj.dataUrl).startsWith('data:image/')
        ? `<img src="${photoObj.dataUrl}" alt="Pas Foto" style="width:94px;height:122px;object-fit:cover;border:1px solid #94a3b8;border-radius:6px;" />`
        : `<div style="width:94px;height:122px;border:1px dashed #94a3b8;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:11px;color:#64748b;text-align:center;">Pas Foto<br>3x4</div>`;

      const row = (label, value) => `<tr><th style="border:1px solid #cbd5e1;padding:6px 10px;width:34%;background:#f8fafc;text-align:left;font-weight:600;">${label}</th><td style="border:1px solid #cbd5e1;padding:6px 10px;">${value}</td></tr>`;
      const sec = (title) => `<div style="background:#ecfdf5;color:#065f46;font-weight:800;font-size:12px;padding:6px 10px;border-left:4px solid #065f46;margin:14px 0 8px;text-transform:uppercase;">${title}</div>`;
      const fileLabel = (f) => (f && f.dataUrl ? `Terlampir (${f.name || 'berkas'})` : 'Belum di-upload');

      return `
        <div style="background:#ffffff;border:2px solid #065f46;border-radius:12px;padding:20px;color:#0f172a;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #f59e0b;padding-bottom:12px;margin-bottom:14px;gap:12px;">
            <div>
              <div style="display:inline-block;background:#065f46;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;margin-bottom:4px;">FORMULIR PENDAFTARAN ONLINE</div>
              <h3 style="margin:0 0 2px;color:#065f46;font-size:17px;">YAYASAN YA-BARRO</h3>
              <div style="font-size:12px;color:#475569;">No. Reg: <strong>${regNo}</strong> &bull; NIM: <strong style="color:#065f46;">${nim}</strong> &bull; Status: <strong>${status}</strong></div>
            </div>
            <div>${fotoHtml}</div>
          </div>

          ${sec('1. Pilihan Pendaftaran & NIM')}
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            ${row('Unit Lembaga', unit)}
            ${row('Jalur Pendaftaran', path)}
            ${row('Jenis Pendaftaran', regType)}
            ${row('Program Asrama', program)}
            ${row('NIM Lanjutan (Opsional)', prevNim)}
          </table>

          ${sec('2. Identitas Calon Santri / Siswa')}
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            ${row('Nama Lengkap', `<strong>${nama}</strong>`)}
            ${row('Jenis Kelamin', gender)}
            ${row('NIK (16 Digit)', nik)}
            ${row('NISN', nisn)}
            ${row('No. KK (16 Digit)', kk)}
            ${row('Tempat, Tanggal Lahir', `${pob}, ${dob}`)}
            ${row('No. WA / HP', phone)}
            ${row('Alamat Lengkap', alamatGabung)}
            ${row('Sekolah Asal', prevSchool)}
          </table>

          ${sec('3. Data Orang Tua / Wali')}
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            ${row('Nama Ayah / NIK Ayah', `${fatherName} / ${fatherNik}`)}
            ${row('Nama Ibu / NIK Ibu', `${motherName} / ${motherNik}`)}
            ${row('Penghasilan Orang Tua', income)}
            ${row('Nama Wali', guardianName)}
          </table>

          ${sec('4. Berkas Persyaratan Terlampir')}
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            ${row('Pas Foto', fileLabel(photoObj))}
            ${row('Kartu Keluarga', fileLabel(kkObj))}
            ${row('Akta Kelahiran', fileLabel(aktaObj))}
            ${row('Ijazah / SKL', fileLabel(ijazahObj))}
            ${row('Berkas Pendukung', fileLabel(extraObj))}
          </table>

          <div style="margin-top:26px;display:flex;justify-content:flex-end;text-align:center;font-size:12.5px;">
            <div>
              <div>Panitia PPDB / Orang Tua,</div>
              <br /><br /><br />
              <div>( ${nama} )</div>
            </div>
          </div>
        </div>
      `;
    }

    // Preview Formulir PPDB sesuai isian formulir online (tidak langsung cetak; cetak/PDF setelah klik tombol di preview)
    window.__YB_DOWNLOAD_PPDB_FORM__ = function (idOrItem) {
      try {
        const list = getFilteredPPDBForExport();
        const allList = getPPDBArray() || [];
        const pool = list.length ? list : allList;

        const item =
          (idOrItem && typeof idOrItem === 'object')
            ? idOrItem
            : pool.find((r) => String(r?.id || '') === String(idOrItem) || String(r?.regNo || r?.noReg || '') === String(idOrItem)) ||
              pool[Number(idOrItem)] ||
              pool[0] ||
              null;

        if (!item) {
          showGuardWarning('Data pendaftar tidak ditemukan.');
          return;
        }

        const nama = pickField(item, ['name', 'nama', 'namaLengkap']) || 'Pendaftar';
        const formHtml = buildOnlineFormSheetHtml(item);

        openPPDBPreviewModal({
          title: `Preview Formulir PPDB - ${nama}`,
          bodyHtml: formHtml,
          actionLabel: 'Cetak / Simpan PDF',
          onAction: () => printFormHtmlWithFallback(nama, formHtml)
        });
      } catch (err) {
        console.error('[YB-FORM] Error:', err);
        showGuardWarning('Gagal membuka preview formulir PPDB.');
      }
    };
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

      if (/download|unduh|rekap|cetak|pdf|export|preview|print|formulir|fa-file-pdf|fa-download|fa-print/i.test(rawHint)) {
        const inAdminOrPPDB = Boolean(
          clickEl.closest('#admin-content, #adminPortal, #admin-portal, .admin-content, #ppdb-admin, [id*="ppdb" i], [id*="verifikasi" i]') ||
          document.getElementById('admin-sidebar-menu')
        );
        const hasPPDBData = Array.isArray(getPPDBArray()) && getPPDBArray().length > 0;
        if (!inAdminOrPPDB && !hasPPDBData) return;

        const row = clickEl.closest('tr, .card, [data-ppdb-id], [data-id]');
        const isTableRow = Boolean(clickEl.closest('tr'));

        if (/rekap|excel|csv|semua/.test(rawHint)) {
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
          (isTableRow && list.find((item) => {
            const id = String(item?.id || '').toLowerCase();
            const reg = String(item?.regNo || item?.noReg || item?.reg_no || '').toLowerCase();
            const nm = String(item?.nama || item?.name || item?.namaLengkap || '').toLowerCase();
            if (targetKey && ((id && id === targetKey) || (reg && reg === targetKey))) return true;
            return (reg && rowText.includes(reg)) || (nm && nm.length > 2 && rowText.includes(nm));
          })) || null;

        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
        window.__YB_DOWNLOAD_PPDB_FORM__(matched || list[0]);
      }
    }, true);
// ... existing code ...
    // Tangkap pemanggilan fungsi export/PDF bawaan halaman (jika ada) agar tetap memunculkan preview
    ['exportPPDBPDF', 'downloadPPDBPDF', 'printPPDBForm', 'printPPDB', 'cetakPPDB', 'exportPPDB', 'exportPPDBCSV'].forEach((fnName) => {
      wrapFunction(fnName, (orig) => {
        return function (arg, ...rest) {
          try {
            if (/csv/i.test(fnName)) {
              window.__YB_DOWNLOAD_PPDB_REKAP__();
              return;
            }
            window.__YB_DOWNLOAD_PPDB_FORM__(arg);
            return;
          } catch (_) {
            return orig.call(this, arg, ...rest);
          }
        };
      });
    });

    // Fallback global jika tombol di halaman memanggil exportPPDBPDF() saat belum terdefinisi
    if (typeof window.exportPPDBPDF !== 'function') {
      window.exportPPDBPDF = function (arg) {
        window.__YB_DOWNLOAD_PPDB_FORM__(arg);
      };
    }
// ... existing code ...
```eof

Perubahan ini menyelaraskan tombol merah **Cetak / PDF** di toolbar Verifikasi PPDB (baik Admin maupun Lembaga) agar selalu membuka modal preview formulir yang menyerupai isian pendaftaran online (dengan pas foto, data orang tua, dan berkas terlampir), lalu mencetak/menyimpan PDF setelah tombol di preview diklik.
