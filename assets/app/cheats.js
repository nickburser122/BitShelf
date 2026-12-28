const Cheats = (() => {
  const letters = 'APZLGITYEOXUKSVN';
  const hex = (n, size) => n.toString(16).toUpperCase().padStart(size, '0');

  function decodeNes(code) {
    const n = [...code].map(c => letters.indexOf(c));
    const address = 0x8000 | (n[3] & 7) << 12 | (n[5] & 7) << 8 | (n[4] & 8) << 8 | (n[2] & 7) << 4 | (n[1] & 8) << 4 | n[4] & 7 | n[3] & 8;
    const base = (n[1] & 7) << 4 | (n[0] & 8) << 4 | n[0] & 7;
    return n.length === 6
      ? { address, value: base | n[5] & 8 }
      : { address, value: base | n[7] & 8, compare: (n[7] & 7) << 4 | (n[6] & 8) << 4 | n[6] & 7 | n[5] & 8 };
  }

  function encodeNes({ address: a, value: v, compare: c }) {
    const long = c !== undefined;
    const n = [v & 7 | v >> 4 & 8, v >> 4 & 7 | a >> 4 & 8, a >> 4 & 7 | (long ? 8 : 0), a >> 12 & 7 | a & 8, a & 7 | a >> 8 & 8, a >> 8 & 7 | (long ? c : v) & 8];
    if (long) n.push(c & 7 | c >> 4 & 8, c >> 4 & 7 | v & 8);
    return n.map(i => letters[i]).join('');
  }

  function readPart(system, text) {
    const code = text.toUpperCase().replace('=', ':');
    if (system === 'NES') {
      if (/^([APZLGITYEOXUKSVN]{6}|[APZLGITYEOXUKSVN]{8})$/.test(code)) return { code, kind: 'Game Genie', ...decodeNes(code) };
      const raw = code.match(/^([0-9A-F]{4})(?:\?([0-9A-F]{2}))?:([0-9A-F]{2})$/);
      if (!raw) return null;
      const part = { code, kind: 'Memory code', address: parseInt(raw[1], 16), value: parseInt(raw[3], 16) };
      if (raw[2]) part.compare = parseInt(raw[2], 16);
      return part;
    }
    if (/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(code)) return { code, kind: 'Game Genie' };
    const raw = code.match(/^([0-9A-F]{6}):?([0-9A-F]{2})$/);
    return raw ? { code: raw[1] + raw[2], kind: 'Pro Action Replay', address: parseInt(raw[1], 16), value: parseInt(raw[2], 16) } : null;
  }

  function parse(system, text) {
    const found = [];
    for (const line of text.split(/\r?\n/)) {
      const tokens = line.trim().split(/[\s,;+]+/).filter(Boolean), codes = [], words = [];
      const onlyCodes = tokens.every(t => readPart(system, t));
      for (const token of tokens) {
        const part = (onlyCodes || token === token.toUpperCase()) && readPart(system, token);
        if (part) codes.push(part); else words.push(token);
      }
      if (codes.length) found.push({ name: words.join(' ').replace(/^[-:=\s]+|[-:=\s]+$/g, ''), code: codes.map(p => p.code).join('+'), parts: codes });
    }
    return found;
  }

  function forCore(system, core, code) {
    return code.split('+').map(text => {
      const part = readPart(system, text);
      if (!part) return null;
      if (system !== 'NES' || part.kind === 'Game Genie') return part.code;
      if (part.address >= 0x8000) return encodeNes(part);
      return core === 'fceumm' ? part.code : null;
    });
  }

  function explain(parts) {
    return parts.map(p => p.address === undefined ? p.kind : `${p.kind}: $${hex(p.address, p.address > 0xffff ? 6 : 4)} becomes ${hex(p.value, 2)}`).join(' · ');
  }

  function apply(gm, g, core, list) {
    gm.resetCheat();
    let index = 0;
    for (const cheat of list) if (cheat.on) for (const code of forCore(g.system, core, cheat.code)) if (code) gm.setCheat(index++, 1, code);
  }

  async function mount(box, g, core, changed = () => {}) {
    const list = (await readExtra('cheats:' + g.id))?.list || [];
    const nes = g.system === 'NES', sample = nes ? 'SXIOPO Infinite lives' : '7E0DBE63 Many lives';
    box.innerHTML = `<form class="cheat-add"><label class="field">Paste one code per line<textarea rows="3" spellcheck="false" autocapitalize="off" placeholder="${sample}"></textarea></label><p class="hint" aria-live="polite"></p><button class="btn red" disabled>Add cheat</button></form><div class="cheat-list"></div>`;
    const area = box.querySelector('textarea'), hint = box.querySelector('.hint'), add = box.querySelector('.btn'), rows = box.querySelector('.cheat-list');
    const help = nes ? 'Game Genie (6 or 8 letters) or memory codes like 075A:09. Add a name after the code if you like.' : 'Game Genie (1234-5678) or Pro Action Replay (7E0DBE63). Add a name after the code if you like.';
    const store = async () => {
      try { await save('options', { id: 'cheats:' + g.id, list }); } catch { failure(); }
      changed(list);
    };
    const draw = () => {
      rows.innerHTML = list.length ? list.map((c, i) => {
        const blocked = forCore(g.system, core, c.code).includes(null);
        return `<div class="cheat"><label class="switch"><input type="checkbox" data-i="${i}" ${c.on ? 'checked' : ''} aria-label="Turn on ${esc(c.name)}"><i></i></label><div><input class="cheat-name" data-i="${i}" value="${esc(c.name)}" maxlength="80" aria-label="Cheat name"><code>${esc(c.code)}</code>${blocked ? '<small>Needs the FCEUmm core. Change it in Settings.</small>' : ''}</div><button type="button" class="icon" data-remove="${i}" title="Remove cheat" aria-label="Remove ${esc(c.name)}">${icon('x')}</button></div>`;
      }).join('') : '<p class="hint">No cheats for this game yet.</p>';
    };
    const check = () => {
      const found = parse(g.system, area.value);
      add.disabled = !found.length;
      add.textContent = found.length > 1 ? `Add ${found.length} cheats` : 'Add cheat';
      hint.classList.toggle('bad', !!area.value.trim() && !found.length);
      hint.textContent = !area.value.trim() ? help : found.length ? found.slice(0, 3).map(c => explain(c.parts)).join(' / ') : `That is not a ${g.system} code. ${help}`;
      return found;
    };
    area.oninput = check;
    area.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) box.querySelector('form').requestSubmit(); };
    box.querySelector('form').onsubmit = e => {
      e.preventDefault();
      for (const c of check()) {
        const old = list.find(x => x.code === c.code);
        if (old) old.on = true; else list.push({ name: c.name || 'Cheat ' + (list.length + 1), code: c.code, on: true });
      }
      area.value = '';
      check(); draw(); store();
    };
    rows.onchange = e => {
      const c = list[e.target.dataset.i];
      if (e.target.type === 'checkbox') c.on = e.target.checked;
      else c.name = e.target.value.trim() || c.name;
      store();
    };
    rows.onclick = e => {
      const button = e.target.closest('[data-remove]');
      if (button) { list.splice(+button.dataset.remove, 1); draw(); store(); }
    };
    check(); draw();
  }

  return { mount, apply, parse, encodeNes, decodeNes };
})();
