// ... existing code ...
  const EMAIL_HISTORY_KEY = 'yabarro_login_email_history_v1';
  const ACTIVE_EMAIL_KEY = 'yabarro_active_email_v1';
  const ACTIVE_ROLE_KEY = 'yabarro_active_role_session_v1';

  function saveActiveAuthSession(email, sessionObj) {
    const clean = normalizeEmail(email);
    try {
      if (clean) {
        window.sessionStorage?.setItem(ACTIVE_EMAIL_KEY, clean);
        window.localStorage?.setItem(ACTIVE_EMAIL_KEY, clean);
      }
      if (sessionObj && typeof sessionObj === 'object') {
        window.localStorage?.setItem(ACTIVE_ROLE_KEY, JSON.stringify(sessionObj));
      }
    } catch (_) {}
  }

  function clearActiveAuthSession() {
    window.__YB_AUTH_EMAIL__ = '';
    try {
      window.sessionStorage?.removeItem(ACTIVE_EMAIL_KEY);
      window.localStorage?.removeItem(ACTIVE_EMAIL_KEY);
      window.localStorage?.removeItem(ACTIVE_ROLE_KEY);
    } catch (_) {}
  }

  function getSavedLoginEmails() {
// ... existing code ...
  function detectEmailFromStorage() {
    try {
      const lastSessionEmail = normalizeEmail(
        window.sessionStorage?.getItem(ACTIVE_EMAIL_KEY) ||
        window.localStorage?.getItem(ACTIVE_EMAIL_KEY)
      );
      if (lastSessionEmail) return lastSessionEmail;

      const sbRaw = window.localStorage?.getItem('yabarro_sb_auth_v1') || '';
// ... existing code ...
  function getActiveEmail() {
    const s = window.state;
    const candidates = [
      window.__YB_AUTH_EMAIL__,
      window.sessionStorage?.getItem(ACTIVE_EMAIL_KEY),
      window.localStorage?.getItem(ACTIVE_EMAIL_KEY),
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
      if (!email) {
        const savedRaw = window.localStorage?.getItem(ACTIVE_ROLE_KEY);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          if (parsed && parsed.role === 'unit_admin' && parsed.unitScope) {
            if (window.state) window.state.roleSession = parsed;
            return parsed;
          }
        }
      }
      if (window.state) {
        window.state.roleSession = resolved;
      }
      return resolved;
    } catch (_) {
      return { role: 'super_admin', unitScope: null, email: null };
    }
  }
// ... existing code ...
  function filterSidebarMenus() {
    const sidebar =
      document.getElementById('admin-sidebar-menu') ||
      document.querySelector('#adminPortal .sidebar, #admin-portal .sidebar, aside.admin-sidebar, .admin-sidebar');
    if (!sidebar) return;

    const restrict = isUnitAdmin();
    const links = sidebar.querySelectorAll('a.nav-link, a, button');
    links.forEach((el) => {
      if (el.closest('form') || /logout/i.test(el.textContent || '')) return;
      const isMenuItem =
        el.classList.contains('nav-link') ||
        el.hasAttribute('onclick') ||
        el.closest('#admin-sidebar-menu');
      if (!isMenuItem) return;

      if (!restrict || isAllowedMenuElement(el)) {
        el.style.removeProperty('display');
      } else {
        el.style.setProperty('display', 'none', 'important');
      }
    });
  }
// ... existing code ...
    wrapFunction('logoutAdmin', (orig) => {
      return function (...args) {
        const result = orig.apply(this, args);
        clearActiveAuthSession();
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
          const resolved = resolveSession(cleanEmail);
          saveActiveAuthSession(cleanEmail, resolved);
          saveLoginEmail(cleanEmail);
        }
        setTimeout(applyUnitLocksAndMenuFilter, 150);
        setTimeout(applyUnitLocksAndMenuFilter, 400);
        setTimeout(applyUnitLocksAndMenuFilter, 900);
        return;
      }
// ... existing code ...
```eof

Saya menambahkan penyimpanan cadangan sesi operator lembaga (`yabarro_active_email_v1` dan `yabarro_active_role_session_v1`) serta memperketat penyaringan menu sidebar di `js/unit-role-guard.js` agar pembatasan 6 menu lembaga tetap konsisten di semua browser. Jika setelah login di browser lain masih sempat berkedip menampilkan semua menu, beri tahu saja agar kita cek urutan panggil `renderAdminMenu()`.
