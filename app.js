import * as game from './game.js';

const app = document.querySelector('#app');
const ROLE = { wolf: 'Werwolf', seer: 'Seherin', healer: 'Heiler', villager: 'Dorfbewohner' };
const DISCUSS = 3 * 60_000;

let state = load('mondheuler-spiel');
let ready = false; // false = neutraler Übergabe-Bildschirm
let timer;

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save() {
  localStorage.setItem('mondheuler-spiel', JSON.stringify(state));
}
function step(fn) {
  fn();
  ready = false;
  save();
  render();
}
const next = () => step(() => game.advance(state));

// Baut ein Element. Namen landen immer als Text, nie als HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const h = text => el('h2', { textContent: text });
const p = (text, className = '') => el('p', { textContent: text, className });
const button = (text, onclick, className = 'main') => el('button', { textContent: text, onclick, className });
const spacer = () => el('div', { className: 'spacer' });
const name = i => state.players[i].name;

function show(...nodes) {
  clearInterval(timer);
  app.replaceChildren(...nodes);
  scrollTo(0, 0);
  // Kurze Sperre, damit ein Doppeltipp nicht den nächsten Knopf trifft.
  const buttons = [...app.querySelectorAll('button:not(:disabled)')];
  buttons.forEach(b => (b.disabled = true));
  setTimeout(() => buttons.forEach(b => (b.disabled = false)), 350);
}

// Geheimtext ist nur sichtbar, solange gedrückt wird.
function hold(secret, onSeen) {
  const label = 'Gedrückt halten zum Aufdecken';
  const box = el('button', { textContent: label, className: 'hold' });
  const hide = () => (box.textContent = label);
  const open = () => { box.textContent = secret; onSeen?.(); };
  box.addEventListener('pointerdown', () => !box.disabled && open());
  box.addEventListener('keydown', e => (e.key === ' ' || e.key === 'Enter') && open());
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur']) box.addEventListener(type, hide);
  return box;
}
addEventListener('contextmenu', e => e.target.closest('input') || e.preventDefault());
// Beim Wegwechseln zurück zum neutralen Bildschirm.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state && ['roles', 'night', 'vote'].includes(state.phase)) { ready = false; render(); }
});

function setup() {
  const saved = load('mondheuler-namen') ?? ['', '', '', '', ''];
  const list = el('div', { style: 'display:contents' });
  const add = (value = '') => {
    if (list.children.length >= game.MAX) return;
    list.append(el('input', { value, maxLength: 16, placeholder: `Name ${list.children.length + 1}`, ariaLabel: `Name ${list.children.length + 1}`, autocomplete: 'off' }));
  };
  saved.forEach(add);
  const error = p('', 'error');
  show(
    el('h1', { textContent: 'Mondheuler' }),
    p(`${game.MIN} bis ${game.MAX} Spieler, ein Handy. Tragt die Namen in Sitzreihenfolge ein.`),
    list, button('Noch ein Platz', () => add(), ''), error, spacer(),
    button('Rollen verteilen', () => {
      const names = [...list.children].map(i => i.value);
      try { state = game.createGame(names); } catch (e) { error.textContent = e.message; return; }
      localStorage.setItem('mondheuler-namen', JSON.stringify(state.players.map(x => x.name)));
      step(() => {});
    }),
  );
}

function handover(i) {
  show(spacer(), p('Gib das Handy an'), p(name(i), 'big'), p('Alle anderen schauen weg.'), spacer(),
    button(`Ich bin ${name(i)}`, () => { ready = true; render(); }));
}

function roleTurn(i) {
  const { role } = state.players[i];
  const pack = state.players.filter((x, j) => x.role === 'wolf' && j !== i).map(x => x.name);
  const info = {
    wolf: pack.length ? `Dein Rudel: du und ${pack.join(', ')}.` : 'Du jagst allein.',
    seer: 'Jede Nacht darfst du eine Person prüfen.',
    healer: 'Jede Nacht schützt du eine Person, auch dich selbst.',
    villager: 'Finde die Wölfe und stimme sie heraus.',
  }[role];
  const done = button('Gemerkt, weitergeben', next);
  done.disabled = true;
  show(h(name(i)), hold(`${ROLE[role]}\n\n${info}`, () => (done.disabled = false)), spacer(), done);
}

function task(i) {
  const first = state.night === 1;
  const proposal = game.wolfProposal(state);
  const wolves = state.players.filter((x, j) => x.role === 'wolf' && x.alive && j !== i).map(x => x.name);
  switch (state.players[i].role) {
    case 'wolf': {
      const pack = wolves.length ? `Dein Rudel: ${wolves.join(', ')}.\n` : '';
      if (first) return `${pack}Heute stirbt niemand. Tippe irgendwen an.`;
      if (proposal) return `${pack}${name(proposal.by)} schlägt ${name(proposal.target)} vor. Du entscheidest, wen ihr holt.`;
      return pack + (wolves.length ? 'Schlage ein Opfer vor. Dein Rudel entscheidet.' : 'Wähle dein Opfer.');
    }
    case 'seer': return 'Wen willst du prüfen?';
    case 'healer': return first ? 'Heute passiert nichts. Tippe irgendwen an.' : 'Wen willst du schützen?';
    default: return 'Wen hältst du für verdächtig? Deine Wahl ändert nichts, tarnt aber die anderen.';
  }
}

function answer(i, target) {
  const who = name(target);
  switch (state.players[i].role) {
    case 'seer': return `${who} ist ${state.players[target].role === 'wolf' ? 'ein' : 'kein'} Werwolf.`;
    case 'wolf': return `Deine Wahl ist notiert: ${who}.`;
    case 'healer': return `Dein Schutz ist notiert: ${who}.`;
    default: return `Dein Verdacht ist notiert: ${who}.`;
  }
}

// Liste mit Auswahl und Bestätigen. Sieht für jede Rolle gleich aus.
function picker(title, targets, locked, extra = []) {
  let picked;
  const error = p('', 'error');
  const ok = button('Bestätigen', () => {
    const problem = game.checkChoice(state, picked);
    if (problem) { error.textContent = problem; return; }
    game.choose(state, picked);
    save();
    if (state.phase === 'vote') next(); else render();
  });
  ok.disabled = true;
  const options = [...targets.map(t => [t, name(t)]), ...extra].map(([value, label]) => {
    const b = button(label, () => {
      picked = value;
      options.forEach(o => o.setAttribute('aria-pressed', o === b));
      ok.disabled = false;
    }, '');
    b.disabled = locked;
    return b;
  });
  return { nodes: [p(title), el('div', { className: 'options' }, ...options), error, spacer(), ok], options };
}

function nightTurn(i) {
  if (i in state.choices) {
    const done = button('Verdeckt, weitergeben', next);
    done.disabled = true;
    show(h(name(i)), p('Lies deine Antwort.'), hold(answer(i, state.choices[i]), () => (done.disabled = false)), spacer(), done);
    return;
  }
  const list = picker('Wähle jemanden.', game.alive(state), true);
  const box = hold(`${ROLE[state.players[i].role]}\n\n${task(i)}`, () => list.options.forEach(o => (o.disabled = false)));
  show(h(`Nacht ${state.night}: ${name(i)}`), box, ...list.nodes);
}

function voteTurn(i) {
  const list = picker(`${name(i)}, wen wirfst du raus?`, game.alive(state).filter(t => t !== i), false, [[null, 'Enthalten']]);
  show(h('Geheime Abstimmung'), ...list.nodes);
}

const fate = i => `${name(i)} war: ${ROLE[state.players[i].role]}.`;

function morning() {
  show(h(`Morgen nach Nacht ${state.night}`), spacer(),
    ...(state.died === null ? [p('Niemand ist gestorben.', 'big')] : [p(`${name(state.died)} ist tot.`, 'big'), p(fate(state.died))]),
    spacer(), button('Weiter', next));
}

function day() {
  if (!state.endsAt || state.endsFor !== state.night) {
    Object.assign(state, { endsAt: Date.now() + DISCUSS, endsFor: state.night });
    save();
  }
  const clock = p('', 'big');
  const tick = () => {
    const left = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
    clock.textContent = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Zeit ist um';
  };
  show(h(`Tag ${state.night}: Redet!`), spacer(), clock,
    p(`Noch dabei: ${game.alive(state).map(name).join(', ')}`), spacer(),
    button('+1 Minute', () => { state.endsAt = Math.max(state.endsAt, Date.now()) + 60_000; save(); tick(); }, ''),
    button('Jetzt abstimmen', next));
  tick();
  timer = setInterval(tick, 250);
}

function result() {
  const { counts } = game.tally(state);
  const votes = Object.entries(state.choices).map(([from, to]) => el('li', { textContent: `${name(from)} → ${to === null ? 'enthalten' : name(to)}` }));
  const sums = Object.entries(counts).map(([i, n]) => `${name(i)}: ${n}`).join(' · ');
  show(h('Ergebnis'), el('ul', {}, ...votes), p(sums), spacer(),
    ...(state.died === null ? [p('Niemand fliegt raus.', 'big')] : [p(`${name(state.died)} fliegt raus.`, 'big'), p(fate(state.died))]),
    spacer(), button('Weiter', next));
}

function end() {
  show(h('Spiel vorbei'), p(state.winner === 'village' ? 'Das Dorf gewinnt!' : 'Die Werwölfe gewinnen!', 'big'),
    el('ul', {}, ...state.players.map(x => el('li', { textContent: `${x.name}: ${ROLE[x.role]}${x.alive ? '' : ' †'}` }))),
    spacer(), button('Neues Spiel', () => step(() => (state = null))));
}

function render() {
  if (!state) return setup();
  const i = game.current(state);
  const turn = { roles: roleTurn, night: nightTurn, vote: voteTurn }[state.phase];
  if (turn) ready ? turn(i) : handover(i);
  else ({ morning, day, result, end })[state.phase]();
  // Notausgang, falls ein altes Spiel hängt oder jemand geht.
  if (state.phase !== 'end' && !(turn && ready)) {
    app.append(button('Spiel abbrechen', () => confirm('Spiel wirklich abbrechen?') && step(() => (state = null)), ''));
  }
}

try { render(); } catch { state = null; save(); render(); }
navigator.serviceWorker?.register('./sw.js');
