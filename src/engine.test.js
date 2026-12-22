import A from 'node:assert';
import { Game, makeDeck, think } from './engine.js';
const d = makeDeck(); A.equal(d.length, 168);
let id = 1000; const C = s => { const [c, v] = s.split(':'); return { id: id++, c, v }; };
const X = () => ['b:1', 'b:2', 'b:3'].map(C);
function fix(hands, top = 'r:5') {
  const g = new Game({ n: hands.length });
  g.hands = hands.map(h => h.map(x => typeof x === 'string' ? C(x) : x)); g.pile = [C(top)]; g.color = top[0]; g.turn = 0; g.dir = 1; return g;
}
const P = (g, o) => A.equal(g.play(g.hands[g.turn][0].id, o), true);
let g;
g = fix([['r:skip', ...X()], X(), X()]); P(g); A.equal(g.turn, 2);
g = fix([['r:skipall', ...X()], X(), X()]); P(g); A.equal(g.turn, 0);
g = fix([['r:rev', ...X()], X(), X()]); P(g); A.equal(g.turn, 2);
g = fix([['r:rev', ...X()], X()]); P(g); A.equal(g.turn, 0);
g = fix([['g:4', ...X()], X()]); A.equal(g.play(g.hands[0][0].id), false);
// stacking 4 + 6, then +2 refused, penalty 10 and turn lost
g = fix([['r:d4', ...X()], ['w:w6', ...X()], ['g:d2', ...X()], X()]); P(g); P(g, { color: 'g' }); A.equal(g.pending, 10);
A.equal(g.playable().length, 0); g.draw(); A.equal(g.hands[2].length, 14); A.equal(g.turn, 3); A.equal(g.pending, 0);
// reverse +4 sends it back; with two players it hits the one who played it
g = fix([['r:d2', ...X()], ['w:wr4', ...X()], X()]); P(g); P(g, { color: 'g' }); A.equal(g.turn, 0); A.equal(g.pending, 6);
g = fix([['w:wr4', ...X()], X()]); P(g, { color: 'g' }); A.equal(g.turn, 0); A.equal(g.pending, 4);
// discard all, and winning with it
g = fix([['r:all', 'r:1', 'r:2', 'b:3'], X()]); P(g); A.equal(g.hands[0].length, 1); A.equal(g.top.v, 'all'); A.equal(g.vuln, 0);
g = fix([['r:all', 'r:1'], X()]); P(g); A.equal(g.winner, 0); A.equal(g.gained, 6);
// 7 swaps, 0 passes along the direction of play
g = fix([['r:7', 'g:1', 'g:2'], X(), [...X(), 'y:1']]); P(g, { target: 2 }); A.equal(g.hands[0].length, 4); A.equal(g.hands[2].length, 2);
g = fix([['r:0', 'g:1', 'g:2'], X(), [...X(), 'y:1']]); P(g); A.deepEqual(g.hands.map(h => h.length), [4, 2, 3]);
// roulette: next player picks, reveals until that colour, loses the turn
g = fix([['w:roul', ...X()], X(), X()]); P(g); A.equal(g.phase, 'roulette'); g.deck = ['g:1', 'y:2', 'w:w6', 'r:3'].map(C); g.roulette('y'); A.equal(g.hands[1].length, 6); A.equal(g.turn, 2); A.equal(g.color, 'y');
// draw until playable, and that card must be played
g = fix([X(), X()]); g.deck = ['r:9', 'g:1', 'y:2'].map(C); A.equal(g.draw(), 3); A.equal(g.phase, 'drawn'); A.equal(g.playable().length, 1);
// mercy
g = fix([['w:w10', ...X()], Array(16).fill('b:4'), X()]); P(g, { color: 'r' }); g.draw(); A(g.dead[1]); A.equal(g.turn, 2); A.equal(g.phase, 'play');
g = fix([['w:w10', ...X()], Array(16).fill('b:4')]); P(g, { color: 'r' }); g.draw(); A.equal(g.winner, 0); A.equal(g.gained, 250);
// UNO call
g = fix([['r:1', 'b:2'], X()]); P(g); A.equal(g.vuln, 0); g.catchOut(); A.equal(g.hands[0].length, 3);
g = fix([['r:1', 'b:2'], X()]); A(g.call(0)); P(g); A.equal(g.vuln, null);
// opening from the reference picture
g = new Game({ opening: { hand: ['r:d4', 'g:6', 'g:6', 'g:d2', 'y:0', 'y:4', 'b:6'], top: 'y:6' } });
A.equal(g.turn, 0); A.deepEqual(g.hands[0].map(c => c.c + c.v), ['rd4', 'g6', 'g6', 'gd2', 'y0', 'y4', 'b6']); A.equal(g.playable()[0].v, '6');

// classic UNO: 108 cards, no stacking, 7 and 0 are plain numbers, one card per draw, nobody is knocked out
A.equal(makeDeck(true).length, 108);
function cfix(hands, top = 'r:5') { const g = fix(hands, top); g.classic = true; return g; }
g = cfix([['r:d2', ...X()], ['g:d2', ...X()], X()]); P(g); A.equal(g.pending, 2); A.equal(g.playable().length, 0); g.draw(); A.equal(g.hands[1].length, 6); A.equal(g.turn, 2);
g = cfix([['r:7', 'g:1', 'g:2'], X(), [...X(), 'y:1']]); P(g); A.deepEqual(g.hands.map(h => h.length), [2, 3, 4]);
g = cfix([['r:0', 'g:1', 'g:2'], X(), [...X(), 'y:1']]); P(g); A.deepEqual(g.hands.map(h => h.length), [2, 3, 4]);
g = cfix([X(), X()]); g.deck = ['r:9', 'g:1'].map(C); A.equal(g.draw(), 1); A.equal(g.turn, 1); A.equal(g.hands[0].length, 4);
g = cfix([X(), X()]); g.deck = ['g:1', 'r:9'].map(C); A.equal(g.draw(), 1); A.equal(g.phase, 'drawn');
g = cfix([['w:w4', ...X()], Array(30).fill('b:4')]); P(g, { color: 'r' }); A.equal(g.phase, 'challenge'); g.challenge(false); A(!g.dead[1]); A.equal(g.hands[1].length, 34);
// Classic Wild +4 Challenge: bluffer had matching red card -> challenger wins, draws 0, bluffer draws 4, stays challenger's turn
g = cfix([['w:w4', 'r:3', 'b:5'], ['y:1', 'g:2']]); P(g, { color: 'b' }); A.equal(g.phase, 'challenge');
const winCh = g.challenge(true); A.equal(winCh.won, true); A.equal(g.hands[1].length, 2); A.equal(g.hands[0].length, 6); A.equal(g.turn, 1); A.equal(g.phase, 'play');
// Classic Wild +4 Challenge: honest +4 (no red card in hand) -> challenger loses, draws 6, loses turn
g = cfix([['w:w4', 'b:5', 'g:8'], ['y:1', 'g:2']]); P(g, { color: 'b' }); A.equal(g.phase, 'challenge');
const loseCh = g.challenge(true); A.equal(loseCh.won, false); A.equal(g.hands[1].length, 8); A.equal(g.hands[0].length, 2); A.equal(g.turn, 0);
g = cfix([['r:7', 'b:1', 'g:2'], ['y:3', 'b:4'], ['g:5', 'r:6']]); A(!g.needsTarget(g.hands[0][0])); P(g); A.equal(g.hands[0].length, 2); A.equal(g.hands[1][0].v, '3'); // classic 7 does not swap
g = cfix([['r:0', 'b:1', 'g:2'], ['y:3', 'b:4'], ['g:5', 'r:6']]); P(g); A.equal(g.hands[0][0].v, '1'); A.equal(g.hands[1][0].v, '3'); // classic 0 does not pass
const snap = Game.fromSnapshot(g.snapshot()); A.deepEqual(snap.snapshot(), g.snapshot()); A.equal(snap.classic, true);
g = new Game({ classic: true }); A.equal(g.target, 500); A.equal([...g.hands.flat(), ...g.deck, ...g.pile].length, 108);
for (let i = 0; i < 400; i++) {
  const g = new Game({ n: 2 + i % 6, classic: true }); let t = 0;
  while (g.phase !== 'over') {
    A(++t < 6000, 'classic stuck'); if (Math.random() < .8) g.call(g.turn);
    const m = think(g); if (m.t === 'play') A(g.play(m.id, m)); else if (m.t === 'challenge') A(g.challenge(m.yes)); else g.draw();
    const ids = [...g.hands.flat(), ...g.deck, ...g.pile, ...g.aside].map(c => c.id); A.equal(new Set(ids).size, 108); A(!g.dead.some(Boolean));
  }
}

let rounds = 0, most = 0, ko = 0;
for (let i = 0; i < 1500; i++) {
  const g = new Game({ n: 2 + i % 3 }); let t = 0;
  while (g.phase !== 'over') {
    A(++t < 5000, 'stuck');
    if (Math.random() < .8) g.call(g.turn);
    const m = think(g);
    if (m.t === 'play') A(g.play(m.id, m)); else if (m.t === 'draw') g.draw(); else g.roulette(m.color);
    if (Math.random() < .5) g.catchOut();
    const ids = [...g.hands.flat(), ...g.deck, ...g.pile, ...g.aside].map(c => c.id);
    A.equal(ids.length, 168); A.equal(new Set(ids).size, 168); A(g.hands.every(h => h.length < 25)); A(g.phase === 'over' || !g.dead[g.turn]);
  }
  rounds++; most = Math.max(most, t); ko += g.dead.filter(Boolean).length;
}
console.log('OK', rounds, 'rounds, longest', most, 'moves,', ko, 'mercy knock-outs');
