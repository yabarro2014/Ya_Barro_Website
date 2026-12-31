// Backup & pulihkan otomatis data PPDB (termasuk foto/berkas) via IndexedDB
    // dengan fallback localStorage agar tidak hilang saat F5
    const PPDB_BACKUP_KEY = 'yabarro_ppdb_local_backup_v1';
    const PPDB_IDB_NAME = 'yabarro_ppdb_backup_db_v1';
    const PPDB_IDB_STORE = 'ppdb_store';
    const PPDB_IDB_KEY = 'latest_ppdb';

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

    function getPPDBArray() {
      const s = window.state;
      if (!s) return null;
      if (Array.isArray(s.ppdb)) return s.ppdb;
      if (Array.isArray(s.ppdbList)) return s.ppdbList;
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
        const arr = getPPDBArray();
        if (!arr || !arr.length) return;
        // Simpan versi lengkap (termasuk foto & berkas) ke IndexedDB
        savePPDBBackupToIDB(arr).catch(() => {});
        // Simpan versi ringan ke localStorage sebagai cadangan kedua
        const lightArr = stripHeavyBase64(arr);
        window.localStorage?.setItem(PPDB_BACKUP_KEY, JSON.stringify(lightArr));
      } catch (_) {}
    }

    function mergeBackupIntoState(backup) {
      if (!Array.isArray(backup) || !backup.length) return;
      const s = window.state;
      if (!s) return;
      const targetKey = Array.isArray(s.ppdb)
        ? 'ppdb'
        : Array.isArray(s.ppdbList)
          ? 'ppdbList'
          : Array.isArray(s.registrations)
            ? 'registrations'
            : null;
      if (!targetKey) return;

      const current = s[targetKey];
      const byKey = new Map();
      current.forEach((item) => {
        const k = String(item?.id || item?.regNo || item?.noReg || item?.nik || item?.nama || '').trim();
        if (k) byKey.set(k, item);
      });

      let changed = 0;
      backup.forEach((item) => {
        const k = String(item?.id || item?.regNo || item?.noReg || item?.nik || item?.nama || '').trim();
        if (!k) return;
        if (!byKey.has(k)) {
          current.push(item);
          byKey.set(k, item);
          changed++;
        } else {
          // Lengkapi foto/berkas yang hilang di data saat ini dari backup lengkap
          const targetItem = byKey.get(k);
          Object.keys(item || {}).forEach((field) => {
            const curVal = targetItem[field];
            const bakVal = item[field];
            if ((curVal === '' || curVal == null) && bakVal) {
              targetItem[field] = bakVal;
              changed++;
            }
          });
        }
      });

      if (changed > 0 && typeof window.renderPPDBAdminRows === 'function') {
        window.renderPPDBAdminRows();
      }
    }

    function restorePPDBFromLocal() {
      // Prioritas 1: pulihkan dari IndexedDB (memuat foto & berkas lengkap)
      loadPPDBBackupFromIDB()
        .then((idbData) => {
          if (Array.isArray(idbData) && idbData.length) {
            mergeBackupIntoState(idbData);
            return;
          }
          // Prioritas 2: fallback dari localStorage
          try {
            const raw = window.localStorage?.getItem(PPDB_BACKUP_KEY);
            if (!raw) return;
            mergeBackupIntoState(JSON.parse(raw));
          } catch (_) {}
        })
        .catch(() => {
          try {
            const raw = window.localStorage?.getItem(PPDB_BACKUP_KEY);
            if (!raw) return;
            mergeBackupIntoState(JSON.parse(raw));
          } catch (_) {}
        });
    }
    return { role: 'super_admin', unitScope: null, email: key || null };
  }

  function detectEmailFromStorage() {
    try {
      // Prioritas: sesi Supabase Auth milik WIBSIRE V3.html
      const sbRaw = window.localStorage?.getItem('yabarro_sb_auth_v1') || '';
      if (sbRaw) {
        const parsed = JSON.parse(sbRaw);
        const directEmail = normalizeEmail(parsed?.user?.email || parsed?.email);
        if (directEmail) return directEmail;

        const token = String(parsed?.access_token || '');
        const parts = token.split('.');
        if (parts.length === 3) {
          const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
          const payload = JSON.parse(payloadJson);
          const jwtEmail = normalizeEmail(payload?.email);
          if (jwtEmail) return jwtEmail;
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
      s?.adminAuth?.email,
      s?.authUser?.email,
      s?.user?.email,
      window.__YB_AUTH_EMAIL__,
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

    const changed = selectEl.value !== unitCode;
    selectEl.value = unitCode;
    selectEl.disabled = true;
    selectEl.setAttribute('data-unit-locked', unitCode);
  }

  // Kunci semua dropdown lembaga di dalam area Verifikasi PPDB
  // (termasuk Pengaturan Arsip NIM & Upload Formulir Manual Khusus per Lembaga)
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

  // Sembunyikan badge/chip file formulir manual milik lembaga lain (misal "MTs: ...", "MA: ...")
  function filterFormulirManualBadges(unitCode) {
    const targetPrefix = String(unitCode || '').trim().toLowerCase() + ':';
    const knownPrefixes = ['tk:', 'mts:', 'ma:', 'ponpes:', 'diniyah:', 'lksa:', 'tpq:'];
    const candidates = document.querySelectorAll('#admin-content span, #admin-content a, #admin-content div, .badge');

    candidates.forEach((el) => {
      // Hanya cek elemen daun / chip kecil agar tidak menyembunyikan kontainer besar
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

  // Deteksi apakah sebuah baris tabel / kartu mengandung badge unit milik lembaga lain
  function filterAdminRowsByUnit(unitCode) {
    const adminContent = document.querySelector('#admin-content, #adminPortal .admin-content');
    if (!adminContent) return;

    const target = String(unitCode || '').trim().toUpperCase();
    const otherUnits = ['TK', 'MTS', 'MA', 'PONPES', 'DINIYAH', 'LKSA', 'TPQ'].filter((u) => u !== target);

    // 1. Saring baris tabel (Berkas & SK Guru, Berita, Galeri, Guru, PPDB, Buku Induk)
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

    // 2. Saring kartu grid (misal Galeri & Berita bila memakai card / kolom gambar)
    const cards = adminContent.querySelectorAll('.card, [class*="col-"]');
    cards.forEach((card) => {
      // Abaikan kontainer besar yang membungkus form, tabel, atau banyak kolom lain
      if (card.querySelector('table, form, select')) return;
      if (card.classList.contains('card') === false && card.querySelectorAll('.card, img').length === 0) return;
      if (card.classList.contains('card') === false && card.querySelectorAll('img').length > 1) return;

      const badgeEls = Array.from(card.querySelectorAll('.badge, small, span, p, div'));
      const extractUnitMatch = (el) => {
        if (el.children.length > 0) return null;
        const raw = (el.textContent || '').trim().toUpperCase();
        if (!raw) return null;
        const normalized = raw.replace(/^UNIT\s*:\s*/i, '').replace(/[\[\]()]/g, '').trim();
        return normalized;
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

    const unitRestricted = isUnitAdmin();
    const links = sidebar.querySelectorAll('a.nav-link, a[onclick*="navigateAdmin"], button[onclick*="navigateAdmin"]');
    links.forEach((el) => {
      if (!unitRestricted) {
        el.style.removeProperty('display');
        return;
      }
      if (isAllowedMenuElement(el)) {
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
        let targetRoute = route;
        if (isUnitAdmin() && !ALLOWED_ROUTES.has(route)) {
          targetRoute = 'teachers_admin';
          showGuardWarning(
            `Menu tersebut khusus Admin Inti Yayasan. Anda dikunci di lembaga ${getRoleSession().unitScope}.`
          );
        }
        const result = orig.call(this, targetRoute, ...rest);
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

    wrapFunction('logoutAdmin', (orig) => {
      return function (...args) {
        const result = orig.apply(this, args);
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
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('submit', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('#adminLoginModal')) {
        const emailEl = ev.target.querySelector('input[type="email"], input[type="text"]');
        if (emailEl && emailEl.value) {
          saveLoginEmail(emailEl.value);
        }
        setTimeout(applyUnitLocksAndMenuFilter, 300);
        setTimeout(applyUnitLocksAndMenuFilter, 900);
        return;
      }

      // Pastikan pendaftaran PPDB online langsung tersimpan & ter-sync agar tidak hilang saat F5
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
      }
    }, true);

    // Backup & pulihkan otomatis data PPDB dari localStorage agar tidak hilang saat F5
    const PPDB_BACKUP_KEY = 'yabarro_ppdb_local_backup_v1';

    function getPPDBArray() {
      const s = window.state;
      if (!s) return null;
      if (Array.isArray(s.ppdb)) return s.ppdb;
      if (Array.isArray(s.ppdbList)) return s.ppdbList;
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
        const arr = getPPDBArray();
        if (!arr || !arr.length) return;
        const lightArr = stripHeavyBase64(arr);
        window.localStorage?.setItem(PPDB_BACKUP_KEY, JSON.stringify(lightArr));
      } catch (_) {}
    }

    function restorePPDBFromLocal() {
      try {
        const raw = window.localStorage?.getItem(PPDB_BACKUP_KEY);
        if (!raw) return;
        const backup = JSON.parse(raw);
        if (!Array.isArray(backup) || !backup.length) return;

        const s = window.state;
        if (!s) return;
        const targetKey = Array.isArray(s.ppdb)
          ? 'ppdb'
          : Array.isArray(s.ppdbList)
            ? 'ppdbList'
            : Array.isArray(s.registrations)
              ? 'registrations'
              : null;
        if (!targetKey) return;

        const current = s[targetKey];
        const existingKeys = new Set(
          current.map((item) => String(item?.id || item?.regNo || item?.noReg || item?.nik || item?.nama || '').trim())
        );

        let added = 0;
        backup.forEach((item) => {
          const k = String(item?.id || item?.regNo || item?.noReg || item?.nik || item?.nama || '').trim();
          if (k && !existingKeys.has(k)) {
            current.push(item);
            existingKeys.add(k);
            added++;
          }
        });

        if (added > 0 && typeof window.renderPPDBAdminRows === 'function') {
          window.renderPPDBAdminRows();
        }
      } catch (_) {}
    }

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
      }
    }, true);

    setTimeout(restorePPDBFromLocal, 800);
    setTimeout(restorePPDBFromLocal, 2200);
    document.addEventListener('show.bs.modal', (ev) => {
      if (ev.target && ev.target.id === 'adminLoginModal') {
        clearAdminLoginForm();
      }
    }, true);
    setTimeout(clearAdminLoginForm, 150);
    setTimeout(applyUnitLocksAndMenuFilter, 100);
    setTimeout(applyUnitLocksAndMenuFilter, 600);

    // Expose status singkat untuk cek cepat di Console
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
