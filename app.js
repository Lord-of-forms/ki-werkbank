'use strict';
const $ = (id) => document.getElementById(id);
let stand, aktuell = null, vorschlag = null, wissen = null, messung = null, filter = '', uhr;

// ---------- Helfer ----------
// Texte werden nur als Text eingesetzt, nie als HTML. So kann eine Anfrage keinen Code einschleusen.
function el(name, eigenschaften = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(eigenschaften)) k.includes('-') ? e.setAttribute(k, v) : (e[k] = v);
  e.append(...kinder.flat().filter((k) => k !== null && k !== undefined));
  return e;
}
const karte = (...k) => el('section', { className: 'karte' }, ...k);
const klein = (...k) => el('p', { className: 'klein' }, ...k);
const kopf = (titel, text) => [el('h2', {}, titel), el('p', { className: 'einleitung' }, text)];

// Die Logik läuft im Kern (kern.js) im selben Browser. Asynchron bleibt es, damit die Oberfläche unverändert arbeitet.
const kern = Kern.erstellen();
async function api(pfad, daten) {
  const { code, inhalt } = kern.rufe(pfad, daten);
  if (code !== 200) throw new Error(inhalt.fehler);
  return inhalt;
}
function melden(text, fehler = false) {
  if (lauf && text && !fehler) return;   // in der Vorführung erklärt der Handwerker, Meldungen würden den Inhalt verdecken
  $('meldung').textContent = text;
  clearTimeout(uhr);
  if (text) uhr = setTimeout(() => { $('meldung').textContent = ''; }, 6000);
}
// haupt: true = Hauptknopf, 'mensch' = Entscheidung eines Menschen (orange), false = Nebenknopf
function knopf(text, arbeit, haupt = true) {
  const k = el('button', { type: 'button', className: haupt === 'mensch' ? 'haupt entscheidung' : haupt ? 'haupt' : '' }, text);
  k.onclick = async () => {
    melden(''); k.disabled = true; k.textContent = 'Einen Moment …';
    try { await arbeit(); } catch (f) { melden(f.message || 'Das hat nicht geklappt.', true); } finally { k.disabled = false; k.textContent = text; }
  };
  return k;
}
function tabelle(titel, spalten, zeilen) {
  const reihen = zeilen.map(({ klasse = '', zellen }) => el('tr', { className: klasse }, zellen.map((z, i) => i ? el('td', { 'data-name': spalten[i] }, z) : el('th', { scope: 'row' }, z))));
  return el('div', { className: 'tabelle', role: 'region', tabIndex: 0, 'aria-label': titel },
    el('table', {}, el('caption', {}, titel), el('thead', {}, el('tr', {}, spalten.map((s) => el('th', { scope: 'col' }, s)))), el('tbody', {}, reihen)));
}
function auswahl(id, werte, wert) {
  const s = el('select', { id }, werte.map((w) => el('option', { value: w }, w)));
  if (wert) s.value = wert;
  return s;
}
const feld = (text, e) => el('div', {}, el('label', { htmlFor: e.id }, text), e);

// ---------- Übersicht ----------
const NUTZEN = [['Kunden', 'bekommen eine Antwort, die zum Bestand passt', 'anfragen'], ['Verkauf', 'tippt weniger ab und rechnet weniger um', 'anfragen'],
  ['Lager', 'sieht Engpässe in allen Filialen auf einen Blick', 'bestand'], ['Neue Kollegen', 'finden Antworten mit Quelle im Handbuch', 'wissen'],
  ['Geschäftsführung', 'sieht, wo viel Arbeitszeit steckt', 'ablaeufe'], ['Leitung', 'kann nachlesen, was wann freigegeben wurde', 'protokoll']];
const ZIELROLLE = { ablaeufe: 'regel', anfragen: 'vorschlag', protokoll: 'mensch', qualitaet: 'regel', wissen: 'regel', bestand: 'vorschlag' };
function uebersicht() {
  const offen = stand.anfragen.filter((a) => a.status === 'offen').length;
  const stunden = stand.ablaeufe.reduce((s, a) => s + a.stunden, 0);
  const kachel = (ziel, zahl, text) => el('a', { href: '#' + ziel }, el('strong', {}, String(zahl)), ' ' + text);
  return [...kopf('Wer macht was?', 'Kleine Werkzeuge für den Alltag im Großhandel. Das Programm schlägt vor, feste Regeln rechnen, ein Mensch entscheidet.'),
    karte(legende(), bildUebersicht()),
    el('div', { className: 'leiste' },
      kachel('anfragen', offen, 'offene Anfragen'), kachel('bestand', stand.umlagerungen.length, 'Fehlbestände'),
      kachel('wissen', stand.luecken.length, 'Wissenslücken'), kachel('ablaeufe', stunden.toLocaleString('de-DE'), 'Stunden im Jahr erfasst')),
    karte(el('h3', {}, 'Was die Demo zeigen soll'), klein('Typische Aufgaben und der Bereich, der sie zeigt.'),
      el('ul', { className: 'ziele' }, stand.stelle.map((s) => el('li', {}, el('span', { className: 'aufgabe' }, s.anzeige), el('span', { className: 'pfeil', 'aria-hidden': 'true' }),
        el('a', { href: '#' + s.ansicht, className: `r-${ZIELROLLE[s.ansicht]}` }, el('strong', {}, REITER[s.ansicht][0]), marke(ZIELROLLE[s.ansicht]), el('span', {}, s.demo)))))),
    karte(el('h3', {}, 'Wem das hilft'), el('ul', { className: 'nutzen' }, NUTZEN.map(([wer, was, ziel]) => el('li', {}, el('strong', {}, wer), el('span', {}, was), el('a', { href: '#' + ziel }, REITER[ziel][0]))))),
    karte(el('h3', {}, 'Entwickelt im Team'), klein('Ein Mensch und eine KI, mit derselben Aufteilung wie in der Demo: Die KI schlägt vor, der Mensch entscheidet.'), el('div', { className: 'team' }, bildTeam())),
    knopf('Demo zurücksetzen', async () => { await neuAnfangen(); melden('Alles steht wieder auf Anfang.'); }, false)];
}

// ---------- Anfragen ----------
function anfragen() {
  const a = stand.anfragen.find((x) => x.id === aktuell);
  const waehlen = (id) => { aktuell = id; vorschlag = null; melden(''); zeichnen(); if (!lauf && matchMedia('(width < 52rem)').matches) $('arbeit').scrollIntoView(); };
  const eintrag = (id, titel, unten) => el('li', {}, el('button', { type: 'button', 'aria-current': String(id === aktuell), onclick: () => waehlen(id) }, titel, el('small', {}, unten)));
  return [...kopf('Kundenanfragen', 'Kunden schreiben, wie sie reden. Das Programm erkennt Artikel und Mengen, rechnet Flächen um und prüft den Bestand.'),
    el('div', { className: 'zwei' },
      el('nav', { className: 'karte', 'aria-label': 'Anfragen' }, el('ul', { className: 'liste' }, eintrag(null, 'Eigene Anfrage schreiben', 'Zum Ausprobieren'), stand.anfragen.map((x) => eintrag(x.id, x.kunde, `${x.betreff} · ${x.status}`)))),
      el('section', { className: 'karte', id: 'arbeit' }, a ? anfrage(a) : neueAnfrage()))];
}
function neueAnfrage() {
  const text = el('textarea', { id: 'neutext', maxLength: 2000, placeholder: 'Zum Beispiel: Brauche 6 Eimer Parkettkleber und Grundierung für 40 m²' });
  const filiale = auswahl('neufiliale', stand.filialen);
  return [el('h3', {}, 'Eigene Anfrage'), feld('Text der Anfrage', text), feld('Filiale', filiale), el('p', {}),
    knopf('Anfrage anlegen', async () => { const r = await api('/api/anfrage', { text: text.value, filiale: filiale.value }); aktuell = r.id; vorschlag = null; await laden(); })];
}
function anfrage(a) {
  const oben = [el('h3', {}, `${a.kunde}: ${a.betreff}`), klein(`Filiale ${a.filiale}`), bildAnfrage(a.status === 'freigegeben' ? 3 : vorschlag ? 2 : 0), el('div', { className: 'text' }, a.text)];
  if (a.status === 'freigegeben') return [...oben, el('h3', {}, 'Antwort als Entwurf'), el('div', { className: 'antwort' }, a.antwort), klein('Der Entwurf wird nicht versendet. Der Bestand ist reserviert.')];
  if (vorschlag) return [...oben, pruefung()].flat();
  return [...oben, el('div', { className: 'zeile' }, knopf('Anfrage auswerten', async () => {
    const r = await api('/api/auswerten', { id: a.id });
    vorschlag = { ...r, positionen: r.positionen.map((p) => ({ ...p, bestaetigt: p.status === 'sicher', entfernt: false })) };
    await laden();
  }))];
}
function pruefung() {
  if (!vorschlag.positionen.length) return [el('p', { className: 'hinweis' }, 'In diesem Text wurde keine Ware erkannt. Bitte den Kunden fragen.'), knopf('Zurück', async () => { vorschlag = null; zeichnen(); }, false)];
  const zeilen = vorschlag.positionen.map((p, i) => {
    const nr = i + 1;
    const sortiert = [...stand.artikel].sort((x, y) => p.vorschlaege.includes(y.nr) - p.vorschlaege.includes(x.nr));
    const artikel = el('select', { 'aria-label': `Artikel für Position ${nr}`, disabled: p.entfernt }, el('option', { value: '' }, 'Bitte wählen'), sortiert.map((x) => el('option', { value: x.nr }, x.name)));
    artikel.value = p.artikel ?? '';
    const menge = el('input', { type: 'number', min: 1, max: 9999, step: 1, value: p.menge ?? '', disabled: p.entfernt, 'aria-label': `Menge für Position ${nr}` });
    const haken = el('input', { type: 'checkbox', checked: p.bestaetigt, disabled: p.entfernt, 'aria-label': `Position ${nr} geprüft` });
    const weg = el('div', { className: 'klein' }, p.rechenweg);
    const bestand = el('span', { className: p.bestand?.stufe ?? 'klein' }, p.bestand?.text ?? 'noch offen');
    const geaendert = () => {
      const x = stand.artikel.find((y) => y.nr === p.artikel), filiale = stand.anfragen.find((y) => y.id === aktuell).filiale;
      p.bestand = null; p.rechenweg = weg.textContent = ''; p.bestaetigt = haken.checked = false;
      bestand.className = 'klein'; bestand.textContent = x ? `${x.bestand[filiale]} in ${filiale}, ${Object.values(x.bestand).reduce((s, m) => s + m, 0)} insgesamt` : 'noch offen';
    };
    artikel.onchange = () => { p.artikel = artikel.value || null; geaendert(); };
    menge.oninput = () => { p.menge = menge.value === '' ? null : Number(menge.value); geaendert(); };
    haken.onchange = () => { p.bestaetigt = haken.checked; };
    const raus = el('button', { type: 'button', 'aria-label': `Position ${nr} ${p.entfernt ? 'zurückholen' : 'entfernen'}`, onclick: () => { p.entfernt = !p.entfernt; zeichnen(); } }, p.entfernt ? 'Zurückholen' : 'Entfernen');
    const grund = el('div', { className: p.gruende.length ? 'pruefen' : 'klein' }, p.gruende.length ? `Prüfen: ${p.gruende.join(' ')}` : 'Eindeutig erkannt');
    return { klasse: p.entfernt ? 'weg' : '', zellen: [[`„${p.text}“`, grund], artikel, [menge, weg], bestand, haken, raus] };
  });
  return [vorschlag.hinweis ? el('p', { className: 'hinweis' }, vorschlag.hinweis) : null,
    tabelle(`Vorschlag durch ${vorschlag.verfahren}`, ['Aus der Anfrage', 'Artikel', 'Menge', 'Bestand', 'Geprüft', 'Aktion'], zeilen),
    el('div', { className: 'zeile' }, knopf('Freigeben', async () => { await api('/api/freigeben', { id: aktuell, positionen: vorschlag.positionen }); vorschlag = null; await laden(); melden('Freigegeben. Der Antwortentwurf ist fertig.'); }, 'mensch'),
      knopf('Neu auswerten', async () => { vorschlag = null; zeichnen(); }, false), el('span', { className: 'klein' }, 'Freigeben geht erst, wenn jede Position abgehakt ist.'))];
}

// ---------- Bestand ----------
const stufe = (menge, mindest) => (menge < mindest ? 'h0' : menge < mindest * 1.5 ? 'h1' : menge <= mindest * 2 ? 'h2' : 'h3');
function bestand() {
  const suche = el('input', { id: 'suche', type: 'search', value: filter, placeholder: 'Artikel oder Gruppe' });
  const platz = el('div');
  const zeigen = () => {
    const treffer = stand.artikel.filter((a) => `${a.nr} ${a.name} ${a.gruppe}`.toLowerCase().includes(filter.toLowerCase().trim()));
    platz.replaceChildren(treffer.length ? tabelle(`${treffer.length} Artikel`, ['Artikel', ...stand.filialen, 'Mindestens'], treffer.map((a) => ({
      zellen: [[a.name, el('div', { className: 'klein' }, `${a.nr} · ${a.gruppe}`)], ...stand.filialen.map((f) => el('span', { className: `zahl ${stufe(a.bestand[f], a.mindest)}` }, a.bestand[f] < a.mindest ? `${a.bestand[f]} von ${a.mindest}` : String(a.bestand[f]))), String(a.mindest)],
    }))) : klein('Kein Artikel gefunden.'));
  };
  suche.oninput = () => { filter = suche.value; zeigen(); };
  zeigen();
  const u = stand.umlagerungen;
  return [...kopf('Bestand', 'Das Programm findet Fehlbestände und schlägt Umlagerungen vor. Keine Filiale gibt mehr ab, als sie übrig hat.'),
    karte(el('h3', {}, 'Vorschläge'), u.length ? el('ul', { className: 'umzuege' }, u.map((x) => el('li', {}, el('strong', {}, x.name),
      el('div', { className: 'umzug' },
        x.menge ? el('span', { className: 'kasten r-vorschlag' }, el('small', {}, 'gibt ab'), x.von) : el('span', { className: 'kasten leer' }, el('small', {}, 'Überschuss'), 'nirgends'),
        el('span', { className: x.menge ? 'strecke' : 'strecke leer' }, x.menge ? `${x.menge} Gebinde` : '0'),
        el('span', { className: 'kasten rot' }, el('small', {}, `hat ${x.bestand} von ${x.mindest}`), x.nach)),
      el('div', { className: 'zeile' }, x.menge ? knopf('Umlagern', async () => { await api('/api/umlagern', x); await laden(); melden('Umlagerung gebucht.'); }, 'mensch') : null,
        x.nachbestellen ? el('span', { className: 'pruefen' }, `${x.nachbestellen} nachbestellen, Einkauf fragen`) : null)))) : klein('Alle Filialen liegen über dem Mindestbestand.')),
    karte(feld('Suche', suche), el('ul', { className: 'legende', 'aria-label': 'Bedeutung der Flächen' }, [['h0', 'unter dem Mindestbestand'], ['h1', 'knapp darüber'], ['h2', 'genug'], ['h3', 'mehr als das Doppelte']].map(([k, t]) => el('li', {}, el('i', { className: k }), t))), platz)];
}

// ---------- Handbuch ----------
function handbuch() {
  const frage = el('input', { id: 'frage', maxLength: 300, value: wissen?.frage ?? '', placeholder: 'Zum Beispiel: Darf Kleber Frost abbekommen?' });
  const stellen = knopf('Fragen', async () => { const r = await api('/api/fragen', { frage: frage.value }); wissen = { ...r, frage: frage.value }; await laden(); });
  const formular = el('form', { onsubmit: (e) => { e.preventDefault(); stellen.click(); } }, feld('Ihre Frage', frage), el('p', {}), el('div', { className: 'zeile' }, stellen));
  const beispiele = ['Wann fährt der Transport?', 'Darf ich Kundendaten in ChatGPT eingeben?', 'Wie nehme ich eine Reklamation an?', 'Wie beantrage ich Urlaub?'];
  let ergebnis = null;
  if (wissen?.gefunden) ergebnis = karte(el('h3', {}, 'Antwort'), wissen.hinweis ? el('p', { className: 'hinweis' }, wissen.hinweis) : null, el('div', { className: 'antwort' }, wissen.antwort), klein(`Antwort ${wissen.verfahren}.`),
    el('details', {}, el('summary', {}, `Quelle: ${wissen.quelle}, „${wissen.titel}“`), el('p', {}, wissen.text)));
  else if (wissen) ergebnis = karte(el('h3', {}, 'Dazu steht nichts im Handbuch'), el('p', {}, 'Die Frage ist als Wissenslücke notiert. Eine Antwort wird nicht erfunden.'));
  return [...kopf('Handbuch fragen', 'Antworten kommen nur aus dem Handbuch und nennen ihre Quelle. Was fehlt, wird als Lücke gesammelt.'),
    karte(bildHandbuch(wissen?.gefunden)),
    karte(formular, el('p', { className: 'klein' }, 'Beispiele:'), el('div', { className: 'zeile' }, beispiele.map((b) => el('button', { type: 'button', onclick: () => { frage.value = b; stellen.click(); } }, b)))), ergebnis,
    karte(el('h3', {}, 'Wissenslücken'), stand.luecken.length ? el('ul', {}, stand.luecken.map((l) => el('li', {}, l))) : klein('Noch keine.'), klein(`Im Handbuch: ${stand.handbuch.join(', ')}.`))];
}

// ---------- Abläufe ----------
const wegRolle = (weg) => (weg.startsWith('Fest') ? 'regel' : weg.startsWith('KI liest') ? 'vorschlag' : weg.startsWith('KI schlägt') ? 'mensch' : 'kunde');   // kunde = neutral, noch Vorarbeit nötig
function ablaeufe() {
  const f = { name: el('input', { id: 'a-name', maxLength: 80 }), bereich: el('input', { id: 'a-bereich', maxLength: 60 }), pro_woche: el('input', { id: 'a-woche', type: 'number', min: 1 }), minuten: el('input', { id: 'a-minuten', type: 'number', min: 1 }),
    regeln: auswahl('a-regeln', ['klar', 'teilweise', 'unklar']), daten: auswahl('a-daten', ['ja', 'teilweise', 'nein']), folgen: auswahl('a-folgen', ['gering', 'mittel', 'hoch']) };
  const texte = { name: 'Welcher Ablauf?', bereich: 'Wo?', pro_woche: 'Wie oft pro Woche?', minuten: 'Minuten je Fall', regeln: 'Gibt es Regeln?', daten: 'Liegen die Daten digital vor?', folgen: 'Folgen eines Fehlers' };
  const hoechste = Math.max(...stand.ablaeufe.map((a) => a.stunden), 1);
  return [...kopf('Wo geht Zeit verloren?', 'Abläufe gemeinsam mit den Kollegen aufnehmen, Aufwand ausrechnen und den passenden Weg wählen. Nicht jeder Ablauf braucht KI.'),
    karte(el('h3', {}, 'Reihenfolge der Vorschläge'), legende(), el('ol', { className: 'saeulen' }, stand.ablaeufe.map((a) => { const b = el('i'), r = wegRolle(a.weg); b.style.width = `${a.stunden / hoechste * 100}%`;
      return el('li', { className: `r-${r}` }, el('div', { className: 'was' }, el('strong', {}, a.name), el('small', {}, a.bereich || 'ohne Bereich')),
        el('div', { className: 'mass' }, el('div', { className: 'saeule', 'aria-hidden': 'true' }, b), el('span', { className: 'zahl' }, `${a.stunden.toLocaleString('de-DE')} Stunden im Jahr`)),
        el('div', { className: 'wie' }, el('strong', {}, a.weg + '. '), a.grund)); })),
      klein('Gerechnet mit 46 Arbeitswochen. Die Stunden zeigen den heutigen Aufwand, nicht die Ersparnis. Die Reihenfolge berücksichtigt auch Daten und Regeln.')),
    karte(el('h3', {}, 'Ablauf aufnehmen'), el('div', { className: 'felder' }, Object.entries(f).map(([k, e]) => feld(texte[k], e))), knopf('Bewerten', async () => {
      const d = Object.fromEntries(Object.entries(f).map(([k, e]) => [k, e.type === 'number' ? Number(e.value) : e.value]));
      await api('/api/ablauf', d); await laden(); melden(`„${d.name}“ ist einsortiert.`); }))];
}

// ---------- Qualität ----------
function qualitaet() {
  const NAMEN = { richtig: 'richtig erkannt', nachgefragt: 'nachgefragt', unbemerkt: 'unbemerkt falsch', uebersehen: 'übersehen' };
  return [...kopf('Wie gut ist die Erkennung?', 'Eine Nachfrage ist in Ordnung. Schlimm sind nur Fehler, die niemand bemerkt.'),
    knopf('Prüffälle jetzt messen', async () => { messung = await api('/api/messung', {}); await laden(); }), el('p', {}),
    messung ? [karte(el('h3', {}, `${messung.positionen} Positionen, ein Kästchen je Position`), bildMessung(messung, NAMEN)),
      karte(tabelle(`${messung.faelle.length} Prüffälle`, ['Text', 'Ergebnis', 'Warum nachgefragt'], messung.faelle.map((f) => ({ zellen: [f.text, el('span', { className: f.ergebnis }, NAMEN[f.ergebnis]), f.gruende || '–'] }))),
        klein('Diese Prüffälle sind selbst geschrieben, und die Regeln wurden daran entwickelt. Wie gut das im Alltag klappt, zeigen erst echte, freigegebene Anfragen.'))].flat() : null].flat();
}

// ---------- Protokoll ----------
const wer = (eintrag) => (/ausgewertet/.test(eintrag) ? 'vorschlag' : /freigegeben|bestätigt|von Hand|aufgenommen/.test(eintrag) ? 'mensch' : 'regel');
const protokoll = () => [...kopf('Protokoll', 'Wer später fragt, was passiert ist, findet hier jeden Vorschlag und jede Freigabe.'),
  karte(legende(), stand.protokoll.length ? el('ol', { className: 'zeitstrahl' }, stand.protokoll.map((p) => { const r = wer(p.eintrag);
    return el('li', { className: `r-${r}` }, el('time', { title: p.zeit }, p.zeit.split(' ').at(-1)), el('div', {}, marke(r), el('strong', {}, p.bereich), el('span', {}, p.eintrag))); })) : klein('Noch keine Einträge. Werte zum Beispiel eine Anfrage aus.'))];

// ---------- Steuerung ----------
const REITER = { uebersicht: ['Übersicht', uebersicht], anfragen: ['Anfragen', anfragen], bestand: ['Bestand', bestand], wissen: ['Handbuch', handbuch],
  ablaeufe: ['Abläufe', ablaeufe], qualitaet: ['Qualität', qualitaet], protokoll: ['Protokoll', protokoll] };
const ort = () => (Object.hasOwn(REITER, location.hash.slice(1)) ? location.hash.slice(1) : 'uebersicht');
function zeichnen() {
  $('reiter').replaceChildren(...Object.entries(REITER).map(([k, [name]]) => el('li', {}, el('a', { href: '#' + k, ...(k === ort() ? { 'aria-current': 'page' } : {}) }, name))));
  const inhalt = REITER[ort()][1]().filter(Boolean);
  inhalt.splice(2, 0, ...[vorfuehrKnoepfe(ort())].filter(Boolean));   // nach Titel und Einleitung
  $('ansicht').replaceChildren(...inhalt);
  $('ansicht').dataset.ort = ort();
}
async function neuAnfangen() { await api('/api/zuruecksetzen', {}); aktuell = vorschlag = wissen = messung = null; filter = ''; await laden(); aktuell = stand.anfragen.at(-1).id; }
async function laden() { stand = await api('/api/stand'); zeichnen(); }
addEventListener('hashchange', async () => {
  melden('');
  try { await laden(); } catch { melden('Das hat nicht geklappt.'); return; }
  document.querySelector('[aria-current=page]').scrollIntoView({ inline: 'center', block: 'nearest' });
  $('ansicht').focus({ preventScroll: true }); scrollTo(0, 0);
});
laden().then(() => { aktuell = stand.anfragen.at(-1).id; zeichnen(); }).catch(() => melden('Das hat nicht geklappt.'));
