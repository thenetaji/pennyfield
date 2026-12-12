// Source of the app icons: white marks on a black field with a faint cool glow at the top, like the app's glass cards.
// `render.mjs` writes these SVGs next to this file and renders them to the PNGs app.json points at.
//
// A mark is drawn in a 1024 box. `ink` shapes take the mark's paint, `cuts` are punched out of it (drawn black,
// or as real holes when the icon has no background), and `dims` are ink at lower opacity.

const FIELD = { top: "#262A33", mid: "#0B0C0F", base: "#000000" };
const INK = ["#FFFFFF", "#C9CCD3"];

const fx = (n) => +n.toFixed(2);
const pill = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" PAINT/>`;

/** `id` is the alternate icon name iOS and Android see (PascalCase); the default icon has none. */
export const MARKS = [
  {
    id: "default",
    // A P whose bowl is a coin. Shifted left so the stem and bowl sit optically centred.
    dx: -23,
    ink: [`<rect x="300" y="210" width="128" height="604" rx="64" PAINT/>`, `<circle cx="560" cy="420" r="210" PAINT/>`],
    cuts: [`<circle cx="560" cy="420" r="92" PAINT/>`],
  },
  {
    id: "Receipt",
    ink: [`<path d="M300 220 q0-40 40-40 h344 q40 0 40 40 v624 ${"l-26.5 -40 -26.5 40 ".repeat(8)}z" PAINT/>`],
    cuts: [pill(370, 310, 200, 40), pill(370, 390, 284, 40), pill(370, 470, 236, 40), pill(510, 600, 144, 48)],
    cutOpacity: [0.22, 0.22, 0.22, 1],
  },
  {
    id: "FieldCoin",
    // A coin cut into furrows, like rows in a ledger.
    ink: [`<circle cx="512" cy="512" r="300" PAINT/>`],
    cuts: [0, 1, 2, 3, 4].map((i) => `<rect x="180" y="${296 + i * 96}" width="664" height="36" PAINT/>`),
  },
  {
    id: "Trend",
    ink: [
      `<path d="M232 700 L420 560 L540 640 L792 360" fill="none" STROKE stroke-width="72" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<circle cx="792" cy="360" r="66" PAINT/>`,
    ],
    dims: [{ el: pill(232, 800, 560, 16), opacity: 0.14 }],
    dy: -40,
  },
  { id: "Glass", glass: true },
  {
    id: "Stack",
    ink: [pill(272, 690, 480, 104), pill(272, 560, 480, 104)],
    dims: [
      { el: pill(272, 430, 480, 104), opacity: 0.72 },
      { el: pill(272, 300, 480, 104), opacity: 0.44 },
    ],
    dy: -35,
  },
];

const svg = (body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs ? `\n  <defs>${defs}\n  </defs>` : ""}${body}\n</svg>\n`;

const paint = (el, color) => el.replace("PAINT", `fill="${color}"`).replace("STROKE", `stroke="${color}"`);

function place(mark, scale) {
  const dx = (mark.dx ?? 0) * scale;
  const dy = (mark.dy ?? 0) * scale;
  return `translate(${fx(512 + dx)} ${fx(512 + dy)}) scale(${scale}) translate(-512 -512)`;
}

/** The mark in `ink` paint. With `holes`, cuts go through to transparency; otherwise they are drawn black. */
function drawMark(mark, { scale = 1, ink = "url(#ink)", holes = false } = {}) {
  if (mark.glass) return drawGlass({ scale, ink, holes });
  const t = place(mark, scale);
  const inkEls = mark.ink.map((el) => paint(el, ink)).join("");
  const dims = (mark.dims ?? []).map((d) => `<g opacity="${d.opacity}">${paint(d.el, ink)}</g>`).join("");
  const cuts = mark.cuts ?? [];
  if (holes && cuts.length) {
    const id = `cut-${mark.id}`;
    const mask = `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/><g transform="${t}">${cuts.map((el) => paint(el, "#000")).join("")}</g></mask>`;
    return {
      defs: mask,
      body: `\n  <g mask="url(#${id})"><g transform="${t}">${inkEls}</g></g><g transform="${t}">${dims}</g>`,
    };
  }
  // Cuts drawn in black stay inside the ink, so a cut wider than the mark doesn't show on the field.
  const clipId = `ink-${mark.id}`;
  const clip = cuts.length ? `<clipPath id="${clipId}">${mark.ink.map((el) => paint(el, "#000")).join("")}</clipPath>` : "";
  const drawnCuts = cuts
    .map((el, i) => `<g opacity="${mark.cutOpacity?.[i] ?? 1}">${paint(el, "#000")}</g>`)
    .join("");
  const clipped = cuts.length ? `<g clip-path="url(#${clipId})">${drawnCuts}</g>` : "";
  return { defs: "", body: `\n  <g transform="${t}">${clip}${inkEls}${clipped}${dims}</g>` };
}

/** A frosted card over a white coin; the coin shows blurred through the card. */
function drawGlass({ scale, ink, holes }) {
  const t = place({}, scale);
  const c = { x: 220, y: 400, w: 560, h: 360, r: 64 };
  const card = (attrs, grow = 0) =>
    `<rect x="${c.x - grow}" y="${c.y - grow}" width="${c.w + grow * 2}" height="${c.h + grow * 2}" rx="${c.r + grow}" ${attrs}/>`;
  const lines = (fill, a, b) =>
    `<rect x="284" y="640" width="200" height="40" rx="20" fill="${fill}" opacity="${a}"/><rect x="284" y="580" width="120" height="28" rx="14" fill="${fill}" opacity="${b}"/>`;
  if (holes) {
    // Flat: a gap separates the coin from the card, and the card's lines are cut out.
    const mask = `<mask id="cut-glass" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/><g transform="${t}">${card('fill="#000"', 28)}</g></mask><mask id="cut-lines" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/><g transform="${t}">${lines("#000", 1, 1)}</g></mask>`;
    return {
      defs: mask,
      body: `\n  <g mask="url(#cut-glass)"><g transform="${t}"><circle cx="640" cy="380" r="170" fill="${ink}"/></g></g><g mask="url(#cut-lines)"><g transform="${t}">${card(`fill="${ink}"`)}</g></g>`,
    };
  }
  const defs = `
    <filter id="frost" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="34"/></filter>
    <clipPath id="card"><rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${c.r}"/></clipPath>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#fff" stop-opacity="0.04"/></linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0.06"/></linearGradient>`;
  const body = `
  <g transform="${t}">
    <circle cx="640" cy="380" r="170" fill="${ink}"/>
    ${card('fill="#0E1014"')}
    <g clip-path="url(#card)"><circle cx="640" cy="380" r="170" fill="#fff" opacity="0.75" filter="url(#frost)"/></g>
    ${card('fill="url(#glass)"')}
    ${card('fill="none" stroke="url(#rim)" stroke-width="6"')}
    ${lines("#fff", 0.85, 0.35)}
  </g>`;
  return { defs, body };
}

const fieldDefs = `
    <radialGradient id="field" cx="0.5" cy="0" r="0.9">
      <stop offset="0" stop-color="${FIELD.top}"/><stop offset="0.55" stop-color="${FIELD.mid}"/><stop offset="1" stop-color="${FIELD.base}"/>
    </radialGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${INK[0]}"/><stop offset="1" stop-color="${INK[1]}"/>
    </linearGradient>`;
const field = `\n  <rect width="1024" height="1024" fill="url(#field)"/>`;

/** Background colour for Android adaptive icons (the field's mid tone). */
export const BACKGROUND = FIELD.mid;

/** iOS light / default icon: the glowing field and the mark. Opaque. */
export function appIcon(mark) {
  const m = drawMark(mark);
  return svg(field + m.body, fieldDefs + m.defs);
}

/** iOS dark appearance: the mark on transparent; the system supplies its dark backdrop. */
export function appIconDark(mark) {
  const m = drawMark(mark, { holes: true });
  return svg(m.body, fieldDefs + m.defs);
}

/** iOS tinted appearance: grayscale on black; the system maps luminance to the user's tint. */
export function appIconTinted(mark) {
  const m = drawMark(mark, { ink: "#E6E6E6" });
  return svg(`\n  <rect width="1024" height="1024" fill="#000"/>${m.body}`, m.defs);
}

/** Android adaptive foreground: transparent, inside the 66dp safe circle (r ≈ 313px of 1024). */
const ANDROID_SCALE = 0.66;
export function androidForeground(mark) {
  const m = drawMark(mark, { scale: ANDROID_SCALE });
  return svg(m.body, fieldDefs + m.defs);
}

export function androidMonochrome(mark) {
  const m = drawMark(mark, { scale: ANDROID_SCALE, ink: "#fff", holes: true });
  return svg(m.body, m.defs);
}

export function androidBackground() {
  return svg(field, fieldDefs);
}

/** Web favicon: the mark a little larger, so it holds at 16–32px. */
export function favicon(mark) {
  const m = drawMark(mark, { scale: 1.12 });
  return svg(field + m.body, fieldDefs + m.defs);
}
