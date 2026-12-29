import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, choose, checkChoice, current, wolfProposal, tally, winner, alive } from './game.js';

const names = n => ['Ada', 'Ben', 'Cem', 'Dia', 'Eli', 'Fia', 'Gus'].slice(0, n);
const count = (s, role) => s.players.filter(p => p.role === role).length;

// Feste Rollen in Sitzreihenfolge, direkt vor der ersten Nacht.
function game(roles) {
  const s = createGame(names(roles.length));
  roles.forEach((r, i) => (s.players[i].role = r));
  for (let i = 0; i < roles.length; i++) advance(s);
  return s;
}
// picks: { Spielerindex: Ziel }. Wer fehlt, wählt das erste erlaubte Ziel.
function round(s, picks = {}) {
  const phase = s.phase;
  while (s.phase === phase) {
    const me = current(s);
    const target = me in picks ? picks[me] : alive(s).find(t => !checkChoice(s, t));
    choose(s, target);
    advance(s);
  }
}
const toNight = s => { advance(s); advance(s); round(s, Object.fromEntries(alive(s).map(i => [i, null]))); advance(s); };
const R = ['wolf', 'wolf', 'seer', 'healer', 'villager', 'villager'];

test('Rollenverteilung für 5 bis 7', () => {
  for (const [n, wolves] of [[5, 1], [6, 2], [7, 2]]) {
    for (let k = 0; k < 50; k++) {
      const s = createGame(names(n));
      assert.equal(count(s, 'wolf'), wolves);
      assert.equal(count(s, 'seer'), 1);
      assert.equal(count(s, 'healer'), 1);
      assert.equal(count(s, 'villager'), n - wolves - 2);
    }
  }
});

test('Namen werden geprüft', () => {
  assert.throws(() => createGame(names(4)));
  assert.throws(() => createGame([...names(7), 'Hal']));
  assert.throws(() => createGame(['a', 'b', 'c', 'd', ' A ']));
  assert.throws(() => createGame(['a', 'b', 'c', 'd', '  ']));
});

test('erste Nacht: niemand stirbt', () => {
  const s = game(R);
  round(s);
  assert.equal(s.phase, 'morning');
  assert.equal(s.died, null);
  assert.equal(alive(s).length, 6);
});

test('zweiter Wolf entscheidet, Reihenfolge wechselt', () => {
  const s = game(R);
  assert.deepEqual(s.order, [0, 1, 2, 3, 4, 5]);
  round(s);
  toNight(s);
  assert.deepEqual(s.order, [5, 4, 3, 2, 1, 0]); // Nacht 2: Wolf 0 entscheidet
  round(s, { 1: 4, 0: 5, 3: 2 });
  assert.equal(s.died, 5);
});

test('Vorschlag sichtbar, Heilung rettet, nicht zweimal', () => {
  const s = game(R);
  round(s);
  toNight(s);
  while (current(s) !== 0) { choose(s, current(s) === 1 ? 4 : current(s) === 3 ? 4 : 0); advance(s); }
  assert.deepEqual(wolfProposal(s), { by: 1, target: 4 });
  assert.ok(checkChoice(s, 1)); // Wolf darf Wolf nicht wählen
  choose(s, 4);
  assert.throws(() => choose(s, 5)); // nur einmal
  advance(s);
  assert.equal(s.died, null);
  toNight(s);
  while (current(s) !== 3) { choose(s, alive(s).find(t => !checkChoice(s, t))); advance(s); }
  assert.ok(checkChoice(s, 4));
  assert.equal(checkChoice(s, 3), null); // sich selbst schützen geht
});

test('Seherin prüft nicht sich selbst', () => {
  const s = game(R);
  choose(s, 1); advance(s);
  choose(s, 0); advance(s);
  assert.ok(checkChoice(s, 2));
});

test('Abstimmung: Mehrheit, Gleichstand, Enthaltung', () => {
  const vote = picks => {
    const s = game(R);
    round(s);
    advance(s); advance(s);
    round(s, picks);
    return s;
  };
  let s = vote({ 0: 4, 1: 4, 2: 0, 3: null, 4: null, 5: null });
  assert.equal(s.died, 4);
  assert.equal(tally(s).counts[4], 2);
  s = vote({ 0: 4, 1: 4, 2: 0, 3: 0, 4: null, 5: null });
  assert.equal(s.died, null);
  s = vote({ 0: null, 1: null, 2: null, 3: null, 4: null, 5: null });
  assert.equal(s.died, null);
});

test('Siegbedingungen', () => {
  const s = game(R);
  assert.equal(winner(s), null);
  s.players[0].alive = s.players[1].alive = false;
  assert.equal(winner(s), 'village');
  s.players[0].alive = s.players[1].alive = true;
  s.players[4].alive = s.players[5].alive = false;
  assert.equal(winner(s), 'wolves');
});

test('Spielende nach Abstimmung', () => {
  const s = game(['wolf', 'seer', 'healer', 'villager', 'villager']);
  round(s);
  advance(s); advance(s);
  round(s, { 0: 1, 1: 0, 2: 0, 3: 0, 4: 0 });
  assert.equal(s.winner, 'village');
  advance(s);
  assert.equal(s.phase, 'end');
});
