(function () {
  function mount(screen) {
    const compact = matchMedia('(max-width: 760px)');
    let W = compact.matches ? 760 : 1080, H = compact.matches ? 620 : 675;
    screen.innerHTML = '<div class="vox-cinema-viewport"><div class="vox-camera-stage">' +
      '<iframe title="Vocospan interface walkthrough" src="vox-preview.html" tabindex="-1" aria-hidden="true"></iframe>' +
      '<svg class="vox-camera-cursor" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 3l18 11-8 2-4 8z" fill="#171717" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg>' +
      '<span class="vox-camera-ripple"></span></div></div>';
    const viewport = screen.querySelector('.vox-cinema-viewport');
    const stage = screen.querySelector('.vox-camera-stage');
    const frame = screen.querySelector('iframe');
    const cursor = screen.querySelector('.vox-camera-cursor');
    const ripple = screen.querySelector('.vox-camera-ripple');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0, paused = true, still = false, timers = [], focus = { x: W/2, y: H/2, zoom: 1 };
    function sizeStage() {
      viewport.style.setProperty('--stage-width', W + 'px');
      viewport.style.setProperty('--stage-height', H + 'px');
      viewport.style.setProperty('--stage-ratio', W + ' / ' + H);
    }
    sizeStage();
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    function camera() {
      const base = viewport.clientWidth / W;
      if (!base) return;
      const scale = base * focus.zoom;
      const vw = viewport.clientWidth, vh = viewport.clientHeight;
      const x = Math.max(vw - W * scale, Math.min(0, vw/2 - focus.x * scale));
      const y = Math.max(vh - H * scale, Math.min(0, vh/2 - focus.y * scale));
      stage.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + scale + ')';
    }
    function point(x, y, click) {
      cursor.style.opacity = '1';
      cursor.style.transform = 'translate3d(' + (x-4) + 'px,' + (y-3) + 'px,0)';
      ripple.style.left = x + 'px'; ripple.style.top = y + 'px';
      ripple.classList.remove('is-clicking');
      if (click) { void ripple.offsetWidth; ripple.classList.add('is-clicking'); }
    }
    function present() {
      clear();
      const api = frame.contentWindow?.voxPreview;
      if (!api) return;
      const dark = document.documentElement.classList.contains('dark');
      const scene = api.show(index, dark);
      if (!scene) return;
      focus = { x: W/2, y: H/2, zoom: 1 };
      camera();
      cursor.style.opacity = '0';
      if (still || reduced.matches || paused) {
        if (index === 3) api.reveal(true);
        if (index === 4) api.save(true);
        return;
      }
      // Only the actions need a pointer. The dashboard and speaking views stay still.
      if (![1, 3, 4].includes(index) || !scene.click) return;
      const { x, y } = scene.click;
      const at = (ms, fn) => timers.push(setTimeout(fn, ms));
      const zoomTo = (point, zoom) => {
        if (!point) return;
        focus = { x:point.x, y:point.y, zoom };
        camera();
      };
      if (index === 3 && scene.text) at(1500, () => zoomTo({
        x:Math.max(W/2, scene.click.x - W * .39),
        y:(scene.click.y + scene.text.y) / 2
      }, 1.1));
      if (index === 4) at(300, () => zoomTo(scene.click, 1.24));
      at(420, () => point(Math.min(W-18, x+85), Math.min(H-18, y+55), false));
      at(1050, () => point(x, y, false));
      at(1450, () => { point(x, y, true); api.press(index); });
      if (index === 1) at(1850, () => { api.show(2, dark); cursor.style.opacity = '0'; });
      if (index === 3) {
        at(1900, () => {
          cursor.style.opacity = '0';
          api.reveal();
          zoomTo(scene.text, 1.14);
        });
        at(5100, () => zoomTo({x:W/2, y:H/2}, 1));
      }
      if (index === 4) {
        at(1750, () => { cursor.style.opacity = '0'; api.save(); });
        at(2050, () => zoomTo({x:W/2, y:H/2}, 1));
      }
    }
    new ResizeObserver(camera).observe(viewport);
    frame.addEventListener('load', present);
    window.addEventListener('vox-preview-ready', present);
    const themeObserver = new MutationObserver(present);
    themeObserver.observe(document.documentElement, { attributes:true, attributeFilter:['class'] });
    compact.addEventListener('change', () => {
      W = compact.matches ? 760 : 1080;
      H = compact.matches ? 620 : 675;
      sizeStage();
      focus = { x:W/2, y:H/2, zoom:1 };
      camera();
      present();
    });
    camera();
    return {
      show(next, freeze) { index = next; still = freeze; present(); },
      pause(value) {
        if (paused === value) return;
        paused = value;
        if (paused) {
          clear(); cursor.style.opacity = '0';
          focus = { x:W/2, y:H/2, zoom:1 }; camera();
          if (index === 3) frame.contentWindow?.voxPreview?.reveal(true);
          if (index === 4) frame.contentWindow?.voxPreview?.save(true);
        }
        else { still = false; present(); }
      }
    };
  }
  window.VoxCinema = { mount };
})();
