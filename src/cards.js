// Every card face, the back and the logo are painted on canvas, so they stay sharp at any size.
import * as THREE from 'three';
import { rng, spike } from './ink.js';
export { rng, spike };

export const CW = 384, CH = 595;
export const HEX = { r: ['#c8143a', '#a60f2c'], g: ['#23a04a', '#157a38'], y: ['#f2d512', '#dcab2c'], b: ['#0f7dc0', '#0b5488'], w: ['#2d2b30', '#19181b'] };
const INK = '#17161a', NUM = '"Arimo",Arial,Helvetica,sans-serif', LOGO = '"Lilita One",Impact,sans-serif';
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
// card faces drawn 1.25x sharper on computers; phones keep the lighter size to save memory
const Q = typeof matchMedia !== 'undefined' && !matchMedia('(pointer: coarse)').matches ? 1.25 : 1;
// software canvases: no GPU raster, and the upload is a plain copy
const face = () => { const k = canvas(Math.round(CW * Q), Math.round(CH * Q)), g = k.getContext('2d', { willReadFrequently: true }); g.scale(Q, Q); return [k, g]; };

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

function grunge(g, w, h, seed, n = 60) {
  const R = rng(seed);
  g.save(); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let i = 0; i < n; i++) { g.globalAlpha = .1 + R() * .4; g.beginPath(); g.arc(R() * w, R() * h, .4 + R() * 1.5, 0, 7); g.fill(); }
  for (let i = 0; i < 9; i++) {
    g.globalAlpha = .08 + R() * .22; g.lineWidth = .7 + R();
    const x = R() * w, y = R() * h, a = R() * 7, l = 15 + R() * 60;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.restore();
}

// White shape with the comic black extrusion towards the lower left
function extrude(g, paint, depth, outline) {
  g.save(); g.lineJoin = 'round';
  for (let i = depth; i >= 0; i -= 1.5) {
    g.save(); g.translate(-i, i * .8); g.fillStyle = g.strokeStyle = INK; g.lineWidth = outline; paint(g, true); g.restore();
  }
  g.fillStyle = '#fff'; g.strokeStyle = INK; paint(g, false); g.restore();
}
const text = (s, size, sx = 1, under = false) => (g, ink) => {
  g.save(); g.scale(sx, 1); g.font = `700 ${size}px ${NUM}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if (ink) g.strokeText(s, 0, size * .36);
  g.fillText(s, 0, size * .36);
  if (under) {
    const w = size * .56, y = size * .435;
    if (ink) g.strokeRect(-w / 2, y, w, size * .085);
    g.fillRect(-w / 2, y, w, size * .085);
  }
  g.restore();
};
const minis = list => (g, ink) => list.forEach(([x, y, w, h, f]) => {
  rr(g, x - w / 2, y - h / 2, w, h, 5);
  if (ink) return g.stroke();
  g.save(); if (f) g.fillStyle = f; g.fill(); g.lineWidth = 5; g.stroke(); g.restore();
});
const skip = r => (g, ink) => {
  g.save(); g.strokeStyle = ink ? INK : '#fff'; g.lineWidth = r * .34 + (ink ? r * .18 : 0);
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.moveTo(-r * .68, r * .68); g.lineTo(r * .68, -r * .68); g.stroke(); g.restore();
};
const arrows = s => (g, ink) => {
  for (const k of [1, -1]) {
    g.save(); g.scale(k * s, k * s); g.rotate(-.5); g.beginPath(); g.moveTo(-62, -8); g.quadraticCurveTo(-62, -52, -18, -52);
    g.lineTo(22, -52); g.lineTo(22, -80); g.lineTo(78, -34); g.lineTo(22, 10); g.lineTo(22, -18); g.lineTo(-10, -18); g.quadraticCurveTo(-26, -18, -26, -8); g.closePath();
    if (ink) { g.lineWidth = 14 / Math.sqrt(s); g.stroke(); }
    g.fill(); g.restore();
  }
};
const cycle = r => g => {
  g.lineWidth = r * .32;
  for (const a of [0, Math.PI]) {
    g.save(); g.rotate(a); g.beginPath(); g.arc(0, 0, r, .5, 2.75); g.stroke();
    g.beginPath(); g.moveTo(-r * 1.4, r * .5); g.lineTo(-r * .5, r * .65); g.lineTo(-r * 1.05, -r * .35); g.fill(); g.restore();
  }
};
function wheel(g, r) {
  ['r', 'b', 'g', 'y'].forEach((c, i) => {
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, i * Math.PI / 2 - Math.PI, i * Math.PI / 2 - Math.PI / 2); g.closePath(); g.fillStyle = HEX[c][0]; g.fill();
  });
}

const CORNER = { d2: '+2', d4: '+4', wr4: '+4', w6: '+6', w10: '+10', w4: '+4' };
const underlined = v => v === '6' || v === '9';

function center(g, v) {
  if (/^\d$/.test(v)) return extrude(g, text(v, 306, 1, underlined(v)), 17, 9);
  if (v === 'd2') return extrude(g, minis([[42, -52, 94, 150], [-36, 46, 94, 150]]), 14, 8);
  if (v === 'd4') return extrude(g, minis([[78, -98, 84, 134], [-20, -34, 84, 134], [-62, 84, 84, 134], [36, 24, 84, 134]]), 12, 8);
  if (v === 'skip') return extrude(g, skip(78), 14, 9);
  if (v === 'rev') return extrude(g, arrows(1.05), 14, 9);
  if (v === 'skipall') {
    for (const [x, y] of [[56, -58], [-56, 58], [0, 0]]) { g.save(); g.translate(x, y); extrude(g, skip(54), 10, 8); g.restore(); }
    return;
  }
  if (v === 'all') return extrude(g, minis([-2, -1, 0, 1, 2].map(i => [i * 34, -i * 34 + 4, 72, 116])), 12, 8);
  if (v === 'wild') { // classic wild: the four-colour wheel
    extrude(g, g => { g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fill(); }, 12, 8); return wheel(g, 102);
  }
  if (v === 'roul') {
    extrude(g, g => { g.beginPath(); g.arc(0, 0, 106, 0, 7); g.fill(); }, 12, 8);
    wheel(g, 96); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 38, 0, 7); g.fill();
    return extrude(g, text('?', 62), 3, 4);
  }
  if (v === 'wr4') {
    g.save(); g.translate(0, -50); extrude(g, arrows(.74), 10, 8); g.restore();
    g.translate(0, 82); return extrude(g, text('+4', 124, .9), 12, 9);
  }
  const k = v === 'w6' ? 6 : v === 'w4' ? 4 : 10, L = []; // coloured minis behind the number
  for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2 - 1.2; L.push([Math.cos(a) * 88, Math.sin(a) * 112, 48, 76, HEX['rgyb'[i % 4]][0]]); }
  extrude(g, minis(L), 8, 6);
  extrude(g, text(CORNER[v], v === 'w10' ? 146 : 178, .88), 15, 11);
}

function corner(g, v, isClassic = false) {
  const t = CORNER[v] || (/^\d$/.test(v) ? v : null);
  if (t) extrude(g, text(t, t.length > 1 ? 94 : 112, t.length > 2 ? .7 : .84, underlined(v)), 5, 4);
  else if (v === 'skip') extrude(g, skip(24), 4, 4);
  else if (v === 'skipall') { extrude(g, skip(24), 4, 4); g.save(); g.translate(0, 58); extrude(g, skip(13), 3, 3); g.restore(); }
  else if (v === 'rev') extrude(g, arrows(.36), 4, 4);
  else if (v === 'all') extrude(g, minis([[12, -10, 28, 46], [-2, 2, 28, 46], [-16, 14, 28, 46]]), 4, 3);
  else { g.beginPath(); g.arc(0, 0, 32, 0, 7); g.fillStyle = '#fff'; g.fill(); wheel(g, 27); }
  if (!isClassic) {
    g.fillStyle = g.strokeStyle = '#ffffffc8';
    if (v === '0') { g.save(); g.translate(0, 70); cycle(12)(g); g.restore(); }
    if (v === '7') { g.save(); g.translate(0, 62); g.scale(.2, .2); arrows(1)(g, false); g.restore(); }
  }
}


const CLASSIC_HEX = { r: ['#e6202b', '#c6111e'], g: ['#1fa84e', '#127e37'], y: ['#f8cc16', '#dfa508'], b: ['#1074d6', '#0950a3'], w: ['#1c1c22', '#0d0d11'] };

function drawFace(c, v, chosen, style = 'mercy') {
  const isClassic = style === 'classic';
  const [k, g] = face(), [hi, lo] = (isClassic ? CLASSIC_HEX : HEX)[c];
  g.fillStyle = isClassic ? '#ffffff' : INK; g.fillRect(0, 0, CW, CH);
  const gr = g.createRadialGradient(CW / 2, CH / 2, 20, CW / 2, CH / 2, 340);
  gr.addColorStop(0, hi); gr.addColorStop(1, lo);
  g.save(); rr(g, 21, 21, CW - 42, CH - 42, 24); g.fillStyle = gr; g.fill();
  if (isClassic) {
    // Crisp glossy highlight across upper-left of Classic UNO cards
    g.clip();
    const sheen = g.createLinearGradient(0, 0, CW * .85, CH * .65);
    sheen.addColorStop(0, 'rgba(255,255,255,.22)'); sheen.addColorStop(.52, 'rgba(255,255,255,.04)'); sheen.addColorStop(.53, 'rgba(255,255,255,0)');
    g.fillStyle = sheen; g.fillRect(0, 0, CW, CH);
  } else if (c === 'w') {
    g.clip(); const R = rng(9); g.fillStyle = '#ffffff12';
    for (let i = 0; i < 46; i++) spike(g, CW / 2, CH / 2, R() * 7, 420, 130 + R() * 90, 9);
  }
  g.restore();
  g.save(); g.translate(CW / 2, CH / 2); g.rotate(.52); g.beginPath(); g.ellipse(0, 0, 143, 262, 0, 0, 7);
  if (isClassic) {
    if (c !== 'w') { g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.stroke(); }
    else if (chosen) { g.fillStyle = CLASSIC_HEX[chosen][0]; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.stroke(); }
    else { g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.stroke(); }
  } else if (c !== 'w') { g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); }
  else if (chosen) { g.fillStyle = HEX[chosen][0]; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); }
  else {
    g.fillStyle = '#0c0b0d'; g.fill(); g.lineWidth = 9;
    [...'rbgy'].forEach((x, i) => { g.strokeStyle = HEX[x][0]; g.beginPath(); g.ellipse(0, 0, 143, 262, 0, i * Math.PI / 2 + .05, i * Math.PI / 2 + 1.52); g.stroke(); });
  }
  g.restore();
  g.save(); g.translate(CW / 2 + 5, CH / 2 - (underlined(v) ? 18 : 4)); center(g, v); g.restore();
  const len = (CORNER[v] || '').length;
  for (const r of [0, Math.PI]) {
    g.save(); g.translate(CW / 2, CH / 2); g.rotate(r); g.translate(-CW / 2 + (len > 2 ? 90 : len ? 80 : 72), -CH / 2 + 86); corner(g, v, isClassic); g.restore();
  }
  if (!isClassic) grunge(g, CW, CH, v.charCodeAt(0) * 31 + c.charCodeAt(0), 50);
  return k;
}

// Logo in a box of about 330x200 centred on the origin
export function drawLogo(g) {
  const L = [['R', -115, 3, -.03], ['U', -38, -2, .02], ['N', 40, -7, -.05], ['O', 118, -12, .03]];
  const each = f => L.forEach(([t, x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1.03, 1.06); g.font = `400 118px ${LOGO}`; f(t); g.restore(); });
  const shifted = (o, f) => { g.save(); g.translate(-o, o * .55); each(f); g.restore(); };
  g.save(); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.save(); g.translate(0, 14); g.transform(1, -.05, 0, 1, 0, 0);
  g.strokeStyle = '#fff'; g.lineWidth = 21; for (const o of [0, 8, 15]) shifted(o, t => g.strokeText(t, 0, 0));
  g.strokeStyle = g.fillStyle = '#0d0c0e'; g.lineWidth = 13; for (let o = 0; o <= 15; o += 1.5) shifted(o, t => { g.strokeText(t, 0, 0); g.fillText(t, 0, 0); });
  const y = g.createLinearGradient(0, -100, 0, 10); y.addColorStop(0, '#fff06a'); y.addColorStop(1, '#ecd32c');
  g.fillStyle = y; each(t => g.fillText(t, 0, 0)); g.restore();
  g.save(); g.rotate(-.045); g.font = `400 25px ${LOGO}`; g.strokeStyle = '#0d0c0e'; g.lineWidth = 8; g.fillStyle = '#fff';
  g.strokeText('SHOW ’EM', 8, 45); g.fillText('SHOW ’EM', 8, 45);
  g.fillStyle = '#0d0c0e'; g.beginPath(); g.moveTo(-160, 53); g.lineTo(158, 47); g.lineTo(163, 103); g.lineTo(-155, 109); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = `400 56px ${LOGO}`; g.textAlign = 'left';
  const s = 290 / g.measureText('NO MERCY').width; let x = -142;
  [...'NO MERCY'].forEach((t, i) => {
    const w = g.measureText(t).width * s;
    g.save(); g.translate(x, 96 + (i % 2 ? -2 : 2)); g.rotate((i % 3 - 1) * .035); g.scale(s, 1); g.fillText(t, 0, 0); g.restore(); x += w;
  });
  g.restore(); g.restore();
}

function drawClassicBack() {
  const [k, g] = face();
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, CW, CH);
  const bg = g.createLinearGradient(0, 0, CW, CH); bg.addColorStop(0, '#1e1e24'); bg.addColorStop(1, '#0b0b0e');
  g.save(); rr(g, 21, 21, CW - 42, CH - 42, 24); g.fillStyle = bg; g.fill(); g.restore();
  g.save(); g.translate(CW / 2, CH / 2); g.rotate(.52); g.beginPath(); g.ellipse(0, 0, 144, 256, 0, 0, 7);
  const red = g.createRadialGradient(-20, -40, 20, 0, 0, 260); red.addColorStop(0, '#f22c38'); red.addColorStop(1, '#b80f1c');
  g.fillStyle = red; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.stroke(); g.restore();
  g.save(); g.translate(CW / 2, CH / 2 - 4); g.rotate(-.24); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `400 118px ${LOGO}`;
  for (let o = 14; o >= 0; o -= 2) { g.strokeStyle = g.fillStyle = '#0d0c0e'; g.lineWidth = 14; g.strokeText('RUNO', -o, o * .65); g.fillText('RUNO', -o, o * .65); }
  const y = g.createLinearGradient(0, -60, 0, 50); y.addColorStop(0, '#fff478'); y.addColorStop(1, '#f4bc1c');
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeText('RUNO', 0, 0); g.fillStyle = y; g.fillText('RUNO', 0, 0);
  g.font = `700 28px ${NUM}`; g.fillStyle = '#ffffff'; g.strokeStyle = '#0d0c0e'; g.lineWidth = 7;
  g.strokeText('CLASSIC', 4, 72); g.fillText('CLASSIC', 4, 72);
  g.restore();
  return k;
}

function drawBack(style = 'mercy') {
  if (style === 'classic') return drawClassicBack();
  const [k, g] = face(), R = rng(5);
  g.fillStyle = INK; g.fillRect(0, 0, CW, CH);
  const gr = g.createRadialGradient(CW / 2, CH / 2, 30, CW / 2, CH / 2, 340); gr.addColorStop(0, '#b80a24'); gr.addColorStop(1, '#830a1c');
  g.save(); rr(g, 21, 21, CW - 42, CH - 42, 24); g.fillStyle = gr; g.fill(); g.clip(); g.fillStyle = '#4c0712d0';
  for (let i = 0; i < 64; i++) spike(g, CW / 2, CH / 2, i / 64 * 6.283 + R() * .08, 400, 120 + R() * 130, 3 + R() * 9);
  g.restore(); grunge(g, CW, CH, 77, 110);
  g.save(); g.translate(CW / 2, CH / 2 - 6); g.scale(.97, .97); drawLogo(g); g.restore();
  return k;
}

let aniso = 8;
export const setAniso = n => { aniso = n; };
export function toTexture(k, flipY = true) { const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = flipY; return t; }
const cache = new Map();
export function cardMaterial(c, v, chosen = '', style = 'mercy') {
  if (c === 'x') return cardMaterial('w', 'back', '', style); // a card this player may not see
  const s = style === 'classic' ? 'classic' : 'mercy', key = s + ':' + c + v + chosen;
  // flipY = false prevents WebGL2 UNPACK_FLIP_Y state races on mobile GPUs; card mesh UVs are oriented to match
  if (!cache.has(key)) cache.set(key, new THREE.MeshBasicMaterial({ map: toTexture(v === 'back' ? drawBack(s) : drawFace(c, v, chosen, s), false) }));
  return cache.get(key);
}
