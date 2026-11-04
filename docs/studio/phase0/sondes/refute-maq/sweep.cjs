// Balayage de la maquette : écrans, largeurs, thèmes, comptes, console, textes.
const { chromium } = require('/home/user/project-os-desktop/node_modules/playwright');
const FILE = 'file://' + process.argv[2];
const SCREENS = ['galerie', 'chemins', 'adapter', 'assistant', 'vide', 'frise', 'etape', 'retirer', 'regle', 'problemes', 'essayer', 'publier',
  'methode-chantiers', 'nouveau-projet', 'projet-avance', 'projet-version-1-0', 'changer-version', 'importer', 'comparer'];
(async () => {
  const browser = await chromium.launch();
  const out = { errors: [], overflow: [], disabledRO: [], texts: {}, meta: null };
  for (const width of [400, 1280]) {
    for (const scheme of ['light', 'dark']) {
      for (const account of ['admin', 'lecture']) {
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
        const page = await ctx.newPage();
        page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') out.errors.push(`${width}/${scheme}/${account} console ${m.type()}: ${m.text()}`); });
        page.on('pageerror', e => out.errors.push(`${width}/${scheme}/${account} pageerror: ${e.message}`));
        await page.goto(FILE);
        if (!out.meta) out.meta = await page.evaluate(() => ({ compat: document.compatMode, cs: document.characterSet, title: document.title, firstChild: document.documentElement.outerHTML.slice(0, 200) }));
        if (account === 'lecture') await page.selectOption('#rv-compte', 'lecture');
        for (const s of SCREENS) {
          await page.evaluate(() => { const d = document.querySelector('details.sommaire'); if (d) d.open = true; });
          await page.click(`[data-k="jump-${s}"]`);
          await page.waitForTimeout(60);
          // ouvrir tous les <details> pour mesurer le pire cas
          await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; }));
          const r = await page.evaluate(() => {
            const de = document.documentElement;
            const wide = [];
            if (de.scrollWidth > de.clientWidth + 1) {
              document.querySelectorAll('main *, #modal-root *, #review *').forEach(el => { const b = el.getBoundingClientRect(); if (b.right > de.clientWidth + 1 && el.offsetParent !== null) wide.push(el.tagName + '.' + el.className + ' ' + (el.textContent || '').trim().slice(0, 40) + ' right=' + Math.round(b.right)); });
            }
            const dis = Array.from(document.querySelectorAll('main button:disabled, main input:disabled, main select:disabled, main textarea:disabled, #modal-root [disabled]')).map(e => e.tagName + '#' + (e.id || e.dataset.k || '') + ' ' + (e.textContent || '').trim().slice(0, 40));
            const txt = (document.querySelector('main').innerText + '\n' + document.getElementById('modal-root').innerText);
            return { sw: de.scrollWidth, cw: de.clientWidth, wide: wide.slice(0, 5), dis, txt };
          });
          if (r.sw > r.cw + 1) out.overflow.push(`${width}/${scheme}/${account}/${s}: scrollWidth ${r.sw} > ${r.cw} :: ${r.wide.join(' | ')}`);
          if (account === 'lecture' && r.dis.length) out.disabledRO.push(`${width}/${scheme}/${s}: ${r.dis.join(' ; ')}`);
          if (width === 1280 && scheme === 'light') out.texts[account + ':' + s] = r.txt;
          // fermer une éventuelle fenêtre
          await page.keyboard.press('Escape');
        }
        await ctx.close();
      }
    }
  }
  await browser.close();
  require('fs').writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ meta: out.meta, errors: out.errors.slice(0, 20), overflow: out.overflow.slice(0, 30), disabledRO: [...new Set(out.disabledRO.map(x => x.replace(/^\d+\/\w+\//, '')))].slice(0, 30) }, null, 1));
})();
