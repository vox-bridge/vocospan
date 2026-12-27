(function () {
  const markPaths = '<path d="M8 53c15-1 25-8 35-20v20M77 53V33c10 12 20 19 35 20M8 55h104M30 55v20M90 55v20M53 22v42M67 22v42"/><path d="M60 12v62" stroke="#2563eb"/>';
  const mark = '<svg class="vox-mark" viewBox="0 0 120 90" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + markPaths + '</svg>';
  const wordmark = '<span class="vox-wordmark">' + mark + '<span>Vocospan</span></span>';
  const paths = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
    moon: '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>',
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    home: '<path d="m3 10 9-7 9 7v10H5V10m5 10v-7h4v7"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.5-8 8-8s8 3 8 8"/>',
    pairing: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c0-4 2.5-7 6-7s6 3 6 7m1-6c4-1 7 2 7 6"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8"/>',
    sparkle: '<path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Zm7 1v4m-2-2h4"/>',
    document: '<path d="M6 2h8l5 5v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 0v6h5M8 13h8m-8 4h6"/>',
    logout: '<path d="M10 4H4v16h6m4-13 5 5-5 5m5-5H8"/>',
    down: '<path d="m6 9 6 6 6-6"/>'
  };
  function icon(name, cls = 'vox-side-icon') {
    return '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
  }
  function updateThemeButtons() {
    const dark = document.documentElement.classList.contains('dark');
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.innerHTML = icon(dark ? 'sun' : 'moon');
      button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    });
  }
  function addThemeButton() {
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.addEventListener('click', () => {
        if (typeof window.toggleTheme === 'function') window.toggleTheme();
        updateThemeButtons();
      });
    });
    updateThemeButtons();
  }
  function landing() {
    const scenes = Array.from(document.querySelectorAll('.vox-scene'));
    const links = Array.from(document.querySelectorAll('.vox-sections a'));
    const stage = document.querySelector('.vox-landing > main');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const featureScene = document.getElementById('features');
    const exchanges = Array.from(featureScene.querySelectorAll('.vox-exchange'));
    const featureLinks = Array.from(featureScene.querySelectorAll('[data-feature-step]'));
    let featureStep = 0;
    let active = -1;
    let transitionUntil = 0;
    let wheelTotal = 0, wheelQuiet = 0, wheelConsumed = false;
    let touch = null;
    featureScene.classList.add('vox-chat-ready');
    exchanges.forEach(exchange => {
      exchange.querySelector('.vox-chat-icon').innerHTML = icon(exchange.dataset.icon, 'vox-feature-icon');
      const more = exchange.querySelector('.vox-chat-more');
      const detail = exchange.querySelector('.vox-chat-detail');
      more.addEventListener('click', () => {
        const open = more.getAttribute('aria-expanded') !== 'true';
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? 'Close details' : 'Details';
        detail.hidden = !open;
        requestAnimationFrame(updateScrollable);
      });
    });
    function selectFeature(index, direction = 0, animate = true) {
      if (index < 0 || index >= exchanges.length) return false;
      const previous = featureStep;
      featureStep = index;
      featureScene.dataset.featureDirection = direction < 0 ? 'backward' : 'forward';
      exchanges.forEach((exchange, i) => {
        exchange.classList.remove('is-leaving', 'is-animating');
        exchange.classList.toggle('is-current', i === index);
        exchange.inert = i !== index;
        exchange.setAttribute('aria-hidden', String(i !== index));
      });
      if (animate && previous !== index && !reduced.matches) {
        exchanges[previous].classList.add('is-leaving');
        exchanges[index].classList.add('is-animating');
        transitionUntil = performance.now() + 700;
        setTimeout(() => {
          exchanges[previous].classList.remove('is-leaving');
          exchanges[index].classList.remove('is-animating');
        }, 700);
      }
      featureLinks.forEach((link, i) => {
        if (i === index) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      });
      document.getElementById('feature-status').textContent =
        exchanges[index].dataset.feature + ', ' + (index + 1) + ' of ' + exchanges.length;
      featureScene.scrollTop = 0;
      updateScrollable();
      return true;
    }
    function advance(direction) {
      if (scenes[active] === featureScene &&
          selectFeature(featureStep + direction, direction)) return;
      selectScene(active + direction, direction);
    }
    function updateScrollable() {
      scenes.forEach(scene => {
        scene.classList.toggle('is-scrollable', scene.scrollHeight > scene.clientHeight + 3);
      });
    }
    function selectScene(index, direction = 0, updateHash = true) {
      if (index < 0 || index >= scenes.length || index === active) return;
      const previous = active;
      const dir = direction || (index > active ? 1 : -1);
      if (scenes[index] === featureScene) selectFeature(direction < 0 ? exchanges.length - 1 : 0, direction, false);
      active = index;
      stage.dataset.direction = dir > 0 ? 'forward' : 'backward';
      scenes.forEach((scene, i) => {
        scene.classList.remove('is-entering', 'is-exiting');
        scene.classList.toggle('is-active', i === index);
        scene.inert = i !== index;
        scene.setAttribute('aria-hidden', String(i !== index));
      });
      if (previous >= 0 && !reduced.matches) {
        scenes[previous].classList.add('is-exiting');
        scenes[index].classList.add('is-entering');
        transitionUntil = performance.now() + 850;
        setTimeout(() => {
          scenes[previous].classList.remove('is-exiting');
          scenes[index].classList.remove('is-entering');
        }, 850);
      }
      scenes[index].scrollTop = 0;
      links.forEach((link, i) => {
        if (i === index) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      if (index === 1) film.start();
      else film.stop();
      if (updateHash && location.hash !== '#' + scenes[index].id) {
        history.replaceState(null, '', '#' + scenes[index].id);
      }
      updateScrollable();
    }
    function canScrollInside(direction) {
      const scene = scenes[active];
      return scene && (direction > 0
        ? scene.scrollTop + scene.clientHeight < scene.scrollHeight - 3
        : scene.scrollTop > 3);
    }
    function fromHash() {
      const index = scenes.findIndex(scene => '#' + scene.id === location.hash);
      selectScene(index < 0 ? 0 : index, 0, false);
    }
    document.documentElement.classList.add('vox-scenes-ready');
    fromHash();
    document.querySelectorAll('.vox-sections a, .vox-scroll').forEach(link => {
      link.addEventListener('click', event => {
        const index = scenes.findIndex(scene => '#' + scene.id === link.hash);
        if (index < 0) return;
        event.preventDefault();
        if (performance.now() >= transitionUntil) selectScene(index);
      });
    });
    window.addEventListener('wheel', event => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
      if (!delta) return;
      clearTimeout(wheelQuiet);
      wheelQuiet = setTimeout(() => { wheelTotal = 0; wheelConsumed = false; }, 200);
      if (!wheelConsumed && canScrollInside(Math.sign(delta))) return;
      event.preventDefault();
      if (wheelConsumed || performance.now() < transitionUntil) return;
      wheelTotal += delta;
      if (Math.abs(wheelTotal) >= 55) {
        const direction = Math.sign(wheelTotal);
        wheelConsumed = true;
        wheelTotal = 0;
        advance(direction);
      }
    }, { passive: false });
    window.addEventListener('touchstart', event => {
      if (event.touches.length !== 1 || event.target.closest('input, button, a')) { touch = null; return; }
      const point = event.touches[0];
      touch = { y: point.clientY, x: point.clientX, top: scenes[active].scrollTop,
        max: scenes[active].scrollHeight - scenes[active].clientHeight };
    }, { passive: true });
    window.addEventListener('touchend', event => {
      if (!touch) return;
      const point = event.changedTouches[0];
      const dy = touch.y - point.clientY;
      const direction = Math.sign(dy);
      const atEdge = direction > 0 ? touch.top >= touch.max - 3 : touch.top <= 3;
      if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(touch.x - point.clientX) && atEdge &&
          performance.now() >= transitionUntil) advance(direction);
      touch = null;
    }, { passive: true });
    window.addEventListener('touchcancel', () => { touch = null; }, { passive: true });
    window.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          event.target.closest('input, select, textarea, [contenteditable]') ||
          (event.key === ' ' && event.target.closest('button, a'))) return;
      const keys = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 };
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        if (performance.now() >= transitionUntil) selectScene(event.key === 'Home' ? 0 : scenes.length - 1);
      } else if (keys[event.key]) {
        if (canScrollInside(keys[event.key])) return;
        event.preventDefault();
        if (performance.now() >= transitionUntil) advance(keys[event.key]);
      }
    });
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('resize', updateScrollable);
    window.addEventListener('pageshow', () => { fromHash(); updateScrollable(); });
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(updateScrollable);
      scenes.forEach(scene => observer.observe(scene.firstElementChild || scene));
    }
    requestAnimationFrame(updateScrollable);
    featureLinks.forEach((link, i) => link.addEventListener('click', () => {
      if (i !== featureStep && performance.now() >= transitionUntil) selectFeature(i, i - featureStep);
    }));
    initMap();
  }
  const film = (function () {
    const captions = [
      'Book a speaking slot.',
      'Join your matched call.',
      'Speak with your partner.',
      'Request a private phrase hint.',
      'Save your recap as a PDF.'
    ];
    const locations = ['Dashboard', 'Join room', 'Live room', 'AI Bridge', 'Call recap'];
    let cinema = null;
    let index = 0, timer = null, paused = false, inView = false, remaining = 0, started = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const duration = () => index === 4 ? 7000 : index === 3 ? 7200 : index === 1 ? 6500 : 5000;
    function render(still = false) {
      const screen = document.getElementById('film-screen');
      if (!screen) return;
      if (!cinema) cinema = window.VoxCinema.mount(screen);
      cinema.show(index, still);
      screen.classList.toggle('is-film-paused', paused || !inView);
      document.getElementById('film-location').textContent = locations[index];
      document.getElementById('film-caption').textContent = captions[index];
      document.querySelectorAll('[data-film-step]').forEach(button => {
        if (Number(button.dataset.filmStep) === index) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
    }
    function schedule() {
      clearTimeout(timer);
      const screen = document.getElementById('film-screen');
      if (screen) screen.classList.toggle('is-film-paused', paused || !inView);
      cinema?.pause(paused || !inView);
      if (inView && !paused && !reduced.matches) {
        if (!remaining) remaining = duration();
        started = performance.now();
        timer = setTimeout(() => {
          index = (index + 1) % locations.length; remaining = 0; render(); schedule();
        }, remaining);
      }
    }
    function hold() {
      if (timer && inView && !paused && started) remaining = Math.max(1, remaining - (performance.now() - started));
      clearTimeout(timer); timer = null; started = 0;
    }
    function init() {
      if (!document.getElementById('film-screen')) return;
      document.querySelectorAll('[data-film-step]').forEach(button => button.addEventListener('click', () => {
        hold(); index = Number(button.dataset.filmStep); remaining = 0; render(paused || reduced.matches); schedule();
      }));
      const play = document.getElementById('film-play');
      if (reduced.matches) { paused = true; play.textContent = 'Next'; }
      play.addEventListener('click', () => {
        hold();
        if (reduced.matches) { index = (index + 1) % locations.length; remaining = 0; render(true); return; }
        paused = !paused;
        play.textContent = paused ? 'Play' : 'Pause';
        
        schedule();
      });
      render(reduced.matches);
    }
    return {
      init,
      start() { if (!inView) { inView = true; schedule(); } },
      stop() { hold(); inView = false; schedule(); }
    };
  })();
  function initMap() {
    const slider = document.getElementById('utc-hour');
    if (!slider) return;
    const zones = ['America/New_York', 'America/Sao_Paulo', 'Europe/Berlin', 'Asia/Tokyo'];
    let selected = 2;
    slider.value = String(new Date().getUTCHours());
    function render() {
      const date = new Date();
      date.setUTCHours(Number(slider.value), 0, 0, 0);
      document.getElementById('utc-label').textContent = String(slider.value).padStart(2, '0') + ':00';
      document.querySelectorAll('[data-city]').forEach(button => {
        const city = Number(button.dataset.city);
        button.setAttribute('aria-pressed', String(city === selected));
        const clock = button.querySelector('strong');
        if (clock) clock.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: zones[city], hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
      });
    }
    document.querySelectorAll('[data-city]').forEach(button => button.addEventListener('click', () => {
      selected = Number(button.dataset.city); render();
    }));
    slider.addEventListener('input', render);
    render();
  }
  function workspace() {
    const profile = document.body.classList.contains('vox-profile');
    const sidebar = document.createElement('aside');
    sidebar.className = 'vox-sidebar';
    sidebar.innerHTML = wordmark +
      '<nav class="vox-sidebar-nav" aria-label="Workspace">' +
      '<a href="dashboard.html" ' + (!profile ? 'aria-current="page"' : '') + '>' + icon('dashboard') + 'Dashboard</a>' +
      '<a href="index.html" aria-label="Return to homepage">' + icon('home') + '<span class="vox-home-full">Return to homepage</span><span class="vox-home-short">Home</span></a>' +
      '<a href="account.html" ' + (profile ? 'aria-current="page"' : '') + '>' + icon('profile') + 'Profile</a></nav>' +
      '<div class="vox-sidebar-bottom"><button type="button" data-theme-toggle></button><button type="button" data-logout title="Log out" aria-label="Log out">' + icon('logout') + '<span>Log out</span></button></div>';
    document.body.prepend(sidebar);
    const logout = sidebar.querySelector('[data-logout]');
    logout.addEventListener('click', () => { if (typeof window.logoutUser === 'function') window.logoutUser(); });
    if (profile) {
      const title = document.querySelector('main h1');
      if (title) title.textContent = 'Profile';
    } else {
      const ready = document.getElementById('readyToJoinList');
      if (ready) {
        const heading = ready.parentElement.querySelector('h2');
        if (heading) heading.textContent = 'Upcoming slots';
      }
      const targets = ['readyToJoinList', 'recentRecapsList'].map(id => document.getElementById(id)?.parentElement).filter(Boolean);
      if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const observer = new IntersectionObserver(entries => entries.forEach(entry => {
          if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
        }), { threshold: .12 });
        targets.forEach(target => { target.classList.add('vox-reveal-ready'); observer.observe(target); });
      }
      if (document.referrer && new URL(document.referrer).pathname.endsWith('/login.html')) {
        const arrival = document.createElement('div');
        arrival.className = 'vox-arrival';
        arrival.setAttribute('aria-hidden', 'true');
        arrival.innerHTML =
          '<svg class="vox-arrival-traces" viewBox="0 0 600 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
          '<path pathLength="1" d="M225 350L210 345Q145 320 145 285V220Q145 180 110 180H0"/>' +
          '<path pathLength="1" d="M375 350L388 350Q453 370 453 405V470Q453 510 488 510H600"/>' +
          '<path pathLength="1" d="M245 390L120 470Q80 490 80 525V700"/>' +
          '<path pathLength="1" d="M355 310L480 230Q520 210 520 175V0"/></svg>' + mark;
        document.body.append(arrival);
        setTimeout(() => arrival.remove(), 1000);
      }
    }
  }
  function room() {
    const top = document.createElement('div');
    top.className = 'vox-room-top';
    top.innerHTML = '<a href="dashboard.html">← Dashboard</a><button type="button" class="vox-icon-button" data-theme-toggle></button>';
    document.body.prepend(top);
    document.getElementById('manualWhisperInput')?.closest('form')?.parentElement?.classList.add('vox-ai-panel');
    const partner = document.getElementById('roomPartnerName')?.parentElement;
    const user = document.querySelector('#roomUserCard [data-user-name]')?.parentElement?.parentElement;
    [[user, 'Person A'], [partner, 'Person B']].forEach(([parent, label]) => {
      if (!parent) return;
      const tag = document.createElement('span');
      tag.className = 'vox-person-label';
      tag.textContent = label;
      parent.prepend(tag);
    });
  }
  function enhanceSelect(select, index) {
    const wrapper = document.createElement('div');
    wrapper.className = 'vox-select';
    select.parentNode.insertBefore(wrapper, select);
    wrapper.append(select);
    select.classList.add('vox-select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'vox-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const label = wrapper.previousElementSibling;
    const name = label && label.tagName === 'LABEL' ? label.textContent.trim().replace(/:$/, '') : select.id;
    trigger.setAttribute('aria-label', name);
    const menu = document.createElement('div');
    menu.id = 'vox-select-menu-' + index;
    menu.className = 'vox-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', name);
    menu.hidden = true;
    trigger.setAttribute('aria-controls', menu.id);
    wrapper.append(trigger, menu);
    let focused = 0;
    function sync() {
      trigger.innerHTML = '';
      const text = document.createElement('span');
      text.textContent = select.selectedOptions[0]?.textContent || 'Choose';
      trigger.append(text);
      trigger.insertAdjacentHTML('beforeend', icon('down'));
    }
    function focusOption(i) {
      focused = Math.max(0, Math.min(select.options.length - 1, i));
      Array.from(menu.children).forEach((option, n) => option.classList.toggle('is-focused', n === focused));
      const current = menu.children[focused];
      if (current) {
        trigger.setAttribute('aria-activedescendant', current.id);
        current.scrollIntoView({ block: 'nearest' });
      }
    }
    function close() {
      menu.hidden = true;
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('aria-activedescendant');
    }
    function choose(i) {
      if (!select.options[i] || select.options[i].disabled) return;
      select.selectedIndex = i;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      sync(); close(); trigger.focus();
    }
    function open() {
      document.querySelectorAll('.vox-select.is-open').forEach(other => {
        if (other !== wrapper) other.querySelector('.vox-select-trigger').click();
      });
      menu.innerHTML = '';
      Array.from(select.options).forEach((option, i) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.id = menu.id + '-option-' + i;
        item.className = 'vox-select-option';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(i === select.selectedIndex));
        item.tabIndex = -1;
        item.disabled = option.disabled;
        item.textContent = option.textContent;
        item.addEventListener('click', () => choose(i));
        menu.append(item);
      });
      menu.hidden = false;
      wrapper.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      focusOption(select.selectedIndex);
    }
    trigger.addEventListener('click', () => menu.hidden ? open() : close());
    trigger.addEventListener('focus', sync);
    trigger.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (menu.hidden) open();
        else focusOption(focused + (event.key === 'ArrowDown' ? 1 : -1));
      } else if (event.key === 'Escape' && !menu.hidden) {
        event.preventDefault(); close();
      } else if ((event.key === 'Enter' || event.key === ' ') && !menu.hidden) {
        event.preventDefault(); choose(focused);
      } else if (event.key === 'Home' && !menu.hidden) {
        event.preventDefault(); focusOption(0);
      } else if (event.key === 'End' && !menu.hidden) {
        event.preventDefault(); focusOption(select.options.length - 1);
      } else if (event.key === 'Tab') close();
    });
    document.addEventListener('pointerdown', event => { if (!wrapper.contains(event.target)) close(); });
    select.addEventListener('change', sync);
    select.addEventListener('vox-select-sync', sync);
    new MutationObserver(sync).observe(select, { childList: true, subtree: true, characterData: true });
    window.addEventListener('load', sync);
    document.addEventListener('DOMContentLoaded', sync);
    sync();
  }
  function pageMotion() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let leaving = false;
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname || !/\/(index|login|dashboard|account|room)\.html$/.test(url.pathname)) return;
      event.preventDefault();
      if (leaving) return;
      leaving = true;
      document.body.classList.add('vox-leaving');
      setTimeout(() => { location.href = url.href; }, 240);
    });
    window.addEventListener('pageshow', () => {
      leaving = false;
      document.body.classList.remove('vox-leaving');
    });
  }
  document.querySelectorAll('[data-vox-mark]').forEach(node => { node.innerHTML = mark; });
  if (document.body.classList.contains('vox-landing')) { film.init(); landing(); }
  if (document.body.classList.contains('vox-workspace')) {
    workspace();
    document.querySelectorAll('main select').forEach(enhanceSelect);
  }
  if (document.body.classList.contains('vox-room')) room();
  addThemeButton();
  pageMotion();
})();
