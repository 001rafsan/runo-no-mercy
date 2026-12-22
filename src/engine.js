// UNO No Mercy rules (Mattel HVW18 sheet), and classic UNO with classic: true. Pure logic: no DOM, no three.js.
export const COLORS = ['r', 'g', 'y', 'b'];
export const DRAW = { d2: 2, d4: 4, wr4: 4, w6: 6, w10: 10, w4: 4 };
export const MERCY = 25;
export const isWild = c => c.c === 'w';
export const isNum = c => /^\d$/.test(c.v);
export const points = c => isWild(c) ? 50 : isNum(c) ? +c.v : 20;

export function makeDeck(classic = false) {
  const d = [], add = (c, v, n) => { while (n--) d.push({ id: d.length, c, v }); };
  if (classic) { // the ordinary 108-card UNO deck
    for (const c of COLORS) { add(c, '0', 1); for (let n = 1; n <= 9; n++) add(c, String(n), 2); add(c, 'skip', 2); add(c, 'rev', 2); add(c, 'd2', 2); }
    add('w', 'wild', 4); add('w', 'w4', 4); return d;
  }
  for (const c of COLORS) {
    for (let n = 0; n <= 9; n++) add(c, String(n), 2);
    add(c, 'skip', 3); add(c, 'rev', 3); add(c, 'd2', 3); add(c, 'd4', 2); add(c, 'all', 3); add(c, 'skipall', 2);
  }
  add('w', 'wr4', 8); add('w', 'w6', 4); add('w', 'w10', 4); add('w', 'roul', 8);
  return d; // 168
}
// Same seed, same shuffles: every device in an online game deals identical cards
export function seeded(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// One entry of an online game's log. Returns false when the rules do not allow it.
export function applyMove(g, p, a) {
  if (a.t === 'deal') { if (g.phase !== 'over') return false; g.deal(); return true; }
  if (a.t === 'uno') return g.call(p);
  if (a.t === 'catch') return g.vuln !== null && g.vuln !== p && !g.dead[p] && g.catchOut() !== null;
  if (g.turn !== p) return false;
  if (a.t === 'play') return g.play(a.id, a);
  if (a.t === 'roulette') { if (g.phase !== 'roulette' || !COLORS.includes(a.color)) return false; g.roulette(a.color); return true; }
  if (a.t === 'challenge') { if (g.phase !== 'challenge' || typeof a.yes !== 'boolean') return false; return g.challenge(a.yes) || true; } // the result, for the server to tell
  if (a.t === 'draw') { if (g.phase !== 'play' || (!g.pending && g.playable().length)) return false; g.draw(); return true; }
  return false;
}
export function shuffle(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'd2', 'd4', 'all', 'skipall', 'wr4', 'w6', 'w10', 'roul', 'wild', 'w4'];
export const sortHand = h => h.sort((a, b) => 'rgybw'.indexOf(a.c) - 'rgybw'.indexOf(b.c) || ORDER.indexOf(a.v) - ORDER.indexOf(b.v) || a.id - b.id);

export class Game {
  constructor({ n = 4, target, rnd = Math.random, opening = null, classic = false } = {}) {
    Object.assign(this, { n, target: target ?? (classic ? 500 : 1000), rnd, classic, round: 0, dealer: n - 1, scores: Array(n).fill(0) });
    if (classic) opening = null;
    this.deal(opening);
  }
  // opening: { hand: ['r:d4', ...], top: 'y:6' } fixes seat 0's hand and the first discard
  deal(opening) {
    if (this.round) this.dealer = (this.dealer + 1) % this.n;
    this.round++;
    this.deck = shuffle(makeDeck(this.classic), this.rnd);
    const pull = s => { const [c, v] = s.split(':'); return this.deck.splice(this.deck.findIndex(x => x.c === c && x.v === v), 1)[0]; };
    this.hands = Array.from({ length: this.n }, () => []);
    let top = null;
    if (opening) { this.hands[0] = opening.hand.map(pull); top = pull(opening.top); }
    this.hands.forEach(h => { while (h.length < 7) h.push(this.deck.pop()); sortHand(h); });
    if (!top) { // action cards are ignored as a starter
      let i = this.deck.length - 1;
      while (!isNum(this.deck[i])) i--;
      top = this.deck.splice(i, 1)[0];
    }
    this.pile = [top]; this.color = top.c; this.dir = 1;
    this.dead = Array(this.n).fill(false); this.aside = [];
    this.pending = 0; this.pval = 0; this.called = Array(this.n).fill(false);
    this.vuln = null; this.drawn = null; this.challenger = null; this.winner = null; this.gained = 0; this.over = false;
    this.phase = 'play'; this.turn = this.step(this.dealer);
  }
  get top() { return this.pile[this.pile.length - 1]; }
  get alive() { return this.dead.filter(x => !x).length; }
  step(p, k = 1) { while (k > 0) { p = (p + this.dir + this.n) % this.n; if (!this.dead[p]) k--; } return p; }

  canPlay(c) {
    if (this.phase === 'drawn') return c.id === this.drawn;
    if (this.phase !== 'play') return false;
    if (this.pending) return !this.classic && (DRAW[c.v] || 0) >= this.pval; // stacking (No Mercy only): equal or higher value
    return this.fits(c);
  }
  fits(c) { return isWild(c) || c.c === this.color || c.v === this.top.v; }
  playable() { return this.hands[this.turn].filter(c => this.canPlay(c)); }
  needsColor(c) { return isWild(c) && c.v !== 'roul'; }
  needsTarget(c) { return !this.classic && c.v === '7' && this.hands[this.turn].length > 1 && this.alive > 2; }

  one() {
    if (!this.deck.length) {
      const t = this.pile.pop();
      this.deck = shuffle([...this.pile, ...this.aside], this.rnd); this.pile = [t]; this.aside = [];
    }
    return this.deck.pop();
  }
  give(p, c) {
    this.hands[p].push(c); this.called[p] = false; if (this.vuln === p) this.vuln = null;
    if (this.classic || this.hands[p].length < MERCY) return true;
    this.dead[p] = true; this.aside.push(...this.hands[p]); this.hands[p] = []; // Mercy rule
    if (this.alive === 1) this.finish(this.dead.indexOf(false));
    return false;
  }
  take(p, k) { let got = 0; while (k-- > 0) { const c = this.one(); if (!c) break; got++; if (!this.give(p, c)) break; } sortHand(this.hands[p]); return got; }
  next(k = 1) { if (this.phase === 'over') return; this.turn = this.step(this.turn, k); this.phase = 'play'; this.drawn = null; }

  play(id, { color, target } = {}) {
    const p = this.turn, h = this.hands[p], i = h.findIndex(c => c.id === id), c = h[i];
    if (!c || !this.canPlay(c)) return false;
    if (this.needsColor(c) && !COLORS.includes(color)) return false;
    if (this.needsTarget(c) && (target === p || !this.hands[target] || this.dead[target])) return false;
    this.vuln = null; this.drawn = null;
    const prevColor = this.color;
    h.splice(i, 1);
    const guilty = this.classic && c.v === 'w4' && this.hands[p].some(x => x.c === prevColor);
    if (c.v === 'all') { // extras go under the Discard All card
      this.pile.push(...h.filter(x => x.c === c.c)); this.hands[p] = h.filter(x => x.c !== c.c);
    }
    this.pile.push(c);
    this.color = isWild(c) ? (color || null) : c.c;
    if (!this.hands[p].length) { this.finish(p); return true; }
    if (c.v === 'rev' || c.v === 'wr4') this.dir *= -1;
    if (c.v === '0' && !this.classic) {
      const live = this.dead.map((d, q) => d ? -1 : q).filter(q => q >= 0), old = this.hands.slice(), oc = this.called.slice();
      live.forEach(q => { const to = this.step(q); this.hands[to] = old[q]; this.called[to] = oc[q]; });
    }
    if (c.v === '7' && !this.classic) {
      const t = this.alive === 2 ? this.step(p) : target;
      [this.hands[p], this.hands[t]] = [this.hands[t], this.hands[p]];
      [this.called[p], this.called[t]] = [this.called[t], this.called[p]];
    }
    this.hands.forEach((x, q) => { if (x.length !== 1) this.called[q] = this.called[q] && x.length === 2 && q === p; });
    if (this.hands[p].length === 1 && !this.called[p]) this.vuln = p;
    if (DRAW[c.v]) { this.pending += DRAW[c.v]; this.pval = DRAW[c.v]; }
    if (c.v === 'skipall') { this.phase = 'play'; return true; }
    if (c.v === 'skip' || (c.v === 'rev' && this.alive === 2)) this.next(2);
    else if (c.v === 'wr4' && this.alive === 2) this.phase = 'play'; // lands on the player who played it
    else this.next();
    if (c.v === 'roul') this.phase = 'roulette';
    if (this.classic && c.v === 'w4' && this.phase !== 'over') {
      this.phase = 'challenge';
      this.challenger = { by: p, prevColor, guilty };
    }
    return true;
  }
  // Take the stacked penalty, or draw until something is playable
  draw() {
    if (this.phase !== 'play') return 0;
    const p = this.turn; this.vuln = null;
    if (this.pending) {
      const k = this.pending; this.pending = this.pval = 0;
      const got = this.take(p, k); this.next(); return got;
    }
    let got = 0;
    for (;;) {
      const c = this.one();
      if (!c) { sortHand(this.hands[p]); this.next(); return got; }
      got++;
      if (!this.give(p, c)) { this.next(); return got; }
      if (this.fits(c)) { this.phase = 'drawn'; this.drawn = c.id; sortHand(this.hands[p]); return got; }
      if (this.classic) { sortHand(this.hands[p]); this.next(); return got; } // classic: one card, then the turn passes
    }
  }
  roulette(color) {
    if (this.phase !== 'roulette' || !COLORS.includes(color)) return 0;
    const p = this.turn; this.color = color; this.vuln = null; let got = 0;
    for (;;) { const c = this.one(); if (!c) break; got++; if (!this.give(p, c) || c.c === color) break; }
    sortHand(this.hands[p]); this.next(); return got;
  }
  challenge(yes) {
    if (this.phase !== 'challenge' || !this.challenger) return null;
    const victim = this.turn, { by, prevColor, guilty } = this.challenger;
    this.pending = 0; this.pval = 0; this.challenger = null; this.vuln = null;
    if (!yes) {
      const got = this.take(victim, 4);
      this.next();
      return { challenged: false, won: false, loser: victim, got, by, prevColor };
    }
    if (guilty) {
      const got = this.take(by, 4);
      this.phase = 'play';
      return { challenged: true, won: true, loser: by, got, by, prevColor };
    }
    const got = this.take(victim, 6);
    this.next();
    return { challenged: true, won: false, loser: victim, got, by, prevColor };
  }
  canCall(p) {
    return this.phase !== 'over' && !this.dead[p] && !this.called[p] && (this.vuln === p ||
      (this.turn === p && this.phase !== 'roulette' && this.phase !== 'challenge' && this.hands[p].length === 2 && this.playable().length > 0));
  }
  call(p) { if (!this.canCall(p)) return false; this.called[p] = true; if (this.vuln === p) this.vuln = null; return true; }
  catchOut() { const p = this.vuln; if (p === null || this.phase === 'over') return null; this.vuln = null; this.take(p, 2); return p; }

  finish(p) {
    this.phase = 'over'; this.winner = p; this.vuln = null; this.pending = this.pval = 0;
    this.gained = this.hands.reduce((s, h, q) => q === p ? s : s + h.reduce((a, c) => a + points(c), 0), 0) + 250 * this.dead.filter(Boolean).length;
    this.scores[p] += this.gained; this.over = this.scores[p] >= this.target;
  }
  snapshot() {
    const { n, target, classic, round, dealer, scores, deck, hands, pile, color, dir, dead, aside, pending, pval, called, vuln, drawn, challenger, winner, gained, over, phase, turn } = this;
    return { n, target, classic, round, dealer, scores, deck, hands, pile, color, dir, dead, aside, pending, pval, called, vuln, drawn, challenger, winner, gained, over, phase, turn };
  }
  static fromSnapshot(snap, rnd = Math.random) {
    const g = Object.create(Game.prototype);
    return Object.assign(g, structuredClone(snap), { rnd });
  }
}

// Bots see only their own hand and everyone's card counts.
export function bestColor(h, rnd = Math.random) {
  const s = COLORS.map(c => h.filter(x => x.c === c).length + rnd() * .5);
  return COLORS[s.indexOf(Math.max(...s))];
}
export function think(g, rnd = g.rnd) {
  const h = g.hands[g.turn];
  if (g.phase === 'roulette') return { t: 'roulette', color: bestColor(h, rnd) };
  if (g.phase === 'challenge') return { t: 'challenge', yes: rnd() < (g.hands[g.challenger.by].length <= 2 ? .55 : .38) };
  const ok = g.playable();
  if (!ok.length) return { t: 'draw' };
  const others = g.hands.map((x, q) => q).filter(q => q !== g.turn && !g.dead[q]);
  const target = others.reduce((a, b) => g.hands[b].length < g.hands[a].length ? b : a);
  const danger = g.hands[g.step(g.turn)].length <= 3;
  const val = c => {
    let v = h.filter(x => x.c === c.c).length * 1.5 + rnd() * 3;
    if (h.length === 1) return 999;
    if (c.v === '7' && !g.classic) v += (h.length - 1 - g.hands[target].length) * 5;
    else if (c.v === '0' && !g.classic) v += (h.length - 1 - g.hands[g.step(g.turn, g.alive - 1)].length) * 4;
    else if (c.v === 'all') v += (h.filter(x => x.c === c.c).length - 1) * 8;
    else if (c.v === 'skipall') v += 12;
    else if (isWild(c)) v += danger ? 25 : -8;
    else if (isNum(c)) v += +c.v / 3;
    else v += danger ? 20 : 6;
    if (g.pending) v -= (DRAW[c.v] || 0) * 2;
    return v;
  };
  const c = ok.map(c => [val(c), c]).reduce((a, b) => b[0] > a[0] ? b : a)[1];
  return { t: 'play', id: c.id, color: g.needsColor(c) ? bestColor(h, rnd) : undefined, target };
}
