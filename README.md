# Pirati a Parole

Party game da 2 a 15 giocatori: la TV mostra il mare, i telefoni fanno da controller.

## Metterlo online (GitHub Pages)

1. Il repo deve essere **pubblico** (con il piano gratuito).
2. Settings → Pages → *Deploy from a branch* → `main`, cartella `/ (root)` → Save.
3. Dopo un paio di minuti il gioco è su `https://<utente>.github.io/<repo>/`.

## Giocare

1. Apri il link sulla TV e scegli il gioco.
2. Ognuno inquadra il QR e scrive il nome.
3. Scegli i round (1-5) con ◀ ▶ e premi **GIOCA** con OK.

Parola **rossa**: spari alla nave scelta (parole lunghe = più danno).
Parola **blu**: scudo per 4 secondi. Vince il round l'ultima nave a galla.

Ogni 4 parole giuste arriva un **doblone**: cannonata doppia (2), scudo (1), riparazione del 25% (2).
Toccando di nuovo il bersaglio scelto, il colpo torna casuale.

## Note

- Serve internet: TV e telefoni si collegano tra loro con PeerJS (WebRTC), usando il suo server pubblico gratuito per trovarsi.
- Le reti "ospiti" possono bloccare il collegamento tra dispositivi.
- Le navi in `img/` sono originali, generate dal modello 3D in `nave3d.js`.

## Tabù

A squadre, 4-16 giocatori. Chi spiega fa indovinare a voce, un avversario controlla le parole vietate.
Indovinata +1, Tabù! -1 (costante `PENALITA_TABU` in `tabu/tv.js`). Turni da 90 secondi, 1-3 round, tre livelli di carte (`tabu/carte.js`).

La lobby di Pirati ha una musica di sottofondo (`musica.js`): parte al primo tasto o clic e si spegne col pulsante in alto a destra.
