'use strict';
// Vorführung: spielt die Demo selbst ab. Sie drückt dieselben Knöpfe wie ein Mensch, nichts ist nachgestellt.
const TEMPI = { ruhig: 1.4, normal: 1, zügig: 0.65 };
let lauf = null, tempo = 'normal';
class Abbruch extends Error {}
class Zurueck extends Error {}

const im = (auswahl, text) => [...$('ansicht').querySelectorAll(auswahl)].find((e) => !text || e.textContent.includes(text));
const reihe = (text) => im('tbody tr', text);
const druecke = (text, bereich = 'button') => async () => {
  const k = im(bereich, text);
  if (!k) throw new Error(`Der Knopf „${text}“ fehlt gerade.`);
  k.click();
  await warteAuf(() => !im('button', 'Einen Moment'));
};
const oeffne = (kunde) => async () => { im('.liste button', kunde).click(); };
const setze = (e, wert) => { e.value = wert; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input')); };
async function tippe(id, text) {
  if (lauf.spult) { setze($(id), text); return; }
  for (let i = 1; i <= text.length; i++) { setze($(id), text.slice(0, i)); await pause(28); }
}
const hakeAlleAb = async () => {
  for (const h of [...$('ansicht').querySelectorAll('td input[type=checkbox]')].filter((x) => !x.checked && !x.disabled)) { h.click(); await pause(450); }
};

// Ein Schritt: was tun (tu), worauf zeigen (auf), was dazu sagen (text). Mit vorher: true kommt der Text schon vor der Aktion.
// nutzen: wem dieser Teil hilft. Jede Aussage muss zu dem passen, was das Programm wirklich tut. Keine erfundenen Ersparnisse.
const KAPITEL = {
  uebersicht: [
    { rolle: 'mensch', kern: 'Willkommen in der KI-Werkbank',
      text: 'Ein Mensch und die KI Claude haben sie als Team entwickelt. Was Sie jetzt sehen, läuft wirklich. Nur die Daten sind erfunden.', auf: () => im('.diagramm') },
    { rolle: 'mensch', kern: 'Gebaut für typische Aufgaben',
      text: () => `Zu ${stand.stelle.length} typischen Aufgaben gibt es hier etwas zum Ausprobieren.`, auf: () => im('.ziele') },
  ],
  ablaeufe: [
    { rolle: 'regel', kern: 'Zuerst fragen, wo Zeit verloren geht',
      text: () => `Aus Häufigkeit und Dauer wird der Aufwand im Jahr. In diesem erfundenen Beispiel sind es ${stand.ablaeufe[0].stunden} Stunden, nur um Anfragen zu erfassen.`,
      nutzen: ['Geschäftsführung', 'sehen, wo viel Arbeitszeit steckt'], auf: () => im('ol li') },
    { rolle: 'regel', kern: 'Nicht alles braucht KI',
      text: 'Lieferscheine folgen klaren Regeln. Das lässt sich fest programmieren, ganz ohne KI.', auf: () => im('ol li', 'Lieferscheine') },
    { rolle: 'mensch', kern: 'Bei schweren Folgen entscheidet ein Mensch',
      text: 'Bei Reklamationen hätten Fehler schwere Folgen. Hier darf eine KI nur vorschlagen.', auf: () => im('ol li', 'Reklamationen') },
    { rolle: 'mensch', kern: 'Einen neuen Ablauf aufnehmen',
      text: 'Ich trage einen Ablauf ein: Preislisten von Hand vergleichen, 30-mal in der Woche, je 15 Minuten.', vorher: true, auf: () => im('.felder'),
      tu: async () => { await tippe('a-name', 'Preislisten vergleichen'); await tippe('a-bereich', 'Einkauf'); setze($('a-woche'), '30'); setze($('a-minuten'), '15'); } },
    { rolle: 'regel', kern: 'Sofort berechnet und eingeordnet',
      text: 'Für die Reihenfolge zählen Aufwand, klare Regeln und vorhandene Daten. Genauso lässt sich ein Ablauf aus Ihrem Haus eintragen.', auf: () => im('ol li', 'Preislisten'), tu: druecke('Bewerten') },
  ],
  anfragen: [
    { rolle: 'kunde', kern: 'Kunden schreiben, wie sie reden',
      text: 'Diese Anfrage nennt keine Gebinde, sondern eine Fläche: 85 Quadratmeter.', auf: () => im('.text'), tu: oeffne('Raumausstattung Muster') },
    { rolle: 'regel', kern: 'Drei Artikel erkannt, Menge berechnet',
      text: 'Der Rechenweg steht dabei: 382,5 Kilogramm Ausgleichsmasse, also 16 Säcke.',
      nutzen: ['Verkauf', 'weniger abtippen und umrechnen'], auf: () => reihe('Ausgleichsmasse für'), tu: druecke('Anfrage auswerten') },
    { rolle: 'kunde', kern: 'Jetzt ein schwieriger Fall',
      text: '„Kleber“ gibt es in mehreren Sorten, und „Malerflies“ ist ein Tippfehler.', auf: () => im('.text'), tu: oeffne('Malerbetrieb Fantasie') },
    { rolle: 'vorschlag', kern: 'Nachfragen statt raten',
      text: 'Ist etwas unklar, steht der Grund direkt an der Zeile. Dann sieht ein Mensch hin.', auf: () => reihe('Kleber'), tu: druecke('Anfrage auswerten') },
    { rolle: 'regel', kern: 'Ohne Prüfung keine Freigabe',
      text: 'Ich habe trotzdem auf Freigeben gedrückt und wurde gestoppt. Diese Sperre sitzt in der Programmlogik, nicht nur im Knopf.', auf: () => im('button', 'Freigeben'), tu: druecke('Freigeben') },
    { rolle: 'mensch', kern: 'Ein Mensch klärt die offenen Zeilen',
      text: 'Angenommen, der Kunde sagt am Telefon: Teppichkleber und Abdeckvlies. Dann wählt der Mensch aus und hakt ab.', vorher: true, auf: () => im('.tabelle'),
      tu: async () => { const w = $('ansicht').querySelectorAll('td select'); setze(w[0], 'A-1002'); await pause(700); setze(w[1], 'A-4001'); await pause(700); await hakeAlleAb(); } },
    { rolle: 'mensch', kern: 'Freigegeben, aber nicht verschickt',
      text: 'Der Bestand ist in der Demo reserviert, und die Antwort liegt als Entwurf bereit.',
      nutzen: ['Kunden', 'eine Antwort, die zum Bestand passt'], auf: () => im('.antwort'), tu: druecke('Freigeben') },
    { rolle: 'vorschlag', kern: 'Eine Absage wird nicht zur Bestellung',
      text: 'Hier steht „kein Parkettlack mehr“. Das Programm legt die Zeile zur Prüfung vor, statt Lack einzuplanen.', auf: () => reihe('Parkettlack'),
      tu: async () => { await oeffne('Parkettstudio Probe')(); await pause(1500); await druecke('Anfrage auswerten')(); } },
    { rolle: 'mensch', kern: 'Probieren Sie es selbst',
      text: 'Ich tippe hier eine neue Anfrage ein. Schreiben Sie nachher Ihre eigene, gern auch eine schwierige.', vorher: true, auf: () => im('.tabelle'),
      tu: async () => { await oeffne('Eigene Anfrage schreiben')(); await pause(500); zeigeAuf($('neutext')); await tippe('neutext', 'Moin, brauche 6 Eimer Parkettkleber und Grundierung für 40 m²'); await druecke('Anfrage anlegen')(); await pause(700); await druecke('Anfrage auswerten')(); } },
  ],
  bestand: [
    { rolle: 'regel', kern: 'Fehlbestände in fünf Filialen finden',
      text: 'Das Programm vergleicht jeden Bestand mit dem Mindestbestand und schlägt vor, woher Ware kommen kann.',
      nutzen: ['Lager', 'Engpässe auf einen Blick'], auf: () => im('.umzuege li') },
    { rolle: 'mensch', kern: 'Überall knapp? Dann nachbestellen',
      text: 'Vinylkleber fehlt in allen Filialen. Umlagern hilft nicht, also wird der Einkauf gefragt.', auf: () => im('.umzuege li', 'Vinylkleber') },
    { rolle: 'mensch', kern: 'Umlagern mit einem Klick',
      text: 'Gebucht. Die abgebende Filiale behält dabei ihren Mindestbestand.', auf: () => im('.umzuege'), tu: druecke('Umlagern') },
  ],
  wissen: [
    { rolle: 'kunde', marke: 'Kollege', kern: 'Eine Frage aus dem Alltag',
      text: 'Ich frage das Handbuch: Darf ich Kundendaten in ChatGPT eingeben?', vorher: true, auf: () => $('frage'), tu: async () => { await tippe('frage', 'Darf ich Kundendaten in ChatGPT eingeben?'); } },
    { rolle: 'regel', kern: 'Antwort nur mit Quelle',
      text: 'Die Antwort kommt wörtlich aus dem Handbuch. Die Quelle steht darunter.',
      nutzen: ['Neue Kollegen', 'nachlesen, statt auf jemanden zu warten'], auf: () => im('.antwort'), tu: druecke('Fragen') },
    { rolle: 'mensch', kern: 'Lieber eine Lücke als eine Erfindung',
      text: 'Zum Urlaub steht nichts im Handbuch. Das wird als Wissenslücke notiert, damit jemand sie füllen kann.', auf: () => im('.diagramm'), tu: druecke('Wie beantrage ich Urlaub?') },
  ],
  qualitaet: [
    { rolle: 'regel', kern: 'Funktioniert das? Wir messen es',
      text: 'Ich lasse jetzt alle Prüffälle neu durchlaufen. Das Ergebnis entsteht in diesem Moment.', auf: () => im('button', 'Prüffälle') },
    { rolle: 'regel', kern: () => (messung.zahlen.unbemerkt + messung.zahlen.uebersehen ? 'Hier gibt es noch etwas zu verbessern' : 'Kein unbemerkter Fehler in diesen Fällen'),
      text: () => `Von ${messung.positionen} Positionen sind ${messung.zahlen.richtig} richtig erkannt, bei ${messung.zahlen.nachgefragt} wird nachgefragt. Unbemerkt falsch: ${messung.zahlen.unbemerkt}, übersehen: ${messung.zahlen.uebersehen}.`, auf: () => im('.waffel'), tu: druecke('Prüffälle') },
    { rolle: 'mensch', kern: 'Der nächste Schritt: echte Anfragen',
      text: 'Diese Prüffälle haben wir selbst geschrieben. Für den Alltag bräuchte es einen Test mit echten, freigegebenen Anfragen.', auf: () => im('.tabelle') },
  ],
  protokoll: [
    { rolle: 'regel', kern: 'Nachlesen, was passiert ist',
      text: 'Auswertungen, Freigaben und Umlagerungen stehen hier mit Uhrzeit. Wer es war, käme mit einer Anmeldung dazu.',
      nutzen: ['Leitung', 'sehen, was wann freigegeben wurde'], auf: () => im('.zeitstrahl') },
  ],
  schluss: [
    { ansicht: 'uebersicht', rolle: 'vorschlag', kern: 'Und wo ist die KI?',
      text: 'Hier laufen nur feste Regeln, damit jede Vorführung gleich abläuft. In einem echten Einsatz ließe sich für Anfragen und Handbuch ein KI-Modell ergänzen.', auf: () => im('.diagramm') },
    { ansicht: 'uebersicht', rolle: 'mensch', kern: 'Für alle, die damit arbeiten',
      text: 'Weniger abtippen, weniger suchen, später nachlesen können: Dafür sind diese Werkzeuge gedacht.', auf: () => im('.nutzen') },
    { ansicht: 'uebersicht', rolle: 'mensch', kern: 'Entwickelt im Team: Mensch und KI',
      text: 'Der Mensch gab Ziel und Richtung vor und entschied. Claude programmierte und testete. Genau diese Zusammenarbeit zeigt die Demo. Vielen Dank!', auf: () => im('.team') },
  ],
};
const REIHENFOLGE = ['uebersicht', 'ablaeufe', 'anfragen', 'bestand', 'wissen', 'qualitaet', 'protokoll', 'schluss'];

// ---------- Ablauf ----------
// Wartet und achtet dabei auf Pause, Weiter und Beenden.
async function pause(ms, ueberspringbar = false) {
  if (lauf?.spult && !lauf.ende) return;   // beim Zurückspulen ohne Warten
  let rest = ms * TEMPI[tempo];
  while (rest > 0) {
    if (!lauf || lauf.ende) throw new Abbruch();
    if (lauf.zurueck) throw new Zurueck();
    if (ueberspringbar && lauf.weiter) break;
    await new Promise((r) => setTimeout(r, Math.min(rest, 60)));
    if (!lauf?.haelt) rest -= 60;
  }
  if (!lauf || lauf.ende) throw new Abbruch();
}
async function warteAuf(pruefung) {
  for (let i = 0; i < 160; i++) { if (pruefung()) return; if (!lauf || lauf.ende) throw new Abbruch(); await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('Das hat zu lange gedauert.');
}
async function zeigeAuf(e) {
  document.querySelector('.zeiger')?.classList.remove('zeiger');
  if (!e) return;
  e.classList.add('zeiger');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  e.scrollIntoView({ block: e.offsetHeight > innerHeight * 0.4 ? 'start' : 'center', behavior: ruhig ? 'auto' : 'smooth' });
  await helfer.geh(e);
}
async function wechsle(ziel) {
  if (ort() !== ziel) location.hash = ziel;
  await warteAuf(() => $('ansicht').dataset.ort === ziel);
  await pause(350);
}
async function vorfuehren(kapitel) {
  if (lauf) return;
  const eigener = lauf = { haelt: false, weiter: false, ende: false, zurueck: 0, spult: false, haltDanach: false };
  const schritte = kapitel.flatMap((k) => KAPITEL[k].map((s) => ({ ansicht: k, ...s })));
  let sperre = null, schluss = '';
  document.body.classList.add('laeuft');
  leiste(); helfer.kommt();
  try {
    sperre = await navigator.wakeLock?.request('screen').catch(() => null);   // Handy bleibt an
    await neuAnfangen();
    const zeigeSchritt = async (i) => {
      const s = schritte[i];
      $('vf-zurueck').disabled = i === 0;
      helfer.still(); melden('');
      await wechsle(s.ansicht);
      eigener.weiter = false;
      $('vf-schritt').textContent = `${i + 1}/${schritte.length}`;
      document.body.dataset.rolle = s.rolle;   // färbt Leiste und Rahmen
      $('vf-marke').textContent = s.marke ?? ROLLEN[s.rolle][0]; $('vf-marke').className = `marke r-${s.rolle}`;
      $('vf-balken').style.width = `${(i + 1) / schritte.length * 100}%`;
      const wert = (x) => (typeof x === 'function' ? x() : x);
      const ziel = () => s.auf() ?? im('h2');   // fehlt die Stelle, zeigt er auf die Überschrift
      const sagen = () => {
        const text = wert(s.text); $('vf-kern').textContent = wert(s.kern); $('vf-text').textContent = text;
        $('vf-nutzen').replaceChildren(...(s.nutzen ? [el('strong', {}, s.nutzen[0] + ': '), s.nutzen[1]] : []));
        return text + (s.nutzen?.join(' ') ?? '');
      };
      if (s.vorher) { sagen(); await zeigeAuf(ziel()); await pause(1200); }   // erst ansagen, dann vormachen
      if (s.tu) await s.tu();
      const text = sagen();
      await zeigeAuf(ziel());
      if (eigener.haltDanach) { eigener.haltDanach = false; eigener.haelt = true; }
      await pause(1800 + text.length * 62, true);
      if (eigener.haelt) { eigener.haltDanach = true; eigener.haelt = false; }
    };
    // Zurück: Demo zurücksetzen und alle Handgriffe bis zum früheren Schritt im Schnelldurchlauf wiederholen. So stimmt auch der Stand der App.
    const spule = async (bis) => {
      helfer.still(); eigener.spult = true; document.body.classList.add('spult');
      try {
        await neuAnfangen();
        for (const s of schritte.slice(0, bis)) if (s.tu) { await wechsle(s.ansicht); await s.tu(); }
      } finally { eigener.spult = false; document.body.classList.remove('spult'); }
    };
    for (let i = 0; i < schritte.length;) {
      try { await zeigeSchritt(i); i++; } catch (f) {
        if (!(f instanceof Zurueck)) throw f;
        i = Math.max(0, i - eigener.zurueck); eigener.zurueck = 0;
        await spule(i);
      }
    }
    schluss = 'Die Vorführung ist zu Ende. Jetzt können Sie selbst ausprobieren.';
  } catch (f) {
    schluss = f instanceof Abbruch ? 'Vorführung beendet.' : `Die Vorführung wurde angehalten: ${f.message}`;
  } finally {
    lauf = null;
    sperre?.release().catch(() => {});
    document.body.classList.remove('spult'); zeigeAuf(null); helfer.weg();
    document.body.classList.remove('laeuft'); delete document.body.dataset.rolle;
    $('vorfuehrung').replaceChildren();
    zeichnen();
    melden(schluss);
  }
}
// Schmale Leiste: eine Zeile, Symbole statt Wörter, damit viel von der App zu sehen bleibt.
const SYMBOLE = { zurueck: 'M19 4L9 12l10 8zM5 4h3v16H5z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', los: 'M7 4l13 8-13 8z', weiter: 'M5 4l10 8-10 8zM16 4h3v16h-3z', ende: 'M6.4 5L12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z' };
const TEMPOTEXT = { ruhig: '0,7×', normal: '1×', zügig: '1,5×' };
function symbolknopf(symbol, name, onclick) {
  const k = el('button', { type: 'button', onclick });
  k.zeige = (s, n) => { k.replaceChildren(svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: SYMBOLE[s] }))); k.setAttribute('aria-label', n); k.title = n; };
  k.zeige(symbol, name);
  return k;
}
function leiste() {
  const halten = symbolknopf('pause', 'Pause', () => { lauf.haelt = !(lauf.haelt || lauf.haltDanach); lauf.haltDanach = false; lauf.haelt ? halten.zeige('los', 'Fortsetzen') : halten.zeige('pause', 'Pause'); });
  halten.className = 'haupt';
  // Angehalten bleibt angehalten: Zurück und Weiter zeigen nur einen Schritt. Erst Play lässt die Vorführung weiterlaufen.
  const schrittweise = () => { lauf.haltDanach ||= lauf.haelt; lauf.haelt = false; };
  const zurueck = symbolknopf('zurueck', 'Zurück', () => { schrittweise(); lauf.zurueck++; });
  zurueck.id = 'vf-zurueck';
  const weiter = symbolknopf('weiter', 'Weiter', () => { schrittweise(); lauf.weiter = true; });
  const schnell = el('button', { type: 'button', onclick: () => { const t = Object.keys(TEMPI); tempo = t[(t.indexOf(tempo) + 1) % t.length]; beschrifte(); } });
  const beschrifte = () => { schnell.textContent = TEMPOTEXT[tempo]; schnell.title = `Tempo: ${tempo}`; schnell.setAttribute('aria-label', `Tempo ${TEMPOTEXT[tempo]}, ${tempo}`); };
  beschrifte();
  const ende = symbolknopf('ende', 'Beenden', () => { lauf.ende = true; });
  $('vorfuehrung').replaceChildren(el('div', { className: 'balken', 'aria-hidden': 'true' }, el('i', { id: 'vf-balken' })),
    el('div', { className: 'vf-zeile' }, el('span', { id: 'vf-marke' }), el('span', { className: 'zahl', id: 'vf-schritt' }), zurueck, halten, weiter, schnell, ende));
}
function vorfuehrKnoepfe(ansicht) {
  if (lauf) return null;
  const start = (text, kapitel, haupt) => el('button', { type: 'button', className: haupt ? 'haupt' : '', onclick: () => vorfuehren(kapitel) }, text);
  return el('div', { className: 'zeile vf-start' }, ansicht === 'uebersicht' ? start('▶ Vorführung starten', REIHENFOLGE, true) : start('▶ Diesen Teil vorführen', [ansicht], false),
    el('span', { className: 'klein' }, ansicht === 'uebersicht' ? 'Läuft von selbst und erklärt jeden Schritt. Setzt die Demo vorher zurück.' : 'Setzt die Demo vorher zurück.'));
}
