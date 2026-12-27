(async function () {
  const body = document.body;
  const pages = await Promise.all(['dashboard.html', 'room.html'].map(async name => {
    const response = await fetch(name);
    if (!response.ok) throw new Error('Preview unavailable');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const main = doc.querySelector('main');
    main.querySelectorAll('script').forEach(el => el.remove());
    main.querySelectorAll('*').forEach(el => Array.from(el.attributes).forEach(attr => {
      if (attr.name.startsWith('on')) el.removeAttribute(attr.name);
    }));
    return document.importNode(main, true);
  }));
  const [dashboard, room] = pages;
  dashboard.classList.add('preview-dashboard');
  room.classList.add('preview-room');
  // The live room starts hidden until its real session loads. The walkthrough
  // uses a static sample, so reveal only the cloned stage.
  room.querySelector('#roomLiveStage')?.classList.remove('hidden');
  room.querySelector('#manualWhisperInput')?.removeAttribute('disabled');
  dashboard.querySelectorAll('[data-user-first-name]').forEach(el => el.textContent = 'Speaker');
  const ready = dashboard.querySelector('#readyToJoinList');
  if (ready) ready.innerHTML = '<div class="rounded-xl bg-surface-container-low p-4"><strong>German ↔ English</strong><p>15:00 – 15:30 · Match ready</p><button class="bg-primary-container text-white rounded-xl px-4 py-2 mt-2">Join Call →</button></div>';
  const heading = ready?.parentElement.querySelector('h2');
  if (heading) heading.textContent = 'Upcoming slots';
  const count = dashboard.querySelector('#readyMatchCount');
  if (count) count.textContent = '1 Match Ready';
  [['statMinutes', '90m'], ['statSessions', '3 Calls'], ['statCues', '8']].forEach(([id, value]) => {
    const el = dashboard.querySelector('#' + id);
    if (el) el.textContent = value;
  });
  // Use the same select appearance as the workspace without activating its forms.
  dashboard.querySelectorAll('select').forEach(select => {
    const wrapper = document.createElement('div');
    wrapper.className = 'vox-select';
    select.before(wrapper);
    select.classList.add('vox-select-native');
    wrapper.append(select);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'vox-select-trigger';
    trigger.innerHTML = '<span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
    trigger.firstElementChild.textContent = select.selectedOptions[0]?.textContent || '';
    wrapper.append(trigger);
  });
  const recap = dashboard.querySelector('#recentRecapsList');
  if (recap) recap.innerHTML = '<p>German — Tandem Exchange · PDF recap</p>';
  const set = (id, value) => { const el = room.querySelector('#' + id); if (el) el.textContent = value; };
  set('roomSessionTitle', 'German — Tandem Exchange');
  set('roomSessionMeta', 'One-to-one speaking session');
  set('roomConnectionText', 'Connected');
  set('roomCodeBadge', '#VB-09B93B');
  set('roomCallTimer', '05:12');
  set('roomPartnerName', 'Partner');
  set('roomPartnerInitials', 'PW');
  set('roomPartnerTimezone', 'Berlin (CET)');
  set('roomPartnerBadge', 'Connected');
  set('roomLocalMicStatus', 'Microphone on');
  set('roomUserBadge', 'Speaking');
  set('whisperStatusText', 'Private suggestions only visible to you');
  room.querySelector('#roomConnectionBadge')?.classList.add('preview-connected');
  room.querySelectorAll('[data-user-name]').forEach(el => el.textContent = 'You');
  room.querySelectorAll('[data-user-initials]').forEach(el => el.textContent = 'VB');
  const person = (selector, label) => {
    const el = room.querySelector(selector);
    if (!el) return;
    const tag = document.createElement('span');
    tag.className = 'vox-person-label';
    tag.textContent = label;
    el.prepend(tag);
  };
  person('#roomPartnerName', 'Person B');
  person('#roomUserCard [data-user-name]', 'Person A');
  const ai = room.querySelector('#manualWhisperInput')?.closest('form')?.parentElement;
  if (ai) {
    ai.classList.add('vox-ai-panel');
    const cues = room.querySelector('#whisperCueList');
    if (cues) cues.innerHTML = '<div class="preview-hint-placeholder rounded-xl bg-surface-container-low border border-theme p-4 text-xs text-on-surface-variant">Private phrase hints appear here.</div><div class="preview-cue rounded-xl bg-surface-container-low border border-theme p-4"><strong></strong><p class="text-xs text-on-surface-variant">Ask what your partner enjoyed most.</p></div>';
  }
  set('summaryAiText', 'Practice notes and saved phrase cues from your session.');
  const sidebar = document.createElement('aside');
  sidebar.className = 'vox-sidebar';
  const icon = path => '<svg class="vox-side-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';
  sidebar.innerHTML = '<span class="vox-wordmark"><svg class="vox-mark" viewBox="0 0 120 90" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M8 53c15-1 25-8 35-20v20M77 53V33c10 12 20 19 35 20M8 55h104M30 55v20M90 55v20M53 22v42M67 22v42"/><path d="M60 12v62" stroke="#2563eb"/></svg>Vocospan</span><div class="vox-sidebar-nav"><a aria-current="page">' +
    icon('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>') + 'Dashboard</a><a>' +
    icon('<path d="m3 10 9-7 9 7v10H5V10m5 10v-7h4v7"/>') + 'Return to homepage</a><a>' +
    icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.5-8 8-8s8 3 8 8"/>') + 'Profile</a></div>' +
    '<div class="vox-sidebar-bottom"><button>' + icon('<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 0 0 20 15.5Z"/>') +
    '</button><button>' + icon('<path d="M10 4H4v16h6m4-13 5 5-5 5m5-5H8"/>') + '<span>Log out</span></button></div>';
  const top = document.createElement('div');
  top.className = 'vox-room-top';
  const themeIcon = dark => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">' +
    (dark ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>' :
      '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 0 0 20 15.5Z"/>') + '</svg>';
  top.innerHTML = '<span>← Dashboard</span><span class="vox-icon-button">' + themeIcon(false) + '</span>';
  const pdf = document.createElement('div');
  pdf.className = 'preview-export';
  pdf.innerHTML = '<div class="preview-export-icons"><div class="preview-export-file">' +
    '<svg class="preview-export-wind" viewBox="0 0 65 60" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M3 16h52M14 30h47M2 45h43"/></svg>' +
    '<svg viewBox="0 0 76 90"><path d="M9 3h39l20 20v63H9z" fill="white" stroke="#2563eb" stroke-width="3"/><path d="M48 3v21h20" fill="#dbeafe" stroke="#2563eb" stroke-width="3"/><rect x="14" y="43" width="49" height="24" rx="4" fill="#2563eb"/><text x="38.5" y="60" text-anchor="middle" fill="white" font-size="16" font-weight="800">PDF</text></svg></div>' +
    '<svg class="preview-export-folder" viewBox="0 0 105 80" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"><path d="M3 16a8 8 0 0 1 8-8h28l12 12h43a8 8 0 0 1 8 8v41a8 8 0 0 1-8 8H11a8 8 0 0 1-8-8z" fill="#dbeafe"/><path d="M3 32h99"/></svg></div>' +
    '<span class="preview-export-label">Saved to folder</span>';
  // Keep the preview legible even when the external icon font is unavailable.
  const symbols = {
    arrow_back: '<path d="m12 5-7 7 7 7M5 12h15"/>',
    auto_awesome: '<path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z"/>',
    call: '<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4C11 22 2 13 5 3Z"/>',
    call_end: '<path d="M3 16v-4c5-5 13-5 18 0v4h-5l-1-4H9l-1 4Z"/>',
    check_circle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    graphic_eq: '<path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/>',
    hearing: '<path d="M6 9a7 7 0 0 1 14 0c0 5-5 6-6 10-1 3-5 3-6 0m2-10a3 3 0 0 1 6 0c0 3-3 3-4 5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v1"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3"/>',
    picture_as_pdf: '<path d="M6 2h8l5 5v15H6Z M14 2v6h5M8 16h8"/>',
    refresh: '<path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/>',
    stop_circle: '<circle cx="12" cy="12" r="9"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    table_view: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M10 9v11"/>',
    visibility_off: '<path d="m3 3 18 18M10 6c5-1 9 3 12 6l-4 4M6 8l-4 4c4 5 9 8 15 5"/>'
  };
  room.querySelectorAll('.material-symbols-outlined').forEach(el => {
    const path = symbols[el.textContent.trim()];
    if (!path) return;
    el.classList.remove('material-symbols-outlined');
    el.classList.add('preview-symbol');
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  });
  body.append(sidebar, top, dashboard, room, pdf);
  const targets = ['.preview-dashboard h1', '.preview-dashboard #readyToJoinList button', '#roomUserCard', '.vox-ai-panel', '#roomSummaryView [data-preview-pdf]'];
  const cue = room.querySelector('.preview-cue strong');
  let typing = 0;
  const phrase = 'Was hat dir in Berlin am besten gefallen?';
  let scrollFrame = 0, lastView = null;
  function bounds(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x:r.left + r.width / 2, y:r.top + r.height / 2, width:r.width, height:r.height };
  }
  window.voxPreview = {
    show(index, dark, instant = false) {
      cancelAnimationFrame(typing);
      cancelAnimationFrame(scrollFrame);
      document.documentElement.classList.toggle('dark', dark);
      top.lastElementChild.innerHTML = themeIcon(dark);
      body.dataset.view = index < 2 ? 'dashboard' : index === 4 ? 'recap' : 'room';
      body.dataset.step = String(index);
      pdf.classList.remove('is-exporting');
      body.className = 'vox-ui ' + (index < 2 ? 'vox-workspace vox-dashboard' : 'vox-room');
      if (cue) cue.textContent = '';
      const view = index < 2 ? 'dashboard' : 'room';
      const target = document.querySelector(targets[index]);
      const main = index < 2 ? dashboard : room;
      if (view !== lastView) main.scrollTop = 0;
      lastView = view;
      const from = main.scrollTop;
      let destination = 0;
      if ((index === 1 || index === 3) && target) {
        const r = target.getBoundingClientRect(), m = main.getBoundingClientRect();
        const inset = m.height * (index === 1 ? .65 : .16);
        destination = Math.max(0, Math.min(main.scrollHeight - main.clientHeight, from + r.top - m.top - inset));
      }
      if (index === 4 && target) {
        const r = target.getBoundingClientRect(), m = main.getBoundingClientRect();
        destination = Math.max(0, Math.min(main.scrollHeight - main.clientHeight, from + r.top - m.top - m.height / 2));
      }
      const delta = destination - from;
      const scene = this.locate(index, delta);
      if (instant || Math.abs(delta) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        main.scrollTop = destination;
      } else {
        const start = performance.now();
        const step = now => {
          const t = Math.min(1, (now - start) / 950);
          const eased = t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
          main.scrollTop = from + delta * eased;
          if (t < 1) scrollFrame = requestAnimationFrame(step);
        };
        scrollFrame = requestAnimationFrame(step);
      }
      return scene;
    },
    locate(index, delta = 0) {
      const target = bounds(document.querySelector(targets[index]));
      const click = index === 3 ? bounds(room.querySelector('#manualWhisperBtn')) : target;
      const text = bounds(cue);
      for (const point of new Set([target, click, text])) if (point) point.y -= delta;
      return { target, click, text };
    },
    press(index) {
      const name = {1:'is-join-pressed', 3:'is-hint-pressed', 4:'is-pdf-pressed'}[index];
      if (name) {
        body.classList.add(name);
        setTimeout(() => body.classList.remove(name), 220);
      }
    },
    reveal(instant = false) {
      cancelAnimationFrame(typing);
      body.classList.add('is-hint-shown');
      if (instant) {
        cue.textContent = phrase;
        body.classList.add('is-hint-complete');
        return;
      }
      const start = performance.now();
      function type(now) {
        const n = Math.min(phrase.length, Math.floor((now - start) / 55));
        cue.textContent = phrase.slice(0, n);
        if (n < phrase.length) typing = requestAnimationFrame(type);
        else body.classList.add('is-hint-complete');
      }
      typing = requestAnimationFrame(type);
    },
    save(instant = false) {
      pdf.classList.remove('is-exporting', 'is-export-still');
      void pdf.offsetWidth;
      if (instant) pdf.classList.add('is-export-still');
      pdf.classList.add('is-exporting');
    }
  };
  parent.dispatchEvent(new Event('vox-preview-ready'));
})().catch(() => {
  document.body.textContent = '';
  const retry = document.createElement('button');
  retry.textContent = 'Preview unavailable — retry';
  retry.addEventListener('click', () => location.reload());
  document.body.append(retry);
});
