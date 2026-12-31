// Tabù, telefono: mostra il ruolo assegnato dalla TV.
const $ = (id) => document.getElementById(id);
const room = (new URLSearchParams(location.search).get('stanza') || '').toUpperCase();

const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* navigazione privata */ } },
};
const myId = store.get('tabu-id') || Math.random().toString(36).slice(2, 12);
store.set('tabu-id', myId);

let peer, conn, name = store.get('name') || '', state = null, retry, stopped = false;

function info(text) { $('info').textContent = text; $('info').hidden = !text; }

function connect() {
  clearTimeout(retry);
  if (stopped) return;
  if (peer) peer.destroy();
  info('Cerco il palco...');
  peer = new Peer();
  const mine = peer;
  const again = () => { if (mine === peer && !stopped) { info('Connessione persa, riprovo...'); clearTimeout(retry); retry = setTimeout(connect, 2000); } };
  retry = setTimeout(() => { if (mine === peer && !(conn && conn.open)) connect(); }, 12000);
  peer.on('open', () => {
    conn = peer.connect('tabu-parole-' + room, { reliable: true });
    conn.on('open', () => clearTimeout(retry));
    conn.on('open', () => conn.send({ t: 'join', id: myId, name }));
    conn.on('data', onData);
    conn.on('close', again);
  });
  peer.on('error', again);
}

function send(msg) { if (conn && conn.open) conn.send(msg); }

function onData(msg) {
  if (msg.t === 'full') { stopped = true; return info('Squadre al completo (16 giocatori).'); }
  if (msg.t === 'rejoin') return send({ t: 'join', id: myId, name });
  if (msg.t === 'state') { state = msg; render(); }
}

let shown = 0;
function render() {
  const s = state;
  const playing = s.phase === 'ready' || s.phase === 'play';
  const active = playing && (s.role === 'speaker' || s.role === 'checker');
  $('team').hidden = false;
  $('team').textContent = s.team ? 'Squadra Blu' : 'Squadra Rossa';
  $('team').className = 'pill team-pill ' + (s.team ? 'blue' : 'red');
  $('score').textContent = s.phase === 'lobby' ? '' : `Rossa ${s.score[0]} · Blu ${s.score[1]}`;
  info(
    s.phase === 'lobby' ? `Sei dentro, ${s.name}! Guarda la TV.` :
    s.phase === 'summary' ? 'Tempo scaduto! Guarda la TV.' :
    s.phase === 'final' ? 'Partita finita: guarda la classifica sulla TV.' :
    s.role === 'guess' ? `Indovina a voce! Metti giù il telefono: sta spiegando ${s.speaker}. ${s.clock}` :
    s.role === 'watch' ? `Guarda la TV: spiega ${s.speaker}. ${s.clock}` : '');
  $('cardArea').hidden = !active;
  const card = s.card;
  $('ok').hidden = $('skip').hidden = !(active && s.role === 'speaker');
  $('tabu').hidden = !(active && s.role === 'checker');
  $('ok').disabled = $('skip').disabled = $('tabu').disabled = !card;
  if (!active) return;
  $('roleName').textContent = s.role === 'speaker' ? 'Tocca a te!' : 'Controlli ' + s.speaker;
  $('roleHint').textContent = s.paused ? 'In pausa...' : s.phase === 'ready' ? 'Preparati...' : s.role === 'speaker' ? 'Fai indovinare' : 'Non può dire';
  $('clock').textContent = s.clock;
  $('card').hidden = !card;
  if (!card) { shown = 0; return; }
  if (card.id === shown) return;
  shown = card.id;
  $('word').textContent = card.word.toUpperCase();
  $('banned').replaceChildren(...card.banned.map((w) => { const li = document.createElement('li'); li.textContent = w; return li; }));
  $('card').classList.remove('card-in');
  void $('card').offsetWidth;
  $('card').classList.add('card-in');
}

// ogni tocco porta l'id della carta: la TV ignora doppi e ritardatari
for (const id of ['ok', 'skip', 'tabu']) {
  $(id).onclick = () => { if (state && state.card) send({ t: 'act', a: id, card: state.card.id }); };
}

$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  name = $('name').value.trim();
  store.set('name', name);
  $('join').hidden = true;
  connect();
});

setInterval(() => send({ t: 'ping' }), 2000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && name && $('join').hidden && !(conn && conn.open)) connect(); });

if (!room) { $('join').hidden = true; info('Inquadra il QR code sulla TV per giocare.'); }
else $('name').value = name;
