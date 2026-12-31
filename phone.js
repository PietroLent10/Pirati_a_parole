const $ = (id) => document.getElementById(id);
// browser di TV o telefoni più vecchi
if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...nodes) { this.textContent = ''; this.append(...nodes); };
}
const room = (new URLSearchParams(location.search).get('stanza') || '').toUpperCase();

const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* navigazione privata */ } },
};
const myId = store.get('id') || Math.random().toString(36).slice(2, 12);
store.set('id', myId);

let peer, conn, name = store.get('name') || '', state = null, retry, stopped = false;

function info(text) { $('info').textContent = text; $('info').hidden = !text; }

function connect() {
  clearTimeout(retry);
  if (stopped) return;
  if (peer) peer.destroy();
  info('Cerco la nave...');
  peer = new Peer();
  const mine = peer;
  const again = () => { if (mine === peer && !stopped) { info('Connessione persa, riprovo...'); clearTimeout(retry); retry = setTimeout(connect, 2000); } };
  retry = setTimeout(() => { if (mine === peer && !(conn && conn.open)) connect(); }, 12000);
  peer.on('open', () => {
    conn = peer.connect('pirati-parole-' + room, { reliable: true });
    conn.on('open', () => clearTimeout(retry));
    conn.on('open', () => conn.send({ t: 'join', id: myId, name }));
    conn.on('data', onData);
    conn.on('close', again);
  });
  peer.on('error', again);
}

function send(msg) { if (conn && conn.open) conn.send(msg); }

function onData(msg) {
  if (msg.t === 'full') { stopped = true; return info('La ciurma è al completo (15 pirati).'); }
  if (msg.t === 'rejoin') return send({ t: 'join', id: myId, name });
  if (msg.t === 'miss') {
    $('text').classList.add('wrong');
    setTimeout(() => $('text').classList.remove('wrong'), 400);
    return;
  }
  if (msg.t === 'state') { state = msg; render(); }
}

function render() {
  const s = state;
  const playing = s.phase === 'battle' && s.hp > 0;
  info(
    s.phase === 'lobby' ? `Sei a bordo, ${s.name}! Guarda la TV.` :
    s.phase === 'ranking' ? 'Partita finita: guarda la classifica sulla TV.' :
    s.phase === 'wait' ? 'Partita in corso, entri alla prossima.' :
    s.hp <= 0 ? 'La tua nave è affondata! Aspetta il prossimo round.' :
    !s.ready ? 'Preparati...' : '');
  $('myship').hidden = playing;
  $('myship').src = 'img/' + s.ship + '.webp';
  const wasHidden = $('game').hidden;
  $('game').hidden = !(playing && s.ready);
  if ($('game').hidden) { $('text').value = ''; return; }
  if (wasHidden) $('text').focus();
  $('me').textContent = s.name + (s.shield ? ' (scudo attivo)' : '');
  $('hp').textContent = 'Vita ' + s.hp;
  $('red').textContent = s.red.toUpperCase();
  // il riquadro blu tiene sempre il suo posto, così il resto non salta
  $('blueBox').style.visibility = s.blue ? 'visible' : 'hidden';
  $('purse').textContent = `Dobloni: ${s.coins} (prossimo tra ${s.next} parole)`;
  for (const b of $('powers').children) {
    const id = b.dataset.power, armed = id === 'doppio' && s.double;
    b.querySelector('small').textContent = armed ? 'pronto!' : s.powers[id] + (s.powers[id] > 1 ? ' dobloni' : ' doblone');
    b.disabled = armed || s.coins < s.powers[id] || (id === 'ripara' && s.hp >= 100);
    b.className = armed ? 'armed' : '';
  }
  $('blue').textContent = (s.blue || '').toUpperCase();
  const key = JSON.stringify([s.enemies, s.target]);
  if ($('targets').dataset.key === key) return;
  $('targets').dataset.key = key;
  $('targets').replaceChildren(...s.enemies.map((e) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = e.name;
    b.style.setProperty('--c', e.color);
    if (e.id === s.target) b.className = 'on';
    // pointerdown + preventDefault: la tastiera resta aperta
    b.addEventListener('pointerdown', (ev) => { ev.preventDefault();
      const on = b.className !== 'on'; // secondo tocco: toglie la selezione
      send({ t: 'target', id: on ? e.id : null });
      for (const x of $('targets').children) x.className = on && x === b ? 'on' : ''; });
    return b;
  }));
}

// pointerdown + preventDefault: la tastiera resta aperta
for (const b of $('powers').children) {
  b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); if (!b.disabled) send({ t: 'power', id: b.dataset.power }); });
}

function submit() {
  const text = $('text').value.trim();
  if (text) send({ t: 'word', text });
  $('text').value = '';
}

// appena la parola è giusta parte da sola, senza premere Invio
$('text').addEventListener('input', () => {
  const t = $('text').value.trim().toLowerCase();
  if (state && (t === state.red || t === state.blue)) submit();
});
$('typing').addEventListener('submit', (e) => { e.preventDefault(); submit(); });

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
