'use strict';
// Diagramme als SVG, ohne fremde Bibliothek. Eine Farbe steht in der ganzen Demo immer für dieselbe Zuständigkeit.
const ROLLEN = {
  kunde: ['Kunde', 'Hier beginnt es'],
  vorschlag: ['Vorschlag', 'Das Programm liest und schlägt vor'],
  regel: ['Feste Regel', 'Rechnet und prüft, immer gleich'],
  mensch: ['Mensch', 'Entscheidet und gibt frei'],
};
const marke = (rolle, text) => el('span', { className: `marke r-${rolle}` }, text ?? ROLLEN[rolle][0]);
const legende = () => el('ul', { className: 'legende', 'aria-label': 'Bedeutung der Farben' },
  ['vorschlag', 'regel', 'mensch'].map((r) => el('li', {}, marke(r), ROLLEN[r][1])));

function svg(name, eigenschaften = {}, ...kinder) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(eigenschaften)) e.setAttribute(k, v);
  e.append(...kinder.flat().filter(Boolean));
  return e;
}
const R = 8;   // Radius der Ecken
// Rechtwinkliger Weg von a nach b mit runden Ecken. quer: erst waagerecht, sonst erst senkrecht.
function weg([x1, y1], [x2, y2], quer) {
  if (quer ? y1 === y2 : x1 === x2) return `M${x1} ${y1}L${x2} ${y2}`;
  const sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1);
  if (quer) { const m = (x1 + x2) / 2; return `M${x1} ${y1}H${m - R}Q${m} ${y1} ${m} ${y1 + sy * R}V${y2 - sy * R}Q${m} ${y2} ${m + R} ${y2}H${x2}`; }
  const m = (y1 + y2) / 2;
  return `M${x1} ${y1}V${m - R}Q${x1} ${m} ${x1 + sx * R} ${m}H${x2 - sx * R}Q${x2} ${m} ${x2} ${m + R}V${y2}`;
}

let nummer = 0;
/* Ablaufdiagramm. knoten: {rolle, titel, unter, spalte, spur, lage}, lage = fertig | aktiv | offen | undefined.
   kanten: [von, nach, text]. spuren: Namen der Bahnen (nur in der breiten Fassung). Es entstehen zwei Fassungen, CSS zeigt die passende. */
function fluss({ titel, beschreibung, knoten, kanten, spuren = [], knapp = false }) {
  const spalten = Math.max(...knoten.map((k) => k.spalte)) + 1;
  const bahnen = Math.max(...knoten.map((k) => k.spur ?? 0)) + 1;
  const zeichne = (breit) => {
    const id = `d${++nummer}`, ort = new Map();
    let W, H;
    if (breit) {
      const links = spuren.length ? 108 : 4, luecke = spalten > 4 ? 36 : 56, h = 84, bahn = spuren.length ? 112 : 104;
      W = 1000; H = bahnen * bahn + (spuren.length ? 0 : -12);
      const b = (W - 4 - links - (spalten - 1) * luecke) / spalten;
      knoten.forEach((k) => ort.set(k, { x: links + k.spalte * (b + luecke), y: (k.spur ?? 0) * bahn + (spuren.length ? 14 : 4), b, h }));
    } else {
      const h = knapp ? 44 : 84, luecke = knapp ? 18 : 32;
      W = 360; H = spalten * (h + luecke) - luecke + 8;
      for (let s = 0; s < spalten; s++) {
        const nebenan = knoten.filter((k) => k.spalte === s), b = (W - 8 - (nebenan.length - 1) * 16) / nebenan.length;
        nebenan.forEach((k, i) => ort.set(k, { x: 4 + i * (b + 16), y: 4 + s * (h + luecke), b, h }));
      }
    }
    const linien = kanten.map(([von, nach, text]) => {
      const a = ort.get(knoten[von]), z = ort.get(knoten[nach]);
      const geschwister = kanten.filter((k) => k[0] === von), versatz = (geschwister.findIndex((k) => k[1] === nach) - (geschwister.length - 1) / 2) * 24;
      const start = breit ? [a.x + a.b, a.y + a.h / 2 + versatz] : [a.x + a.b / 2 + versatz, a.y + a.h];
      const ziel = breit ? [z.x - 3, z.y + z.h / 2] : [z.x + z.b / 2, z.y - 3];
      return svg('g', { class: knoten[nach].lage === 'offen' ? 'linie offen' : 'linie' }, svg('path', { d: weg(start, ziel, breit), 'marker-end': `url(#${id}-p)` }),
        text ? svg('text', { x: breit || ziel[0] < start[0] ? ziel[0] - 10 : ziel[0] + 10, y: breit && ziel[1] > start[1] ? ziel[1] + 23 : ziel[1] - 9, 'text-anchor': breit || ziel[0] < start[0] ? 'end' : 'start' }, text) : null);
    });
    const kaesten = knoten.map((k) => {
      const { x, y, b, h } = ort.get(k), flach = !breit && knapp;
      const haken = k.lage === 'fertig' ? '✓ ' : k.lage === 'aktiv' ? '● ' : '';
      return svg('g', { class: `knoten r-${k.rolle} ${k.lage ?? ''}` }, svg('rect', { x, y, width: b, height: h, rx: 6 }),
        svg('text', { class: 'art', x: flach ? x + b - 12 : x + 12, y: flach ? y + 27 : y + 21, ...(flach ? { 'text-anchor': 'end' } : {}) }, k.art ?? ROLLEN[k.rolle][0]),
        svg('text', { class: 'name', x: x + 12, y: flach ? y + 28 : y + 46 }, haken + k.titel),
        flach ? null : svg('text', { class: 'unter', x: x + 12, y: y + 67 }, k.unter));
    });
    const grund = breit ? spuren.map((s, i) => svg('g', { class: 'bahn' }, svg('rect', { x: 0, y: i * 112 + 2, width: W, height: 108, rx: 6 }), svg('text', { x: 14, y: i * 112 + 61 }, s))) : [];
    return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: breit ? 'breit' : 'schmal', role: 'img', 'aria-labelledby': `${id}-t ${id}-b` },
      svg('title', { id: `${id}-t` }, titel), svg('desc', { id: `${id}-b` }, beschreibung),
      svg('defs', {}, svg('marker', { id: `${id}-p`, viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto' }, svg('path', { d: 'M0 0L8 4L0 8Z', class: 'spitze' }))),
      grund, linien, kaesten);
  };
  return el('div', { className: 'diagramm' }, zeichne(true), zeichne(false));
}

// ---------- Die einzelnen Bilder ----------
const bildUebersicht = () => fluss({
  titel: 'Der Weg einer Kundenanfrage', beschreibung: 'Der Kunde schreibt frei. Das Programm versteht den Text und rechnet. Ein Mensch gibt frei. Danach wird der Bestand reserviert.',
  spuren: ['Kunde', 'Programm', 'Mensch'],
  knoten: [
    { rolle: 'kunde', titel: 'Anfrage', unter: 'in eigenen Worten', spalte: 0, spur: 0 },
    { rolle: 'vorschlag', titel: 'Text verstehen', unter: 'Artikel und Menge', spalte: 1, spur: 1 },
    { rolle: 'regel', titel: 'Rechnen', unter: 'Gebinde, Bestand', spalte: 2, spur: 1 },
    { rolle: 'mensch', titel: 'Freigeben', unter: 'prüfen, ändern', spalte: 3, spur: 2, lage: 'betont' },
    { rolle: 'regel', titel: 'Reservieren', unter: 'dazu ein Entwurf', spalte: 4, spur: 1 }],
  kanten: [[0, 1], [1, 2], [2, 3], [3, 4]],
});
const bildTeam = () => fluss({
  titel: 'So ist diese Demo entstanden', beschreibung: 'Der Mensch gab Ziel und Richtung vor. Claude programmierte und testete. Der Mensch entschied, was bleibt und was sich ändert.',
  knoten: [
    { rolle: 'mensch', art: 'Mensch', titel: 'Ziel und Richtung', unter: 'Was soll sie zeigen?', spalte: 0 },
    { rolle: 'vorschlag', art: 'Claude (KI)', titel: 'Programm und Tests', unter: 'Vorschläge und Umsetzung', spalte: 1 },
    { rolle: 'mensch', art: 'Mensch', titel: 'Entscheidung', unter: 'Was bleibt, was ändert sich?', spalte: 2 }],
  kanten: [[0, 1], [1, 2]],
});
function bildAnfrage(stufe) {   // 0 = neu, 2 = liegt zur Prüfung, 3 = freigegeben
  const lage = (i) => (i < stufe ? 'fertig' : i === stufe ? 'aktiv' : 'offen');
  return fluss({ knapp: true,
    titel: 'Stand dieser Anfrage', beschreibung: ['Die Anfrage ist neu.', '', 'Der Vorschlag liegt vor. Jetzt prüft ein Mensch.', 'Die Anfrage ist freigegeben, der Entwurf liegt bereit.'][stufe],
    knoten: [
      { rolle: 'kunde', titel: 'Anfrage', unter: 'freier Text', spalte: 0, lage: lage(0) },
      { rolle: 'vorschlag', titel: 'Vorschlag', unter: 'Artikel, Menge, Bestand', spalte: 1, lage: lage(1) },
      { rolle: 'mensch', titel: 'Prüfung', unter: 'jede Zeile abhaken', spalte: 2, lage: lage(2) },
      { rolle: 'regel', titel: 'Entwurf', unter: 'Bestand reserviert', spalte: 3, lage: lage(3) }],
    kanten: [[0, 1], [1, 2], [2, 3]] });
}
function bildHandbuch(gefunden) {   // undefined = noch keine Frage
  const l = (i) => (gefunden === undefined ? undefined : i < 2 ? 'fertig' : (i === 2) === gefunden ? 'aktiv' : 'offen');
  return fluss({
    titel: 'So entsteht eine Antwort', beschreibung: 'Steht es im Handbuch, kommt die Antwort mit Quelle. Sonst wird eine Wissenslücke notiert, die ein Mensch füllt.',
    knoten: [
      { rolle: 'kunde', art: 'Kollege', titel: 'Frage', unter: 'in eigenen Worten', spalte: 0, spur: 0.5, lage: l(0) },
      { rolle: 'regel', titel: 'Steht es im Handbuch?', unter: 'Suche in allen Abschnitten', spalte: 1, spur: 0.5, lage: l(1) },
      { rolle: 'regel', titel: 'Antwort', unter: 'mit Quelle', spalte: 2, spur: 0, lage: l(2) },
      { rolle: 'mensch', titel: 'Wissenslücke', unter: 'jemand ergänzt sie', spalte: 2, spur: 1, lage: l(3) }],
    kanten: [[0, 1], [1, 2, 'ja'], [1, 3, 'nein']] });
}
function bildMessung(m, namen) {   // ein Kästchen je Position
  const zeichen = { richtig: '✓', nachgefragt: '?', unbemerkt: '✗', uebersehen: '–' };
  return el('div', { className: 'waffel' },
    el('div', { className: 'felder27', role: 'img', 'aria-label': Object.entries(namen).map(([k, n]) => `${m.zahlen[k]} ${n}`).join(', ') },
      Object.keys(namen).flatMap((k) => Array.from({ length: m.zahlen[k] }, () => el('i', { className: `w-${k}`, 'aria-hidden': 'true' }, zeichen[k])))),
    el('ul', { className: 'zahlen' }, Object.entries(namen).map(([k, n]) => el('li', {}, el('i', { className: `w-${k}`, 'aria-hidden': 'true' }, zeichen[k]), el('strong', {}, String(m.zahlen[k])), ' ' + n))));
}
