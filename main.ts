// Draw the Cutest Puppy — one close-up puppy face in a warm basket.
// Node 22 stdlib only (node:fs, node:path, node:zlib). Own PNG encoder.
// Deterministic: seeded PRNG only, no Date/Math.random/network.
// Writes one 1024x1024 PNG to $MAKEFUN_OUTPUT_DIR/entry.png.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const buf = new Uint8Array(W * H * 3);

// --- seeded PRNG (mulberry32) — deterministic ---
let _s = 20261206;
function rnd() {
  _s |= 0; _s = (_s + 0x6d2b79f5) | 0;
  let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rr(a, b) { return a + rnd() * (b - a); }
function ri(a, b) { return Math.floor(rr(a, b + 1)); }

// --- pixel helpers ---
function setPx(x, y, r, g, b) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
}
function blendPx(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  if (a >= 1) { setPx(x, y, r, g, b); return; }
  const i = (y * W + x) * 3;
  buf[i] = Math.round(buf[i] * (1 - a) + r * a);
  buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + g * a);
  buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + b * a);
}
function fillRect(x0, y0, x1, y1, c) {
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) setPx(x, y, c[0], c[1], c[2]);
}
function fillEllipse(cx, cy, rx, ry, c, alpha = 1) {
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    const dx = Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
    for (let x = Math.max(x0, Math.floor(cx - dx)); x <= Math.min(x1, Math.ceil(cx + dx)); x++) {
      if (alpha >= 1) setPx(x, y, c[0], c[1], c[2]); else blendPx(x, y, c[0], c[1], c[2], alpha);
    }
  }
}
function fillCircle(cx, cy, r, c, alpha = 1) { fillEllipse(cx, cy, r, r, c, alpha); }
// thick line segment
function thickLine(x0, y0, x1, y1, w, c, alpha = 1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const steps = Math.ceil(len) + 1;
  const r = w / 2;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = x0 + dx * t, cy = y0 + dy * t;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      if (ox * ox + oy * oy <= r * r) {
        if (alpha >= 1) setPx(Math.round(cx + ox), Math.round(cy + oy), c[0], c[1], c[2]);
        else blendPx(Math.round(cx + ox), Math.round(cy + oy), c[0], c[1], c[2], alpha);
      }
    }
  }
}
// scanline polygon fill
function fillPoly(pts, c, alpha = 1) {
  let minY = H, maxY = 0;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.floor(xs[k])); x <= Math.min(W - 1, Math.ceil(xs[k + 1])); x++) {
        if (alpha >= 1) setPx(x, y, c[0], c[1], c[2]); else blendPx(x, y, c[0], c[1], c[2], alpha);
      }
    }
  }
}
// rotated ellipse (for floppy ears)
function fillRotEllipse(cx, cy, rx, ry, ang, c) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const x0 = Math.max(0, Math.floor(cx - rx - ry)), x1 = Math.min(W - 1, Math.ceil(cx + rx + ry));
  const y0 = Math.max(0, Math.floor(cy - rx - ry)), y1 = Math.min(H - 1, Math.ceil(cy + rx + ry));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x - cx, dy = y - cy;
    const u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry;
    if (u * u + v * v <= 1) setPx(x, y, c[0], c[1], c[2]);
  }
}

// ---------- palette ----------
const WALL_TOP = [246, 231, 199], WALL_BOT = [232, 204, 158];
const SEAM = [206, 178, 128];
const WIN_GLOW = [255, 233, 168], WIN_FRAME = [138, 90, 43], WIN_PANE = [255, 214, 130];
const BASK_D = [138, 97, 52], BASK_M = [185, 138, 78], BASK_L = [217, 171, 106];
const BLANK_R = [192, 57, 43], BLANK_RD = [150, 40, 30], BLANK_C = [245, 230, 200];
const FUR = [247, 227, 176], FUR_SH = [232, 201, 138], FUR_DK = [201, 143, 78];
const EAR = [196, 138, 74], EAR_IN = [168, 111, 56];
const MUZ = [253, 243, 216];
const NOSE = [58, 42, 32], EYE_D = [42, 26, 18], IRIS = [122, 74, 31];
const BLUSH = [240, 160, 128];
const RIBBON = [192, 57, 43];

// ---------- 1. warm wall ----------
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  const r = Math.round(WALL_TOP[0] + (WALL_BOT[0] - WALL_TOP[0]) * t);
  const g = Math.round(WALL_TOP[1] + (WALL_BOT[1] - WALL_TOP[1]) * t);
  const b = Math.round(WALL_TOP[2] + (WALL_BOT[2] - WALL_TOP[2]) * t);
  for (let x = 0; x < W; x++) setPx(x, y, r, g, b);
}
// plank seams + subtle wall speckle
for (const sx of [128, 384, 640, 896]) {
  for (let y = 0; y < 820; y++) { setPx(sx, y, SEAM[0], SEAM[1], SEAM[2]); setPx(sx + 1, y, 250, 238, 210); }
}
for (let i = 0; i < 5200; i++) {
  const x = ri(0, W - 1), y = ri(0, 800);
  const d = ri(-9, 9);
  blendPx(x, y, 200 + d, 175 + d, 140 + d, 0.16);
}
// wood grain: wavy vertical lines per plank + knots
for (let p = 0; p < 8; p++) {
  const x0 = p * 128 + 22;
  for (let g = 0; g < 5; g++) {
    const gx = x0 + g * 22 + ri(-4, 4);
    let px = gx;
    for (let y = 0; y < 800; y += 4) {
      px = gx + Math.round(Math.sin(y * 0.02 + g) * 5);
      thickLine(px, y, px + ri(-2, 2), y + 4, 2, [196, 168, 118], 0.28);
    }
  }
  // knot
  const kx = x0 + ri(20, 100), ky = ri(120, 700);
  fillEllipse(kx, ky, 12, 18, [190, 160, 110], 0.5);
  fillEllipse(kx, ky, 6, 9, [170, 138, 92], 0.5);
}
// small framed picture on the left wall (cozy + density)
fillRect(96, 120, 268, 272, [120, 78, 40]);
fillRect(108, 132, 256, 260, [250, 238, 208]);
fillEllipse(182, 196, 42, 34, [201, 143, 78]); // tiny dog head in the frame
fillEllipse(156, 188, 16, 22, [201, 143, 78]);
fillEllipse(208, 188, 16, 22, [201, 143, 78]);
fillCircle(172, 192, 5, [42, 26, 18]);
fillCircle(192, 192, 5, [42, 26, 18]);
fillEllipse(182, 208, 12, 8, [58, 42, 32]);
fillRect(108, 232, 256, 260, [201, 143, 78]); // little hill in the frame
fillCircle(232, 152, 12, [255, 228, 120]); // tiny sun in the frame

// ---------- 2. window, top-right, warm light ----------
fillRect(648, 58, 962, 342, WIN_FRAME);
fillRect(660, 70, 950, 330, WIN_GLOW);
// bright sun disc in the top-right pane
fillCircle(880, 128, 58, [255, 246, 200]);
fillCircle(880, 128, 44, [255, 238, 160]);
fillCircle(880, 128, 30, [255, 228, 120]);
// soft clouds in the other panes
fillEllipse(720, 130, 52, 20, [255, 252, 235], 0.85);
fillEllipse(748, 118, 36, 16, [255, 252, 235], 0.85);
fillEllipse(700, 268, 46, 18, [255, 252, 235], 0.8);
fillEllipse(726, 256, 32, 14, [255, 252, 235], 0.8);
fillEllipse(880, 272, 50, 18, [255, 252, 235], 0.8);
// sun glow inside panes
for (let y = 70; y < 330; y++) for (let x = 660; x < 950; x++) {
  const d = Math.hypot(x - 880, y - 130) / 260;
  const a = Math.max(0, 0.55 - d * 0.5);
  if (a > 0) blendPx(x, y, 255, 240, 190, a);
}
fillRect(798, 70, 812, 330, WIN_FRAME); // vertical bar
fillRect(660, 192, 950, 206, WIN_FRAME); // horizontal bar
// light rays falling down-left across the room
fillPoly([[700, 342], [760, 342], [430, 900], [330, 900]], [255, 240, 190], 0.16);
fillPoly([[800, 342], [850, 342], [560, 900], [470, 900]], [255, 240, 190], 0.13);
fillPoly([[620, 342], [660, 342], [300, 900], [220, 900]], [255, 240, 190], 0.10);

// ---------- 3. basket (bottom) ----------
// basket body: strong interlaced weave, big cells
for (let y = 830; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const row = Math.floor((y - 830) / 30);
    const col = Math.floor(x / 40) + (row % 2);
    const base = col % 2 === 0 ? BASK_M : BASK_D;
    const shade = Math.round(10 * Math.sin(x * 0.09 + row * 2.1));
    setPx(x, y, Math.max(0, base[0] + shade), Math.max(0, base[1] + shade), Math.max(0, base[2] + shade));
  }
}
// horizontal weave bands + vertical strand highlights
for (let y = 830; y < H; y += 30) for (let x = 0; x < W; x++) { setPx(x, y, BASK_L[0], BASK_L[1], BASK_L[2]); if (y + 2 < H) { setPx(x, y + 1, BASK_L[0], BASK_L[1], BASK_L[2]); setPx(x, y + 2, BASK_D[0], BASK_D[1], BASK_D[2]); } }
for (let x = 20; x < W; x += 40) for (let y = 830; y < H; y++) {
  if (Math.floor((y - 830) / 30) % 2 === 0) { setPx(x, y, BASK_L[0], BASK_L[1], BASK_L[2]); setPx(x + 1, y, BASK_L[0], BASK_L[1], BASK_L[2]); }
}
// basket rim: clear thick arc band below the chin, lighter tan, dark outline
for (let a = 0; a <= 180; a += 0.5) {
  const th = (a * Math.PI) / 180;
  const cx = 512 + Math.cos(th) * 520, cy = 812 + Math.sin(th) * 34;
  fillCircle(Math.round(cx), Math.round(cy), 17, BASK_D);
  fillCircle(Math.round(cx), Math.round(cy), 12, BASK_L);
  fillCircle(Math.round(cx), Math.round(cy), 5, BASK_M);
}

// ---------- 4. knitted blanket draped over rim, LEFT side only ----------
// wavy top edge, small checks (22px), stitch dots
for (let y = 762; y < 1024; y++) {
  const wave = Math.sin((y - 762) * 0.02) * 12;
  const x1 = Math.min(W, 400 + wave);
  for (let x = 0; x < x1; x++) {
    const cx = Math.floor(x / 22), cy = Math.floor((y - 762) / 22);
    const red = (cx + cy) % 2 === 0;
    const c = red ? BLANK_R : BLANK_C;
    setPx(x, y, c[0], c[1], c[2]);
  }
}
// knit stitch dots on the blanket
for (let y = 772; y < 1014; y += 11) for (let x = 6; x < 396; x += 11) {
  const cx = Math.floor(x / 22), cy = Math.floor((y - 762) / 22);
  const c = (cx + cy) % 2 === 0 ? BLANK_RD : [214, 196, 158];
  fillCircle(x, y, 2, c);
}

// ---------- 5. puppy: ears first (behind face) ----------
fillRotEllipse(232, 500, 92, 235, 0.38, EAR);
fillRotEllipse(792, 500, 92, 235, -0.38, EAR);
fillRotEllipse(246, 520, 55, 185, 0.38, EAR_IN);
fillRotEllipse(778, 520, 55, 185, -0.38, EAR_IN);
// ear fur strokes: dense, following the ear's fall (clamped inside the ear)
for (let i = 0; i < 4200; i++) {
  const side = i % 2 === 0 ? 1 : -1;
  const cx = side > 0 ? 792 : 232, cy = 500;
  const a = rr(-0.6, 0.6) + (side > 0 ? -0.38 : 0.38);
  const r0 = rr(20, 200);
  const x = cx + Math.sin(a) * r0 * 0.42, y = cy + Math.cos(a) * r0;
  const ex = x + rr(-5, 5), ey = Math.min(y + rr(9, 18), cy + 215);
  thickLine(x, y, ex, ey, 2, i % 3 === 0 ? FUR_DK : EAR, 0.6);
}
// second ear pass: darker contrast strokes so ears are not flat
for (let i = 0; i < 1600; i++) {
  const side = i % 2 === 0 ? 1 : -1;
  const cx = side > 0 ? 792 : 232, cy = 500;
  const a = rr(-0.55, 0.55) + (side > 0 ? -0.38 : 0.38);
  const r0 = rr(30, 190);
  const x = cx + Math.sin(a) * r0 * 0.42, y = cy + Math.cos(a) * r0;
  thickLine(x, y, x + rr(-4, 4), y + rr(10, 22), 2, [150, 96, 44], 0.5);
}

// ---------- 6. face ----------
fillEllipse(512, 470, 308, 292, FUR);
fillEllipse(360, 560, 132, 118, FUR);
fillEllipse(664, 560, 132, 118, FUR);
// forehead shading + cheek shading
fillEllipse(512, 300, 250, 120, FUR_SH, 0.35);
fillEllipse(330, 600, 120, 90, FUR_SH, 0.25);
fillEllipse(694, 600, 120, 90, FUR_SH, 0.25);
// forehead tuft: short upward fur strokes (no hard triangles)
for (let i = 0; i < 90; i++) {
  const x = 512 + rr(-46, 46), y = 196 + rr(0, 26);
  thickLine(x, y, x + rr(-7, 7), y - rr(10, 22), 2, i % 3 === 0 ? FUR_DK : FUR_SH, 0.7);
}
// dense fur across the whole face: short directional strokes (density + fluff)
for (let i = 0; i < 10000; i++) {
  const a = rr(0, Math.PI * 2), r = Math.sqrt(rnd());
  const x = 512 + Math.cos(a) * 296 * r, y = 470 + Math.sin(a) * 280 * r;
  const dir = Math.atan2(y - 470, x - 512) + rr(-0.5, 0.5);
  const len = rr(5, 13);
  const c = i % 5 === 0 ? FUR_DK : (i % 5 === 1 ? FUR_SH : FUR);
  thickLine(x, y, x + Math.cos(dir) * len, y + Math.sin(dir) * len, 2, c, 0.4);
}
// fur edge strokes around the face outline
for (let i = 0; i < 1500; i++) {
  const a = rr(0, Math.PI * 2);
  const ex = 512 + Math.cos(a) * 306, ey = 470 + Math.sin(a) * 290;
  const len = rr(6, 18);
  const c = i % 4 === 0 ? FUR_DK : (i % 4 === 1 ? FUR_SH : FUR);
  thickLine(ex, ey, ex + Math.cos(a) * len, ey + Math.sin(a) * len, 2, c, 0.55);
}
// soft fur speckle on the face
for (let i = 0; i < 2600; i++) {
  const a = rr(0, Math.PI * 2), r = Math.sqrt(rnd());
  const x = 512 + Math.cos(a) * 300 * r, y = 470 + Math.sin(a) * 284 * r;
  const d = ri(-7, 7);
  blendPx(Math.round(x), Math.round(y), 232 + d, 201 + d, 138 + d, 0.14);
}

// ---------- 7. eyes ----------
function eye(cx, cy) {
  // brow patch
  fillEllipse(cx, cy - 88, 78, 30, FUR_SH, 0.5);
  // eye white rim (subtle)
  fillCircle(cx, cy, 64, [250, 240, 214]);
  // iris
  fillCircle(cx, cy, 52, IRIS);
  // iris radial texture
  for (let i = 0; i < 90; i++) {
    const a = rr(0, Math.PI * 2), r0 = rr(14, 50);
    const x = cx + Math.cos(a) * r0, y = cy + Math.sin(a) * r0;
    blendPx(Math.round(x), Math.round(y), 90, 52, 20, 0.5);
  }
  // pupil
  fillCircle(cx, cy, 27, EYE_D);
  // catchlights
  fillCircle(cx - 18, cy - 20, 13, [255, 255, 255]);
  fillCircle(cx + 16, cy + 18, 6, [255, 255, 255], 0.9);
  // upper lid line
  for (let a = Math.PI * 1.08; a <= Math.PI * 1.92; a += 0.05) {
    const x = cx + Math.cos(a) * 66, y = cy + Math.sin(a) * 66 - 4;
    fillCircle(Math.round(x), Math.round(y), 4, FUR_DK);
  }
}
eye(398, 442);
eye(626, 442);

// ---------- 8. muzzle, nose, mouth ----------
fillEllipse(512, 648, 172, 112, MUZ);
// muzzle shading under nose
fillEllipse(512, 690, 120, 60, [240, 222, 180], 0.6);
// muzzle fur: short strokes so the big cream area is not flat
for (let i = 0; i < 1800; i++) {
  const a = rr(0, Math.PI * 2), r = Math.sqrt(rnd());
  const x = 512 + Math.cos(a) * 164 * r, y = 648 + Math.sin(a) * 104 * r;
  const dir = Math.atan2(y - 648, x - 512) + rr(-0.6, 0.6);
  const len = rr(4, 10);
  const c = i % 4 === 0 ? [226, 204, 158] : MUZ;
  thickLine(x, y, x + Math.cos(dir) * len, y + Math.sin(dir) * len, 2, c, 0.4);
}
// nose
fillEllipse(512, 588, 62, 42, NOSE);
fillEllipse(512, 576, 40, 22, [74, 56, 44]);
fillEllipse(492, 574, 14, 9, [255, 255, 255], 0.95); // shiny highlight
fillEllipse(530, 600, 7, 5, [255, 255, 255], 0.7);
// philtrum + smile
thickLine(512, 628, 512, 662, 5, NOSE);
for (let t = 0; t <= 1.0001; t += 0.04) {
  const x = 512 - t * 62, y = 662 + Math.sin(t * Math.PI * 0.5) * 26;
  fillCircle(Math.round(x), Math.round(y), 4, NOSE);
  const x2 = 512 + t * 62, y2 = 662 + Math.sin(t * Math.PI * 0.5) * 26;
  fillCircle(Math.round(x2), Math.round(y2), 4, NOSE);
}
// blush
fillEllipse(332, 592, 52, 30, BLUSH, 0.5);
fillEllipse(692, 592, 52, 30, BLUSH, 0.5);
// whisker dots
for (const [dx, dy] of [[-96, -18], [-112, 8], [-92, 34], [96, -18], [112, 8], [92, 34]]) {
  fillCircle(512 + dx, 648 + dy, 4, [190, 160, 120]);
}
// chin fur tuft
for (let i = 0; i < 40; i++) {
  const x = 512 + rr(-50, 50), y = 748 + rr(0, 14);
  thickLine(x, y, x + rr(-4, 4), y + rr(8, 16), 2, FUR_SH, 0.6);
}

// ---------- 9. red ribbon bow on the right ear ----------
fillPoly([[700, 742], [788, 700], [792, 780]], RIBBON);
fillPoly([[700, 742], [616, 706], [612, 782]], RIBBON);
fillCircle(700, 742, 26, [150, 40, 30]);
fillCircle(694, 736, 9, [255, 120, 100], 0.85);
thickLine(700, 742, 742, 760, 3, [150, 40, 30]);
thickLine(700, 742, 658, 762, 3, [150, 40, 30]);

// ---------- 10. paw resting on the basket rim ----------
// sits ON the rim arc (rim centre y ~812), front toes as beans
fillEllipse(430, 812, 104, 52, FUR);
fillEllipse(430, 812, 104, 52, FUR_SH, 0.18);
for (let i = 0; i < 300; i++) {
  const a = rr(0, Math.PI * 2), r = Math.sqrt(rnd());
  const x = 430 + Math.cos(a) * 98 * r, y = 812 + Math.sin(a) * 46 * r;
  blendPx(Math.round(x), Math.round(y), 232 + ri(-6, 6), 201, 138, 0.15);
}
// three toe beans on the front edge
fillEllipse(388, 782, 20, 15, FUR_SH, 0.8);
fillEllipse(430, 776, 21, 16, FUR_SH, 0.8);
fillEllipse(472, 782, 20, 15, FUR_SH, 0.8);
// paw fur edge
for (let i = 0; i < 120; i++) {
  const a = rr(Math.PI * 0.9, Math.PI * 2.1);
  const ex = 430 + Math.cos(a) * 102, ey = 812 + Math.sin(a) * 50;
  thickLine(ex, ey, ex + Math.cos(a) * rr(5, 12), ey + Math.sin(a) * rr(5, 12), 2, FUR_SH, 0.5);
}

// ---------- 11. warm vignette + final light ----------
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const dx = (x - 512) / 512, dy = (y - 512) / 512;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 0.86) {
    const a = Math.min(0.22, (d - 0.86) * 0.9);
    blendPx(x, y, 96, 58, 28, a);
  }
}
// soft top light wash
for (let y = 0; y < 300; y++) for (let x = 0; x < W; x++) {
  blendPx(x, y, 255, 236, 180, 0.05 * (1 - y / 300));
}

// ---------- PNG encode (RGB, adaptive per-row filter) ----------
function crc32(buf) {
  let table = crc32.t;
  if (!table) {
    table = crc32.t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
// filter each scanline: pick filter 0..4 minimizing sum |signed byte|
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const rowOff = y * W * 3;
  const row = buf.subarray(rowOff, rowOff + W * 3);
  const prev = y > 0 ? buf.subarray(rowOff - W * 3, rowOff) : null;
  let bestF = 0, bestScore = Infinity, bestRow = null;
  for (let f = 0; f <= 4; f++) {
    const fr = Buffer.alloc(W * 3);
    let score = 0;
    for (let i = 0; i < W * 3; i++) {
      const x = row[i];
      const a = i >= 3 ? row[i - 3] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= 3 ? prev[i - 3] : 0;
      let v;
      if (f === 0) v = x;
      else if (f === 1) v = (x - a) & 0xff;
      else if (f === 2) v = (x - b) & 0xff;
      else if (f === 3) v = (x - ((a + b) >> 1)) & 0xff;
      else {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (x - pr) & 0xff;
      }
      fr[i] = v;
      score += v < 128 ? v : 256 - v;
    }
    if (score < bestScore) { bestScore = score; bestF = f; bestRow = fr; }
  }
  const out = y * (1 + W * 3);
  raw[out] = bestF;
  bestRow.copy(raw, out + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
