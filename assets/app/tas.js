function createTas(s, box) {
  const { g, core, ejs, engine } = s, gm = ejs.gameManager, raw = gm.functions;
  const nes = g.system === 'NES';
  const keys = [[4, '↑', 'Up'], [5, '↓', 'Down'], [6, '←', 'Left'], [7, '→', 'Right'], [8, 'A', 'A'], [0, 'B', 'B'], ...(nes ? [] : [[9, 'X', 'X'], [1, 'Y', 'Y'], [10, 'L', 'L'], [11, 'R', 'R']]), [2, 'Sel', 'Select'], [3, 'St', 'Start']];
  const ROWS = 18, GAP = 60, LIMIT = 160 * 1024 * 1024;
  let frames = [], snaps = new Map(), start = null, movieCore = core, rerecords = 0;
  let cur = 0, mode = '', paused = false, synced = false, speed = 1, carry = 0, seek = null, player = 0, top = 0, follow = true, paint = null, dirty = null, saveTimer, beat = 0, lastTime = 0;
  const held = [0, 0], taps = [0, 0], latch = [0, 0], turbo = [0, 0], sent = [0, 0];

  const originals = { input: gm.simulateInput.bind(gm), loadState: gm.loadState.bind(gm), quickLoad: gm.quickLoad.bind(gm), restart: gm.restart.bind(gm) };
  gm.simulateInput = (p, i, v) => {
    if (i > 15 || p > 1) return originals.input(p, i, v);
    if (v) { held[p] |= 1 << i; taps[p] |= 1 << i; } else held[p] &= ~(1 << i);
  };
  const detach = () => {
    if (mode) toast('Movie stopped because the game state changed.');
    mode = ''; synced = false; seek = null;
  };
  for (const name of ['loadState', 'quickLoad', 'restart']) gm[name] = (...args) => { detach(); return originals[name](...args); };

  const live = () => [0, 1].map(p => held[p] | taps[p] | latch[p] | (cur % 2 ? 0 : turbo[p]));
  const pack = ([a, b]) => a | b << 16;
  const send = bits => {
    for (let p = 0; p < 2; p++) {
      const want = p ? bits >>> 16 : bits & 65535;
      for (let i = 0; i < 16; i++) if ((want ^ sent[p]) >> i & 1) raw.simulateInput(p, i, want >> i & 1);
      sent[p] = want;
    }
  };
  const same = (a, b) => {
    if (a.length !== b.length) return false;
    let off = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++off > 4) return false;
    return true;
  };
  const dropAfter = frame => { for (const n of snaps.keys()) if (n > frame) snaps.delete(n); };
  const keep = () => {
    if (!synced || snaps.has(cur)) return;
    snaps.set(cur, gm.getState());
    let bytes = 0;
    for (const v of snaps.values()) bytes += v.length;
    if (bytes > LIMIT) [...snaps.keys()].sort((a, b) => a - b).forEach((n, i) => { if (n && i % 2) snaps.delete(n); });
  };

  function once() {
    if (mode === 'play' && cur >= frames.length) {
      mode = ''; paused = true;
      toast('End of movie');
      return 0;
    }
    if (!mode) synced = false;
    const bits = mode === 'play' ? frames[cur] : pack(live());
    send(bits);
    const made = engine.pump();
    if (!made) return 0;
    if (mode !== 'play') taps[0] = taps[1] = 0;
    if (mode === 'record') {
      dropAfter(cur);
      frames.length = cur;
      for (let i = 0; i < made; i++) frames.push(bits);
    }
    const before = cur;
    cur += made;
    if (synced && Math.floor(before / GAP) !== Math.floor(cur / GAP)) keep();
    return made;
  }

  function restore(frame) {
    const state = snaps.get(frame);
    originals.loadState(state);
    send(0);
    for (let i = 0; i < 40; i++) {
      engine.pump();
      if (same(gm.getState(), state)) { cur = frame; synced = true; return true; }
    }
    return false;
  }

  function goTo(target, then) {
    if (!start) return;
    if (movieCore !== core) return toast(`This movie was made with ${movieCore}. Change the core in Settings first.`);
    ejs.play();
    target = Math.max(0, Math.min(target, frames.length));
    const from = Math.max(...[...snaps.keys()].filter(n => n <= target));
    if (!synced || cur > target || cur < from) {
      if (!restore(from)) { synced = false; mode = ''; paused = true; toast('The movie could not return to that frame.'); draw(); return; }
    }
    mode = 'play'; follow = true; seek = { target, then };
  }

  function finishSeek() {
    const then = seek.then;
    seek = null; mode = ''; paused = true;
    if (then) then();
  }

  function tick(time) {
    const due = Math.min(time - lastTime, 60) * s.fps / 1000;
    lastTime = time;
    beat++;
    if (seek) {
      const end = performance.now() + 14;
      let idle = 0;
      while (seek && cur < seek.target && performance.now() < end && idle < 6) idle = once() ? 0 : idle + 1;
      if (seek && cur >= seek.target) finishSeek();
      draw();
      return;
    }
    if (paused) return;
    carry += speed * (due > .9 && due < 1.1 ? 1 : due);
    while (carry >= 1 && !paused) { carry--; once(); }
    if (beat % 4 === 0) draw();
  }

  function setPaused(value) {
    paused = value; carry = 0;
    if (!paused) ejs.play(); else persist();
    draw();
  }
  function advance() {
    if (seek) return;
    ejs.play();
    paused = true; follow = true;
    if (!mode && synced && cur < frames.length) mode = 'play';
    for (let i = 0; i < 6 && !once(); i++) if (!mode) break;
    draw(); persist();
  }
  function back() {
    if (seek) return;
    if (!synced) return toast('Start a recording to step backwards.');
    const wasRecording = mode === 'record';
    goTo(cur - 1, () => { mode = wasRecording ? 'record' : ''; draw(); });
  }
  function begin() {
    ejs.play();
    start = gm.getState();
    frames = []; snaps = new Map([[0, start]]); movieCore = core; rerecords = 0; cur = 0; synced = true; mode = 'record'; follow = true;
    draw();
  }
  function record() {
    if (seek) return;
    if (mode === 'record') { mode = ''; setPaused(true); return; }
    if (!start) { begin(); return; }
    const resume = () => { if (cur < frames.length) rerecords++; mode = 'record'; draw(); };
    if (synced) resume(); else goTo(frames.length, resume);
  }
  function playMovie() {
    if (seek) return;
    if (!frames.length) return toast('Nothing recorded yet.');
    goTo(0, () => { mode = 'play'; setPaused(false); });
  }
  function edit(frame, bit, on) {
    if (!start) return toast('Start a recording first.');
    if (seek || movieCore !== core) return;
    if (mode) { mode = ''; paused = true; }
    while (frames.length <= frame) frames.push(0);
    const mask = 1 << bit + player * 16;
    if (!!(frames[frame] & mask) === on) return;
    frames[frame] = on ? frames[frame] | mask : frames[frame] & ~mask;
    dropAfter(frame);
    if (synced && frame < cur) dirty = cur;
    draw(); persist();
  }
  function commit() {
    paint = null;
    if (dirty === null) return;
    const target = dirty;
    dirty = null; rerecords++; synced = false;
    goTo(target, draw);
  }

  function write() {
    clearTimeout(saveTimer);
    if (!start) return Promise.resolve();
    return save('options', { id: 'movie:' + g.id, core: movieCore, start, frames: Uint32Array.from(frames), rerecords }).catch(failure);
  }
  function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(write, 700); }

  function exportMovie() {
    if (!start) return toast('Nothing recorded yet.');
    let binary = '', runs = [];
    for (let i = 0; i < start.length; i += 8192) binary += String.fromCharCode(...start.subarray(i, i + 8192));
    for (const bits of frames) {
      const last = runs[runs.length - 1];
      if (last && last[0] === bits) last[1]++; else runs.push([bits, 1]);
    }
    const data = { format: 'bitshelf-tas', version: 1, game: g.name, key: g.key, system: g.system, core: movieCore, rerecords, runs, start: btoa(binary) };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    link.download = g.name.replace(/[^\w -]/g, '') + '.bstas';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  async function importMovie(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== 'bitshelf-tas' || data.system !== g.system || (data.key && g.key && data.key !== g.key)) throw new Error('This movie belongs to a different game.');
      const next = [];
      for (const [bits, count] of data.runs) {
        if (!Number.isInteger(bits) || !Number.isInteger(count) || count < 1 || next.length + count > 5000000) throw new Error('This movie file is damaged.');
        for (let i = 0; i < count; i++) next.push(bits >>> 0);
      }
      load({ core: data.core, start: Uint8Array.from(atob(data.start), c => c.charCodeAt(0)), frames: next, rerecords: data.rerecords || 0 });
      await write();
      toast(`Loaded ${next.length} frames`);
    } catch (e) { toast(e.message.startsWith('This movie') ? e.message : 'This movie file could not be read.'); }
  }
  function load(movie) {
    start = movie.start; frames = Array.from(movie.frames); movieCore = movie.core; rerecords = movie.rerecords;
    snaps = new Map([[0, start]]); cur = 0; mode = ''; synced = false; seek = null; top = 0;
    draw();
  }

  const button = (act, name, label, extra = '') => `<button type="button" class="tbtn ${extra}" data-act="${act}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
  box.innerHTML = `<div class="counter"><span class="mode"></span><b></b><small></small></div>
  <div class="transport">${button('back', 'back', 'Back one frame (,)')}${button('pause', 'pause', 'Pause or resume (P)')}${button('step', 'step', 'Forward one frame (.)')}${button('record', 'record', 'Record', 'rec')}${button('play', 'play', 'Play movie from the start')}</div>
  <div class="speed" role="group" aria-label="Speed">${[.1, .25, .5, 1, 2, 4].map(n => `<button type="button" data-speed="${n}">${n * 100}%</button>`).join('')}</div>
  <div class="roll-head"><strong>Hold buttons</strong><div class="who"><button type="button" data-player="0">P1</button><button type="button" data-player="1">P2</button></div></div>
  <div class="latches">${keys.map(([bit, , name]) => `<button type="button" data-latch="${bit}" title="Click to hold, again for autofire, again to release">${name}</button>`).join('')}</div>
  <div class="roll" style="--cols:${keys.length}"><div class="roll-row roll-top"><span>Frame</span>${keys.map(k => `<span title="${k[2]}">${k[1]}</span>`).join('')}</div>${Array.from({ length: ROWS }, (_, r) => `<div class="roll-row" data-row="${r}"><button type="button" class="num" data-seek="${r}" title="Go to this frame"></button>${keys.map(k => `<i data-cell="${r}" data-bit="${k[0]}"></i>`).join('')}</div>`).join('')}</div>
  <p class="hint">Click cells to edit inputs. Click a frame number to go there.</p>
  <div class="movie-actions"><button type="button" data-act="new">New</button><button type="button" data-act="import">Import</button><button type="button" data-act="export">Export</button><input type="file" accept=".bstas,application/json" hidden></div>`;
  const el = q => box.querySelector(q), rows = [...box.querySelectorAll('[data-row]')], file = el('input[type=file]');

  function draw() {
    if (box.hidden) return;
    if (follow) top = Math.max(0, cur - 6);
    el('.counter b').textContent = start && synced ? cur : start ? '–' : 'Live';
    el('.counter small').textContent = start ? `of ${frames.length} frames · ${rerecords} rerecords` : 'Press record to begin';
    const status = seek ? 'Seeking' : mode === 'record' ? 'Recording' : mode === 'play' ? 'Playing' : paused ? 'Paused' : 'Live';
    el('.mode').textContent = paused && mode === 'record' ? 'Recording, paused' : status;
    el('.mode').dataset.mode = mode;
    el('[data-act=pause]').innerHTML = icon(paused ? 'play' : 'pause');
    el('[data-act=record]').classList.toggle('on', mode === 'record');
    box.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === speed));
    box.querySelectorAll('[data-player]').forEach(b => b.classList.toggle('on', +b.dataset.player === player));
    box.querySelectorAll('[data-latch]').forEach(b => {
      const mask = 1 << b.dataset.latch;
      b.className = latch[player] & mask ? 'on' : turbo[player] & mask ? 'turbo' : '';
    });
    rows.forEach((row, r) => {
      const frame = top + r, bits = (frames[frame] || 0) >>> player * 16;
      row.className = 'roll-row' + (synced && frame === cur ? ' now' : '') + (frame >= frames.length ? ' beyond' : '');
      row.firstChild.textContent = frame;
      for (let c = 0; c < keys.length; c++) row.children[c + 1].className = bits >> keys[c][0] & 1 ? 'on' : '';
    });
  }

  const acts = {
    back, step: advance, record, play: playMovie, export: exportMovie, import: () => file.click(), pause: () => { if (!seek) setPaused(!paused); },
    new: () => {
      if (!start) return begin();
      const wipe = async () => { start = null; frames = []; snaps.clear(); cur = 0; mode = ''; synced = false; seek = null; await save('options', 'movie:' + g.id, true); draw(); };
      if (frames.length) confirmDelete('Delete this movie and start over? Export it first to keep a copy.', wipe); else wipe().catch(failure);
    }
  };
  file.onchange = () => { if (file.files[0]) importMovie(file.files[0]); file.value = ''; };
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act) acts[b.dataset.act]();
    if (b.dataset.speed) { speed = +b.dataset.speed; carry = 0; }
    if (b.dataset.player) player = +b.dataset.player;
    if (b.dataset.seek && start && !seek) goTo(top + +b.dataset.seek, draw);
    if (b.dataset.latch) {
      const mask = 1 << b.dataset.latch;
      if (latch[player] & mask) { latch[player] ^= mask; turbo[player] |= mask; }
      else if (turbo[player] & mask) turbo[player] ^= mask;
      else latch[player] |= mask;
    }
    draw();
    if (b.dataset.act !== 'new' && b.dataset.act !== 'import') s.focus();
  };
  const cell = e => {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-cell]');
    if (!target || !box.contains(target)) return;
    const frame = top + +target.dataset.cell, bit = +target.dataset.bit;
    if (paint === null) paint = !(frames[frame] >>> bit + player * 16 & 1);
    edit(frame, bit, paint);
  };
  const roll = el('.roll');
  roll.onpointerdown = e => { if (e.target.dataset.cell) { follow = false; roll.setPointerCapture(e.pointerId); cell(e); } };
  roll.onpointermove = e => { if (paint !== null) cell(e); };
  roll.onpointerup = roll.onpointercancel = commit;
  roll.addEventListener('wheel', e => { e.preventDefault(); follow = false; top = Math.max(0, top + Math.sign(e.deltaY) * 4); draw(); }, { passive: false });

  readExtra('movie:' + g.id).then(movie => { if (movie && !start) load(movie); }).catch(() => {});
  draw();
  return {
    tick, draw, close: write,
    hotkey(key) {
      const act = { ',': back, '.': advance, p: acts.pause }[key];
      if (act) act();
      return !!act;
    },
    get status() { return { cur, mode, paused, synced, seeking: !!seek, length: frames.length }; },
    acts, goTo, edit, commit
  };
}
