// La TV è l'arbitro: assegna le parole, calcola danni e scudi, tiene il punteggio.
const $ = (id) => document.getElementById(id);
// browser di TV o telefoni più vecchi
if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...nodes) { this.textContent = ''; this.append(...nodes); };
}
const SHIPS = [['rosso', '#e0283a'], ['nero', '#2b2d38'], ['verde', '#23994a'], ['viola', '#8a45e0'],
  ['blu', '#1f74e0'], ['arancio', '#f07c10'], ['rosa', '#e8449a'], ['turchese', '#0fa596'],
  ['giallo', '#c99a00'], ['bianco', '#8b90a5'], ['azzurro', '#1797c4'], ['lime', '#6d9c0f'],
  ['bordeaux', '#8e1238'], ['notte', '#2a2f8f'], ['marrone', '#8a5a33']];
const SHIELD_MS = 4000, BLUE_MS = 6000, GONE_MS = 9000;
const WORDS_PER_COIN = 4, REPAIR = 25;
const POWERS = { doppio: 2, scudo: 1, ripara: 2 }; // costo in dobloni

const players = new Map(); // id -> giocatore
let phase = 'lobby', totalRounds = 3, round = 0;

const pick = (list, not) => { let w; do { w = list[Math.floor(Math.random() * list.length)]; } while (w === not); return w; };
const send = (p, msg) => { if (p.conn && p.conn.open) p.conn.send(msg); };
const alive = () => [...players.values()].filter((p) => p.playing && p.hp > 0);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/* ---------- rete ---------- */
function openRoom() {
  const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const peer = new Peer('pirati-parole-' + code);
  peer.on('open', () => {
    const url = new URL('play.html?stanza=' + code, location.href).href;
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
    $('url').textContent = url;
  });
  peer.on('connection', (conn) => {
    conn.on('data', (msg) => onMessage(conn, msg));
  });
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
  if (msg.t === 'target') p.target = msg.id;
  if (msg.t === 'power') usePower(p, msg.id);
  if (msg.t === 'word') typed(p, String(msg.text).trim().toLowerCase());
}

function join(conn, msg) {
  const id = String(msg.id).slice(0, 40);
  let p = players.get(id);
  if (!p) {
    if (players.size >= SHIPS.length) return conn.send({ t: 'full' });
    const used = new Set([...players.values()].map((x) => x.ship));
    const ship = SHIPS.findIndex((_, i) => !used.has(i));
    p = { id, ship, name: String(msg.name || 'Pirata').trim().slice(0, 12) || 'Pirata', hp: 100, playing: false, wins: 0, words: 0, damage: 0, kos: 0 };
    players.set(id, p);
  }
  conn.pid = id;
  p.conn = conn;
  p.seen = Date.now();
  refresh();
}

/* ---------- lobby ---------- */
function renderLobby() {
  $('players').classList.toggle('many', players.size > 8);
  $('players').replaceChildren(...[...players.values()].map((p) => {
    const card = el('div', 'pirate');
    card.style.setProperty('--c', SHIPS[p.ship][1]);
    const img = el('img');
    img.src = 'img/' + SHIPS[p.ship][0] + '.webp';
    img.alt = '';
    card.append(img, el('b', '', p.name));
    return card;
  }));
  $('count').textContent = `Ciurma a bordo: ${players.size} su ${SHIPS.length}` + (players.size < 2 ? ' (ne servono almeno 2)' : '');
  $('play').setAttribute('aria-disabled', players.size < 2);
  $('rounds').textContent = totalRounds + ' round';
}

function setRounds(d) { totalRounds = Math.min(5, Math.max(1, totalRounds + d)); renderLobby(); }

/* ---------- partita ---------- */
function show(name) {
  phase = name;
  for (const id of ['lobby', 'battle', 'ranking']) $(id).hidden = id !== name;
}

function startMatch() {
  if (phase !== 'lobby' || players.size < 2) return;
  round = 0;
  for (const p of players.values()) Object.assign(p, { playing: true, wins: 0, words: 0, damage: 0, kos: 0 });
  startRound();
}

function banner(text) { $('banner').textContent = text || ''; $('banner').hidden = !text; }

let countdown;
function startRound() {
  round++;
  show('battle');
  for (const p of players.values()) {
    if (!p.playing) continue;
    Object.assign(p, { hp: 100, red: pick(ROSSE), blue: null, lastBlue: null, coins: 0, streak: 0, double: false, shieldUntil: 0, target: null, nextBlue: 0 });
  }
  buildSea();
  $('round').textContent = `Round ${round} di ${totalRounds}`;
  let n = 3;
  countdown = true;
  banner('Pronti... ' + n);
  refresh();
  const timer = setInterval(() => {
    if (--n > 0) return banner('Pronti... ' + n);
    clearInterval(timer);
    countdown = false;
    banner('');
    for (const p of alive()) p.nextBlue = Date.now() + 4000 + Math.random() * 5000;
    refresh();
    checkRoundEnd();
  }, 800);
}

function buildSea() {
  const list = [...players.values()].filter((p) => p.playing);
  const n = list.length <= 3 ? 1 : list.length <= 10 ? 2 : 3; // file di navi
  const per = Math.ceil(list.length / n);
  const rows = Array.from({ length: n }, (_, r) => list.slice(r * per, (r + 1) * per));
  const size = [[26, 62], [list.length <= 4 ? 26 : list.length <= 8 ? 22 : 18, 39], [17, 26]][n - 1];
  const tops = [['56%'], ['32%', '76%'], ['25%', '54.5%', '84%']][n - 1];
  $('sea').replaceChildren();
  rows.forEach((row, r) => row.forEach((p, i) => {
    const s = el('div', 'ship' + (i >= row.length / 2 ? ' flip' : ''));
    s.style.width = `min(${size[0]}vw, ${size[1]}vh)`;
    s.style.left = ((i + 0.5) / row.length) * 100 + '%';
    s.style.top = tops[r];
    s.style.setProperty('--c', SHIPS[p.ship][1]);
    const tag = el('div', 'tag', p.name);
    const hp = el('div', 'hp');
    p.bar = el('i');
    hp.append(p.bar);
    tag.append(hp);
    const hull = el('div', 'hull');
    const img = el('img');
    img.src = 'img/' + SHIPS[p.ship][0] + '.webp';
    img.alt = '';
    hull.style.animationDelay = -Math.random() * 3 + 's';
    hull.append(el('div', 'foam'), img, el('div', 'bubble'));
    s.append(tag, hull);
    p.node = s;
    $('sea').append(s);
  }));
  sync3d();
}

function sync3d() {
  if (!window.Mare) return;
  Mare.set([...players.values()].filter((p) => p.playing && p.node).map((p) => ({
    node: p.node, hull: p.node.querySelector('.hull'), color: SHIPS[p.ship][0], flip: p.node.classList.contains('flip'),
  })));
}
addEventListener('mare-pronto', () => { if (phase === 'battle') { sync3d(); refresh(); } });

// un doblone ogni tot parole giuste
function reward(p) {
  p.words++;
  if (++p.streak >= WORDS_PER_COIN) { p.streak = 0; p.coins++; pop(p, '+1 DOBLONE'); }
}

function usePower(p, id) {
  if (phase !== 'battle' || countdown || !p.playing || p.hp <= 0) return;
  if (!Object.prototype.hasOwnProperty.call(POWERS, id) || p.coins < POWERS[id]) return;
  if (id === 'doppio' && p.double) return;
  if (id === 'ripara' && p.hp >= 100) return;
  p.coins -= POWERS[id];
  if (id === 'doppio') { p.double = true; pop(p, 'COLPO DOPPIO!'); }
  if (id === 'scudo') { p.shieldUntil = Date.now() + SHIELD_MS; pop(p, 'SCUDO!'); }
  if (id === 'ripara') { p.hp = Math.min(100, p.hp + REPAIR); pop(p, '+' + REPAIR + ' VITA'); }
  refresh();
}

function typed(p, text) {
  if (phase !== 'battle' || countdown || !p.playing || p.hp <= 0) return;
  if (p.blue && text === p.blue) {
    reward(p);
    p.blue = null;
    p.shieldUntil = Date.now() + SHIELD_MS;
    p.nextBlue = Date.now() + SHIELD_MS + 4000 + Math.random() * 5000;
    pop(p, 'SCUDO!');
  } else if (text === p.red) {
    reward(p);
    attack(p);
    p.red = pick(ROSSE, p.red);
  } else if (text !== p.lastBlue) {
    p.red = pick(ROSSE, p.red); // errore: la parola cambia
    send(p, { t: 'miss' });
  }
  refresh();
}

function attack(from) {
  const enemies = alive().filter((q) => q !== from);
  if (!enemies.length) return;
  const to = enemies.find((q) => q.id === from.target) || enemies[Math.floor(Math.random() * enemies.length)];
  const power = (4 + from.red.length) * (from.double ? 2 : 1); // parole lunghe = più danno
  from.double = false;
  const r = round;
  fly(from, to, () => {
    if (r !== round || phase !== 'battle' || countdown || to.hp <= 0 || !players.has(to.id)) return;
    if (Date.now() < to.shieldUntil) { if (window.Mare) Mare.hit(to.node, true); return pop(to, 'PARATO!'); }
    const dealt = Math.min(power, to.hp);
    to.hp -= dealt;
    from.damage += dealt;
    pop(to, '-' + dealt);
    to.node.classList.remove('hit');
    void to.node.offsetWidth;
    to.node.classList.add('hit');
    if (window.Mare) Mare.hit(to.node);
    if (to.hp <= 0) { from.kos++; pop(to, 'AFFONDATO!'); }
    refresh();
    checkRoundEnd();
  });
}

const center = (p) => { const r = p.node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.6]; };

function fly(from, to, done) {
  if (window.Mare) { Mare.fire(from.node, to.node, 700); return setTimeout(done, 700); }
  const [x0, y0] = center(from), [x1, y1] = center(to);
  const ball = el('div', 'ball');
  $('sea').append(ball);
  const frames = Array.from({ length: 13 }, (_, i) => {
    const k = i / 12;
    return { left: x0 + (x1 - x0) * k + 'px', top: y0 + (y1 - y0) * k - Math.sin(Math.PI * k) * innerHeight * 0.22 + 'px' };
  });
  ball.animate(frames, { duration: 700, fill: 'forwards' });
  setTimeout(() => { ball.remove(); done(); }, 700);
}

function pop(p, text) {
  const [x, y] = center(p);
  const e = el('div', 'pop', text);
  e.style.left = x + 'px';
  e.style.top = y + 'px';
  $('sea').append(e);
  setTimeout(() => e.remove(), 900);
}

function checkRoundEnd() {
  if (phase !== 'battle' || countdown) return;
  const left = alive();
  if (left.length > 1) return;
  countdown = true;
  if (left[0]) left[0].wins++;
  banner(left[0] ? `${left[0].name} vince il round!` : 'Nessun superstite!');
  refresh();
  setTimeout(() => (round < totalRounds ? startRound() : finish()), 3500);
}

function finish() {
  show('ranking');
  const list = [...players.values()].filter((p) => p.playing)
    .sort((a, b) => b.wins - a.wins || b.kos - a.kos || b.damage - a.damage);
  $('rows').replaceChildren(...list.map((p, i) => {
    const tr = el('tr');
    for (const v of [`${i + 1}. ${p.name}`, p.wins, p.words, p.damage, p.kos]) tr.append(el('td', '', v));
    return tr;
  }));
  refresh();
  $('again').focus();
}

function backToLobby() {
  show('lobby');
  for (const p of players.values()) {
    p.playing = false;
    if (Date.now() - p.seen > GONE_MS) players.delete(p.id);
  }
  refresh();
  $('play').focus();
}

/* ---------- stato verso i telefoni e la TV ---------- */
function refresh() {
  const now = Date.now();
  if (phase === 'lobby') renderLobby();
  const foes = alive();
  for (const p of players.values()) {
    if (p.node && phase === 'battle') {
      p.bar.style.width = p.hp + '%';
      p.bar.style.background = p.hp > 50 ? '#2e9e3f' : p.hp > 25 ? '#e0a100' : '#d7263d';
      p.node.classList.toggle('shielded', now < p.shieldUntil);
      p.node.classList.toggle('sunk', p.hp <= 0);
    }
    send(p, {
      t: 'state',
      phase: phase === 'battle' && !p.playing ? 'wait' : phase,
      ready: !countdown,
      name: p.name,
      ship: SHIPS[p.ship][0],
      hp: p.hp,
      red: p.red,
      blue: p.blue,
      shield: now < p.shieldUntil,
      target: p.target,
      coins: p.coins,
      next: WORDS_PER_COIN - p.streak,
      double: p.double,
      powers: POWERS,
      enemies: foes.filter((q) => q !== p).map((q) => ({ id: q.id, name: q.name, color: SHIPS[q.ship][1] })),
    });
  }
}

// orologio: parole blu, scadenza scudi, giocatori spariti
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const p of players.values()) {
    const gone = now - p.seen > GONE_MS;
    if (gone && phase === 'lobby') { players.delete(p.id); changed = true; }
    if (gone && phase === 'battle' && p.playing && p.hp > 0) { p.hp = 0; changed = true; }
    if (p.shieldUntil && now >= p.shieldUntil) { p.shieldUntil = 0; changed = true; }
    if (phase !== 'battle' || countdown || !p.playing || p.hp <= 0) continue;
    if (p.blue && now >= p.blueUntil) { p.blue = null; p.nextBlue = now + 4000 + Math.random() * 5000; changed = true; }
    else if (!p.blue && now >= p.nextBlue) { p.blue = p.lastBlue = pick(BLU); p.blueUntil = now + BLUE_MS; changed = true; }
  }
  if (changed) { refresh(); checkRoundEnd(); }
}, 250);

/* ---------- telecomando ---------- */
$('less').onclick = () => setRounds(-1);
$('more').onclick = () => setRounds(1);
$('play').onclick = startMatch;
$('again').onclick = backToLobby;
$('menu').href = 'index.html' + location.search;
addEventListener('keydown', (e) => {
  if (e.repeat && e.key === 'Enter') return e.preventDefault();
  if (phase === 'lobby' && e.key === 'ArrowUp') { e.preventDefault(); return (document.activeElement === $('menu') ? $('music') : $('menu')).focus(); }
  if (phase === 'lobby' && e.key === 'ArrowDown') { e.preventDefault(); return $('play').focus(); }
  if (phase === 'lobby' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    setRounds(e.key === 'ArrowLeft' ? -1 : 1);
    $('play').focus();
  } else if (e.key === 'Enter' && document.activeElement === document.body) {
    if (phase === 'lobby') startMatch();
    if (phase === 'ranking') backToLobby();
  }
});

renderLobby();
$('play').focus();
openRoom();
