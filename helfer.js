'use strict';
// Der Handwerker: läuft in der Vorführung zur erklärten Stelle, zeigt darauf und spricht den Text in einer Sprechblase.
const helfer = (() => {
  let huelle, figur, blase, x = 0, y = 0, ziel = null, unterwegs = false, rechts = true, zaehler = 0, warte;
  const warten = (ms) => new Promise((r) => setTimeout(r, ms));
  const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mitte = (von, wert, bis) => Math.max(von, Math.min(wert, bis));

  function zeichneFigur() {
    const bein = (klasse, bx) => svg('g', { class: `bein ${klasse}` }, svg('rect', { class: 'hose', x: bx, y: 82, width: 13, height: 29, rx: 4 }), svg('path', { class: 'schuh', d: `M${bx} 109h13q8 1 8 9h-21z` }));
    return svg('svg', { viewBox: '0 0 84 120', class: 'figur', 'aria-hidden': 'true' },
      svg('g', { class: 'arm hinten' }, svg('rect', { class: 'hemd', x: 22, y: 53, width: 10, height: 27, rx: 5 }), svg('circle', { class: 'haut', cx: 27, cy: 81, r: 5 }),
        svg('path', { class: 'werkzeug', d: 'M25 82h4v8h8v9l-2-3-2 3-2-3-2 3-2-3-2 3-2-3-2 3v-9h6z' })),   // Zahnspachtel
      bein('links', 28), bein('rechts', 42),
      svg('rect', { class: 'hemd', x: 25, y: 49, width: 33, height: 26, rx: 9 }),
      svg('path', { class: 'hose', d: 'M31 50h5v10h11V50h5v10h3v28H28V60h3z' }), svg('rect', { class: 'guertel', x: 27, y: 78, width: 29, height: 5 }),
      svg('circle', { class: 'haut', cx: 42, cy: 33, r: 14.5 }),
      svg('circle', { class: 'auge', cx: 43, cy: 33, r: 1.8 }), svg('circle', { class: 'auge', cx: 51, cy: 33, r: 1.8 }), svg('path', { class: 'mund', d: 'M43 39q4 4 8 0' }),
      svg('path', { class: 'helm', d: 'M26 27q0-18 16-18t16 18h5q3 0 3 4H26z' }),
      svg('g', { class: 'arm vorn' }, svg('rect', { class: 'hemd', x: 47, y: 52, width: 21, height: 10, rx: 5 }), svg('circle', { class: 'haut', cx: 69, cy: 57, r: 5 }), svg('rect', { class: 'haut', x: 70, y: 54.5, width: 11, height: 4, rx: 2 })));
  }
  function kommt() {
    figur = zeichneFigur();
    blase = el('div', { className: 'blase' }, el('strong', { id: 'vf-kern' }), el('p', { id: 'vf-text', role: 'status' }), el('p', { id: 'vf-nutzen' }));
    huelle = $('helfer'); huelle.replaceChildren(figur, blase);
    x = -120; y = innerHeight * 0.55; setze(0);
  }
  function setze(dauer) { huelle.style.transitionDuration = `${dauer}ms`; huelle.style.translate = `${x}px ${y}px`; }

  // Sucht einen Platz neben dem Ziel, der es nicht verdeckt. Passt keiner, steht der Handwerker unten auf der Leiste.
  function platz(e) {
    const t = e.getBoundingClientRect(), oben = document.querySelector('header').getBoundingClientRect().bottom + 8, unten = $('vorfuehrung').getBoundingClientRect().top - 2;
    const fb = figur.clientWidth, fh = figur.clientHeight, breite = Math.min(390, innerWidth - fb - 30);
    blase.style.width = `${breite}px`;
    const bh = blase.offsetHeight, h = Math.max(fh, bh), w = fb + 14 + breite, rand = 8, luft = 14;
    const passt = (l, o) => l >= rand && l + w <= innerWidth - rand && o >= oben && o + h <= unten;
    const einzug = Math.min(t.width * 0.12, 120);   // steht abwechselnd links und rechts
    const l = mitte(rand, rechts ? t.right - einzug - w : t.left + einzug, innerWidth - w - rand);
    const moeglich = [
      { l, o: t.bottom + luft, blaseLinks: rechts }, { l, o: t.top - luft - h, blaseLinks: rechts },
      { l: t.right + luft, o: mitte(oben, (t.top + t.bottom - h) / 2, unten - h), blaseLinks: false },
      { l: t.left - luft - w, o: mitte(oben, (t.top + t.bottom - h) / 2, unten - h), blaseLinks: true }];
    const p = moeglich.find((k) => passt(k.l, k.o)) ?? { l: rechts ? innerWidth - w - Math.max(rand, (innerWidth - 1240) / 2) : Math.max(rand, (innerWidth - 1240) / 2), o: unten - h, blaseLinks: rechts };
    const seite = p.blaseLinks;
    return { x: seite ? p.l + w - fb : p.l, y: p.o + h - fh, seite, bh, fh, fb, t, oben, unten };
  }
  function richte(p) {
    huelle.classList.toggle('blase-links', p.seite);
    const schulter = [p.x + p.fb / 2, p.y + p.fh * 0.47];
    const zx = mitte(Math.max(p.t.left, 0) + 10, (p.t.left + p.t.right) / 2, Math.min(p.t.right, innerWidth) - 10), zy = (Math.max(p.t.top, p.oben) + Math.min(p.t.bottom, p.unten)) / 2;
    const dx = zx - schulter[0], dy = zy - schulter[1];
    figur.classList.toggle('gespiegelt', dx < 0);
    figur.style.setProperty('--arm', `${mitte(-80, Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI, 55)}deg`);
    const tiefe = p.bh >= p.fh * 0.8 ? 0 : p.fh - p.bh;
    blase.style.bottom = `${tiefe}px`; blase.style.setProperty('--zipfel', `${p.fh * 0.62 - tiefe}px`);
  }
  async function geh(e, neu = true) {
    if (neu && e !== ziel) rechts = !rechts;
    ziel = e; const nr = ++zaehler; unterwegs = true;
    let alt = null;
    for (let i = 0; i < 30; i++) { const jetzt = e.getBoundingClientRect().top; if (alt !== null && Math.abs(jetzt - alt) < 0.5) break; alt = jetzt; await warten(60); }   // bis das Scrollen steht
    if (nr !== zaehler || !huelle || !e.isConnected) return;
    const p = platz(e), weite = Math.hypot(p.x - x, p.y - y);
    if (weite > 6) {
      const dauer = ruhig() ? 0 : mitte(400, weite * 1.7, 1100);
      huelle.classList.remove('spricht'); huelle.classList.add('geht'); figur.classList.toggle('gespiegelt', p.x < x);
      x = p.x; y = p.y; setze(dauer);
      await warten(dauer);
      if (nr !== zaehler || !huelle) return;
      huelle.classList.remove('geht');
    }
    richte(p); huelle.classList.add('spricht'); unterwegs = false;
  }
  function still() { huelle?.classList.remove('spricht'); }
  function weg() { zaehler++; ziel = null; unterwegs = false; huelle?.replaceChildren(); huelle?.removeAttribute('class'); huelle = null; }
  const nach = () => { clearTimeout(warte); warte = setTimeout(() => { if (huelle && ziel?.isConnected && !unterwegs) geh(ziel, false); }, 180); };
  addEventListener('onscrollend' in window ? 'scrollend' : 'scroll', nach, { passive: true }); addEventListener('resize', nach);
  return { kommt, geh, still, weg };
})();
