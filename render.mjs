// Builds dark_mode.svg from portrait.txt + neofetch.json (+ live GitHub stats when available).
// Every ASCII glyph is placed explicitly, so it looks the same on any device/font.
//   node render.mjs            -> live stats from the GitHub API (falls back to neofetch.json)
//   node render.mjs stats.json -> use stats from a file (offline preview)
import { readFileSync, writeFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync("neofetch.json", "utf8"));
const art = readFileSync("portrait.txt", "utf8").replace(/\s+$/, "").split("\n");

// ---------- stats ----------
async function liveStats() {
  const h = { "User-Agent": "profile-card", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const get = async (p) => { const r = await fetch(`https://api.github.com/users/${cfg.login}${p}`, { headers: h }); if (!r.ok) throw Error(`GitHub HTTP ${r.status}`); return r.json(); };
  const u = await get("");
  let stars = 0;
  for (let page = 1; ; page++) {
    const list = await get(`/repos?per_page=100&page=${page}`);
    stars += list.reduce((s, r) => s + r.stargazers_count, 0);
    if (list.length < 100) break;
  }
  const start = new Date(u.created_at), now = new Date();
  let m = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth();
  if (now.getUTCDate() < start.getUTCDate()) m--;
  const mark = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, start.getUTCDate()));
  return { repos: u.public_repos, stars, followers: u.followers, following: u.following,
    uptime: `${Math.floor(m / 12)} years, ${m % 12} months, ${Math.floor((now - mark) / 86400000)} days` };
}
let stats;
if (process.argv[2]) stats = JSON.parse(readFileSync(process.argv[2], "utf8"));
else { try { stats = await liveStats(); } catch (e) { console.warn("Live stats unavailable, using fallback:", e.message); stats = { ...cfg.fallbackStats }; } }

// ---------- layout ----------
const C = { bg: "#1e1e2e", fg: "#cdd6f4", key: "#cba6f7", val: "#a6e3a1", line: "#585b70" };
const PX = 2.00, PY = 4.20, ART_FS = 3.3;        // glyph pitch / font size of the portrait
const FS = 15.5, CH = 9.35, ROW = 20;             // info text: font size, char width, row height
const PAD = 14, INFO_X = 490, INFO_END = 1081, W = 1100;
const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// info column first, so we know the card height
const out = [];
let y = 34;
const text = (x, yy, s, fill, anchor = "start") => out.push(`<text x="${x}" y="${yy}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`);
const rule = (t) => { text(INFO_X, y, t, C.fg); out.push(`<path d="M${INFO_X + 12 + t.length * CH} ${y - 5}H${INFO_END}" stroke="${C.line}"/>`); y += ROW; };
function field(k, v, x = INFO_X, end = INFO_END) {
  v = String(v);
  const a = x + 30 + k.length * CH, b = end - v.length * CH - 9;
  text(x, y, "·", C.line); text(x + 17, y, k + ":", C.key); text(end, y, v, C.val, "end");
  if (b > a) out.push(`<path d="M${a} ${y - 3}H${b}" stroke="${C.line}" stroke-width="2" stroke-dasharray="2 7"/>`);
}
rule(cfg.title);
for (const [i, s] of cfg.sections.entries()) {
  if (s.title) rule(s.title);
  for (const [k, v] of s.fields) {
    const val = v.replace("{{uptime}}", stats.uptime ?? "");
    if (!val) continue;                      // skip lines whose value isn't available (e.g. uptime offline)
    field(k, val); y += ROW;
  }
  y += ROW;
}
rule("- GitHub Stats");
field("Repos", stats.repos, INFO_X, INFO_X + 293); field("Stars", stats.stars, INFO_X + 316); y += ROW;
field("Followers", stats.followers, INFO_X, INFO_X + 293); field("Following", stats.following, INFO_X + 316);
const H = Math.max(Math.ceil(y + 26), Math.ceil(art.length * PY + 44));

// portrait, vertically centered
const artTop = (H - art.length * PY) / 2 + PY;
const glyphs = [];
art.forEach((line, i) => Array.from(line).forEach((ch, j) => {
  if (ch !== " ") glyphs.push(`<text x="${(PAD + j * PX).toFixed(2)}" y="${(artTop + i * PY).toFixed(2)}">${esc(ch)}</text>`);
}));

const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="DejaVu Sans Mono,Menlo,Consolas,monospace" font-size="${FS}" fill="${C.fg}">`,
  `<rect width="${W}" height="${H}" rx="15" fill="${C.bg}"/>`,
  `<g font-size="${ART_FS}" fill="${C.fg}" xml:space="preserve">`, ...glyphs, `</g>`,
  ...out, `</svg>`,
].join("\n");
writeFileSync("dark_mode.svg", svg + "\n");
console.log(`dark_mode.svg  ${W}x${H}, ${glyphs.length} glyphs`);
