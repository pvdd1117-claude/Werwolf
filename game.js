// Reine Spiellogik ohne Oberfläche. Der Zustand ist ein JSON-fähiges Objekt.
export const MIN = 5, MAX = 7;

export function cleanNames(names) {
  const list = names.map(n => n.trim()).filter(Boolean);
  if (list.length < MIN || list.length > MAX) throw new Error(`Es braucht ${MIN} bis ${MAX} Namen.`);
  if (new Set(list.map(n => n.toLowerCase())).size !== list.length) throw new Error('Jeder Name darf nur einmal vorkommen.');
  return list;
}

export function createGame(names, rnd = secureRandom) {
  const list = cleanNames(names);
  const roles = ['wolf', 'seer', 'healer'];
  if (list.length >= 6) roles.push('wolf');
  while (roles.length < list.length) roles.push('villager');
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  return {
    players: list.map((name, i) => ({ name, role: roles[i], alive: true })),
    phase: 'roles', night: 0, turn: 0, order: list.map((_, i) => i),
    choices: {}, lastHeal: null, died: null, winner: null,
  };
}

function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

export const alive = s => s.players.flatMap((p, i) => (p.alive ? [i] : []));
export const current = s => s.order[s.turn];
const roleOf = (s, i) => s.players[i].role;

export function winner(s) {
  const wolves = alive(s).filter(i => roleOf(s, i) === 'wolf').length;
  if (wolves === 0) return 'village';
  return wolves >= alive(s).length - wolves ? 'wolves' : null;
}

function startTurns(s, phase, order) {
  Object.assign(s, { phase, order, turn: 0, choices: {} });
}

function startNight(s) {
  s.night++;
  // Richtung wechselt jede Nacht. So wechselt auch, welcher Wolf entscheidet,
  // ohne dass die Reihenfolge etwas über Rollen verrät.
  startTurns(s, 'night', s.night % 2 ? alive(s) : alive(s).reverse());
}

// Vorschlag eines früheren Wolfs in dieser Nacht, sonst null.
export function wolfProposal(s) {
  const by = s.order.slice(0, s.turn).find(i => roleOf(s, i) === 'wolf');
  return by === undefined ? null : { by, target: s.choices[by] };
}

// Gibt eine Fehlermeldung zurück oder null, wenn die Wahl erlaubt ist.
export function checkChoice(s, target) {
  const actor = current(s);
  if (s.phase === 'vote') {
    if (target === null) return null;
    return s.players[target]?.alive && target !== actor ? null : 'Diese Wahl geht nicht.';
  }
  if (!s.players[target]?.alive) return 'Diese Wahl geht nicht.';
  const role = roleOf(s, actor);
  if (role === 'seer' && target === actor) return 'Dich selbst kennst du schon. Wähle jemand anderen.';
  if (s.night === 1) return null;
  if (role === 'wolf' && roleOf(s, target) === 'wolf') return 'Das geht nicht. Wähle jemand anderen.';
  if (role === 'healer' && target === s.lastHeal) return 'Nicht zweimal hintereinander dieselbe Person.';
  return null;
}

// Wahl der aktuellen Person festhalten (nur einmal). target null = Enthaltung.
export function choose(s, target) {
  if (current(s) in s.choices) throw new Error('Schon gewählt.');
  const error = checkChoice(s, target);
  if (error) throw new Error(error);
  s.choices[current(s)] = target;
}

function resolveNight(s) {
  const byRole = role => s.order.filter(i => roleOf(s, i) === role);
  const victim = s.choices[byRole('wolf').at(-1)];
  const healed = s.choices[byRole('healer')[0]] ?? null;
  s.died = s.night > 1 && victim !== healed ? victim : null;
  s.lastHeal = s.night > 1 ? healed : null;
  if (s.died !== null) s.players[s.died].alive = false;
  s.winner = winner(s);
  s.phase = 'morning';
}

export function tally(s) {
  const counts = {};
  for (const t of Object.values(s.choices)) if (t !== null) counts[t] = (counts[t] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter(k => counts[k] === max);
  return { counts, out: top.length === 1 ? Number(top[0]) : null };
}

function resolveVote(s) {
  s.died = tally(s).out;
  if (s.died !== null) s.players[s.died].alive = false;
  s.winner = winner(s);
  s.phase = 'result';
}

// Zum nächsten Schritt weitergehen.
export function advance(s) {
  switch (s.phase) {
    case 'roles':
      if (++s.turn === s.order.length) startNight(s);
      break;
    case 'night':
    case 'vote':
      if (!(current(s) in s.choices)) throw new Error('Erst wählen.');
      if (++s.turn === s.order.length) (s.phase === 'night' ? resolveNight : resolveVote)(s);
      break;
    case 'morning':
      s.phase = s.winner ? 'end' : 'day';
      break;
    case 'day':
      startTurns(s, 'vote', alive(s));
      break;
    case 'result':
      if (s.winner) s.phase = 'end';
      else startNight(s);
      break;
  }
}
