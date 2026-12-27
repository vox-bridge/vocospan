(function () {
  const languages = [['en','English'], ['de','Deutsch'], ['es','Español'], ['fr','Français'], ['ja','日本語']];
  const rows = new Map((window.VoxLanguageStrings || []).map(row => [row[0], row]));
  const originals = new WeakMap();
  const attributes = new WeakMap();
  const storageKey = 'vocospan-website-language';
  let language = 'en';
  let profileReady = false;
  let syncing = Promise.resolve();
  function saveLanguage(code) {
    if (!profileReady || !window.apiFetch) return;
    syncing = syncing.catch(() => {}).then(() => window.apiFetch('/profile', {
      method: 'PATCH', body: JSON.stringify({ websiteLanguage: code })
    })).catch(() => {});
  }
  async function loadProfileLanguage() {
    if (window.parent !== window || !window.apiFetch || !window.currentUser || profileReady) return;
    const before = language;
    try {
      const { user } = await window.apiFetch('/profile');
      profileReady = true;
      let pending = null;
      try { pending = sessionStorage.getItem('vocospan-pending-language'); sessionStorage.removeItem('vocospan-pending-language'); } catch {}
      if (pending || language !== before) saveLanguage(language);
      else if (languages.some(([code]) => code === user?.websiteLanguage)) {
        language = user.websiteLanguage;
        try { localStorage.setItem(storageKey, language); } catch {}
        apply();
      }
    } catch {}
  }
  window.addEventListener('vocospan-user-ready', loadProfileLanguage);
  try { language = localStorage.getItem(storageKey) || 'en'; } catch {}
  if (!languages.some(([code]) => code === language)) language = 'en';
  const column = () => languages.findIndex(([code]) => code === language);
  const normalize = value => value.trim().replace(/\s+/g, ' ');
  function translate(value) {
    const key = normalize(value), row = rows.get(key);
    if (!row || !row[column()]) return value;
    return value.replace(/\S[\s\S]*\S|\S/, row[column()]);
  }
  function localize(root) {
    if (!root || root.nodeType !== 1 && root.nodeType !== 3) return;
    const element = root.nodeType === 1 ? root : root.parentElement;
    if (!element || element.closest('script,style,svg,textarea,select,option,[data-i18n-ignore],#hero-title,[data-user-name],[data-user-email],[data-user-initials]')) return;
    if (root.nodeType === 3) {
      const current = root.nodeValue;
      let record = originals.get(root);
      if (!record || current !== record.rendered) record = { source: current, rendered: current };
      const next = translate(record.source);
      record.rendered = next;
      originals.set(root, record);
      if (current !== next) root.nodeValue = next;
      return;
    }
    for (const name of ['placeholder', 'aria-label', 'title']) {
      if (!root.hasAttribute(name)) continue;
      let records = attributes.get(root);
      if (!records) { records = {}; attributes.set(root, records); }
      const current = root.getAttribute(name);
      let record = records[name];
      if (!record || current !== record.rendered) record = { source: current, rendered: current };
      const next = translate(record.source);
      record.rendered = next;
      records[name] = record;
      if (current !== next) root.setAttribute(name, next);
    }
    Array.from(root.childNodes).forEach(localize);
  }
  function apply() {
    document.documentElement.lang = language;
    localize(document.body);
    document.querySelectorAll('[data-website-language]').forEach(select => {
      select.value = language;
      select.setAttribute('aria-label', rows.get('Website language')?.[column()] || 'Website language');
    });
  }
  function change(code) {
    if (!languages.some(([id]) => id === code)) return;
    language = code;
    try { localStorage.setItem(storageKey, code); } catch {}
    if (window.parent === window) {
      if (profileReady) saveLanguage(code);
      else { try { sessionStorage.setItem('vocospan-pending-language', code); } catch {} }
    }
    apply();
    window.dispatchEvent(new CustomEvent('vocospan-language-change', { detail: code }));
    document.querySelectorAll('iframe').forEach(frame => {
      try { frame.contentWindow.dispatchEvent(new CustomEvent('vocospan-language-change', { detail: code })); } catch {}
    });
  }
  window.addEventListener('vocospan-language-change', event => {
    if (event.detail !== language && languages.some(([id]) => id === event.detail)) { language = event.detail; apply(); }
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey && languages.some(([id]) => id === event.newValue)) { language = event.newValue; apply(); }
  });
  // The embedded walkthrough shares the site language but has no selector of its own.
  if (window.parent === window) {
    const wrapper = document.createElement('label');
    wrapper.className = 'vox-language-control';
    wrapper.dataset.i18nIgnore = '';
    const globe = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    globe.setAttribute('viewBox', '0 0 24 24');
    globe.setAttribute('aria-hidden', 'true');
    globe.innerHTML = '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>';
    const select = document.createElement('select');
    select.dataset.websiteLanguage = '';
    select.setAttribute('aria-label', 'Website language');
    languages.forEach(([code, name]) => select.add(new Option(name, code)));
    select.value = language;
    select.addEventListener('change', () => change(select.value));
    wrapper.append(globe, select);
    const host = document.querySelector('.vox-utilities') || document.querySelector('.vox-sidebar-bottom') ||
      document.querySelector('.vox-room-top') || document.querySelector('.vox-auth-theme') || document.querySelector('body > header');
    if (host) host.prepend(wrapper);
    else { wrapper.classList.add('vox-language-floating'); document.body.append(wrapper); }
  }
  apply();
  new MutationObserver(mutations => {
    mutations.forEach(m => {
      if (m.type === 'characterData' || m.type === 'attributes') localize(m.target);
      else m.addedNodes.forEach(localize);
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] });
  if (window.currentUser) loadProfileLanguage();
})();
