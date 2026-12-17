// Make every app icon from the masters in branding/:
//
//   npm run icons
//
// Android: vector drawables for the adaptive icon (foreground and themed
// monochrome layers) and for Android 7's plain icon, in android/app/src/main/res.
// Web: the browser-tab favicon, the apple-touch-icon and the manifest icons, in
// static/. The PNGs are drawn by Playwright's Chromium, which the e2e tests
// already need. The masters are drawn as approved: this only moves and scales
// them on a canvas, never redraws them.
//
// Android's VectorDrawable has no stroke-dasharray, so the master's dotted tail
// (round caps on zero-length dashes) becomes real circles, placed where the
// dashes fall along the curve.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const branding = join(app, 'branding');
const res = join(app, 'android', 'app', 'src', 'main', 'res');
const web = join(app, 'static');

/** @param {string} tag @param {string} name */
function attr(tag, name) {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : null;
}

/** @param {string} d an SVG path of one M and any number of absolute C segments @returns {number[][]} cubic segments, 8 numbers each */
export function cubics(d) {
  const tokens = d.match(/[MC]|-?\d*\.?\d+/g) ?? [];
  if (tokens[0] !== 'M' || tokens.some((t) => /[A-Za-z]/.test(t) && t !== 'M' && t !== 'C')) {
    throw new Error(`Only "M x y C ..." paths are supported: ${d}`);
  }
  const nums = tokens.filter((t) => t !== 'M' && t !== 'C').map(Number);
  /** @type {number[][]} */
  const out = [];
  let [x, y] = nums.slice(0, 2);
  for (let i = 2; i + 6 <= nums.length; i += 6) {
    const seg = [x, y, ...nums.slice(i, i + 6)];
    out.push(seg);
    [x, y] = nums.slice(i + 4, i + 6);
  }
  return out;
}

/** @param {number[]} s @param {number} t */
function at(s, t) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
  return [a * s[0] + b * s[2] + c * s[4] + e * s[6], a * s[1] + b * s[3] + c * s[5] + e * s[7]];
}

/**
 * Where a dash pattern of "0 gap" puts its dots along a path: one at the start,
 * then one every gap of arc length, as a browser draws it.
 * @param {string} d @param {number} gap @returns {[number, number][]}
 */
export function dotsAlong(d, gap) {
  /** @type {[number, number][]} */
  const dots = [];
  let next = 0;
  let walked = 0;
  for (const seg of cubics(d)) {
    let prev = at(seg, 0);
    const steps = 4000;
    for (let i = 1; i <= steps; i++) {
      const p = at(seg, i / steps);
      const len = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      while (next <= walked + len + 1e-9) {
        const f = len === 0 ? 0 : (next - walked) / len;
        dots.push([prev[0] + f * (p[0] - prev[0]), prev[1] + f * (p[1] - prev[1])]);
        next += gap;
      }
      walked += len;
      prev = p;
    }
  }
  return dots;
}

const n = (/** @type {number} */ v) => String(Math.round(v * 100) / 100);
/** @param {number} cx @param {number} cy @param {number} r */
const circle = (cx, cy, r) =>
  `M${n(cx - r)},${n(cy)}a${n(r)},${n(r)} 0,1 1,${n(2 * r)},0a${n(r)},${n(r)} 0,1 1,${n(-2 * r)},0Z`;
/** @param {string} c */
const color = (c) => (c.length === 7 ? '#FF' + c.slice(1).toUpperCase() : c.toUpperCase());

/**
 * One master SVG as VectorDrawable elements: the mark, in the master's own
 * group transform, and the background shape when there is one.
 * @param {string} svg @param {{ background?: 'as-drawn' | 'circle' | 'none' }} [options]
 * @returns {string}
 */
export function vectorBody(svg, { background = 'as-drawn' } = {}) {
  const g = /<g transform="translate\(256 256\) scale\(([\d.]+)\) translate\((-?[\d.]+) (-?[\d.]+)\)">/.exec(svg);
  if (!g) throw new Error('The master has no "translate(256 256) scale(s) translate(x y)" group');
  const [s, tx, ty] = [Number(g[1]), Number(g[2]), Number(g[3])];
  const lines = [];
  const rect = /<rect [^>]*>/.exec(svg)?.[0];
  if (rect && background !== 'none') {
    const fill = color(/** @type {string} */ (attr(rect, 'fill')));
    const rx = Number(attr(rect, 'rx') ?? 0);
    const d =
      background === 'circle'
        ? circle(256, 256, 256)
        : rx > 0
          ? `M${rx},0h${512 - 2 * rx}a${rx},${rx} 0,0 1,${rx},${rx}v${512 - 2 * rx}a${rx},${rx} 0,0 1,-${rx},${rx}h-${512 - 2 * rx}a${rx},${rx} 0,0 1,-${rx},-${rx}v-${512 - 2 * rx}a${rx},${rx} 0,0 1,${rx},-${rx}Z`
          : 'M0,0h512v512h-512Z';
    lines.push(`    <path android:fillColor="${fill}" android:pathData="${d}" />`);
  }
  // translate(256 256) scale(s) translate(tx ty): x' = s*x + 256 + s*tx
  lines.push(
    `    <group android:scaleX="${s}" android:scaleY="${s}" android:translateX="${n(256 + s * tx)}" android:translateY="${n(256 + s * ty)}">`
  );
  for (const tag of svg.match(/<(path|circle) [^>]*>/g) ?? []) {
    if (tag.startsWith('<path')) {
      const d = /** @type {string} */ (attr(tag, 'd'));
      const stroke = color(/** @type {string} */ (attr(tag, 'stroke')));
      const width = Number(attr(tag, 'stroke-width'));
      if (attr(tag, 'stroke-linecap') !== 'round') throw new Error(`Expected round caps: ${tag}`);
      const dash = attr(tag, 'stroke-dasharray');
      if (dash) {
        const [on, gap] = dash.split(/[\s,]+/).map(Number);
        if (on !== 0) throw new Error(`Only "0 gap" dashes (dots) are supported: ${tag}`);
        const dots = dotsAlong(d, gap).map(([x, y]) => circle(x, y, width / 2)).join('');
        lines.push(`        <!-- the dotted tail: stroke-dasharray="${dash}" as circles -->`);
        lines.push(`        <path android:fillColor="${stroke}" android:pathData="${dots}" />`);
      } else {
        lines.push(
          `        <path android:strokeColor="${stroke}" android:strokeWidth="${width}" android:strokeLineCap="round" android:pathData="${d.replace(/\s+/g, ' ')}" />`
        );
      }
    } else {
      const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => Number(attr(tag, a)));
      const fill = color(/** @type {string} */ (attr(tag, 'fill')));
      const stroke = attr(tag, 'stroke');
      const width = Number(attr(tag, 'stroke-width') ?? 0);
      if (stroke && width > 0) {
        // A stroke is centred on the edge: a ring from r - w/2 to r + w/2.
        lines.push(`        <path android:fillColor="${color(stroke)}" android:pathData="${circle(cx, cy, r + width / 2)}" />`);
        lines.push(`        <path android:fillColor="${fill}" android:pathData="${circle(cx, cy, r - width / 2)}" />`);
      } else {
        lines.push(`        <path android:fillColor="${fill}" android:pathData="${circle(cx, cy, r)}" />`);
      }
    }
  }
  lines.push('    </group>');
  return lines.join('\n');
}

/** @param {string} source @param {string} note @param {number} dp @param {string} body */
function vector(source, note, dp, body) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by npm run icons from app/branding/${source}: do not edit by hand. ${note} -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${dp}dp"
    android:height="${dp}dp"
    android:viewportWidth="512"
    android:viewportHeight="512">
${body}
</vector>
`;
}

const ADAPTIVE = `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by npm run icons: do not edit by hand. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;

export const WEB_ICONS = [
  { file: 'apple-touch-icon.png', master: 'spoorsny-icon.svg', size: 180 },
  { file: 'icons/icon-192.png', master: 'spoorsny-icon-rounded.svg', size: 192 },
  { file: 'icons/icon-512.png', master: 'spoorsny-icon-rounded.svg', size: 512 },
  { file: 'icons/maskable-192.png', master: 'spoorsny-icon.svg', size: 192 },
  { file: 'icons/maskable-512.png', master: 'spoorsny-icon.svg', size: 512 }
];

/** @param {string} name */
const master = (name) => readFileSync(join(branding, name), 'utf-8');

/** @param {string} file @param {string} text */
function write(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`wrote ${file}`);
}

/** Draws an SVG at an exact pixel size with Chromium. @param {import('@playwright/test').Page} page @param {string} svg @param {number} size */
export async function rasterise(page, svg, size) {
  await page.setViewportSize({ width: size, height: size });
  const sized = svg.replace(/width="512" height="512"/, `width="${size}" height="${size}"`);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${sized}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

async function main() {
  const fg = 'The art sits inside the 66dp safe zone of the 108dp canvas.';
  write(join(res, 'drawable', 'ic_launcher_foreground.xml'),
    vector('android-foreground.svg', fg, 108, vectorBody(master('android-foreground.svg'))));
  write(join(res, 'drawable', 'ic_launcher_monochrome.xml'),
    vector('android-monochrome.svg', 'The themed icon layer: Android uses only its shape.', 108, vectorBody(master('android-monochrome.svg'))));
  write(join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), ADAPTIVE);
  write(join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), ADAPTIVE);
  // Android 7 (API 24 and 25) has no adaptive icons: the whole icon as drawn.
  // A vector here outranks any density PNG, so there are none.
  write(join(res, 'mipmap-anydpi', 'ic_launcher.xml'),
    vector('spoorsny-icon-rounded.svg', 'Android 7, which has no adaptive icons: the icon as drawn.', 48, vectorBody(master('spoorsny-icon-rounded.svg'))));
  write(join(res, 'mipmap-anydpi', 'ic_launcher_round.xml'),
    vector('spoorsny-icon.svg', 'Android 7 round icon: the full-bleed icon on a circle.', 48, vectorBody(master('spoorsny-icon.svg'), { background: 'circle' })));
  const bg = /fill="(#[0-9a-fA-F]{6})"/.exec(master('spoorsny-icon.svg'))?.[1]?.toUpperCase();
  write(join(res, 'values', 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${bg}</color>
</resources>
`);

  copyFileSync(join(branding, 'spoorsny-icon-light.svg'), join(web, 'favicon.svg'));
  console.log(`wrote ${join(web, 'favicon.svg')}`);
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const icon of WEB_ICONS) {
      const png = await rasterise(page, master(icon.master), icon.size);
      mkdirSync(dirname(join(web, icon.file)), { recursive: true });
      writeFileSync(join(web, icon.file), png);
      console.log(`wrote ${join(web, icon.file)} (${icon.size} px)`);
    }
  } finally {
    await browser.close();
  }
}

if (basename(process.argv[1] ?? '') === 'icons.mjs') await main();
