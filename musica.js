// Musichetta piratesca originale in 6/8, sintetizzata con Web Audio (nessun file da scaricare).
(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const button = document.getElementById('music');
  if (!AC) { button.hidden = true; return; }

  const STEP = 0.19; // durata di un ottavo, in secondi
  // una battuta per riga: basso (nota MIDI), accordo, melodia (6 ottavi, 0 = prosegue)
  const BARS = [
    [45, [57, 60, 64], [69, 0, 71, 72, 0, 69]],
    [45, [57, 60, 64], [76, 0, 74, 72, 71, 69]],
    [43, [55, 59, 62], [67, 0, 69, 71, 0, 67]],
    [43, [55, 59, 62], [74, 0, 72, 71, 69, 67]],
    [41, [53, 57, 60], [65, 0, 69, 72, 0, 77]],
    [43, [55, 59, 62], [74, 0, 71, 67, 0, 71]],
    [40, [52, 56, 59], [68, 71, 74, 76, 0, 74]],
    [45, [57, 60, 64], [69, 0, 0, 0, 0, 0]],
  ];

  let ctx, out, timer, next = 0, step = 0;
  let on = true;
  try { on = localStorage.getItem('musica') !== 'no'; } catch { /* navigazione privata */ }

  function note(midi, at, length, type, volume) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  function schedule() {
    // se la scheda è rimasta in pausa si riparte da adesso, senza note arretrate
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.4) {
      const [bass, chord, tune] = BARS[Math.floor(step / 6) % BARS.length];
      const i = step % 6;
      if (i === 0 || i === 3) note(i ? bass + 7 : bass, next, STEP * 2, 'triangle', 0.5);
      if (i === 2 || i === 5) chord.forEach((m) => note(m, next, STEP * 0.8, 'triangle', 0.12));
      if (tune[i]) {
        let held = 1;
        while (i + held < 6 && !tune[i + held]) held++;
        note(tune[i], next, STEP * held * 0.95, 'square', 0.11);
      }
      next += STEP;
      step++;
    }
  }

  function apply() {
    button.textContent = on ? '♪ Musica: sì' : '♪ Musica: no';
    button.setAttribute('aria-pressed', on);
    if (!ctx) return;
    clearInterval(timer);
    out.gain.value = on ? 0.22 : 0;
    if (on) { ctx.resume(); schedule(); timer = setInterval(schedule, 100); }
  }

  // i browser fanno partire l'audio solo dopo un gesto: basta il primo tasto o clic
  function unlock() {
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.connect(ctx.destination);
      apply();
    } else if (on && ctx.state === 'suspended') ctx.resume();
  }
  addEventListener('keydown', unlock, true);
  addEventListener('pointerdown', unlock, true);

  button.addEventListener('click', () => {
    unlock();
    on = !on;
    try { localStorage.setItem('musica', on ? 'si' : 'no'); } catch { /* navigazione privata */ }
    apply();
  });
  apply();
  window.Musica = { get playing() { return !!ctx && on && ctx.state === 'running'; } };
})();
