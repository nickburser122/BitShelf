let session = null;

function hasGl(type) {
  try { return !!document.createElement('canvas').getContext(type); } catch { return false; }
}

function createEngine(w) {
  const native = w.requestAnimationFrame.bind(w);
  let queue = [], dead = false;
  w.requestAnimationFrame = fn => queue.push(fn);
  w.cancelAnimationFrame = () => {};
  const engine = {
    tick: null,
    count: () => 0,
    pump() {
      if (!queue.length) return 0;
      const jobs = queue, before = engine.count();
      queue = [];
      for (const job of jobs) job(w.performance.now());
      return Math.max(0, engine.count() - before);
    },
    stop() { dead = true; }
  };
  const loop = time => {
    if (dead) return;
    native(loop);
    if (engine.tick) engine.tick(time); else engine.pump();
  };
  native(loop);
  return engine;
}

function frameRate(g, bytes) {
  if (/\((E|Europe|PAL|Germany|France|Spain|Italy|Australia)\)/i.test(g.file.name)) return 50;
  const b = new Uint8Array(bytes);
  if (g.system === 'NES') return (b[7] & 12) === 8 ? ((b[12] & 3) === 1 ? 50 : 60) : 60;
  const skip = b.length % 1024 === 512 ? 512 : 0;
  for (const at of [0x7fc0, 0xffc0]) {
    const h = skip + at;
    if (h + 32 <= b.length && ((b[h + 28] | b[h + 29] << 8) ^ (b[h + 30] | b[h + 31] << 8)) === 0xffff) return b[h + 25] >= 2 && b[h + 25] <= 12 ? 50 : 60;
  }
  return 60;
}

function play(id) { launch(game(id)); }

function launch(g, legacy = false) {
  closeSession();
  const frame = document.createElement('iframe'), core = prefs[g.system];
  const s = session = { g, core, frame, legacy: legacy || !hasGl('webgl2') };
  s.focus = () => { frame.contentWindow?.focus(); s.ejs?.elements.parent.focus(); };
  $('#playing').textContent = g.name;
  $('#playingCore').textContent = `${g.system} · ${{ nestopia: 'Nestopia', fceumm: 'FCEUmm', snes9x: 'Snes9x' }[core]}`;
  $('#player').hidden = false;
  document.body.style.overflow = 'hidden';
  showPanel('');
  frame.allow = 'autoplay; fullscreen; gamepad';
  frame.title = 'Game player';
  frame.src = './assets/player.html';
  frame.onload = async () => {
    try {
      const bytes = await g.file.arrayBuffer();
      if (s !== session) return;
      s.fps = frameRate(g, bytes);
      const w = frame.contentWindow, d = frame.contentDocument, base = new URL('./assets/data/', location.href).href;
      try { w.localStorage.getItem('bitshelf'); } catch { Object.defineProperty(w, 'localStorage', { value: undefined, configurable: true }); }
      s.engine = createEngine(w);
      Object.assign(w, {
        EJS_player: '#game', EJS_gameUrl: new w.Blob([bytes]), EJS_gameName: 'bitshelf-' + (g.key || g.id), EJS_core: core,
        EJS_pathtodata: base, EJS_startOnLoaded: true, EJS_color: '#ff5544', EJS_disableAutoLang: false, EJS_forceLegacyCores: s.legacy,
        EJS_backgroundColor: '#101019', EJS_Buttons: { cheat: false, exitEmulation: false, cacheManager: false },
        EJS_onGameStart: () => started(s)
      });
      const script = d.createElement('script');
      script.src = base + 'loader.js';
      script.onerror = () => failed(s);
      d.body.append(script);
      s.watch = setInterval(() => { if (w.EJS_emulator?.failedToStart) failed(s); }, 400);
    } catch (e) { console.error(e); failed(s); }
  };
  $('#stage').append(frame);
}

async function started(s) {
  clearInterval(s.watch);
  const { g, core, frame, engine } = s, w = frame.contentWindow, ejs = s.ejs = w.EJS_emulator, gm = ejs.gameManager;
  engine.count = () => gm.getFrameNum();
  s.tas = createTas(s, $('#tasPanel'));
  engine.tick = s.tas.tick;
  for (const target of [w, window]) target.addEventListener('keydown', s.keys = s.keys || (e => {
    if (s !== session || dialog.open || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || ejs.isPopupOpen() || ejs.settingsMenu.style.display !== 'none') return;
    if (s.tas.hotkey(e.key.toLowerCase())) { e.preventDefault(); e.stopImmediatePropagation(); }
  }), true);
  update(g, { last: Date.now() }).catch(failure);
  s.focus();
  try {
    let record = await readExtra('cheats:' + g.id);
    if (!record && ejs.cheats.length) {
      const list = ejs.cheats.flatMap(c => Cheats.parse(g.system, c.code).map(p => ({ name: c.desc, code: p.code, on: !!c.checked })));
      if (list.length) await save('options', record = { id: 'cheats:' + g.id, list });
    }
    if (s !== session) return;
    if (record) Cheats.apply(gm, g, core, record.list);
    await Cheats.mount($('#cheatPanel'), g, core, list => { if (s === session) Cheats.apply(gm, g, core, list); });
  } catch (e) { console.warn(e); }
}

function failed(s) {
  if (s !== session) return;
  if (!s.legacy) return launch(s.g, true);
  closeSession();
  modal('This game did not start', '<p>Your games are still in your library. The check below shows what this browser is blocking.</p><div id="checks" class="checks"></div><p>In Brave, select the lion icon and turn Shields off for this site, then reload.</p>');
  runChecks();
}

function showPanel(name) {
  const open = name && $('#side').dataset.panel !== name ? name : '';
  $('#side').dataset.panel = open;
  $('#side').hidden = !open;
  $('#tasPanel').hidden = open !== 'tas';
  $('#cheatPanel').hidden = open !== 'cheats';
  $$('[data-panel-button]').forEach(b => b.setAttribute('aria-pressed', b.dataset.panelButton === open));
  session?.tas?.draw();
  if (open !== 'cheats') session?.focus?.();
}

function closeSession() {
  const s = session;
  if (!s) return;
  session = null;
  clearInterval(s.watch);
  if (s.keys) window.removeEventListener('keydown', s.keys, true);
  s.engine?.stop();
  s.tas?.close();
  $('#player').hidden = true;
  $('#tasPanel').innerHTML = $('#cheatPanel').innerHTML = '';
  document.body.style.overflow = '';
  let removed = false;
  const remove = () => { if (!removed) { removed = true; s.frame.remove(); } };
  try {
    s.ejs.pause();
    s.ejs.gameManager.saveSaveFiles();
    s.ejs.gameManager.FS.syncfs(false, remove);
    setTimeout(remove, 2000);
  } catch { remove(); }
}

function exit() { closeSession(); }

async function runChecks() {
  const box = $('#checks'), tests = [
    ['Game library storage', () => !!db],
    ['WebAssembly', () => typeof WebAssembly === 'object'],
    ['WebGL graphics', () => hasGl('webgl2') || hasGl('webgl')],
    ['Emulator files', async () => (await fetch('./assets/data/version.json', { cache: 'no-store' })).ok],
    ['Emulator cores', async () => (await fetch('./assets/data/cores/nestopia-wasm.data', { method: 'HEAD', cache: 'no-store' })).ok]
  ];
  let html = '';
  for (const [name, test] of tests) {
    let ok = false;
    try { ok = await test(); } catch {}
    html += `<div class="${ok ? 'ok' : 'no'}"><span>${name}</span><b>${ok ? 'Working' : 'Blocked or missing'}</b></div>`;
  }
  box.innerHTML = html;
}

function gameCheats(id) {
  const g = game(id);
  modal('Cheats: ' + g.name, '<div id="libraryCheats"></div>');
  Cheats.mount($('#libraryCheats'), g, prefs[g.system]);
}
