'use strict';
// Der Kern: Fachlogik der Demo im Browser. Kein DOM, kein Netz. Zustand liegt nur im Arbeitsspeicher.
// Aufruf wie eine kleine Schnittstelle: Kern.erstellen().rufe('/api/stand') liefert { code, inhalt }.
// Die Rechenwege folgen bewusst der Python-Vorlage (Rundung, Reihenfolge, Wahrheitswerte), damit beide gleich antworten.
const Kern = (() => {
  // ---------- Kleine Helfer im Stil von Python ----------
  const W = '\\p{L}\\p{N}_';   // Wortzeichen wie \w in Python (Unicode)
  const WS = '\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';   // Leerraum wie str.strip()
  const RE_STRIP = new RegExp(`^[${WS}]+|[${WS}]+$`, 'gu');
  const hat = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const ist = (o, k) => (hat(o, k) ? o[k] : undefined);
  const istDict = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const strip = (s) => s.replace(RE_STRIP, '');
  const laenge = (s) => { let n = 0; for (const _ of s) n++; return n; };   // Codepoints wie len()
  const vorn = (s, n) => Array.from(s).slice(0, n).join('');
  const wahr = (x) => (x === undefined || x === null ? false : typeof x === 'object' ? (Array.isArray(x) ? x.length > 0 : Object.keys(x).length > 0) : Boolean(x));
  const ganzzahl = (x) => (x >= 1e21 || x <= -1e21 ? BigInt(x).toString() : String(x));
  const gleich = (a, b) => (typeof a === 'boolean' ? Number(a) : a) === (typeof b === 'boolean' ? Number(b) : b);   // True == 1 wie in Python
  const kopie = (x) => JSON.parse(JSON.stringify(x));
  const gruppe = (liste, schluessel) => liste.reduce((m, x) => m.set(schluessel(x), x), new Map());

  function rundeGanz(x) {   // round(x): halbe Zahlen zur geraden
    const f = Math.floor(x), d = x - f;
    return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1;
  }
  function rundeStellen(x, stellen) {   // round(x, n) ohne Rundungsfehler: Gleichstand geht zur geraden Ziffer
    if (!Number.isFinite(x) || Math.abs(x) >= 1e21) return x;
    const a = Math.abs(x), genau = a.toFixed(Math.min(100, stellen + 40)), vorher = genau.slice(0, genau.length - 40);
    const hinten = genau.slice(vorher.length);
    const wert = /^50*$/.test(hinten) && Number(vorher.slice(-1)) % 2 === 0 ? Number(vorher) : Number(a.toFixed(stellen));
    return x < 0 ? -wert : wert;
  }
  function formatG(x) {   // f"{x:g}": sechs gültige Stellen, überflüssige Nullen weg
    if (x === 0) return Object.is(x, -0) ? '-0' : '0';
    const a = Math.abs(x), ex = a.toExponential(45), [m, e] = ex.split('e');
    const ziffern = m.replace('.', '');
    let kurz = a.toExponential(5), rest = ziffern.slice(6);
    if (/^50*$/.test(rest) && Number(ziffern[5]) % 2 === 0) kurz = `${ziffern[0]}.${ziffern.slice(1, 6)}e${e}`;
    const [km, ke] = kurz.split('e'), z = km.replace('.', ''), exp = Number(ke);
    let text;
    if (exp >= -4 && exp < 6) {
      if (exp >= 0) { const f = z.slice(exp + 1).replace(/0+$/, ''); text = z.slice(0, exp + 1) + (f ? `.${f}` : ''); }
      else text = `0.${'0'.repeat(-exp - 1)}${z}`.replace(/0+$/, '');
    } else {
      const f = z.slice(1).replace(/0+$/, '');
      text = `${z[0]}${f ? `.${f}` : ''}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
    }
    return (x < 0 ? '-' : '') + text;
  }
  function ziffernWert(zeichen) {   // eine Dezimalziffer beliebiger Schrift
    if (zeichen >= '0' && zeichen <= '9') return zeichen.charCodeAt(0) - 48;
    const cp = zeichen.codePointAt(0);
    let n = 0;
    while (/^\p{Nd}$/u.test(String.fromCodePoint(cp - 1 - n))) n++;
    return n % 10;
  }
  const zahlLesen = (s) => Number(Array.from(s.replace(',', '.')).map((c) => (/\p{Nd}/u.test(c) ? ziffernWert(c) : c)).join(''));

  // ---------- difflib.SequenceMatcher(None, a, b).ratio() ----------
  function aehnlich(textA, textB) {
    const a = Array.from(textA), b = Array.from(textB), b2j = new Map();
    b.forEach((c, j) => { if (!b2j.has(c)) b2j.set(c, []); b2j.get(c).push(j); });
    const laengster = (alo, ahi, blo, bhi) => {
      let besti = alo, bestj = blo, groesse = 0, j2len = new Map();
      for (let i = alo; i < ahi; i++) {
        const neu = new Map();
        for (const j of b2j.get(a[i]) ?? []) {
          if (j < blo) continue;
          if (j >= bhi) break;
          const k = (j2len.get(j - 1) ?? 0) + 1;
          neu.set(j, k);
          if (k > groesse) { besti = i - k + 1; bestj = j - k + 1; groesse = k; }
        }
        j2len = neu;
      }
      while (besti > alo && bestj > blo && a[besti - 1] === b[bestj - 1]) { besti--; bestj--; groesse++; }
      while (besti + groesse < ahi && bestj + groesse < bhi && a[besti + groesse] === b[bestj + groesse]) groesse++;
      return [besti, bestj, groesse];
    };
    const warte = [[0, a.length, 0, b.length]];
    let treffer = 0;
    while (warte.length) {
      const [alo, ahi, blo, bhi] = warte.pop(), [i, j, k] = laengster(alo, ahi, blo, bhi);
      if (!k) continue;
      treffer += k;
      if (alo < i && blo < j) warte.push([alo, i, blo, j]);
      if (i + k < ahi && j + k < bhi) warte.push([i + k, ahi, j + k, bhi]);
    }
    const gesamt = a.length + b.length;
    return gesamt ? 2.0 * treffer / gesamt : 1.0;
  }

  // ---------- Daten (erfunden) ----------
  const FILIALEN = ['Nord', 'Mitte', 'Süd', 'West', 'Ost'];
  const SORTIERT = [...FILIALEN].sort();   // so liefert die Datenbank die Filialen eines Artikels
  const a_ = (nr, gruppe, name, gebinde, inhalt, einheit, verbrauch, begriffe, bestand, mindest) => ({ nr, gruppe, name, gebinde, inhalt, einheit, verbrauch, begriffe, bestand, mindest });
  const ARTIKEL = [
    a_('A-1001', 'Kleber', 'Parkettkleber elastisch, Eimer 15 kg', 'Eimer', 15, 'kg', 1.2, ['parkettkleber', 'kleber parkett', 'holzbodenkleber', 'kleber'], [8, 24, 5, 14, 9], 6),
    a_('A-1002', 'Kleber', 'Teppichkleber, Eimer 14 kg', 'Eimer', 14, 'kg', 0.4, ['teppichkleber', 'kleber teppich', 'kleber'], [12, 6, 9, 11, 7], 5),
    a_('A-1003', 'Kleber', 'Vinylkleber, Eimer 14 kg', 'Eimer', 14, 'kg', 0.3, ['vinylkleber', 'designbodenkleber', 'kleber vinyl', 'kleber'], [3, 2, 0, 1, 1], 4),
    a_('A-1004', 'Kleber', 'Linoleumkleber, Eimer 14 kg', 'Eimer', 14, 'kg', 0.4, ['linoleumkleber', 'kleber linoleum', 'kleber'], [6, 8, 5, 4, 6], 4),
    a_('A-1005', 'Kleber', 'Montagekleber, Kartusche 310 ml', 'Kartusche', null, null, null, ['montagekleber', 'sockelleistenkleber'], [48, 60, 35, 20, 41], 24),
    a_('A-2001', 'Untergrund', 'Ausgleichsmasse, Sack 25 kg', 'Sack', 25, 'kg', 4.5, ['ausgleichsmasse', 'spachtelmasse', 'nivelliermasse'], [40, 60, 22, 35, 28], 30),
    a_('A-2002', 'Untergrund', 'Grundierung, Kanister 10 kg', 'Kanister', 10, 'kg', 0.15, ['grundierung', 'voranstrich', 'haftgrund'], [15, 11, 7, 9, 12], 6),
    a_('A-2003', 'Untergrund', 'Feuchtesperre, Set 7 kg', 'Set', 7, 'kg', 0.5, ['feuchtesperre', 'feuchtigkeitssperre', 'epoxidgrundierung'], [4, 9, 3, 5, 2], 3),
    a_('A-2004', 'Untergrund', 'Reparaturspachtel, Sack 5 kg', 'Sack', 5, 'kg', null, ['reparaturspachtel', 'reparaturmasse'], [18, 14, 11, 16, 10], 8),
    a_('A-3001', 'Unterlagen', 'Dämmunterlage, Rolle 15 m²', 'Rolle', 15, 'm²', 1.0, ['dämmunterlage', 'trittschalldämmung', 'unterlage'], [10, 4, 18, 7, 12], 6),
    a_('A-3002', 'Unterlagen', 'Dampfbremsfolie, Rolle 50 m²', 'Rolle', 50, 'm²', 1.1, ['dampfbremsfolie', 'dampfbremse', 'folie'], [9, 13, 6, 8, 5], 4),
    a_('A-4001', 'Abdecken', 'Abdeckvlies, Rolle 50 m²', 'Rolle', 50, 'm²', 1.0, ['abdeckvlies', 'malervlies', 'vlies'], [20, 13, 6, 15, 11], 8),
    a_('A-4002', 'Werkzeug', 'Zahnspachtel, Stück', 'Stück', null, null, null, ['zahnspachtel', 'zahnkelle'], [30, 25, 12, 18, 21], 10),
    a_('A-4003', 'Abdecken', 'Kreppband 50 m, Rolle', 'Rolle', null, null, null, ['kreppband', 'malerkrepp', 'abklebeband'], [70, 55, 40, 62, 38], 30),
    a_('A-4004', 'Abdecken', 'Abdeckfolie, Rolle 100 m²', 'Rolle', 100, 'm²', 1.0, ['abdeckfolie', 'malerfolie', 'folie'], [16, 21, 9, 12, 14], 8),
    a_('A-5001', 'Werkzeug', 'Andrückwalze, Stück', 'Stück', null, null, null, ['andrückwalze', 'handwalze'], [3, 5, 2, 4, 2], 2),
    a_('A-5002', 'Werkzeug', 'Hakenklingen, Paket 100 Stück', 'Paket', null, null, null, ['hakenklingen', 'klingen'], [22, 19, 14, 9, 17], 10),
    a_('A-5003', 'Werkzeug', 'Trapezklingen, Paket 100 Stück', 'Paket', null, null, null, ['trapezklingen', 'klingen'], [25, 30, 12, 20, 18], 10),
    a_('A-6001', 'Oberfläche', 'Parkettlack matt, Kanister 5 l', 'Kanister', 5, 'l', 0.3, ['parkettlack', 'versiegelung'], [11, 16, 8, 6, 9], 6),
    a_('A-6002', 'Oberfläche', 'Parkettöl, Dose 2,5 l', 'Dose', 2.5, 'l', 0.06, ['parkettöl', 'holzöl'], [7, 9, 12, 5, 8], 5),
    a_('A-6003', 'Oberfläche', 'Schleifscheibe grob, Stück', 'Stück', null, null, null, ['schleifscheiben grob', 'schleifscheiben'], [60, 85, 40, 55, 48], 40),
    a_('A-6004', 'Oberfläche', 'Schleifscheibe fein, Stück', 'Stück', null, null, null, ['schleifscheiben fein', 'schleifscheiben'], [75, 90, 52, 30, 66], 40),
  ];
  const ANFRAGEN = [
    { kunde: 'Bodenleger Beispiel', filiale: 'Nord', betreff: 'Material für Donnerstag', text: 'Moin,\nich brauche bis Donnerstag 12 Eimer Parkettkleber und 3 Rollen Abdeckvlies.\nDanke und Gruß' },
    { kunde: 'Raumausstattung Muster', filiale: 'Mitte', betreff: 'Wohnung 85 m²', text: 'Guten Tag,\nwir verlegen Parkett in einer Wohnung. Bitte Grundierung für 85 m² und Ausgleichsmasse für 85 m² bereitstellen, dazu 2 Zahnspachtel.\nViele Grüße' },
    { kunde: 'Malerbetrieb Fantasie', filiale: 'Süd', betreff: 'Nachschub', text: 'Hallo, bitte 5 Eimer Kleber und 4 Rollen Malerflies zurücklegen. Abholung am 14.01. um 7 Uhr.' },
    { kunde: 'Objektservice Demo', filiale: 'Süd', betreff: 'Vinylboden im Büro', text: 'Hallo zusammen,\nfür das Büro benötigen wir 10 Eimer Vinylkleber, 10 Säcke Spachtelmasse und 20 Stück Sockelleisten.' },
    { kunde: 'Parkettstudio Probe', filiale: 'West', betreff: 'Änderung zu gestern', text: 'Hallo,\nkein Parkettlack mehr, wir nehmen jetzt 6 Dosen Parkettöl.\nAußerdem etwa 10 Schleifscheiben fein.' },
  ];
  // Selbst geschriebene Prüffälle: (Text, erwartete Positionen als Artikelnummer -> Gebinde). "?" = nicht eindeutig, null = steht nicht im Text.
  const PRUEFFAELLE = [
    ['12 Eimer Parkettkleber und 3 Rollen Abdeckvlies', [['A-1001', 12], ['A-4001', 3]]],
    ['Grundierung für 85 m², Ausgleichsmasse für 85 m²', [['A-2002', 2], ['A-2001', 16]]],
    ['Bitte 4 Sack Ausgleichsmasse 25 kg', [['A-2001', 4]]],
    ['110 kg Spachtelmasse', [['A-2001', 5]]],
    ['zwei Zahnkellen und drei Kanister Haftgrund', [['A-4002', 2], ['A-2002', 3]]],
    ['Für 40 qm Dämmunterlage', [['A-3001', 3]]],
    ['5 Eimer Kleber', [['?', 5]]],
    ['2 Pakete Klingen', [['?', 2]]],
    ['3 Rollen Folie', [['?', 3]]],
    ['10 Schleifscheiben grob, 20 Schleifscheiben fein', [['A-6003', 10], ['A-6004', 20]]],
    ['Parketkleber 6 Eimer', [['A-1001', 6]]],
    ['4 Rollen Malerflies', [['A-4001', 4]]],
    ['kein Teppichkleber, sondern 4 Eimer Vinylkleber', [['A-1003', 4]]],
    ['Wir brauchen Feuchtesperre', [['A-2003', null]]],
    ['etwa 8 Kartuschen Montagekleber', [['A-1005', 8]]],
    ['Lieferung am 12.02. um 9 Uhr: 7 Dosen Parkettöl', [['A-6002', 7]]],
    ['Parkettlack für 60 Quadratmeter, zweimal streichen', [['A-6001', 8]]],
    ['20 Stück Sockelleisten', [['?', 20]]],
    ['Das Gleiche wie letztes Mal', [['?', null]]],
    ['Kreppband 12x', [['A-4003', 12]]],
    ['1 Set Epoxidgrundierung sowie 1 Andrückwalze', [['A-2003', 1], ['A-5001', 1]]],
    ['Bitte die 3 Eimer Linoleumkleber von gestern stornieren', [['?', null]]],
  ];
  const WISSEN = [
    ['Kleber lagern', 'Lagerung und Transport, Abschnitt 1', 'Kleber und Grundierungen frostfrei zwischen 10 und 25 Grad lagern. Eingefrorene Ware wird gesperrt und nicht mehr verkauft. Angebrochene Eimer luftdicht verschließen.'],
    ['Reklamation annehmen', 'Service, Abschnitt 2', 'Bei einer Reklamation zuerst Chargennummer, Kaufdatum und Fotos aufnehmen. Danach einen Vorgang anlegen und an die Anwendungstechnik geben. Eine Zusage zur Erstattung gibt nur die Filialleitung.'],
    ['Ware umlagern', 'Lagerung und Transport, Abschnitt 3', 'Fehlt Ware in einer Filiale, wird sie aus der Filiale mit dem größten Überschuss umgelagert. Der Mindestbestand der abgebenden Filiale darf dabei nicht unterschritten werden. Der Transport fährt täglich um 14 Uhr.'],
    ['Untergrund prüfen', 'Anwendungstechnik, Abschnitt 1', 'Vor dem Verlegen wird der Untergrund auf Feuchte, Risse und Ebenheit geprüft. Die Messwerte gehören ins Baustellenprotokoll. Ist der Estrich zu feucht, wird nicht verlegt.'],
    ['Rückgabe von Material', 'Service, Abschnitt 4', 'Ungeöffnete Gebinde nehmen wir innerhalb von 14 Tagen mit Beleg zurück. Angemischte oder geöffnete Ware ist von der Rückgabe ausgeschlossen.'],
    ['Neuer Kunde', 'Vertrieb, Abschnitt 1', 'Für ein neues Kundenkonto brauchen wir Gewerbenachweis, Rechnungsadresse und eine Ansprechperson. Das Kreditlimit legt die Buchhaltung fest.'],
    ['KI-Werkzeuge verwenden', 'IT und Datenschutz, Abschnitt 5', 'Kundendaten dürfen nur in freigegebene KI-Werkzeuge eingegeben werden. Jeder Vorschlag einer KI wird vor dem Versand von einem Menschen geprüft. Über Preise, Kredit und Personal entscheidet nie eine KI.'],
    ['Abholung am Schalter', 'Service, Abschnitt 1', 'Bestellte Ware liegt nach Freigabe zwei Werktage am Schalter bereit. Abholer nennen Kundennummer oder Firmennamen und unterschreiben den Lieferschein.'],
    ['Gefahrstoffe versenden', 'Lagerung und Transport, Abschnitt 5', 'Kennzeichnungspflichtige Produkte werden nur mit Sicherheitsdatenblatt und passender Verpackung versendet. Das Datenblatt liegt im Artikelstamm.'],
  ];
  const ABLAEUFE = [
    { name: 'Anfragen per Mail erfassen', bereich: 'Verkauf Innendienst', pro_woche: 120, minuten: 6, regeln: 'teilweise', daten: 'ja', folgen: 'mittel' },
    { name: 'Lieferscheine abtippen', bereich: 'Lager', pro_woche: 80, minuten: 4, regeln: 'klar', daten: 'ja', folgen: 'gering' },
    { name: 'Reklamationen einordnen', bereich: 'Service', pro_woche: 15, minuten: 20, regeln: 'teilweise', daten: 'teilweise', folgen: 'hoch' },
    { name: 'Fragen neuer Kollegen beantworten', bereich: 'Alle Filialen', pro_woche: 40, minuten: 10, regeln: 'teilweise', daten: 'nein', folgen: 'gering' },
  ];
  const STELLE = [
    ['„Wo verlieren Kollegen Zeit?“ Abläufe aufnehmen und bewerten', 'Abläufe erfassen, Aufwand berechnen und einen passenden Weg vorschlagen', 'ablaeufe'],
    ['Automatisierungen und interne Webanwendungen entwickeln', 'Freie Kundenanfragen in geprüfte Aufträge verwandeln', 'anfragen'],
    ['KI-Modelle auswählen, Systeme über Schnittstellen verbinden', 'Feste Regeln lesen freie Texte, klare Schnittstelle zwischen Oberfläche und Logik', 'anfragen'],
    ['Festlegen, wo KI unterstützt und wo der Mensch das letzte Wort hat', 'Freigabe nur nach Prüfung, abgesichert in der Programmlogik, mit Protokoll', 'protokoll'],
    ['Mit Kollegen prüfen, was sich im Alltag bewährt', 'Trefferquote an Prüffällen messen und Fehler offen zeigen', 'qualitaet'],
    ['Kollegen schulen, Wissen teilen und dokumentieren', 'Handbuch befragen, mit Quelle, und Wissenslücken sammeln', 'wissen'],
    ['Abläufe mit den verfügbaren Daten verbessern', 'Fehlbestände erkennen und Umlagerungen vorschlagen', 'bestand'],
  ];

  class Fehler extends Error {
    constructor(code, text) { super(text); this.code = code; }
  }
  const text_ = (wert, name, hoechstens) => {
    if (typeof wert !== 'string' || !strip(wert)) throw new Fehler(422, `Bitte ${name} eintragen.`);
    if (laenge(wert) > hoechstens) throw new Fehler(422, `Der Text ist zu lang (höchstens ${hoechstens} Zeichen).`);
    return strip(wert);
  };

  // ---------- Erkennung (erkennung.py) ----------
  const ZAHLWORTE = new Map(Object.entries({ ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 }));
  const FLAECHE = new Set(['m²', 'm2', 'qm', 'quadratmeter']);
  const GEBINDE = new Set(['eimer', 'sack', 'säcke', 'rolle', 'rollen', 'kanister', 'stück', 'stk', 'gebinde', 'x', 'dose', 'dosen', 'paket', 'pakete', 'kartusche', 'kartuschen', 'set', 'sets']);
  const VERNEINUNG = new Set(['kein', 'keine', 'keinen', 'nicht', 'ohne', 'statt', 'anstatt', 'storno', 'stornieren', 'abbestellen', 'zurückgeben']);
  const UNGEFAEHR = new Set(['etwa', 'ca', 'circa', 'ungefähr', 'mindestens', 'oder', 'zweimal', 'doppelt']);
  const ENDUNGEN = new Set(['', 'e', 'n', 'en', 'er', 'r', 's', 'es']);
  const MINDEST_AEHNLICHKEIT = 0.84;
  const RE_MENGE = new RegExp(`(?<![${W}-])(\\p{Nd}+(?:[.,]\\p{Nd}+)?)[${WS}]*(m²|[a-zäöü]+2?)?`, 'giu');
  const RE_BEZUG = new RegExp(`(?<![${W}])(wie (immer|letztes mal|gehabt|beim letzten mal)|das gleiche|dasselbe)(?![${W}])`, 'iu');
  const RE_DATUM = new RegExp(`(?<![${W}])\\p{Nd}{1,2}\\.\\p{Nd}{1,2}\\.(?:\\p{Nd}{2,4})?`, 'gu');
  const RE_UHR = new RegExp(`(?<![${W}])\\p{Nd}{1,2}(?::\\p{Nd}{2})?[${WS}]*uhr(?![${W}])`, 'giu');
  const RE_CA = new RegExp(`(?<![${W}])(ca)\\.`, 'giu');
  const wort = (s) => `(?<![${W}])${s}(?![${W}])`;
  const RE_TEILEN = new RegExp(`\\n|;|:|,(?!\\p{Nd})|[.!?](?:[${WS}]|$)|${wort('und')}|${wort('sowie')}|${wort('dazu')}|${wort('sondern')}`, 'u');
  const RE_WORT = new RegExp(`[${W}]+`, 'gu');
  const RE_ZIFFER = /\p{Nd}/u;
  const woerterVon = (s) => s.toLowerCase().match(RE_WORT) ?? [];
  const schneidet = (menge, liste) => liste.some((w) => menge.has(w));

  function abschnitte(text) {
    text = text.replace(RE_DATUM, ' ').replace(RE_UHR, ' ').replace(RE_CA, '$1');
    return text.split(RE_TEILEN).map(strip).filter((t) => t);
  }
  function mengeLesen(abschnitt) {   // gibt [Zahl, Art] zurück, Art: gebinde, flaeche oder kg
    let beste = null;
    for (const m of abschnitt.matchAll(RE_MENGE)) {
      const e = (m[2] ?? '').toLowerCase(), art = FLAECHE.has(e) ? 'flaeche' : e === 'kg' ? 'kg' : 'gebinde';
      const rang = GEBINDE.has(e) ? 0 : art === 'flaeche' ? 1 : art === 'gebinde' ? 2 : 3;
      if (!beste || rang < beste[0]) beste = [rang, zahlLesen(m[1]), art];
    }
    if (beste) return [beste[1], beste[2]];
    for (const w of woerterVon(abschnitt)) if (ZAHLWORTE.has(w)) return [ZAHLWORTE.get(w), 'gebinde'];
    return [null, null];
  }
  function wortAehnlich(a, b) {
    const [kurz, lang] = laenge(b) < laenge(a) ? [b, a] : [a, b];
    if (lang.startsWith(kurz) && laenge(kurz) >= 5) return ENDUNGEN.has(lang.slice(kurz.length)) ? 1.0 : 0.0;
    return aehnlich(a, b);
  }
  const aehnlichkeit = (begriff, woerter) => Math.min(...begriff.split(' ').map((teil) => Math.max(0, ...woerter.map((w) => wortAehnlich(teil, w)))));
  function kandidaten(abschnitt, artikel) {
    const woerter = abschnitt.toLowerCase().replace(/-/g, '').match(/[a-zäöüß]+/g) ?? [];
    const punkte = [];
    for (const a of artikel) for (const b of a.begriffe) {
      const wert = aehnlichkeit(b, woerter);
      if (wert >= MINDEST_AEHNLICHKEIT) punkte.push([rundeStellen(wert, 3), b.split(' ').length, a]);
    }
    if (!punkte.length) return [0, []];
    let [guete, genau] = [punkte[0][0], punkte[0][1]];
    for (const [w, n] of punkte) if (w > guete || (w === guete && n > genau)) [guete, genau] = [w, n];
    return [guete, [...gruppe(punkte.filter(([w, n]) => w === guete && n === genau), ([, , a]) => a.nr).values()].map(([, , a]) => a)];
  }
  function gebindeBerechnen(artikel, zahl, art) {   // Fläche oder Gewicht in ganze Gebinde, immer aufgerundet
    if (art === 'gebinde') return [Math.ceil(zahl), ''];
    if (art === 'kg') {
      if (artikel.einheit !== 'kg') return [null, 'Der Artikel wird nicht nach Gewicht verkauft.'];
      return [Math.ceil(zahl / artikel.inhalt), `${formatG(zahl)} kg ÷ ${formatG(artikel.inhalt)} kg je ${artikel.gebinde}`.replace(/\./g, ',')];
    }
    if (!wahr(artikel.verbrauch)) return [null, 'Für diesen Artikel gibt es keine Verbrauchsangabe.'];
    const bedarf = rundeStellen(zahl * artikel.verbrauch, 2), e = artikel.einheit;
    const weg = `${formatG(zahl)} m² × ${formatG(artikel.verbrauch)} ${e}/m² = ${formatG(bedarf)} ${e}, je ${artikel.gebinde} ${formatG(artikel.inhalt)} ${e}`;
    return [Math.ceil(bedarf / artikel.inhalt), weg.replace(/\./g, ',')];
  }
  function position(text, treffer, zahl, art, guete = 1.0) {   // nennt jeden Grund, warum ein Mensch hinsehen muss
    const gruende = [];
    let rechenweg = '', menge = null;
    const woerter = new Set(woerterVon(text)), eindeutig = treffer.length === 1 ? treffer[0] : null;
    if (!treffer.length) gruende.push('Artikel nicht im Sortiment gefunden.');
    else if (!eindeutig) gruende.push('Mehrere Artikel passen.');
    else if (guete < 0.999) gruende.push('Schreibweise weicht ab.');
    if ([...woerter].some((w) => VERNEINUNG.has(w))) gruende.push('Klingt nach Absage oder Storno.');
    if ([...woerter].some((w) => UNGEFAEHR.has(w))) gruende.push('Mengenangabe ist nicht genau.');
    if (zahl === null || zahl <= 0) gruende.push('Menge fehlt.');
    else if (eindeutig) {
      [menge, rechenweg] = gebindeBerechnen(eindeutig, zahl, art);
      if (menge === null) { gruende.push(rechenweg); rechenweg = ''; }
    } else if (art === 'gebinde') menge = Math.ceil(zahl);
    else gruende.push('Menge lässt sich erst mit dem richtigen Artikel berechnen.');
    return { text, artikel: eindeutig ? eindeutig.nr : null, vorschlaege: treffer.map((a) => a.nr), menge, rechenweg, status: gruende.length ? 'prüfen' : 'sicher', gruende };
  }
  function erkennen(text, artikel) {
    const ergebnis = [];
    for (const abschnitt of abschnitte(text)) {
      const [guete, gefunden] = kandidaten(abschnitt, artikel), [zahl, art] = mengeLesen(abschnitt);
      const hatMenge = zahl !== null && art === 'gebinde' && RE_ZIFFER.test(abschnitt);
      // „Parkettlack für 60 m², zweimal streichen“: der Zusatz gehört zur Position davor
      if (!gefunden.length && !hatMenge && ergebnis.length && schneidet(UNGEFAEHR, woerterVon(abschnitt))) {
        const letzte = ergebnis[ergebnis.length - 1];
        letzte.status = 'prüfen';
        letzte.gruende.push(`Zusatz beachten: „${abschnitt}“.`);
      } else if (gefunden.length || hatMenge || RE_BEZUG.test(abschnitt)) ergebnis.push(position(abschnitt, gefunden, zahl, art, guete));
    }
    return ergebnis;
  }

  // ---------- Handbuch (wissen.py) ----------
  const FUELL = new Set(`der die das den dem des ein eine einen einem einer und oder ist sind wird werden was wie wo wer wann warum welche welcher
welches ich wir man mir uns du ihr sie er es zu zum zur im in an am auf für von vom mit bei bis nach aus als auch darf dürfen muss müssen kann
können soll sollen mache machen tun tue haben hat habe gibt geben wenn ob noch mal bitte eigentlich lange viel viele nicht mein meine unser unsere`.split(/\s+/));
  const SYNONYME = new Map(Object.entries({ frost: ['frostfrei', 'eingefrorene'], kalt: ['frostfrei', 'grad'], temperatur: ['grad'], 'zurückgeben': ['rückgabe', 'zurück'],
    umtausch: ['rückgabe'], beschwerde: ['reklamation'], mangel: ['reklamation'], chatgpt: ['ki'], claude: ['ki'],
    abholen: ['abholung', 'abholer'], estrich: ['untergrund'], nass: ['feucht', 'feuchte'], kunde: ['kundenkonto'], defekt: ['reklamation'] }));
  const RE_SATZ = new RegExp(`(?<=\\.)[${WS}]+`, 'u');
  const woerter2 = (text) => text.toLowerCase().match(/[a-zäöüß0-9]+/g) ?? [];
  function passt(frage, w) {
    if (frage.length < 4 || w.length < 4) return frage === w;
    const stamm = frage.slice(0, Math.max(4, frage.length - 2));
    return w.startsWith(stamm) || (w.length > 5 && frage.startsWith(w.slice(0, w.length - 2)));
  }
  const trifft = (b, liste) => [b, ...(SYNONYME.get(b) ?? [])].some((v) => liste.some((w) => passt(v, w)));
  function suchen(frage, abschnitte_, grenze = 0.45) {   // gibt [Abschnitt, passende Sätze] oder null zurück
    const begriffe = [...new Set(woerter2(frage))].filter((w) => !FUELL.has(w));
    if (!begriffe.length) return null;
    const inhalte = abschnitte_.map((a) => woerter2(`${a.titel} ${a.text}`));
    const gewicht = begriffe.map((b) => [b, Math.log(1 + abschnitte_.length / (1 + inhalte.filter((i) => trifft(b, i)).length))]);
    const gesamt = gewicht.reduce((s, [, g]) => s + g, 0);
    let bester = null, besterAnteil = 0, besterTitel = 0;
    abschnitte_.forEach((a, n) => {
      const titel = woerter2(a.titel);
      const anteil = gewicht.reduce((s, [b, g]) => (trifft(b, inhalte[n]) ? s + g : s), 0) / gesamt;
      const treffer = begriffe.filter((b) => trifft(b, titel)).length;
      if (!bester || anteil > besterAnteil || (anteil === besterAnteil && treffer > besterTitel)) { bester = a; besterAnteil = anteil; besterTitel = treffer; }
    });
    if (besterAnteil < grenze) return null;
    const saetze = bester.text.split(RE_SATZ), passend = saetze.filter((s) => begriffe.some((b) => trifft(b, woerter2(s))));
    return [bester, passend.length ? passend : saetze.slice(0, 1)];
  }

  // ---------- Abläufe (ablaeufe.py) und Qualität (qualitaet.py) ----------
  const WOCHEN = 46;   // Arbeitswochen im Jahr, Annahme
  const AUSWAHL = [['regeln', ['klar', 'teilweise', 'unklar']], ['daten', ['ja', 'teilweise', 'nein']], ['folgen', ['gering', 'mittel', 'hoch']]];
  function ablaufPruefen(a) {
    const name = ist(a, 'name'), bereich = ist(a, 'bereich');
    if (typeof name !== 'string' || !(laenge(strip(name)) >= 3 && laenge(strip(name)) <= 80)) return 'Bitte einen Namen mit 3 bis 80 Zeichen eintragen.';
    if (typeof bereich !== 'string' || laenge(bereich) > 60) return 'Bitte den Bereich kürzer angeben.';
    for (const [feld, hoechstens] of [['pro_woche', 5000], ['minuten', 480]]) {
      const x = ist(a, feld);
      if (typeof x !== 'number' || !(x > 0 && x <= hoechstens)) return `Bitte Häufigkeit und Minuten als Zahl über 0 eintragen (höchstens ${hoechstens}).`;
    }
    for (const [feld, erlaubt] of AUSWAHL) if (!erlaubt.includes(ist(a, feld))) return 'Bitte alle Auswahlfelder ausfüllen.';
    return null;
  }
  function ablaufBewerten(a) {
    const stunden = a.pro_woche * a.minuten * WOCHEN / 60;
    let weg, grund;
    if (a.daten === 'nein') [weg, grund] = ['Erst Wissen und Daten sammeln', 'Ohne Daten kann weder ein Programm noch eine KI helfen.'];
    else if (a.folgen === 'hoch') [weg, grund] = ['KI schlägt vor, Mensch entscheidet', 'Fehler hätten hier schwere Folgen.'];
    else if (a.regeln === 'klar') [weg, grund] = ['Fest programmieren', 'Klare Regeln brauchen keine KI.'];
    else if (a.regeln === 'teilweise') [weg, grund] = ['KI liest, Regeln rechnen, Mensch gibt frei', 'Der Text ist frei, das Ergebnis lässt sich aber prüfen.'];
    else [weg, grund] = ['Ablauf zuerst vereinheitlichen', 'Ohne gemeinsame Regeln würde nur das Durcheinander schneller.'];
    const faktor = { ja: 1, teilweise: 0.6, nein: 0.3 }[a.daten] * { klar: 1, teilweise: 0.8, unklar: 0.4 }[a.regeln];
    return { stunden: rundeGanz(stunden), weg, grund, rang: stunden * faktor };
  }
  function messen(faelle, erkennenFn) {
    const zahlen = { richtig: 0, nachgefragt: 0, unbemerkt: 0, uebersehen: 0 }, zeilen = [];
    for (const [text, sollListe] of faelle) {
      const soll = new Map(sollListe), erkannt = erkennenFn(text), sicher = new Map();
      for (const p of erkannt) if (p.status === 'sicher') sicher.set(p.artikel, p.menge);
      const pruefen = erkannt.filter((p) => p.status !== 'sicher');
      const falsch = [...sicher].filter(([nr, m]) => (soll.has(nr) ? soll.get(nr) : 'fehlt') !== m);
      const richtig = sicher.size - falsch.length, offen = Math.max(0, soll.size - richtig - falsch.length), nachgefragt = Math.min(offen, pruefen.length);
      const fall = { richtig, nachgefragt, unbemerkt: falsch.length, uebersehen: offen - nachgefragt };
      for (const k of Object.keys(fall)) zahlen[k] += fall[k];
      const art = falsch.length ? 'unbemerkt' : fall.uebersehen ? 'uebersehen' : nachgefragt ? 'nachgefragt' : 'richtig';
      zeilen.push({ text, ergebnis: art, gruende: pruefen.flatMap((p) => p.gruende).join(' ') });
    }
    return { zahlen, faelle: zeilen, positionen: Object.values(zahlen).reduce((s, v) => s + v, 0) };
  }

  // ---------- Zustand und Fachlogik (logik.py) ----------
  const NR = ARTIKEL.map((a) => a.nr).sort();
  const NACH_NR = new Map(ARTIKEL.map((a) => [a.nr, a]));
  const zeit = () => {
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    return `${z(d.getDate())}.${z(d.getMonth() + 1)}.${String(d.getFullYear()).padStart(4, '0')} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
  };

  function neuerZustand() {
    const bestand = new Map(ARTIKEL.map((a) => [a.nr, Object.fromEntries(FILIALEN.map((f, i) => [f, a.bestand[i]]))]));
    return {
      bestand, luecken: [], protokoll: [], wissen: WISSEN.map(([titel, quelle, text], i) => ({ id: i + 1, titel, quelle, text })),
      anfragen: ANFRAGEN.map((a, i) => ({ id: i + 1, ...a, status: 'offen', antwort: null })),
      ablaeufe: ABLAEUFE.map((a, i) => ({ id: i + 1, ...a })),
    };
  }

  function erstellen() {
    let z = neuerZustand();
    const protokollieren = (bereich, eintrag) => z.protokoll.push({ zeit: zeit(), bereich, eintrag });
    const artikelListe = () => NR.map((nr) => NACH_NR.get(nr));
    const bestandVon = (nr) => SORTIERT.map((f) => [f, z.bestand.get(nr)[f]]);   // Reihenfolge wie in der Datenbank

    function verteilen(bestand, menge, filiale) {   // erst die eigene Filiale, dann die mit dem größten Vorrat
      const entnahmen = [], map = new Map(bestand);
      let fehlt = menge;
      const andere = bestand.map(([f]) => f).filter((f) => f !== filiale).sort((x, y) => map.get(y) - map.get(x));
      for (const name of [filiale, ...andere]) {
        const nehmen = Math.min(fehlt, map.get(name));
        if (nehmen) { entnahmen.push([name, nehmen]); fehlt -= nehmen; }
      }
      return [entnahmen, fehlt];
    }
    function verfuegbarkeit(nr, menge, filiale) {
      const bestand = bestandVon(nr), eigene = z.bestand.get(nr)[filiale];
      if (eigene >= menge) return { stufe: 'ok', text: `${eigene} in ${filiale} vorrätig` };
      const [entnahmen, fehlt] = verteilen(bestand, menge, filiale);
      const andere = entnahmen.filter(([f]) => f !== filiale).map(([f, m]) => `${ganzzahl(m)} aus ${f}`);
      const text = `Nur ${eigene} in ${filiale}` + (andere.length ? ', dazu ' + andere.join(', ') : '');
      return fehlt ? { stufe: 'fehlt', text: `${text}. Es fehlen ${ganzzahl(fehlt)}.` } : { stufe: 'umlagern', text };
    }
    function umlagerungen() {   // Vorschläge für Filialen unter Mindestbestand, die abgebende Filiale behält ihren Mindestbestand
      const ergebnis = [];
      for (const a of artikelListe()) {
        const bestand = bestandVon(a.nr), frei = new Map(bestand.map(([f, m]) => [f, m - a.mindest]));
        for (const [ziel, m] of [...bestand].sort((x, y) => x[1] - y[1])) {
          const bedarf = a.mindest - m;
          if (bedarf <= 0) continue;
          let quelle = null;
          for (const [f, v] of frei) if (f !== ziel && (quelle === null || v > frei.get(quelle))) quelle = f;
          const menge = Math.max(0, Math.min(bedarf, frei.get(quelle)));
          frei.set(quelle, frei.get(quelle) - menge);
          ergebnis.push({ artikel: a.nr, name: a.name, nach: ziel, bestand: m, mindest: a.mindest, von: menge ? quelle : null, menge, nachbestellen: bedarf - menge });
        }
      }
      return ergebnis;
    }
    function umlagern(d) {
      const felder = ['artikel', 'von', 'nach', 'menge'];
      const v = umlagerungen().find((u) => wahr(u.menge) && felder.every((k) => gleich(u[k], ist(d, k))));
      if (!v) throw new Fehler(409, 'Der Vorschlag passt nicht mehr zum Bestand. Bitte neu ansehen.');
      z.bestand.get(v.artikel)[v.von] -= v.menge;
      z.bestand.get(v.artikel)[v.nach] += v.menge;
      protokollieren('Bestand', `Umlagerung bestätigt: ${v.menge} × ${v.name} von ${v.von} nach ${v.nach}`);
      return { ok: true };
    }

    function offeneAnfrage(nr) {
      const a = typeof nr === 'number' && Number.isInteger(nr) ? z.anfragen.find((x) => x.id === nr) : undefined;
      if (!a) throw new Fehler(404, 'Diese Anfrage gibt es nicht.');
      if (a.status !== 'offen') throw new Fehler(409, 'Diese Anfrage ist schon freigegeben.');
      return a;
    }
    function anfrageNeu(d) {
      const text = text_(ist(d, 'text'), 'eine Anfrage', 2000), filiale = ist(d, 'filiale');
      if (typeof filiale !== 'string' || !FILIALEN.includes(filiale)) throw new Fehler(422, 'Bitte eine Filiale wählen.');
      const id = z.anfragen.length + 1;
      z.anfragen.push({ id, kunde: 'Eigene Anfrage', filiale, betreff: vorn(text, 40).replace(/\n/g, ' '), text, status: 'offen', antwort: null });
      protokollieren('Anfragen', `Anfrage ${id} von Hand eingegeben`);
      return { id };
    }
    function auswerten(d) {
      const a = offeneAnfrage(ist(d, 'id')), positionen = erkennen(a.text, artikelListe());
      for (const p of positionen) p.bestand = p.artikel && wahr(p.menge) ? verfuegbarkeit(p.artikel, p.menge, a.filiale) : null;
      const unklar = positionen.filter((p) => p.status !== 'sicher').length;
      protokollieren('Anfragen', `Anfrage ${a.id} ausgewertet (feste Regeln): ${positionen.length} Positionen, ${unklar} zu prüfen`);
      return { positionen, hinweis: '', verfahren: 'feste Regeln' };
    }
    function freigeben(d) {
      const a = offeneAnfrage(ist(d, 'id')), positionen = ist(d, 'positionen');
      if (!Array.isArray(positionen) || !positionen.every(istDict)) throw new Fehler(400, 'Die Positionen fehlen.');
      const behalten = positionen.filter((p) => !wahr(ist(p, 'entfernt')));
      if (!behalten.length) throw new Fehler(422, 'Es ist keine Position übrig.');
      for (const p of behalten) {   // erst alles prüfen, dann buchen
        const nr = ist(p, 'artikel'), menge = ist(p, 'menge');
        if (typeof nr !== 'string' || !NACH_NR.has(nr)) throw new Fehler(422, 'Bitte bei jeder Position einen Artikel wählen.');
        if (typeof menge !== 'number' || !Number.isInteger(menge) || !(menge >= 1 && menge <= 9999)) throw new Fehler(422, 'Bitte bei jeder Position eine ganze Menge ab 1 eintragen.');
        if (ist(p, 'bestaetigt') !== true) throw new Fehler(422, 'Bitte jede Position abhaken.');
      }
      const saetze = { ok: 'liegt bereit', umlagern: 'wird aus einer anderen Filiale ergänzt', fehlt: 'ist nicht vollständig vorrätig, wir melden uns mit einem Termin' };
      const liste = [];
      for (const p of behalten) {
        const nr = p.artikel, menge = p.menge;
        liste.push(`- ${menge} × ${NACH_NR.get(nr).name}: ${saetze[verfuegbarkeit(nr, menge, a.filiale).stufe]}`);
        for (const [f, m] of verteilen(bestandVon(nr), menge, a.filiale)[0]) z.bestand.get(nr)[f] -= m;
      }
      const entfernt = positionen.length - behalten.length;
      let antwort = 'Guten Tag,\n\nvielen Dank für Ihre Anfrage. Wir haben für Sie notiert:\n\n' + liste.join('\n');
      if (entfernt) antwort += '\n\nNicht alles aus Ihrer Anfrage konnten wir zuordnen. Dazu melden wir uns bei Ihnen.';
      antwort += `\n\nFreundliche Grüße\nFiliale ${a.filiale}`;
      a.status = 'freigegeben'; a.antwort = antwort;
      protokollieren('Anfragen', `Anfrage ${a.id} freigegeben: ${behalten.length} Positionen, ${entfernt} entfernt, Bestand reserviert. Antwort nur als Entwurf.`);
      return { antwort };
    }
    function fragen(d) {
      const frage = text_(ist(d, 'frage'), 'eine Frage', 300), treffer = suchen(frage, z.wissen);
      if (!treffer) {
        if (!z.luecken.includes(frage)) z.luecken.push(frage);
        protokollieren('Handbuch', 'Frage ohne Treffer als Wissenslücke notiert');
        return { gefunden: false };
      }
      const [a, saetze] = treffer;
      protokollieren('Handbuch', `Frage beantwortet aus „${a.titel}“`);
      return { gefunden: true, antwort: saetze.join(' '), verfahren: 'wörtlich aus dem Handbuch', hinweis: '', titel: a.titel, quelle: a.quelle, text: a.text };
    }
    function ablaufNeu(d) {
      const fehler = ablaufPruefen(d);
      if (fehler) throw new Fehler(422, fehler);
      const a = { id: z.ablaeufe.length + 1 };
      for (const k of ['name', 'bereich', 'pro_woche', 'minuten', 'regeln', 'daten', 'folgen']) a[k] = d[k];
      z.ablaeufe.push(a);
      protokollieren('Abläufe', `Ablauf aufgenommen: ${strip(d.name)}`);
      return { ok: true };
    }
    function messung() {
      const artikel = artikelListe(), r = messen(PRUEFFAELLE, (t) => erkennen(t, artikel));
      protokollieren('Qualität', `${r.faelle.length} Prüffälle gemessen, ${r.zahlen.unbemerkt} unbemerkte Fehler`);
      return r;
    }
    function stand() {
      const liste = z.ablaeufe.map((a) => ({ ...a, ...ablaufBewerten(a) }));
      return {
        filialen: FILIALEN, anfragen: [...z.anfragen].reverse(),
        artikel: artikelListe().map((a) => ({ nr: a.nr, name: a.name, gruppe: a.gruppe, mindest: a.mindest, bestand: z.bestand.get(a.nr) })),
        umlagerungen: umlagerungen(), ablaeufe: liste.map((a, i) => [a, i]).sort((x, y) => y[0].rang - x[0].rang || x[1] - y[1]).map(([a]) => a),
        luecken: [...z.luecken].reverse(), handbuch: z.wissen.map((w) => w.titel).sort(),
        protokoll: z.protokoll.slice(-60).reverse(),
        stelle: STELLE.map(([anzeige, demo, ansicht]) => ({ anzeige, demo, ansicht })), ki: '',
      };
    }

    // Eine Aktion ändert den Zustand erst, nachdem alle Prüfungen bestanden sind. Ein Fehler lässt ihn also unberührt.
    const AKTIONEN = new Map([['/api/auswerten', auswerten], ['/api/freigeben', freigeben], ['/api/anfrage', anfrageNeu], ['/api/umlagern', umlagern],
      ['/api/fragen', fragen], ['/api/ablauf', ablaufNeu], ['/api/messung', messung]]);
    const antwort = (code, inhalt) => ({ code, inhalt: kopie(inhalt) });
    function rufe(pfad, daten) {
      try {
        if (daten === undefined || daten === null) {
          if (pfad === '/api/stand') return antwort(200, stand());
          daten = {};
        } else if (!istDict(daten)) throw new Fehler(400, 'Die Anfrage war nicht lesbar.');
        if (pfad === '/api/zuruecksetzen') { z = neuerZustand(); return antwort(200, { ok: true }); }
        if (!AKTIONEN.has(pfad)) throw new Fehler(404, 'Nicht gefunden');
        return antwort(200, AKTIONEN.get(pfad)(daten));
      } catch (f) {
        if (!(f instanceof Fehler)) throw f;
        return { code: f.code, inhalt: { fehler: f.message } };
      }
    }
    return { rufe };
  }
  return { erstellen };
})();
