function hashName(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

function coverArt(g) {
  let h = hashName(g.key || g.name);
  const hue = h % 360, nes = g.system === 'NES';
  let pixels = '';
  for (let y = 0; y < 7; y++) for (let x = 0; x < 4; x++) {
    h = Math.imul(h ^ (h >>> 13), 1540483477) >>> 0;
    if ((h >>> 9) % 100 > 52) continue;
    const fill = (h >>> 17) % 4 ? '#fff8da' : `hsl(${(hue + 45) % 360} 95% 72%)`;
    pixels += `<path fill="${fill}" d="M${24 + x} ${14 + y}h1v1h-1z"/>`;
    if (x < 3) pixels += `<path fill="${fill}" d="M${30 - x} ${14 + y}h1v1h-1z"/>`;
  }
  const label = `<path fill="#23212d" d="M18 9h19v18H18z"/><path fill="hsl(${hue} 78% 56%)" d="M19 10h17v16H19z"/><path fill="hsl(${hue} 88% 70%)" d="M19 10h17v2H19z"/><path fill="hsl(${hue} 70% 44%)" d="M19 24h17v2H19z"/>${pixels}`;
  const shell = nes
    ? '<path fill="#20202b" d="M9 3h37v34h-3v3H12v-3H9z"/><path fill="#b6b5bf" d="M10 4h35v32h-3v3H13v-3h-3z"/><path fill="#dcdbe1" d="M10 4h35v2H10z"/><path fill="#8d8c99" d="M12 8h3v1h-3zm0 3h3v1h-3zm0 3h3v1h-3zm0 3h3v1h-3zm0 3h3v1h-3zm0 3h3v1h-3zM13 34h29v2H13z"/>'
    : '<path fill="#20202b" d="M11 3h33v3h4v29h-4v4H11v-4H7V6h4z"/><path fill="#c3c1ce" d="M12 4h31v3h4v27h-4v4H12v-4H8V7h4z"/><path fill="#e8e7ed" d="M12 4h31v2H12z"/><path fill="#8f7fc0" d="M9 12h5v3H9zm32 0h5v3h-5z"/><path fill="#9c9aaa" d="M9 18h5v1H9zm0 3h5v1H9zm0 3h5v1H9zm32-6h5v1h-5zm0 3h5v1h-5zm0 3h5v1h-5zM17 31h21v3H17z"/>';
  return `<svg class="cartridge" viewBox="0 0 55 44" shape-rendering="crispEdges" aria-hidden="true" style="--tint:hsl(${hue} 80% 78%)"><path fill="#14152030" d="M11 41h34v2H11z"/>${shell}${label}</svg>`;
}

function playedAgo(time) {
  if (!time) return 'Not played yet';
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return 'Played just now';
  if (minutes < 60) return `Played ${minutes}m ago`;
  if (minutes < 1440) return `Played ${Math.floor(minutes / 60)}h ago`;
  return `Played ${Math.floor(minutes / 1440)}d ago`;
}

function startGlints() {
  const scene = document.querySelector('#scene'), canvas = document.querySelector('#glint'), ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let beat = 0;
  const draw = () => {
    if (document.hidden || (beat && (still.matches || !document.querySelector('#player').hidden))) return;
    if (canvas.width !== scene.width) canvas.width = scene.width;
    canvas.height = 110;
    const night = document.documentElement.hasAttribute('data-night');
    beat++;
    for (let i = 0; i < 46; i++) {
      const seed = hashName('g' + i), x = seed % canvas.width, phase = (beat + (seed >>> 8)) % 14;
      if (phase < 5) {
        ctx.fillStyle = phase === 2 ? '#fffff4' : '#d9fffb88';
        ctx.fillRect(x * .68, 89 + (seed >>> 12) % 19, 2 + phase, 1);
      }
      if (night && phase !== 6) {
        ctx.fillStyle = phase < 3 ? '#ffffff' : '#ffffff77';
        ctx.fillRect(x, 2 + (seed >>> 10) % 44, 1, 1);
      }
    }
  };
  draw();
  setInterval(draw, 280);
}
