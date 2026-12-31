// Tabù, TV: arbitro di squadre, turni, timer e punteggio.
// La carta viene spedita solo a chi spiega e al controllore.
const PENALITA_TABU = 1;
const TURN_MS = 90000, PAUSE_MS = 15000, GONE_MS = 9000, MAX_TEAM = 8;
const LEVELS = [['base', 'Base'], ['media', 'Media'], ['leggenda', 'Leggenda']];
const TEAM_NAMES = ['Squadra Rossa', 'Squadra Blu'], TEAM_CLASS = ['red', 'blue'];

const $ = (id) => document.getElementById(id);
const players = new Map();
let phase = 'lobby'; // lobby | ready | play | summary | final
let rounds = 2, level = 0;
let match = null, turn = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const members = (t) => [...players.values()].filter((p) => p.team === t);
const online = (p) => p && Date.now() - p.seen < GONE_MS;
const send = (p, m) => { if (p.conn && p.conn.open) p.conn.send(m); };

/* ---------- rete ---------- */
function openRoom() {
  const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const peer = new Peer('tabu-parole-' + code);
  peer.on('open', () => {
    const url = new URL('play.html?stanza=' + code, location.href).href;
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
    $('url').textContent = url;
  });
  peer.on('connection', (conn) => conn.on('data', (msg) => onMessage(conn, msg)));
  peer.on('disconnected', () => peer.reconnect());
  peer.on('error', (err) => {
    if (err.type === 'unavailable-id') { peer.destroy(); openRoom(); return; }
    if (!$('url').textContent) $('qr').textContent = 'Connessione non riuscita (' + err.type + '). Ricarica la pagina.';
  });
}

function onMessage(conn, msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'join') return join(conn, msg);
  const p = players.get(conn.pid);
  if (!p) return conn.send({ t: 'rejoin' });
  if (p.conn !== conn) return;
  p.seen = Date.now();
  if (msg.t === 'act') act(p, msg);
}

function join(conn, msg) {
  const id = String(msg.id).slice(0, 40);
  let p = players.get(id);
  if (!p) {
    const size = [members(0).length, members(1).length];
    let team = size[0] === size[1] ? Math.floor(Math.random() * 2) : size[0] < size[1] ? 0 : 1;
    if (size[team] >= MAX_TEAM) team = 1 - team;
    if (size[team] >= MAX_TEAM) return conn.send({ t: 'full' });
    p = { id, team, name: String(msg.name || 'Ospite').trim().slice(0, 12) || 'Ospite', guessed: 0 };
    players.set(id, p);
  }
  conn.pid = id;
  p.conn = conn;
  p.seen = Date.now();
  if (phase === 'lobby') renderLobby();
  update();
}

/* ---------- lobby ---------- */
const valid = () => [0, 1].every((t) => members(t).length >= 2 && members(t).length <= MAX_TEAM);

function renderLobby() {
  const focused = document.activeElement && document.activeElement.dataset.id;
  [$('teamRed'), $('teamBlue')].forEach((box, t) => {
    const list = members(t);
    const rows = list.map((p) => {
      const b = el('button', 'member');
      b.dataset.id = p.id;
      b.append(el('span', 'avatar', p.name[0].toUpperCase()), el('span', '', p.name));
      b.onclick = () => {
        if (members(1 - p.team).length >= MAX_TEAM) return;
        p.team = 1 - p.team;
        renderLobby();
        update();
      };
      return b;
    });
    while (rows.length < MAX_TEAM) rows.push(el('div', 'free', 'posto libero'));
    box.replaceChildren(el('h2', '', `${TEAM_NAMES[t]} · ${list.length}/${MAX_TEAM}`), ...rows);
  });
  if (focused) { const again = document.querySelector(`[data-id="${CSS.escape(focused)}"]`); if (again) again.focus(); }
  $('rounds').textContent = rounds;
  $('level').textContent = LEVELS[level][1];
  $('play').disabled = !valid();
}

$('rMinus').onclick = () => { rounds = Math.max(1, rounds - 1); renderLobby(); };
$('rPlus').onclick = () => { rounds = Math.min(3, rounds + 1); renderLobby(); };
$('lMinus').onclick = () => { level = Math.max(0, level - 1); renderLobby(); };
$('lPlus').onclick = () => { level = Math.min(2, level + 1); renderLobby(); };
$('shuffle').onclick = () => {
  shuffle([...players.values()]).forEach((p, i) => { p.team = i % 2; });
  renderLobby();
  update();
};

/* ---------- partita ---------- */
function show(name) {
  for (const id of ['lobby', 'turn', 'summary', 'final']) $(id).hidden = id !== name;
}

$('play').onclick = () => {
  if (!valid()) return;
  const perRound = 2 * Math.max(members(0).length, members(1).length);
  match = { n: 0, perRound, total: perRound * rounds, rounds, score: [0, 0], spoken: [new Map(), new Map()], deck: [], serial: 0, next: null };
  for (const p of players.values()) p.guessed = 0;
  plan();
  startTurn();
};

// chi spiega: il compagno che ha parlato meno volte
function pickSpeaker(t, skip) {
  const list = members(t).filter((p) => p !== skip);
  const here = list.filter(online);
  const pool = here.length ? here : list;
  const count = (p) => match.spoken[t].get(p.id) || 0;
  return pool.sort((a, b) => count(a) - count(b))[0];
}
function pickChecker(t) {
  const list = members(t), here = list.filter(online);
  const pool = here.length ? here : list;
  return pool[Math.floor(Math.random() * pool.length)];
}
function plan() {
  const t = match.n % 2;
  match.next = { team: t, speaker: pickSpeaker(t), checker: pickChecker(1 - t) };
}

function startTurn() {
  const { team, speaker, checker } = match.next;
  if (!speaker || !checker) return finish(); // una squadra è rimasta vuota
  turn = { team, speaker, checker, ready: 3, left: TURN_MS, pause: 0, card: null, ok: 0, skip: 0, tabu: 0, last: Date.now() };
  match.spoken[team].set(speaker.id, (match.spoken[team].get(speaker.id) || 0) + 1);
  phase = 'ready';
  show('turn');
  $('turnTitle').textContent = `Round ${Math.floor(match.n / match.perRound) + 1} di ${match.rounds} · Turno ${(match.n % match.perRound) + 1} di ${match.perRound}`;
  update();
}

function nextCard() {
  if (!match.deck.length) match.deck = shuffle([...CARTE[LEVELS[level][0]]]);
  const [word, banned] = match.deck.pop();
  turn.card = { id: ++match.serial, word, banned };
}

function act(p, msg) {
  if (phase !== 'play' || turn.pause || !turn.card || msg.card !== turn.card.id || turn.left <= 0) return;
  if (msg.a === 'ok' && p === turn.speaker) { turn.ok++; match.score[turn.team]++; p.guessed++; pop('+1'); }
  else if (msg.a === 'skip' && p === turn.speaker) turn.skip++;
  else if (msg.a === 'tabu' && p === turn.checker) {
    turn.tabu++;
    match.score[turn.team] -= PENALITA_TABU;
    pop(PENALITA_TABU ? '-' + PENALITA_TABU : 'TABÙ!', true);
    for (const [node, cls] of [[$('mascot'), 'shake'], [$('flash'), 'on']]) { node.classList.remove(cls); void node.getBoundingClientRect(); node.classList.add(cls); }
  } else return;
  nextCard();
  update();
}

function pop(text, bad) {
  const e = el('span', 'pop' + (bad ? ' bad' : ''), text);
  (turn.team ? $('sBlue') : $('sRed')).parentNode.append(e);
  setTimeout(() => e.remove(), 1000);
}

function endTurn() {
  phase = 'summary';
  turn.card = null;
  show('summary');
  match.n++;
  const last = match.n >= match.total;
  if (!last) plan();
  $('sumWho').replaceChildren(el('span', 'avatar ' + TEAM_CLASS[turn.team], turn.speaker.name[0].toUpperCase()), el('span', '', `Turno di ${turn.speaker.name} · ${TEAM_NAMES[turn.team]}`));
  $('nOk').textContent = turn.ok;
  $('nSkip').textContent = turn.skip;
  $('nTabu').textContent = turn.tabu;
  const pts = turn.ok - turn.tabu * PENALITA_TABU;
  $('sumPoints').textContent = `Punti del turno: ${pts > 0 ? '+' : ''}${pts} · Rossa ${match.score[0]} – Blu ${match.score[1]}`;
  const n = match.next;
  $('sumNext').textContent = last ? 'Era l\'ultimo turno!' : n.speaker && n.checker ? `Prossimo: ${n.speaker.name} (${TEAM_NAMES[n.team]}) · controlla ${n.checker.name}` : 'Una squadra è vuota: si va alla classifica.';
  update();
  $('next').focus();
}

$('next').onclick = () => {
  if (phase !== 'summary') return;
  if (match.n >= match.total) return finish();
  // chi era previsto se n'è andato: si ripesca
  const n = match.next;
  if (!online(n.speaker) || n.speaker.team !== n.team) n.speaker = pickSpeaker(n.team);
  if (!online(n.checker) || n.checker.team === n.team) n.checker = pickChecker(1 - n.team);
  startTurn();
};

function finish() {
  phase = 'final';
  show('final');
  const [r, b] = match.score;
  $('winner').textContent = r === b ? 'Pareggio!' : `Vince la ${TEAM_NAMES[r > b ? 0 : 1]}!`;
  $('fRed').textContent = r;
  $('fBlue').textContent = b;
  const best = [...players.values()].sort((x, y) => y.guessed - x.guessed)[0];
  $('best').hidden = !best || !best.guessed;
  if (best) $('best').replaceChildren(el('span', 'avatar ' + TEAM_CLASS[best.team], best.name[0].toUpperCase()), el('span', '', `Miglior suggeritore: ${best.name} · ${best.guessed} parole indovinate`));
  $('confetti').replaceChildren(...Array.from({ length: 60 }, (_, i) => {
    const c = el('i', 'confetti');
    c.style.left = Math.random() * 100 + '%';
    c.style.background = ['#ffd000', '#ff6b4a', '#7ee08f', '#1d5fc4', '#fff'][i % 5];
    c.style.animationDuration = 3 + Math.random() * 3 + 's';
    c.style.animationDelay = -Math.random() * 5 + 's';
    return c;
  }));
  update();
  $('again').focus();
}

$('again').onclick = () => {
  phase = 'lobby';
  match = turn = null;
  show('lobby');
  renderLobby();
  update();
  $('play').focus();
};

/* ---------- stato verso TV e telefoni ---------- */
function update() {
  const playing = turn && (phase === 'ready' || phase === 'play');
  const secs = playing ? Math.ceil(turn.left / 1000) : 0;
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  if (playing) {
    $('sRed').textContent = match.score[0];
    $('sBlue').textContent = match.score[1];
    $('clock').textContent = phase === 'ready' ? Math.ceil(turn.ready) : clock;
    $('ring').style.setProperty('--p', (turn.left / TURN_MS) * 100);
    $('ring').classList.toggle('hurry', phase === 'play' && secs <= 10 && !turn.pause);
    for (const [node, label, p, t] of [[$('speaker'), 'Spiega', turn.speaker, turn.team], [$('checker'), 'Controlla', turn.checker, 1 - turn.team]]) {
      const text = `${label} ${p.name}`;
      if (node.textContent !== p.name[0].toUpperCase() + text) node.replaceChildren(el('span', 'avatar ' + TEAM_CLASS[t], p.name[0].toUpperCase()), el('span', '', text));
    }
    $('hint').textContent = turn.pause ? `${turn.speaker.name} si è scollegato: aspetto ${Math.ceil(turn.pause / 1000)} secondi` : phase === 'ready' ? 'Preparatevi...' : `${TEAM_NAMES[turn.team]}, indovinate a voce!`;
  }
  for (const p of players.values()) {
    let role = 'watch';
    if (playing) role = p === turn.speaker ? 'speaker' : p === turn.checker ? 'checker' : p.team === turn.team ? 'guess' : 'watch';
    const sees = phase === 'play' && !turn.pause && (role === 'speaker' || role === 'checker');
    send(p, {
      t: 'state', phase, role, team: p.team, name: p.name, clock,
      speaker: playing ? turn.speaker.name : '', paused: !!(playing && turn.pause),
      score: match ? match.score : [0, 0], card: sees ? turn.card : null,
    });
  }
}

setInterval(() => {
  const now = Date.now();
  if (phase === 'lobby') {
    let changed = false;
    for (const p of players.values()) if (!online(p)) { players.delete(p.id); changed = true; }
    if (changed) renderLobby();
    return;
  }
  if (!turn || (phase !== 'ready' && phase !== 'play')) return update(); // tiene aggiornati i telefoni
  const dt = now - turn.last;
  turn.last = now;
  if (!online(turn.checker)) turn.checker = pickChecker(1 - turn.team) || turn.checker;
  if (!online(turn.speaker)) {
    turn.pause = turn.pause || PAUSE_MS + dt;
    turn.pause -= dt;
    if (turn.pause <= 0) {
      const other = pickSpeaker(turn.team, turn.speaker);
      if (!other || !online(other)) { turn.left = 0; turn.pause = 0; return endTurn(); }
      turn.speaker = other;
      turn.pause = 0;
      match.spoken[turn.team].set(other.id, (match.spoken[turn.team].get(other.id) || 0) + 1);
    }
  } else {
    turn.pause = 0;
    if (phase === 'ready') {
      turn.ready -= dt / 1000;
      if (turn.ready <= 0) { phase = 'play'; nextCard(); }
    } else {
      turn.left = Math.max(0, turn.left - dt);
      if (!turn.left) return endTurn();
    }
  }
  update();
}, 250);

renderLobby();
openRoom();
$('shuffle').focus();
