// Draws every profile card twice (light + dark) into profile/cards/ and writes README.md.
// Real numbers come from profile/data/github.json (written by fetch.mjs). Without it,
// the data cards use sample numbers and say "Sample data".
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(DIR);
const CARDS = path.join(DIR, "cards");
const config = JSON.parse(await fs.readFile(path.join(DIR, "config.json"), "utf8"));
const dataFile = path.join(DIR, "data", "github.json");
const real = existsSync(dataFile) ? JSON.parse(await fs.readFile(dataFile, "utf8")) : null;

const LOOP = 12; // seconds: build, hold, clear, build again
const FULL = 1280;
const HALF = 630;

const PALETTES = {
  light: {
    bg: "#FBF3EC", border: "#EAD3CC", text: "#1E0B0C", muted: "#7A5E5A",
    sq: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
    accent: "#E1141A", glow: "#FFFFFF",
  },
  dark: {
    bg: "#140A0B", border: "#2E1A1C", text: "#FBF3EC", muted: "#A98F8B",
    sq: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"],
    accent: "#FF5A5E", glow: "#FFD9D6",
  },
};

// ---------- helpers ----------
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const n2 = (v) => Number(v.toFixed(2));
const delay = (s) => `style="animation-delay:${n2(s)}s"`;
const textW = (str, size) => str.length * size * 0.6; // JetBrains Mono advance = 0.6em
const fmtNum = (v) => new Intl.NumberFormat("fr-FR").format(v).replace(/\u202f|\u00a0/g, " ");
const fmtDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const truncate = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(a, b, t) {
  const pa = a.match(/\w\w/g).map((h) => parseInt(h, 16));
  const pb = b.match(/\w\w/g).map((h) => parseInt(h, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

// 7 shades from the first non-empty square to the fullest one
function shades(p, count = 7) {
  const stops = p.sq.slice(1);
  return Array.from({ length: count }, (_, i) => {
    const t = (i / (count - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    return mix(stops[k], stops[k + 1], t - k);
  });
}

function wrap(str, max) {
  const lines = [];
  let line = "";
  for (const word of str.split(/\s+/)) {
    if ((line + " " + word).trim().length > max) {
      lines.push(line);
      line = word;
    } else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

// ---------- 5x7 pixel font ----------
const GLYPHS = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110",
  C: "01110 10001 10000 10000 10000 10001 01110", D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110", J: "00111 00010 00010 00010 00010 10010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 10001 11001 10101 10011 10001 10001",
  O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000",
  Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100",
  U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110",
  2: "01110 10001 00001 00010 00100 01000 11111", 3: "11111 00010 00100 00010 00001 10001 01110",
  4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000",
  8: "01110 10001 10001 01110 10001 10001 01110", 9: "01110 10001 10001 01111 00001 00010 01100",
  " ": "00000 00000 00000 00000 00000 00000 00000", "-": "00000 00000 00000 11111 00000 00000 00000",
  ".": "00000 00000 00000 00000 00000 01100 01100",
};

// Set of "col,row" cells lit by a word in the pixel font (1 blank column between letters)
function pixelWord(word) {
  const cells = [];
  [...word.toUpperCase()].forEach((ch, i) => {
    const rows = (GLYPHS[ch] || GLYPHS[" "]).split(" ");
    rows.forEach((bits, r) => [...bits].forEach((b, c) => b === "1" && cells.push([i * 6 + c, r])));
  });
  return { cells, width: word.length * 6 - 1 };
}

// ---------- icons ----------
function icon(slug, x, y, size, color) {
  const key = "si" + slug.charAt(0).toUpperCase() + slug.slice(1);
  const si = simpleIcons[key];
  const s = size / 24;
  if (si) return `<path transform="translate(${n2(x)} ${n2(y)}) scale(${n2(s)})" fill="${color}" d="${si.path}"/>`;
  const line = `fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
  const tf = `transform="translate(${n2(x)} ${n2(y)}) scale(${n2(s)})"`;
  if (slug === "email")
    return `<g ${tf} ${line}><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 6.5l9 6.5 9-6.5"/></g>`;
  if (slug === "playwright")
    return `<g ${tf} ${line}><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 8.5v7l6-3.5z"/></g>`;
  return `<g ${tf} ${line}><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></g>`;
}

// ---------- fonts ----------
const FONT_DIR = path.join(ROOT, "node_modules", "@fontsource", "jetbrains-mono", "files");
const FONT_400 = await fs.readFile(path.join(FONT_DIR, "jetbrains-mono-latin-400-normal.woff2"));
const FONT_700 = await fs.readFile(path.join(FONT_DIR, "jetbrains-mono-latin-700-normal.woff2"));
const fontCache = new Map();

async function fontCss(chars) {
  const text = [...new Set(chars + " ")].sort().join("");
  if (!fontCache.has(text)) {
    const [regular, bold] = await Promise.all([
      subsetFont(FONT_400, text, { targetFormat: "woff2" }),
      subsetFont(FONT_700, text, { targetFormat: "woff2" }),
    ]);
    fontCache.set(
      text,
      `@font-face{font-family:JB;font-weight:400;src:url(data:font/woff2;base64,${regular.toString("base64")}) format("woff2")}` +
        `@font-face{font-family:JB;font-weight:700;src:url(data:font/woff2;base64,${bold.toString("base64")}) format("woff2")}`
    );
  }
  return fontCache.get(text);
}

// ---------- card shell ----------
const KEYFRAMES = `
.a{transform-box:fill-box;transform-origin:center;animation:pop ${LOOP}s cubic-bezier(.3,1.5,.5,1) infinite both}
.f{animation:fade ${LOOP}s ease-out infinite both}
.d{transform-box:fill-box;animation:drop ${LOOP}s cubic-bezier(.3,1.35,.5,1) infinite both}
.x{transform-box:fill-box;transform-origin:center;animation:flip ${LOOP}s ease-out infinite both}
.l{animation:lit ${LOOP}s ease-out infinite both}
.w{stroke-dasharray:1;animation:draw ${LOOP}s ease-in-out infinite both}
@keyframes pop{0%{opacity:0;transform:scale(.2)}5%,84%{opacity:1;transform:scale(1)}90%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0;transform:translateY(8px)}5%,84%{opacity:1;transform:none}90%,100%{opacity:0;transform:none}}
@keyframes drop{0%{opacity:0;transform:translateY(-90px)}6%,84%{opacity:1;transform:none}90%,100%{opacity:0;transform:none}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%,84%{opacity:1;transform:scaleX(1)}90%,100%{opacity:0;transform:scaleX(0)}}
@keyframes lit{0%{opacity:0}6%,84%{opacity:1}90%,100%{opacity:0}}
@keyframes draw{0%{stroke-dashoffset:1}22%,84%{stroke-dashoffset:0}90%,100%{stroke-dashoffset:1}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

async function card({ w, h, p, body, label, sample = false, extraCss = "" }) {
  let inner = "";
  if (label) inner += `<text x="36" y="46" font-size="15" class="m">${esc(label)}</text>`;
  if (sample) {
    const tw = textW("Sample data", 12) + 20;
    inner += `<g><rect x="${w - 32 - tw}" y="28" width="${tw}" height="24" rx="6" fill="none" stroke="${p.sq[2]}"/>` +
      `<text x="${w - 32 - tw / 2}" y="44.5" font-size="12" text-anchor="middle" class="m">Sample data</text></g>`;
  }
  inner += body;
  const chars = [...inner.matchAll(/>([^<>]+)</g)].map((m) => unesc(m[1])).join("");
  const css = (await fontCss(chars)) +
    `text{font-family:JB,ui-monospace,Menlo,Consolas,monospace;fill:${p.text}}.m{fill:${p.muted}}.b{font-weight:700}.acc{fill:${p.accent}}` +
    KEYFRAMES + extraCss;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<style>${css}</style>` +
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${p.bg}" stroke="${p.border}" stroke-width="2"/>` +
    inner + `</svg>\n`;
}

// ---------- data (real or sample) ----------
function sampleData() {
  const rand = mulberry32(42);
  const days = [];
  const end = new Date();
  for (let i = 370; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    const busy = Math.sin(i / 23) + rand() * 1.6;
    days.push({ date: d.toISOString().slice(0, 10), contributionCount: busy > 0.9 ? Math.floor(rand() * 9) + 1 : 0 });
  }
  return {
    stats: { commits: 312, pullRequests: 18, issues: 9, stars: 24, repos: 12, followers: 5 },
    languages: [
      { name: "TypeScript", size: 46 }, { name: "JavaScript", size: 22 }, { name: "PHP", size: 14 },
      { name: "Python", size: 9 }, { name: "CSS", size: 9 },
    ],
    calendar: { total: days.reduce((s, d) => s + d.contributionCount, 0), days },
  };
}
const sample = sampleData();
const DATA = {
  stats: real?.stats ?? sample.stats,
  statsSample: !real,
  languages: real?.languages?.length ? real.languages : sample.languages,
  languagesSample: !real?.languages?.length,
  calendar: real?.calendar?.days?.length ? real.calendar : sample.calendar,
  calendarSample: !real?.calendar?.days?.length,
};

function streaks(days) {
  let longest = { len: 0, start: null, end: null };
  let run = { len: 0, start: null };
  for (const d of days) {
    if (d.contributionCount > 0) {
      if (!run.len) run.start = d.date;
      run.len++;
      if (run.len > longest.len) longest = { len: run.len, start: run.start, end: d.date };
    } else run = { len: 0, start: null };
  }
  // current streak: today may still be empty, so start from yesterday in that case
  let i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--;
  const endIdx = i;
  while (i >= 0 && days[i].contributionCount > 0) i--;
  const current = endIdx > i ? { len: endIdx - i, start: days[i + 1].date, end: days[endIdx].date } : { len: 0 };
  return { longest, current };
}

// ---------- cards ----------
async function avatarLevels() {
  const file = path.join(DIR, config.avatar?.file || "avatar.jpg");
  if (!existsSync(file)) return null;
  let img = sharp(file).rotate();
  const crop = config.avatar?.crop;
  if (crop) img = img.extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size });
  const { data } = await img
    .resize(40, 40, { fit: "cover", position: crop ? "centre" : sharp.strategy.attention })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const N = 40;
  const lum = [], bgLike = [];
  for (let i = 0; i < N * N; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    lum.push(0.299 * r + 0.587 * g + 0.114 * b);
    // the backdrop is light and grey; skin is warmer, hair and clothes are darker
    bgLike.push(lum[i] > 140 && Math.max(r, g, b) - Math.min(r, g, b) < 28);
  }
  // background = backdrop-like squares connected to the edge of the photo
  const bg = Array(N * N).fill(false);
  const queue = [];
  for (let k = 0; k < N; k++) queue.push(k, (N - 1) * N + k, k * N, k * N + N - 1);
  while (queue.length) {
    const i = queue.pop();
    if (bg[i] || !bgLike[i]) continue;
    bg[i] = true;
    const x = i % N, y = Math.floor(i / N);
    if (x > 0) queue.push(i - 1);
    if (x < N - 1) queue.push(i + 1);
    if (y > 0) queue.push(i - N);
    if (y < N - 1) queue.push(i + N);
  }
  // histogram-equalise the face so all 7 shades get used: 0 = darkest, 1 = brightest
  const fg = lum.filter((_, i) => !bg[i]).sort((a, b) => a - b);
  const rank = (v) => {
    let lo = 0, hi = fg.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (fg[mid] < v) lo = mid + 1; else hi = mid; }
    return lo / Math.max(1, fg.length - 1);
  };
  return lum.map((v, i) => (bg[i] ? null : Math.min(1, rank(v))));
}
const AVATAR = await avatarLevels();

async function headerCard(p, mode) {
  const sh = shades(p);
  const rand = mulberry32(7);
  let body = "";
  // left: avatar grid 40x40
  const ax = 44, ay = 40, step = 8.5, size = 7;
  if (AVATAR) {
    AVATAR.forEach((v, i) => {
      const c = i % 40, r = Math.floor(i / 40);
      const fill = v === null ? p.sq[0] : sh[Math.round((mode === "light" ? 1 - v : v) * 6)];
      body += `<rect class="a" ${delay((r + c) * 0.02)} x="${n2(ax + c * step)}" y="${n2(ay + r * step)}" width="${size}" height="${size}" rx="1.6" fill="${fill}"/>`;
    });
  } else {
    const { cells } = pixelWord(config.initials || "AA");
    const lit = new Map();
    for (const [c, r] of cells)
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) lit.set(`${3 + c * 3 + dx},${9 + r * 3 + dy}`, true);
    for (let r = 0; r < 40; r++)
      for (let c = 0; c < 40; c++) {
        const on = lit.has(`${c},${r}`);
        const fill = on ? sh[3 + Math.round(((c + r) / 78) * 3)] : rand() < 0.12 ? sh[0] : p.sq[0];
        body += `<rect class="a" ${delay((r + c) * 0.02)} x="${n2(ax + c * step)}" y="${n2(ay + r * step)}" width="${size}" height="${size}" rx="1.6" fill="${fill}"/>`;
      }
  }
  // right: name in a contribution grid
  const cols = 45, rows = 11, gx = 440, gy = 58, gs = 17.6, gq = 14;
  const word = pixelWord(config.shortName.slice(0, 8));
  const ox = Math.floor((cols - word.width) / 2), oy = 2;
  const nameCells = new Set(word.cells.map(([c, r]) => `${c + ox},${r + oy}`));
  const bright = mode === "light" ? p.sq[3] : p.sq[4];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = n2(gx + c * gs), y = n2(gy + r * gs);
      const isName = nameCells.has(`${c},${r}`);
      // the graph starts random; squares outside the name stay dim so the name reads clearly
      const lvl = isName ? [1, 2, 3][Math.floor(rand() * 3)] : [0, 0, 0, 0, 1, 1, 1][Math.floor(rand() * 7)];
      body +=`<rect class="a" ${delay(c * 0.022 + rand() * 0.25)} x="${x}" y="${y}" width="${gq}" height="${gq}" rx="3" fill="${p.sq[lvl]}"/>`;
      if (nameCells.has(`${c},${r}`))
        body += `<rect class="l" ${delay(1.3 + (c - ox) * 0.05)} x="${x}" y="${y}" width="${gq}" height="${gq}" rx="3" fill="${bright}"/>`;
    }
  const gw = cols * gs, gh = rows * gs;
  body += `<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="${p.glow}" stop-opacity="0"/>` +
    `<stop offset=".5" stop-color="${p.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="gc"><rect x="${gx}" y="${gy}" width="${n2(gw)}" height="${n2(gh)}"/></clipPath></defs>` +
    `<g clip-path="url(#gc)"><rect class="sweep" x="${gx - 180}" y="${gy}" width="180" height="${n2(gh)}" fill="url(#sw)" opacity="0"/></g>`;
  const ty = gy + gh + 52;
  body += `<text class="f m" ${delay(0.2)} x="${gx}" y="${gy - 18}" font-size="15">$ whoami</text>`;
  body += `<text class="f b" ${delay(2.2)} x="${gx}" y="${ty}" font-size="30">${esc(config.role)}</text>`;
  body += `<g class="f" ${delay(2.4)}><rect x="${gx}" y="${ty + 26}" width="12" height="12" rx="3" fill="${p.accent}"/>` +
    `<text x="${gx + 22}" y="${ty + 37}" font-size="19" class="m">${esc(config.location)}</text></g>`;
  if (!AVATAR)
    body += `<text x="${ax}" y="404" font-size="12" class="m">${esc(`${config.fullName} · ajoute profile/avatar.jpg pour ton visage`)}</text>`;
  const sweepCss = `.sweep{animation:sweep ${LOOP}s ease-in-out infinite both}` +
    `@keyframes sweep{0%,24%{opacity:0;transform:translateX(0)}26%{opacity:1}44%{opacity:1;transform:translateX(${n2(gw + 180)}px)}46%,100%{opacity:0;transform:translateX(${n2(gw + 180)}px)}}`;
  return card({ w: FULL, h: 420, p, body, extraCss: sweepCss });
}

async function aboutCard(p) {
  const items = config.about;
  const top = 100, step = 50, gx = 60;
  let body = `<path class="w" pathLength="1" d="M${gx} ${top - 6} V${top + (items.length - 1) * step - 6}" stroke="${p.sq[3]}" stroke-width="3" fill="none"/>`;
  items.forEach((it, i) => {
    const y = top + i * step;
    const hash = crypto.createHash("sha1").update(`${it.message}|${it.date}`).digest("hex").slice(0, 7);
    body += `<rect class="a" ${delay(i * 0.45)} x="${gx - 8}" y="${y - 14}" width="16" height="16" rx="4" fill="${i === 0 ? p.accent : p.sq[3]}"/>`;
    const head = i === 0 ? `<tspan class="b acc"> (HEAD -&gt; main)</tspan>` : "";
    body += `<text class="f" ${delay(i * 0.45 + 0.1)} x="${gx + 30}" y="${y}" font-size="19">` +
      `<tspan class="b acc">${hash}</tspan>${head}<tspan> ${esc(it.message)}</tspan></text>`;
    body += `<text class="f m" ${delay(i * 0.45 + 0.2)} x="${FULL - 40}" y="${y}" font-size="16" text-anchor="end">${esc(it.date)}</text>`;
  });
  return card({ w: FULL, h: top + items.length * step + 10, p, body, label: "~/about  $ git log --graph --oneline" });
}

async function stackCard(p) {
  const per = 8, gap = 16, pad = 36, tile = (FULL - pad * 2 - gap * (per - 1)) / per;
  const rows = Math.ceil(config.stack.length / per);
  let body = "";
  config.stack.forEach((t, i) => {
    const x = pad + (i % per) * (tile + gap), y = 76 + Math.floor(i / per) * (tile + gap);
    body += `<g class="x" ${delay(i * 0.09)}>` +
      `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(tile)}" height="${n2(tile)}" rx="14" fill="${p.sq[0]}" stroke="${p.border}" stroke-width="1.5"/>` +
      icon(t.icon, x + tile / 2 - 24, y + 26, 48, p.accent) +
      `<text x="${n2(x + tile / 2)}" y="${n2(y + tile - 24)}" font-size="15" text-anchor="middle">${esc(truncate(t.name, 13))}</text></g>`;
  });
  return card({ w: FULL, h: 76 + rows * (tile + gap) + 20, p, body, label: "~/stack" });
}

async function statsCard(p) {
  const s = DATA.stats;
  const items = [
    ["commits", s.commits], ["PRs", s.pullRequests], ["issues", s.issues], ["étoiles", s.stars], ["repos", s.repos],
  ];
  const max = Math.max(10, ...items.map(([, v]) => v));
  const base = 320, bh = 18, bstep = 22, maxBlocks = 8, colW = (HALF - 72) / items.length;
  let body = `<text x="36" y="72" font-size="13" class="m">12 derniers mois · échelle log</text>`;
  items.forEach(([name, v], k) => {
    const cx = 36 + colW * k + colW / 2;
    const blocks = v > 0 ? 1 + Math.round((Math.log10(v) / Math.log10(max)) * (maxBlocks - 1)) : 0;
    if (!blocks)
      body += `<rect class="a" ${delay(k * 0.25)} x="${n2(cx - 30)}" y="${base - bh}" width="60" height="${bh}" rx="4" fill="${p.sq[0]}" stroke="${p.border}"/>`;
    for (let j = 0; j < blocks; j++) {
      const fill = p.sq[Math.min(4, 1 + Math.floor((j / maxBlocks) * 4))];
      body += `<rect class="d" ${delay(k * 0.25 + j * 0.09)} x="${n2(cx - 30)}" y="${base - bh - j * bstep}" width="60" height="${bh}" rx="4" fill="${fill}"/>`;
    }
    const top = base - Math.max(1, blocks) * bstep;
    body += `<text class="f b" ${delay(k * 0.25 + blocks * 0.09 + 0.1)} x="${n2(cx)}" y="${top - 8}" font-size="22" text-anchor="middle">${fmtNum(v)}</text>`;
    body += `<text x="${n2(cx)}" y="${base + 28}" font-size="14" text-anchor="middle" class="m">${esc(name)}</text>`;
  });
  return card({ w: HALF, h: 380, p, body, label: "~/stats", sample: DATA.statsSample });
}

function percents(langs) {
  const top = langs.slice(0, 5);
  const restSize = langs.slice(5).reduce((s, l) => s + l.size, 0);
  if (restSize) top.push({ name: "Autres", size: restSize });
  const total = top.reduce((s, l) => s + l.size, 0);
  const raw = top.map((l) => (l.size / total) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => left-- > 0 && out[i]++);
  return top.map((l, i) => ({ name: l.name, pct: out[i] })).filter((l) => l.pct > 0);
}

async function languagesCard(p) {
  const langs = percents(DATA.languages);
  const colors = [p.sq[4], p.sq[3], p.sq[2], p.sq[1], p.muted, p.border];
  const cells = langs.flatMap((l, i) => Array(l.pct).fill(colors[i]));
  let body = "";
  cells.forEach((fill, i) => {
    const c = i % 10, r = Math.floor(i / 10);
    body += `<rect class="a" ${delay(i * 0.022)} x="${36 + c * 26}" y="${84 + r * 26}" width="22" height="22" rx="4" fill="${fill}"/>`;
  });
  langs.forEach((l, i) => {
    const y = 104 + i * 38;
    body += `<g class="f" ${delay(0.3 + i * 0.25)}><rect x="330" y="${y - 13}" width="16" height="16" rx="4" fill="${colors[i]}"/>` +
      `<text x="358" y="${y}" font-size="16">${esc(truncate(l.name, 14))}</text>` +
      `<text x="${HALF - 36}" y="${y}" font-size="16" text-anchor="end" class="b">${l.pct}%</text></g>`;
  });
  return card({ w: HALF, h: 380, p, body, label: "~/languages  1 carré = 1 %", sample: DATA.languagesSample });
}

async function streakCard(p) {
  const days = DATA.calendar.days;
  const { longest, current } = streaks(days);
  const counts = days.map((d) => d.contributionCount).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (f) => counts[Math.floor(f * (counts.length - 1))] ?? 1;
  const level = (v) => (v === 0 ? 0 : v <= q(0.25) ? 1 : v <= q(0.5) ? 2 : v <= q(0.75) ? 3 : 4);
  const firstDow = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const gx = 36, gy = 80, step = 15.6, size = 12.4;
  const inLongest = (d) => longest.len && d.date >= longest.start && d.date <= longest.end;
  const litStep = longest.len ? Math.min(0.12, 2.4 / longest.len) : 0;
  const bright = p.accent;
  let body = "";
  let k = 0;
  days.forEach((d, i) => {
    const pos = i + firstDow, c = Math.floor(pos / 7), r = pos % 7;
    const x = n2(gx + c * step), y = n2(gy + r * step);
    body += `<rect class="a" ${delay(c * 0.03)} x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${p.sq[level(d.contributionCount)]}"/>`;
    if (inLongest(d))
      body += `<rect class="l" ${delay(1.7 + k++ * litStep)} x="${x - 1.5}" y="${y - 1.5}" width="${size + 3}" height="${size + 3}" rx="3.5" fill="${bright}" stroke="${p.text}" stroke-width="1"/>`;
  });
  const ly = gy + 7 * step + 34;
  body += `<text x="${gx}" y="${ly}" font-size="13" class="m">Moins</text>`;
  p.sq.forEach((c, i) => (body += `<rect x="${gx + 52 + i * 17}" y="${ly - 11}" width="12.4" height="12.4" rx="2.5" fill="${c}"/>`));
  body += `<text x="${gx + 52 + 5 * 17 + 6}" y="${ly}" font-size="13" class="m">Plus</text>`;
  if (longest.len)
    body += `<g><rect x="${gx + 210}" y="${ly - 11}" width="12.4" height="12.4" rx="2.5" fill="${bright}" stroke="${p.text}"/>` +
      `<text x="${gx + 230}" y="${ly}" font-size="13" class="m">plus longue série</text></g>`;
  const rx = 900;
  const range = (s) => (s.len ? `${fmtDate(s.start)} → ${fmtDate(s.end)}` : "aucune activité récente");
  const jours = (v) => `${fmtNum(v)} jour${v > 1 ? "s" : ""}`;
  body += `<g class="f" ${delay(0.4)}><text x="${rx}" y="96" font-size="40" class="b acc">${fmtNum(DATA.calendar.total)}</text>` +
    `<text x="${rx}" y="120" font-size="14" class="m">contributions · 12 derniers mois</text></g>`;
  body += `<g class="f" ${delay(0.8)}><text x="${rx}" y="164" font-size="14" class="m">Série actuelle</text>` +
    `<text x="${rx}" y="192" font-size="24" class="b">${jours(current.len)}</text>` +
    `<text x="${rx}" y="212" font-size="13" class="m">${esc(range(current))}</text></g>`;
  body += `<g class="f" ${delay(1.2)}><text x="${rx}" y="252" font-size="14" class="m">Plus longue série</text>` +
    `<text x="${rx}" y="280" font-size="24" class="b">${jours(longest.len)}</text>` +
    `<text x="${rx}" y="300" font-size="13" class="m">${esc(range(longest))}</text></g>`;
  return card({ w: FULL, h: 330, p, body, label: "~/streak", sample: DATA.calendarSample });
}

async function projectsHeading(p) {
  const rand = mulberry32(11);
  let body = `<text class="f b" x="36" y="84" font-size="32">Projets</text>`;
  for (let i = 0; i < 28; i++)
    body += `<rect class="a" ${delay(i * 0.04)} x="${FULL - 36 - 28 * 20 + i * 20}" y="${54 + (i % 2) * 0}" width="15" height="15" rx="3" fill="${p.sq[[1, 2, 3, 4, 0][Math.floor(rand() * 5)]]}"/>`;
  return card({ w: FULL, h: 116, p, body, label: "~/projects" });
}

async function projectCard(p, proj) {
  let body = `<text class="f b" x="32" y="66" font-size="24">${esc(truncate(proj.name, 34))}</text>`;
  wrap(proj.description, 54).slice(0, 3).forEach((line, i) => {
    body += `<text class="f m" ${delay(0.15 + i * 0.1)} x="32" y="${104 + i * 24}" font-size="16">${esc(line)}</text>`;
  });
  body += `<g class="f" ${delay(0.5)}><rect x="32" y="${178}" width="13" height="13" rx="3" fill="${p.accent}"/>` +
    `<text x="52" y="190" font-size="14">${esc(proj.language)}</text></g>`;
  let tx = 52 + textW(proj.language, 14) + 20;
  (proj.tags || []).slice(0, 3).forEach((tag, i) => {
    const tw = textW(tag, 13) + 18;
    body += `<g class="f" ${delay(0.6 + i * 0.1)}><rect x="${n2(tx)}" y="171" width="${n2(tw)}" height="26" rx="13" fill="${p.sq[0]}" stroke="${p.border}"/>` +
      `<text x="${n2(tx + tw / 2)}" y="188.5" font-size="13" text-anchor="middle" class="m">${esc(tag)}</text></g>`;
    tx += tw + 8;
  });
  for (let i = 0; i < 6; i++)
    body += `<rect class="a" ${delay(i * 0.07)} x="${HALF - 40 - i * 18}" y="34" width="13" height="13" rx="3" fill="${p.sq[4 - (i % 4)]}"/>`;
  return card({ w: HALF, h: 226, p, body });
}

async function linkCard(p, link) {
  const body = `<g class="a">${icon(link.icon, 24, 29, 32, p.accent)}</g>` +
    `<text class="f b" ${delay(0.15)} x="72" y="44" font-size="20">${esc(link.label)}</text>` +
    `<text class="f m" ${delay(0.3)} x="72" y="66" font-size="12">${esc(truncate(link.handle, 28))}</text>`;
  return card({ w: 300, h: 90, p, body });
}

async function footerCard(p) {
  let body = `<text class="f" x="36" y="60" font-size="20"><tspan class="acc b">$</tspan> git push origin main</text>`;
  const n = 40;
  for (let i = 0; i < n; i++) {
    const fill = p.sq[1 + Math.min(3, Math.floor((i / n) * 4))];
    body += `<rect class="a" ${delay(0.5 + i * 0.035)} x="${36 + i * 30}" y="84" width="24" height="24" rx="5" fill="${fill}"/>`;
  }
  body += `<text class="f m" ${delay(2.0)} x="36" y="146" font-size="15">Writing objects: 100% (${n}/${n}), done.</text>`;
  body += `<text class="f b acc" ${delay(2.25)} x="36" y="176" font-size="18">Everything up-to-date</text>`;
  return card({ w: FULL, h: 206, p, body });
}

// ---------- build ----------
const s = DATA.stats;
const longestNow = streaks(DATA.calendar.days).longest;
const langsNow = percents(DATA.languages);
const sampleNote = (flag) => (flag ? " (données d'exemple)" : "");
const plan = [
  { id: "header", make: headerCard, alt: `${config.fullName} : ${config.role}, ${config.location}. Nom en carrés de contribution.` },
  { id: "about", make: aboutCard, alt: `À propos, en git log : ${config.about.map((a) => `${a.message} (${a.date})`).join(" ; ")}` },
  { id: "stack", make: stackCard, alt: `Stack : ${config.stack.map((t) => t.name).join(", ")}` },
  { id: "stats", make: statsCard, alt: `Stats GitHub sur 12 mois${sampleNote(DATA.statsSample)} : ${s.commits} commits, ${s.pullRequests} PRs, ${s.issues} issues, ${s.stars} étoiles, ${s.repos} repos` },
  { id: "languages", make: languagesCard, alt: `Langages${sampleNote(DATA.languagesSample)} : ${langsNow.map((l) => `${l.name} ${l.pct} %`).join(", ")}` },
  { id: "streak", make: streakCard, alt: `Contributions${sampleNote(DATA.calendarSample)} : ${DATA.calendar.total} sur 12 mois, plus longue série ${longestNow.len} jour${longestNow.len > 1 ? "s" : ""}` },
  { id: "projects", make: projectsHeading, alt: "Projets" },
  ...config.projects.slice(0, 4).map((proj, i) => ({
    id: `project-${i + 1}`, make: (p) => projectCard(p, proj), alt: `${proj.name} : ${proj.description}`, link: proj.link,
  })),
  ...config.links.slice(0, 4).map((link, i) => ({
    id: `link-${i + 1}`, make: (p) => linkCard(p, link), alt: `${link.label} : ${link.handle}`, link: link.url,
  })),
  { id: "footer", make: footerCard, alt: "git push origin main : Everything up-to-date" },
];

await fs.rm(CARDS, { recursive: true, force: true });
await fs.mkdir(CARDS, { recursive: true });
for (const item of plan)
  for (const mode of ["light", "dark"])
    await fs.writeFile(path.join(CARDS, `${item.id}-${mode}.svg`), await item.make(PALETTES[mode], mode));

const pic = (item, width) => {
  const src = (m) => `profile/cards/${item.id}-${m}.svg`;
  const tag = `<picture><source media="(prefers-color-scheme: dark)" srcset="${src("dark")}"><source media="(prefers-color-scheme: light)" srcset="${src("light")}"><img src="${src("light")}" width="${width}" alt="${esc(item.alt)}"></picture>`;
  return item.link ? `<a href="${esc(item.link)}">${tag}</a>` : tag;
};
const byId = (id) => plan.find((x) => x.id === id);
const projects = plan.filter((x) => x.id.startsWith("project-"));
const links = plan.filter((x) => x.id.startsWith("link-"));
const pairs = (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += 2) out.push(`<p align="center">\n  ${list.slice(i, i + 2).map((x) => pic(x, "49%")).join("\n  ")}\n</p>`);
  return out.join("\n\n");
};

const readme = `<!-- Generated by profile/render.mjs. Edit profile/config.json instead of this file. -->

${pic(byId("header"), "100%")}

${pic(byId("about"), "100%")}

${pic(byId("stack"), "100%")}

<p align="center">
  ${pic(byId("stats"), "49%")}
  ${pic(byId("languages"), "49%")}
</p>

${pic(byId("streak"), "100%")}

${pic(byId("projects"), "100%")}

${pairs(projects)}

<p align="center">
  ${links.map((x) => pic(x, "23%")).join("\n  ")}
</p>

${pic(byId("footer"), "100%")}
`;
await fs.writeFile(path.join(ROOT, "README.md"), readme);

// local preview: the README layout in light and dark, at GitHub's README width
const previewCol = (mode, bg) => {
  const html = readme
    .replace(/<!--.*?-->/s, "")
    .replace(/<picture>.*?<img src="profile\/cards\/([\w-]+)-light\.svg"/gs, `<picture><img src="../cards/$1-${mode}.svg"`);
  return `<section style="background:${bg};padding:24px"><h2 style="color:${mode === "dark" ? "#e6edf3" : "#1f2328"};font:600 16px system-ui">${mode}</h2><article style="width:830px">${html}</article></section>`;
};
await fs.mkdir(path.join(DIR, "data"), { recursive: true });
await fs.writeFile(
  path.join(DIR, "data", "preview.html"),
  `<!doctype html><meta charset="utf-8"><title>Profile preview</title><style>body{margin:0;display:flex;gap:0;flex-wrap:wrap}img{max-width:100%}p{margin:0 0 8px}</style>` +
    previewCol("light", "#ffffff") + previewCol("dark", "#0d1117")
);

console.log(`Rendered ${plan.length * 2} cards${real ? " with real data" : " with SAMPLE data"} and README.md.`);
