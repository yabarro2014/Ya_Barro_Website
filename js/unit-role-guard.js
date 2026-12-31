(function () {
  'use strict';

  // Pemetaan akun operator lembaga (pilot: MA, MTs, TK)
  const PILOT_ACCOUNTS = {
    'operator.ma@yabarro.sch.id': 'MA',
    'operator.mts@yabarro.sch.id': 'MTs',
    'operator.tk@yabarro.sch.id': 'TK',
    'ma@yabarro.sch.id': 'MA',
    'mts@yabarro.sch.id': 'MTs',
    'tk@yabarro.sch.id': 'TK'
  };

  // 6 menu yang diizinkan untuk operator lembaga (unit_admin)
  const ALLOWED_ROUTES = new Set([
    'teachers_admin',
    'teacher_docs_admin',
    'news_admin',
    'gallery_admin',
    'ppdb_admin',
    'buku_induk_admin'
  ]);

  const ALLOWED_KEYWORDS = [
    'kelola data guru',
    'data guru',
    'berkas & sk guru',
    'berkas & sk',
    'berita',
    'galeri',
    'verifikasi ppdb',
    'ppdb',
    'buku induk'
  ];

  // Dropdown unit yang dikunci otomatis untuk operator lembaga
  const UNIT_SELECT_ROUTE_MAP = {
    't-unit': 'MA',
    'n-unit': 'MA',
    'g-unit': 'MA',
    'td-unit': 'MA',
    'ppdb-unit-filter': 'MA',
    'bi-unit-filter': 'MA',
    'adm-ppdb-unit-filter': 'MA',
    'admin-ppdb-filter': 'MA',
    'guru-unit': 'MA',
    'news-unit': 'MA',
    'gallery-unit': 'MA',
    'cfg-nim-unit': 'MA',
    'cfg-manual-unit': 'MA'
  };

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function resolveSession(email) {
    const clean = normalizeEmail(email);
    const unitScope = PILOT_ACCOUNTS[clean] || null;
    if (unitScope) {
      return { role: 'unit_admin', unitScope, email: clean };
    }
    return { role: 'super_admin', unitScope: null, email: clean || null };
  }

  // Backup & pulihkan otomatis data PPDB (termasuk foto/berkas) via IndexedDB
  // dengan fallback localStorage agar tidak hilang saat F5
  const PPDB_BACKUP_KEY = 'yabarro_ppdb_local_backup_v1';
  const PPDB_DELETED_KEY = 'yabarro_ppdb_deleted_keys_v1';
  const PPDB_IDB_NAME = 'yabarro_ppdb_backup_db_v1';
  const PPDB_IDB_STORE = 'ppdb_store';
  const PPDB_IDB_KEY = 'latest_ppdb';
  const PPDB_DELETED_IDB_KEY = 'deleted_ppdb_keys';

  function openPPDBBackupDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB tidak tersedia'));
        return;
      }
      const req = window.indexedDB.open(PPDB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PPDB_IDB_STORE)) {
          db.createObjectStore(PPDB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function savePPDBBackupToIDB(data) {
    return openPPDBBackupDB().then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(PPDB_IDB_STORE, 'readwrite');
        tx.objectStore(PPDB_IDB_STORE).put(data, PPDB_IDB_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    });
  }

  function loadPPDBBackupFromIDB() {
    return openPPDBBackupDB().then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(PPDB_IDB_STORE, 'readonly');
        const req = tx.objectStore(PPDB_IDB_STORE).get(PPDB_IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    });
  }

  function getPPDBItemKeys(item) {
    if (!item || typeof item !== 'object') return [];
    const keys = [];
    const id = String(item.id || '').trim();
    const reg = String(item.regNo || item.noReg || item.reg_no || '').trim().toLowerCase();
    const nik = String(item.nik || '').trim();
    const nama = String(item.nama || item.name || item.namaLengkap || '').trim().toLowerCase();
    const unit = String(item.unit || '').trim().toUpperCase();
    if (id) keys.push('id:' + id);
    if (reg) keys.push('reg:' + reg);
    if (nik) keys.push('nik:' + nik);
    if (nama) keys.push('nu:' + nama + '|' + unit);
    return keys;
  }

  function getDeletedPPDBKeys() {
    try {
      const raw = window.localStorage?.getItem(PPDB_DELETED_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (_) {
      return new Set();
    }
  }

  function recordDeletedPPDBItem(item) {
    try {
      const keys = getPPDBItemKeys(item);
      if (!keys.length) return;
      const set = getDeletedPPDBKeys();
      keys.forEach((k) => set.add(k));
      const list = Array.from(set).slice(-500);
      window.localStorage?.setItem(PPDB_DELETED_KEY, JSON.stringify(list));

      openPPDBBackupDB()
        .then((db) => {
          const tx = db.transaction(PPDB_IDB_STORE, 'readwrite');
          tx.objectStore(PPDB_IDB_STORE).put(list, PPDB_DELETED_IDB_KEY);
        })
        .catch(() => {});
    } catch (_) {}
  }

  function syncDeletedKeysFromIDB() {
    return openPPDBBackupDB()
      .then((db) => {
        return new Promise((resolve) => {
          const tx = db.transaction(PPDB_IDB_STORE, 'readonly');
          const req = tx.objectStore(PPDB_IDB_STORE).get(PPDB_DELETED_IDB_KEY);
          req.onsuccess = () => {
            const idbKeys = Array.isArray(req.result) ? req.result : [];
            const merged = getDeletedPPDBKeys();
            idbKeys.forEach((k) => merged.add(String(k)));
            const list = Array.from(merged).slice(-500);
            try { window.localStorage?.setItem(PPDB_DELETED_KEY, JSON.stringify(list)); } catch (_) {}
            resolve(new Set(list));
          };
          req.onerror = () => resolve(getDeletedPPDBKeys());
        });
      })
      .catch(() => getDeletedPPDBKeys());
  }

  function isItemDeleted(item, deletedSet) {
    const set = deletedSet || getDeletedPPDBKeys();
    return getPPDBItemKeys(item).some((k) => set.has(k));
  }

  function purgeDeletedFromState() {
    const s = window.state;
    if (!s) return false;
    const deletedSet = getDeletedPPDBKeys();
    if (!deletedSet.size) return false;

    let changed = false;
    ['ppdb', 'ppdbList', 'registrations'].forEach((key) => {
      if (!Array.isArray(s[key])) return;
      const before = s[key].length;
      s[key] = s[key].filter((item) => !isItemDeleted(item, deletedSet));
      if (s[key].length !== before) changed = true;
    });
    return changed;
  }

  function getPPDBArray() {
    const s = window.state;
    if (!s) return null;
    if (Array.isArray(s.ppdbList)) return s.ppdbList;
    if (Array.isArray(s.ppdb)) return s.ppdb;
    if (Array.isArray(s.registrations)) return s.registrations;
    return null;
  }

  function stripHeavyBase64(value) {
    if (typeof value === 'string') {
      if (value.startsWith('data:') && value.length > 20000) return '';
      if (value.length > 100000) return '';
      return value;
    }
    if (Array.isArray(value)) return value.map(stripHeavyBase64);
    if (value && typeof value === 'object') {
      const out = {};
      Object.keys(value).forEach((k) => {
        out[k] = stripHeavyBase64(value[k]);
      });
      return out;
    }
    return value;
  }

  function backupPPDBToLocal() {
    try {
      purgeDeletedFromState();
      const arr = getPPDBArray();
      if (!arr) return;
      // Simpan versi lengkap (termasuk foto & semua berkas) ke IndexedDB
      savePPDBBackupToIDB(arr)
        .then(() => console.info('[YB-BACKUP] Saved IDB:', arr.length, 'data'))
        .catch((err) => console.error('[YB-BACKUP] Save IDB error:', err));
      // Simpan versi ringan ke localStorage sebagai cadangan kedua
      const lightArr = stripHeavyBase64(arr);
      window.localStorage?.setItem(PPDB_BACKUP_KEY, JSON.stringify(lightArr));
    } catch (_) {}
  }

  function mergeBackupIntoState(backup) {
    if (!Array.isArray(backup) || !backup.length) return;
    const s = window.state;
    if (!s) return;
    const deletedSet = getDeletedPPDBKeys();
    const targetKey = Array.isArray(s.ppdbList)
      ? 'ppdbList'
      : Array.isArray(s.ppdb)
        ? 'ppdb'
        : Array.isArray(s.registrations)
          ? 'registrations'
          : null;
    if (!targetKey) return;

    // Bersihkan dulu item yang sudah dihapus di state saat ini
    const beforeLen = s[targetKey].length;
    s[targetKey] = s[targetKey].filter((item) => !isItemDeleted(item, deletedSet));
    let changed = s[targetKey].length !== beforeLen;

    const current = s[targetKey];
    const byKey = new Map();
    current.forEach((item) => {
      const k = String(item?.id || item?.regNo || item?.noReg || item?.nik || item?.nama || item?.name || '').trim();
      if (k) byKey.set(k, item);
    });

    backup.forEach((item) => {
      if (isItemDeleted(item, deletedSet)) return;
      const k = String(item?.id || item?.regNo || item?.noReg || item?.nik || item?.nama || item?.name || '').trim();
      if (!k) return;
      if (!byKey.has(k)) {
        current.push(item);
        byKey.set(k, item);
        changed = true;
      } else {
        // Lengkapi foto/berkas yang hilang di data saat ini dari backup lengkap
        const targetItem = byKey.get(k);
        Object.keys(item || {}).forEach((field) => {
          const curVal = targetItem[field];
          const bakVal = item[field];
          if ((curVal === '' || curVal == null) && bakVal) {
            targetItem[field] = bakVal;
            changed = true;
          }
        });
      }
    });

    if (changed) {
      if (typeof window.filterAdminPPDB === 'function') {
        window.filterAdminPPDB(document.getElementById('admin-ppdb-filter')?.value || 'ALL');
      } else if (typeof window.renderPPDBAdminRows === 'function') {
        const tbody = document.getElementById('admin-ppdb-tbody');
        if (tbody) tbody.innerHTML = window.renderPPDBAdminRows('ALL');
      }
      if (typeof window.renderPPDB === 'function') window.renderPPDB();
    }
  }

  function restorePPDBFromLocal() {
    syncDeletedKeysFromIDB().then(() => {
      // Prioritas 1: pulihkan dari IndexedDB (memuat foto & berkas lengkap)
      loadPPDBBackupFromIDB()
        .then((idbData) => {
          console.info('[YB-BACKUP] Load IDB:', Array.isArray(idbData) ? idbData.length : 0, 'data');
          if (Array.isArray(idbData) && idbData.length) {
            mergeBackupIntoState(idbData);
            return;
          }
          purgeDeletedFromState();
          // Prioritas 2: fallback dari localStorage
          try {
            const raw = window.localStorage?.getItem(PPDB_BACKUP_KEY);
            if (!raw) return;
            mergeBackupIntoState(JSON.parse(raw));
          } catch (e) {
            console.error('[YB-BACKUP] Fallback localStorage error:', e);
          }
        })
        .catch((err) => {
          console.error('[YB-BACKUP] Load IDB error:', err);
          purgeDeletedFromState();
          try {
            const raw = window.localStorage?.getItem(PPDB_BACKUP_KEY);
            if (!raw) return;
            mergeBackupIntoState(JSON.parse(raw));
          } catch (_) {}
        });
    });
  }

  // Batas ukuran & kompresi otomatis untuk SEMUA berkas upload di formulir PPDB
  const MAX_DOC_BYTES = 1024 * 1024; // Maks 1 MB untuk file non-gambar (PDF, dll.)
  const MAX_IMAGE_DIM = 1280;        // Resolusi maks sisi terpanjang untuk foto/scan
  const IMAGE_QUALITY = 0.7;         // Kualitas JPEG hasil kompresi (~80-200 KB)

  function compressImageFile(file) {
    return new Promise((resolve) => {
      if (!file || !String(file.type || '').startsWith('image/')) {
        resolve(file);
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          try {
            let { width, height } = img;
            if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
              if (width > height) {
                height = Math.round((height * MAX_IMAGE_DIM) / width);
                width = MAX_IMAGE_DIM;
              } else {
                width = Math.round((width * MAX_IMAGE_DIM) / height);
                height = MAX_IMAGE_DIM;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  resolve(file);
                  return;
                }
                const outName = String(file.name || 'berkas.jpg').replace(/\.[^.]+$/, '') + '.jpg';
                const compressed = new File([blob], outName, { type: 'image/jpeg', lastModified: Date.now() });
                resolve(compressed.size < file.size ? compressed : file);
              },
              'image/jpeg',
              IMAGE_QUALITY
            );
          } catch (_) {
            resolve(file);
          }
        };
        img.onerror = () => resolve(file);
        img.src = ev.target.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  }

  function attachUploadSizeGuard() {
    document.addEventListener('change', async (ev) => {
      const input = ev.target;
      if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return;
      if (input.__ybProcessingUpload) return;
      const files = input.files;
      if (!files || !files.length) return;

      const inForm = input.closest('form, #ppdbModal, #ppdb-section, [id*="ppdb" i], [id*="daftar" i]');
      if (!inForm) return;

      const file = files[0];
      if (String(file.type || '').startsWith('image/')) {
        if (file.size <= 350 * 1024) return;
        const compressed = await compressImageFile(file);
        if (compressed && compressed.size < file.size && typeof DataTransfer !== 'undefined') {
          const dt = new DataTransfer();
          dt.items.add(compressed);
          input.__ybProcessingUpload = true;
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
          setTimeout(() => { input.__ybProcessingUpload = false; }, 100);
          showGuardWarning(
            `Berkas diperkecil otomatis (${Math.round(file.size / 1024)} KB → ${Math.round(compressed.size / 1024)} KB) agar tersimpan aman.`
          );
        }
      } else if (file.size > MAX_DOC_BYTES) {
        input.value = '';
        showGuardWarning(
          `Ukuran berkas maksimal 1 MB (${Math.round(file.size / 1024)} KB terlalu besar). Silakan perkecil file terlebih dahulu.`
        );
      }
    }, true);
  }

  function detectEmailFromStorage() {
    try {
      const lastSessionEmail = normalizeEmail(window.sessionStorage?.getItem('yabarro_active_email_v1'));
      if (lastSessionEmail) return lastSessionEmail;

      const sbRaw = window.localStorage?.getItem('yabarro_sb_auth_v1') || '';
      if (sbRaw) {
        const parsed = JSON.parse(sbRaw);
        const directEmail = normalizeEmail(parsed?.user?.email || parsed?.email);
        if (directEmail) return directEmail;

        const token = String(parsed?.access_token || '');
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          const tokenEmail = normalizeEmail(payload?.email);
          if (tokenEmail) return tokenEmail;
        }
      }

      const keys = Object.keys(window.localStorage || {});
      for (const k of keys) {
        if (!k.includes('auth') && !k.includes('supabase')) continue;
        const raw = window.localStorage.getItem(k) || '';
        const match = raw.match(/[a-zA-Z0-9._%+-]+@yabarro\.sch\.id/i);
        if (match) {
          const candidate = normalizeEmail(match[0]);
          if (PILOT_ACCOUNTS[candidate]) return candidate;
        }
      }
    } catch (_) {}
    return '';
  }

  function getActiveEmail() {
    const s = window.state;
    const candidates = [
      window.__YB_AUTH_EMAIL__,
      window.sessionStorage?.getItem('yabarro_active_email_v1'),
      s?.adminAuth?.email,
      s?.authUser?.email,
      s?.user?.email,
      detectEmailFromStorage()
    ];
    for (const c of candidates) {
      const norm = normalizeEmail(c);
      if (norm) return norm;
    }
    return '';
  }

  function getRoleSession() {
    try {
      const email = getActiveEmail();
      const resolved = resolveSession(email);
      if (window.state) {
        window.state.roleSession = resolved;
      }
      return resolved;
    } catch (_) {
      return { role: 'super_admin', unitScope: null, email: null };
    }
  }

  function isUnitAdmin() {
    const sess = getRoleSession();
    return Boolean(sess && sess.role === 'unit_admin' && sess.unitScope);
  }

  function showGuardWarning(message) {
    if (typeof window.showToast === 'function') {
      window.showToast(message, 'warning');
    }
  }

  const EMAIL_HISTORY_KEY = 'yabarro_login_email_history_v1';

  function getSavedLoginEmails() {
    try {
      const raw = window.localStorage?.getItem(EMAIL_HISTORY_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function saveLoginEmail(email) {
    const clean = normalizeEmail(email);
    if (!clean) return;
    try {
      const list = getSavedLoginEmails().filter((item) => item !== clean);
      list.unshift(clean);
      window.localStorage?.setItem(EMAIL_HISTORY_KEY, JSON.stringify(list.slice(0, 10)));
    } catch (_) {}
  }

  function attachEmailSuggestions(emailInput) {
    if (!emailInput) return;
    const listId = 'yb-login-email-history';
    let datalist = document.getElementById(listId);
    if (!datalist) {
      datalist = document.createElement('datalist');
      datalist.id = listId;
      document.body.appendChild(datalist);
    }
    datalist.innerHTML = '';
    getSavedLoginEmails().forEach((em) => {
      const opt = document.createElement('option');
      opt.value = em;
      datalist.appendChild(opt);
    });
    emailInput.setAttribute('list', listId);
    emailInput.setAttribute('autocomplete', 'off');
  }

  function clearAdminLoginForm() {
    const modal = document.getElementById('adminLoginModal');
    if (!modal) return;
    const form = modal.querySelector('form');
    if (form) {
      form.setAttribute('autocomplete', 'off');
    }
    modal.querySelectorAll('input[type="email"], input[type="text"], input[type="password"]').forEach((input) => {
      input.value = '';
      if (input.type === 'password') {
        input.setAttribute('autocomplete', 'new-password');
      } else {
        attachEmailSuggestions(input);
      }
    });
  }

  function lockSelectToUnit(selectEl, unitCode) {
    if (!selectEl) return;

    const hasOption = Array.from(selectEl.options || []).some(
      (opt) => opt.value === unitCode
    );

    if (!hasOption) {
      const opt = document.createElement('option');
      opt.value = unitCode;
      opt.textContent = unitCode;
      selectEl.appendChild(opt);
    }

    selectEl.value = unitCode;
    selectEl.disabled = true;
    selectEl.setAttribute('data-unit-locked', unitCode);
  }

  function lockAllPPDBUnitSelects(unitCode) {
    const adminContent = document.querySelector('#admin-content, #adminPortal, .admin-content') || document;
    const selects = adminContent.querySelectorAll('select');
    selects.forEach((sel) => {
      if (sel.getAttribute('data-unit-locked') === unitCode) return;
      const optionValues = Array.from(sel.options || []).map((o) => String(o.value || '').trim().toUpperCase());
      const looksLikeUnitSelect =
        optionValues.includes('MA') &&
        (optionValues.includes('MTS') || optionValues.includes('TK'));
      if (looksLikeUnitSelect) {
        lockSelectToUnit(sel, unitCode);
      }
    });
  }

  function filterFormulirManualBadges(unitCode) {
    const targetPrefix = String(unitCode || '').trim().toLowerCase() + ':';
    const knownPrefixes = ['tk:', 'mts:', 'ma:', 'ponpes:', 'diniyah:', 'lksa:', 'tpq:'];
    const candidates = document.querySelectorAll('#admin-content span, #admin-content a, #admin-content div, .badge');

    candidates.forEach((el) => {
      if (el.children.length > 2) return;
      const txt = (el.textContent || '').trim().toLowerCase();
      if (!txt || txt.length > 120) return;

      const matchedPrefix = knownPrefixes.find((p) => txt.startsWith(p));
      if (!matchedPrefix) return;

      if (matchedPrefix !== targetPrefix) {
        el.style.setProperty('display', 'none', 'important');
      } else {
        el.style.removeProperty('display');
      }
    });
  }

  function filterAdminRowsByUnit(unitCode) {
    const adminContent = document.querySelector('#admin-content, #adminPortal .admin-content');
    if (!adminContent) return;

    const target = String(unitCode || '').trim().toUpperCase();
    const otherUnits = ['TK', 'MTS', 'MA', 'PONPES', 'DINIYAH', 'LKSA', 'TPQ'].filter((u) => u !== target);

    const rows = adminContent.querySelectorAll('table tbody tr');
    rows.forEach((tr) => {
      const badges = Array.from(tr.querySelectorAll('.badge, span, td'));
      const matchedTarget = badges.some((el) => {
        const t = (el.textContent || '').trim().toUpperCase();
        return t === target || t.startsWith(target + ' ');
      });
      const matchedOther = otherUnits.some((u) =>
        badges.some((el) => {
          if (el.children.length > 0) return false;
          const t = (el.textContent || '').trim().toUpperCase();
          return t === u || t === `[${u}]`;
        })
      );

      if (matchedOther && !matchedTarget) {
        tr.style.setProperty('display', 'none', 'important');
      } else if (matchedTarget) {
        tr.style.removeProperty('display');
      }
    });

    const cards = adminContent.querySelectorAll('.card, [class*="col-"]');
    cards.forEach((card) => {
      if (card.querySelector('table, form, select')) return;
      if (card.classList.contains('card') === false && card.querySelectorAll('.card, img').length === 0) return;
      if (card.classList.contains('card') === false && card.querySelectorAll('img').length > 1) return;

      const badgeEls = Array.from(card.querySelectorAll('.badge, small, span, p, div'));
      const extractUnitMatch = (el) => {
        if (el.children.length > 0) return null;
        const raw = (el.textContent || '').trim().toUpperCase();
        if (!raw) return null;
        return raw.replace(/^UNIT\s*:\s*/i, '').replace(/[\[\]()]/g, '').trim();
      };

      const hasTarget = badgeEls.some((el) => {
        const t = extractUnitMatch(el);
        return t === target || (t && t.startsWith(target + ' '));
      });
      const hasOther = otherUnits.some((u) =>
        badgeEls.some((el) => {
          const t = extractUnitMatch(el);
          return t === u || (t && t.startsWith(u + ' '));
        })
      );

      const col = card.classList.contains('card') ? (card.closest('[class*="col-"]') || card) : card;
      if (hasOther && !hasTarget) {
        col.style.setProperty('display', 'none', 'important');
      } else if (hasTarget) {
        col.style.removeProperty('display');
      }
    });
  }

  function isAllowedMenuElement(el) {
    const onclickAttr = String(el.getAttribute('onclick') || '');
    const routeMatch = onclickAttr.match(/navigateAdmin\(\s*['"]([^'"]+)['"]/);
    if (routeMatch) {
      return ALLOWED_ROUTES.has(routeMatch[1]);
    }
    const text = String(el.textContent || '').trim().toLowerCase();
    return ALLOWED_KEYWORDS.some((kw) => text.includes(kw));
  }

  function filterSidebarMenus() {
    const sidebar =
      document.getElementById('admin-sidebar-menu') ||
      document.querySelector('#adminPortal .sidebar, #admin-portal .sidebar, aside.admin-sidebar, .admin-sidebar');
    if (!sidebar) return;

    const restrict = isUnitAdmin();
    const links = sidebar.querySelectorAll('a.nav-link, a[onclick*="navigateAdmin"], button[onclick*="navigateAdmin"]');
    links.forEach((el) => {
      if (!restrict || isAllowedMenuElement(el)) {
        el.style.removeProperty('display');
      } else {
        el.style.setProperty('display', 'none', 'important');
      }
    });
  }

  function applyUnitLocksAndMenuFilter() {
    if (!isUnitAdmin()) {
      filterSidebarMenus();
      return;
    }

    const unitCode = getRoleSession().unitScope;
    filterSidebarMenus();

    Object.keys(UNIT_SELECT_ROUTE_MAP).forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        lockSelectToUnit(el, unitCode);
      }
    });

    lockAllPPDBUnitSelects(unitCode);
    filterFormulirManualBadges(unitCode);
    filterAdminRowsByUnit(unitCode);

    const titleEl = document.getElementById('admin-page-title');
    if (titleEl && !titleEl.querySelector('[data-yb-unit-badge]')) {
      const badge = document.createElement('span');
      badge.setAttribute('data-yb-unit-badge', '1');
      badge.textContent = `Operator ${unitCode}`;
      badge.style.cssText =
        'margin-left:8px;padding:2px 8px;font-size:12px;border-radius:999px;background:#dcfce7;color:#166534;vertical-align:middle;';
      titleEl.appendChild(badge);
    }
  }

  function wrapFunction(name, wrapperFactory) {
    const fn = window[name];
    if (typeof fn !== 'function' || fn.__ybWrapped) return;
    const wrapped = wrapperFactory(fn);
    wrapped.__ybWrapped = true;
    window[name] = wrapped;
  }

  function installHooks() {
    wrapFunction('openAdminPortal', (orig) => {
      return function (...args) {
        try {
          const email = getActiveEmail();
          if (window.state) {
            window.state.roleSession = resolveSession(email);
            if (isUnitAdmin() && !ALLOWED_ROUTES.has(window.state.adminRoute)) {
              window.state.adminRoute = 'teachers_admin';
            }
          }
        } catch (_) {}

        const result = orig.apply(this, args);
        setTimeout(applyUnitLocksAndMenuFilter, 40);
        setTimeout(applyUnitLocksAndMenuFilter, 250);
        setTimeout(applyUnitLocksAndMenuFilter, 700);
        return result;
      };
    });

    wrapFunction('renderAdminMenu', (orig) => {
      return function (...args) {
        const result = orig.apply(this, args);
        setTimeout(applyUnitLocksAndMenuFilter, 10);
        return result;
      };
    });

    wrapFunction('navigateAdmin', (orig) => {
      return function (route, ...rest) {
        if (isUnitAdmin() && !ALLOWED_ROUTES.has(route)) {
          showGuardWarning('Akses dibatasi. Operator lembaga hanya dapat membuka 6 menu lembaga.');
          return orig.call(this, 'teachers_admin', ...rest);
        }
        const result = orig.call(this, route, ...rest);
        setTimeout(applyUnitLocksAndMenuFilter, 40);
        return result;
      };
    });

    wrapFunction('filterAdminPPDB', (orig) => {
      return function (unitFilter, ...rest) {
        const effective = isUnitAdmin() ? getRoleSession().unitScope : unitFilter;
        return orig.call(this, effective, ...rest);
      };
    });

    wrapFunction('filterBukuInduk', (orig) => {
      return function (...args) {
        if (isUnitAdmin()) {
          const el = document.getElementById('bi-unit-filter');
          if (el) lockSelectToUnit(el, getRoleSession().unitScope);
        }
        return orig.apply(this, args);
      };
    });

    // Hapus otomatis di Buku Induk Siswa saat data dihapus dari Verifikasi PPDB
    function syncDeletePPDBToBukuInduk(deletedItem) {
      try {
        const s = window.state;
        if (!s || !deletedItem) return;

        const targetId = String(deletedItem.id || '').trim();
        const targetReg = String(deletedItem.regNo || deletedItem.noReg || deletedItem.reg_no || '').trim().toLowerCase();
        const targetNik = String(deletedItem.nik || '').trim();
        const targetName = String(deletedItem.nama || deletedItem.name || '').trim().toLowerCase();
        const targetUnit = String(deletedItem.unit || '').trim().toUpperCase();

        const bukuKeys = ['bukuInduk', 'buku_induk', 'students', 'studentRecords'];
        let removedCount = 0;

        bukuKeys.forEach((key) => {
          if (!Array.isArray(s[key])) return;
          const before = s[key].length;
          s[key] = s[key].filter((row) => {
            if (!row) return false;
            const rPpdbId = String(row.ppdbId || row.ppdb_id || row.sourceId || '').trim();
            const rReg = String(row.regNo || row.noReg || row.reg_no || '').trim().toLowerCase();
            const rNik = String(row.nik || '').trim();
            const rName = String(row.nama || row.name || '').trim().toLowerCase();
            const rUnit = String(row.unit || '').trim().toUpperCase();

            const matchById = targetId && (rPpdbId === targetId || String(row.id || '').trim() === targetId);
            const matchByReg = targetReg && rReg === targetReg;
            const matchByNik = targetNik && rNik === targetNik;
            const matchByNameUnit = targetName && rName === targetName && (!targetUnit || !rUnit || rUnit === targetUnit);

            return !(matchById || matchByReg || matchByNik || matchByNameUnit);
          });
          removedCount += before - s[key].length;
        });

        // Perbarui backup lokal (IndexedDB + localStorage) & tampilan
        backupPPDBToLocal();
        if (typeof window.saveStateToStorage === 'function') window.saveStateToStorage();
        if (typeof window.saveState === 'function') window.saveState();
        if (typeof window.persistState === 'function') window.persistState();
        if (typeof window.filterBukuInduk === 'function') window.filterBukuInduk();
        if (typeof window.renderBukuIndukRows === 'function') {
          const biTbody = document.getElementById('bi-tbody');
          if (biTbody) biTbody.innerHTML = window.renderBukuIndukRows('ALL', '');
        }
        if (typeof window.syncToSupabase === 'function') window.syncToSupabase(true);

        if (removedCount > 0) {
          console.info('[YB-SYNC-DELETE] Dihapus dari Buku Induk:', removedCount, 'data');
        }
      } catch (err) {
        console.error('[YB-SYNC-DELETE] Error:', err);
      }
    }

    ['deletePPDB', 'deletePPDBItem', 'removePPDB', 'hapusPPDB'].forEach((fnName) => {
      wrapFunction(fnName, (orig) => {
        return function (idOrIdx, ...rest) {
          let candidate = null;
          const arr = getPPDBArray();
          if (arr && arr.length) {
            candidate =
              arr.find((item) => String(item?.id || '') === String(idOrIdx)) ||
              (typeof idOrIdx === 'number' ? arr[idOrIdx] : null);
          }
          if (candidate) {
            recordDeletedPPDBItem(candidate);
          }

          const result = orig.call(this, idOrIdx, ...rest);

          setTimeout(() => {
            if (candidate) {
              recordDeletedPPDBItem(candidate);
              syncDeletePPDBToBukuInduk(candidate);
            } else {
              backupPPDBToLocal();
            }
          }, 120);

          return result;
        };
      });
    });

    // Helper: format nilai untuk CSV agar aman dibuka di Excel
    function escapeCSV(val) {
      const s = String(val == null ? '' : val).replace(/"/g, '""');
      return `"${s}"`;
    }

    function getFilteredPPDBForExport() {
      const arr = getPPDBArray() || [];
      if (isUnitAdmin()) {
        const unitCode = String(getRoleSession().unitScope || '').toUpperCase();
        return arr.filter((item) => String(item?.unit || '').toUpperCase() === unitCode);
      }
      return arr;
    }

    function isLikelyFileField(key, val) {
      if (typeof val === 'string' && val.startsWith('data:')) return true;
      return /foto|photo|ijazah|akta|kk|kip|pkh|berkas|lampiran|scan|file/i.test(key);
    }

    function formatFieldLabel(key) {
      return String(key || '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (m) => m.toUpperCase());
    }

    function buildRekapRows(list) {
      const headers = ['No', 'No Reg', 'Unit', 'Nama Lengkap', 'NIK', 'NISN', 'JK', 'Tempat Lahir', 'Tanggal Lahir', 'No HP/WA', 'Alamat', 'Asal Sekolah', 'Nama Ayah', 'Nama Ibu', 'Status'];
      const rows = list.map((item, idx) => [
        idx + 1,
        item.regNo || item.noReg || item.reg_no || item.id || '',
        item.unit || '',
        item.nama || item.name || item.namaLengkap || '',
        item.nik || '',
        item.nisn || '',
        item.jk || item.jenisKelamin || '',
        item.tempatLahir || '',
        item.tanggalLahir || item.tglLahir || '',
        item.hp || item.noHp || item.telepon || item.wa || '',
        item.alamat || '',
        item.asalSekolah || '',
        item.namaAyah || item.ayah || '',
        item.namaIbu || item.ibu || '',
        item.status || 'Menunggu'
      ]);
      return { headers, rows };
    }

    function ensurePreviewModal() {
      let modal = document.getElementById('yb-ppdb-preview-modal');
      if (modal) return modal;

      modal = document.createElement('div');
      modal.id = 'yb-ppdb-preview-modal';
      modal.style.cssText =
        'position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(15,23,42,0.6);padding:16px;';
      modal.innerHTML = `
        <div style="background:#fff;color:#0f172a;width:100%;max-width:920px;max-height:90vh;border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.3);">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
            <strong id="yb-preview-title" style="font-size:15px;">Preview Dokumen PPDB</strong>
            <button type="button" id="yb-preview-close" style="border:none;background:#e2e8f0;color:#0f172a;border-radius:6px;padding:4px 10px;cursor:pointer;font-weight:600;">Tutup</button>
          </div>
          <div id="yb-preview-body" style="padding:18px;overflow:auto;flex:1;font-size:13px;"></div>
          <div style="display:flex;gap:10px;justify-content:flex-end;padding:12px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;">
            <button type="button" id="yb-preview-cancel" style="padding:8px 14px;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;cursor:pointer;">Batal</button>
            <button type="button" id="yb-preview-action" style="padding:8px 16px;border:none;background:#166534;color:#fff;border-radius:6px;cursor:pointer;font-weight:600;">Download / Cetak</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const closeModal = () => {
        modal.style.display = 'none';
        modal.__onAction = null;
      };
      modal.querySelector('#yb-preview-close').addEventListener('click', closeModal);
      modal.querySelector('#yb-preview-cancel').addEventListener('click', closeModal);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
      modal.querySelector('#yb-preview-action').addEventListener('click', () => {
        if (typeof modal.__onAction === 'function') {
          modal.__onAction();
        }
      });
      return modal;
    }

    function openPPDBPreviewModal({ title, bodyHtml, actionLabel, onAction }) {
      const modal = ensurePreviewModal();
      modal.querySelector('#yb-preview-title').textContent = title;
      modal.querySelector('#yb-preview-body').innerHTML = bodyHtml;
      const actionBtn = modal.querySelector('#yb-preview-action');
      actionBtn.textContent = actionLabel || 'Download';
      modal.__onAction = onAction;
      modal.style.display = 'flex';
    }

    // Helper: cetak / simpan PDF langsung dari modal preview (dengan fallback iframe jika popup diblokir)
    function printFormHtmlWithFallback(nama, formHtml) {
      const docContent = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Formulir PPDB - ${nama}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 13px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;text-align:right;">
    <button onclick="window.print()" style="padding:8px 14px;background:#166534;color:#fff;border:none;border-radius:6px;cursor:pointer;">Cetak / Simpan PDF</button>
  </div>
  ${formHtml}
</body>
</html>`;

      try {
        const win = window.open('', '_blank', 'width=850,height=950');
        if (win && win.document) {
          win.document.open();
          win.document.write(docContent);
          win.document.close();
          win.focus();
          return;
        }
      } catch (_) {}

      // Fallback iframe tersembunyi bila popup diblokir browser
      let iframe = document.getElementById('yb-ppdb-print-frame');
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'yb-ppdb-print-frame';
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
        document.body.appendChild(iframe);
      }
      const idoc = iframe.contentWindow && iframe.contentWindow.document;
      if (idoc) {
        idoc.open();
        idoc.write(docContent);
        idoc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          } catch (_) {
            window.print();
          }
        }, 200);
      } else {
        window.print();
      }
    }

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

    // Preview Formulir PPDB sesuai isian formulir online (tidak langsung cetak; cetak/PDF setelah klik tombol di preview)
    window.__YB_DOWNLOAD_PPDB_FORM__ = function (idOrItem) {
      try {
        const list = getPPDBArray() || [];
        const item =
          (idOrItem && typeof idOrItem === 'object')
            ? idOrItem
            : list.find((r) => String(r?.id || '') === String(idOrItem) || String(r?.regNo || r?.noReg || '') === String(idOrItem)) ||
              list[Number(idOrItem)] ||
              null;

        if (!item) {
          showGuardWarning('Data pendaftar tidak ditemukan.');
          return;
        }

        const fieldRows = [];
        let fotoHtml = '';
        Object.keys(item).forEach((k) => {
          const val = item[k];
          if (val == null || val === '' || typeof val === 'object') return;
          if (isLikelyFileField(k, val)) {
            if (typeof val === 'string' && val.startsWith('data:image/') && /foto|photo/i.test(k) && !fotoHtml) {
              fotoHtml = `<img src="${val}" alt="Foto" style="width:90px;height:120px;object-fit:cover;border:1px solid #cbd5e1;border-radius:4px;" />`;
            } else {
              fieldRows.push(`<tr><th style="border:1px solid #cbd5e1;padding:7px 10px;width:34%;background:#f8fafc;text-align:left;">${formatFieldLabel(k)}</th><td style="border:1px solid #cbd5e1;padding:7px 10px;">${typeof val === 'string' && val.startsWith('data:') ? 'Terlampir' : String(val)}</td></tr>`);
            }
            return;
          }
          fieldRows.push(`<tr><th style="border:1px solid #cbd5e1;padding:7px 10px;width:34%;background:#f8fafc;text-align:left;">${formatFieldLabel(k)}</th><td style="border:1px solid #cbd5e1;padding:7px 10px;">${String(val)}</td></tr>`);
        });

        const nama = item.nama || item.name || item.namaLengkap || 'Pendaftar';
        const unit = item.unit || '-';
        const formHtml = `
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #166534;padding-bottom:12px;margin-bottom:16px;">
            <div>
              <h3 style="margin:0 0 4px;color:#166534;font-size:17px;">FORMULIR PENDAFTARAN PPDB ONLINE</h3>
              <div>YAYASAN YA-BARRO &bull; Unit: <strong>${unit}</strong></div>
            </div>
            <div>${fotoHtml}</div>
          </div>
          <table style="width:100%;border-collapse:collapse;">${fieldRows.join('')}</table>
          <div style="margin-top:28px;display:flex;justify-content:flex-end;text-align:center;">
            <div>
              <div>Panitia PPDB / Orang Tua,</div>
              <br /><br /><br />
              <div>( ${nama} )</div>
            </div>
          </div>
        `;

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

    wrapFunction('logoutAdmin', (orig) => {
      return function (...args) {
        const result = orig.apply(this, args);
        window.__YB_AUTH_EMAIL__ = '';
        try { window.sessionStorage?.removeItem('yabarro_active_email_v1'); } catch (_) {}
        if (window.state) {
          window.state.roleSession = { role: 'super_admin', unitScope: null, email: null };
        }
        clearAdminLoginForm();
        setTimeout(clearAdminLoginForm, 100);
        return result;
      };
    });
  }

  const observer = new MutationObserver(() => {
    if (isUnitAdmin()) {
      applyUnitLocksAndMenuFilter();
    }
  });

  function start() {
    installHooks();
    attachUploadSizeGuard();
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('submit', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('#adminLoginModal')) {
        const emailEl = ev.target.querySelector('input[type="email"], input[type="text"]');
        if (emailEl && emailEl.value) {
          const cleanEmail = normalizeEmail(emailEl.value);
          window.__YB_AUTH_EMAIL__ = cleanEmail;
          try { window.sessionStorage?.setItem('yabarro_active_email_v1', cleanEmail); } catch (_) {}
          saveLoginEmail(cleanEmail);
        }
        setTimeout(applyUnitLocksAndMenuFilter, 150);
        setTimeout(applyUnitLocksAndMenuFilter, 400);
        setTimeout(applyUnitLocksAndMenuFilter, 900);
        return;
      }

      const formText = String(ev.target?.id || '') + ' ' + String(ev.target?.getAttribute?.('onsubmit') || '');
      if (/ppdb|daftar|registr/i.test(formText)) {
        const triggerPersist = () => {
          try {
            backupPPDBToLocal();
            if (typeof window.saveState === 'function') window.saveState();
            if (typeof window.persistState === 'function') window.persistState();
            if (typeof window.syncToSupabase === 'function') window.syncToSupabase(true);
            else if (typeof window.pushToSupabase === 'function') window.pushToSupabase(true);
            else if (typeof window.syncCloud === 'function') window.syncCloud(true);
            else if (typeof window.syncToCloud === 'function') window.syncToCloud(true);
            else if (typeof window.manualSync === 'function') window.manualSync(true);
          } catch (_) {}
        };
        setTimeout(triggerPersist, 250);
        setTimeout(triggerPersist, 1200);
        setTimeout(triggerPersist, 2500);
      }
    }, true);

    document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button, input[type="submit"]') : null;
      if (!btn) return;
      const label = String(btn.textContent || btn.value || '').toLowerCase();
      if (/kirim.*ppdb|daftar sekarang|kirim pendaftaran|simpan pendaftaran/.test(label)) {
        setTimeout(() => {
          backupPPDBToLocal();
          try {
            if (typeof window.syncToSupabase === 'function') window.syncToSupabase(true);
            else if (typeof window.syncCloud === 'function') window.syncCloud(true);
            else if (typeof window.syncToCloud === 'function') window.syncToCloud(true);
          } catch (_) {}
        }, 400);
        setTimeout(backupPPDBToLocal, 1800);
        return;
      }

      // Tangkap tombol Hapus di baris tabel Verifikasi PPDB jika tidak memanggil wrapper langsung
      if (/hapus|delete|tolak|batal/.test(label)) {
        const inPPDB = btn.closest('#admin-content, #adminPortal, .admin-content');
        const row = btn.closest('tr');
        if (inPPDB && row) {
          const list = getPPDBArray() || [];
          const rowText = String(row.textContent || '').toLowerCase();
          const matched = list.find((item) => {
            const reg = String(item?.regNo || item?.noReg || item?.id || '').toLowerCase();
            const nm = String(item?.nama || item?.name || '').toLowerCase();
            return (reg && rowText.includes(reg)) || (nm && nm.length > 2 && rowText.includes(nm));
          });
          if (matched) {
            recordDeletedPPDBItem(matched);
            setTimeout(() => syncDeletePPDBToBukuInduk(matched), 180);
          }
        }
      }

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

        if (/rekap|excel|csv|semua/.test(rawHint) || (!isTableRow && !/formulir|pdf|cetak|print/.test(rawHint))) {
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

    // Helper cepat untuk cek tombol PDF/Download di Verifikasi PPDB via Console
    window.__YB_LIST_PPDB_BUTTONS__ = function () {
      return Array.from(document.querySelectorAll('button, a, [role="button"]'))
        .filter((el) => /pdf|download|unduh|rekap|cetak|print|formulir|form/i.test(el.outerHTML))
        .map((el) => ({
          tag: el.tagName,
          text: (el.textContent || '').trim(),
          onclick: el.getAttribute('onclick') || '',
          id: el.id || '',
          className: el.className || ''
        }));
    };

    // Tangkap pemanggilan fungsi export/PDF bawaan halaman (jika ada) agar tetap memunculkan preview
    ['exportPPDBPDF', 'downloadPPDBPDF', 'printPPDBForm', 'printPPDB', 'cetakPPDB', 'exportPPDB', 'exportPPDBCSV'].forEach((fnName) => {
      wrapFunction(fnName, (orig) => {
        return function (arg, ...rest) {
          try {
            if (/rekap|export|csv/i.test(fnName) && !arg) {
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

    // Pulihkan dari IndexedDB (memuat foto, ijazah, akta, KK, & semua berkas lengkap)
    setTimeout(restorePPDBFromLocal, 400);
    setTimeout(restorePPDBFromLocal, 1200);
    setTimeout(restorePPDBFromLocal, 2500);
    setTimeout(restorePPDBFromLocal, 4500);

    // Simpan otomatis saat tab ditutup/di-refresh (F5)
    window.addEventListener('beforeunload', () => {
      backupPPDBToLocal();
    });

    // Tampilkan info ukuran file & peringatan jika terlalu besar (> 1 MB) pada semua upload berkas
    const MAX_UPLOAD_BYTES = 1 * 1024 * 1024;
    function formatFileSize(bytes) {
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    document.addEventListener('change', (ev) => {
      const input = ev.target;
      if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return;

      const file = input.files && input.files[0];
      let note = input.parentElement?.querySelector('.yb-file-size-note');
      if (!file) {
        if (note) note.remove();
        return;
      }

      if (!note) {
        note = document.createElement('small');
        note.className = 'yb-file-size-note';
        note.style.cssText = 'display:block;margin-top:4px;font-weight:600;';
        input.insertAdjacentElement('afterend', note);
      }

      const sizeText = formatFileSize(file.size);
      if (file.size > MAX_UPLOAD_BYTES) {
        note.style.color = '#dc2626';
        note.textContent = `⚠ Ukuran file: ${sizeText} (Terlalu besar! Maksimal disarankan 1 MB agar data tidak hilang saat refresh)`;
        showGuardWarning(`File "${file.name}" berukuran ${sizeText}. Sebaiknya di bawah 1 MB agar tersimpan aman.`);
      } else {
        note.style.color = '#16a34a';
        note.textContent = `✓ Ukuran file: ${sizeText} (Aman)`;
      }
    }, true);

    document.addEventListener('show.bs.modal', (ev) => {
      if (ev.target && ev.target.id === 'adminLoginModal') {
        clearAdminLoginForm();
      }
    }, true);
    setTimeout(clearAdminLoginForm, 150);
    setTimeout(applyUnitLocksAndMenuFilter, 100);
    setTimeout(applyUnitLocksAndMenuFilter, 600);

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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
