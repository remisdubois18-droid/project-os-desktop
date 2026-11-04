// Parcours interactifs : Test A canonique, parcours §60 par les seuls boutons des écrans, 400 px sur états ouverts, clavier.
const { chromium } = require('/home/user/project-os-desktop/node_modules/playwright');
const FILE = 'file://' + process.argv[2];
const CAP = process.argv[3];
const log = (...a) => console.log(...a);
const over = async (page, tag) => {
  const r = await page.evaluate(() => { const de = document.documentElement; return [de.scrollWidth, de.clientWidth]; });
  if (r[0] > r[1] + 1) log('OVERFLOW', tag, r);
};
const testA = async page => page.evaluate(() => document.querySelector('.testa').textContent);
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  // 1. Test A avec le contenu canonique : 5 étapes, 2 points, 3 documents
  {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.on('pageerror', e => errs.push('A ' + e.message));
    await page.goto(FILE);
    await page.click('[data-k="path-assistant"]');
    await page.click('[data-k="w-next"]');
    await page.fill('#w-steps', 'Demande\nÉtude\nRéalisation\nRecette\nBilan');
    await page.click('[data-k="w-next"]');
    await page.click('[data-k="w-next"]');
    // 6 documents proposés par défaut : en garder 3 => retirer 3
    for (let i = 0; i < 3; i++) await page.click('[data-k="w-dd-' + (5 - i) + '"]');
    log('TestA après retraits de documents :', await testA(page));
    await page.click('[data-k="w-create"]');
    await page.click('[data-k="sc-publish"]');
    const lab = await page.textContent('[data-k="pub-ok"]');
    await page.click('[data-k="pub-ok"]');
    log('TestA canonique (5 étapes, 2 points, 3 documents), bouton :', lab, '=>', await testA(page));
  }
  // 1b. Test A tel que prérempli
  {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await page.goto(FILE);
    await page.click('[data-k="path-assistant"]');
    for (let i = 0; i < 3; i++) await page.click('[data-k="w-next"]');
    await page.click('[data-k="w-create"]');
    const flash = await page.evaluate(() => document.querySelector('main').innerText.slice(0, 300));
    await page.click('[data-k="sc-publish"]');
    const lab = await page.textContent('[data-k="pub-ok"]');
    await page.click('[data-k="pub-ok"]');
    log('TestA prérempli, bouton :', lab, '=>', await testA(page));
    // la méthode publiée : réunions et règles ?
    log('Page après publication :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').slice(0, 14).join(' | '));
  }
  // 2. Parcours §60 par les boutons des écrans seulement (sans fil ni sommaire)
  {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.on('pageerror', e => errs.push('P ' + e.message));
    await page.goto(FILE);
    const step = async (sel, tag) => { await page.click(sel); log('  ok', tag); };
    try {
      await step('[data-k="path-assistant"]', 'E01b assistant');
      for (let i = 0; i < 6; i++) await page.click('[data-k="w-next"]');
      await step('[data-k="w-create"]', 'E03 p7 créer et essayer');
      await step('[data-k="tab-problemes"]', 'E09');
      log('   E09 :', (await page.evaluate(() => document.querySelector('#h-prob').parentElement.innerText)).replace(/\n/g, ' | ').slice(0, 400));
      await step('[data-k="tab-essayer"]', 'E10');
      await step('[data-k="sc-publish"]', 'E11');
      log('   bouton :', await page.textContent('[data-k="pub-ok"]'));
      await step('[data-k="pub-ok"]', 'publiée');
      await step('[data-k="mp-use"]', 'E13');
      await step('[data-k="np-ok"]', 'créé');
      await step('[data-k="dp-open"]', 'E14 fiche');
      log('   E14 :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').slice(0, 16).join(' | '));
      // Passer Demande (aucun point)
      await page.click('[data-k="pp"]');
      log('   passage Demande :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').slice(0, 4).join(' | '));
      if (await page.$('[data-k="pp-force"]')) await page.click('[data-k="pp-force"]');
      // Faire évoluer : Méthodes -> carte -> Plus -> Nouvelle version
      await step('[data-k="side-Méthodes"]', 'galerie');
      await step('[data-k="menu-atelier"]', 'menu');
      await step('[data-k="mn-first-atelier"]', 'Nouvelle version');
      await step('[data-k="ex-apply"]', 'changements d’exemple');
      await step('[data-k="ed-publish"]', 'E11 v1.1');
      log('   E11 1.1 :', (await page.evaluate(() => document.getElementById('modal-root').innerText)).replace(/\n/g, ' | ').slice(0, 500));
      await step('[data-k="pub-ok"]', 'publiée 1.1');
      await step('[data-k="side-Projets"]', 'projets');
      await step('[data-k="pl-A"]', 'E15');
      log('   E15 :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').slice(0, 4).join(' | '));
      await step('[data-k="pj-changer"]', 'E16');
      log('   E16 :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').slice(0, 14).join(' | '));
      await step('[data-k="ch-go"]', 'confirmer');
      await step('[data-k="mig-ok"]', 'migré');
      log('   après :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').slice(0, 3).join(' | '));
    } catch (e) { log('PARCOURS INTERROMPU :', e.message.split('\n')[0]); }
  }
  // 3. 400 px : états ouverts (assistant pages, éditeur de règle, fenêtres)
  for (const scheme of ['light', 'dark']) {
    const page = await (await browser.newContext({ viewport: { width: 400, height: 800 }, colorScheme: scheme })).newPage();
    page.on('pageerror', e => errs.push('400 ' + e.message));
    await page.goto(FILE);
    await page.click('[data-k="path-assistant"]');
    for (let p = 1; p <= 7; p++) { await over(page, scheme + ' assistant p' + p); if (p < 7) await page.click('[data-k="w-next"]'); }
    await page.click('[data-k="w-create"]');
    await over(page, scheme + ' E10');
    await page.click('[data-k="tab-regles"]');
    await page.click('[data-k="rule-tpl"]'); await over(page, scheme + ' modèles');
    await page.click('[data-k="tpl-5"]'); await over(page, scheme + ' éditeur règle (point)');
    await page.click('[data-k="re-addcond"]'); await page.click('[data-k="re-addcond"]'); await over(page, scheme + ' règle 3 conditions');
    await page.click('[data-k="re-cancel"]');
    await page.click('[data-k="tab-frise"]');
    await page.click('.step-btn >> nth=1');
    await page.click('[data-k="add-doc"]'); await over(page, scheme + ' formulaire document');
    await page.click('[data-k="fd-cancel"]');
    await page.click('[data-k="ed-pt-' + (await page.evaluate(() => { const b = document.querySelector('[data-k^="ed-pt-"]'); return b ? b.dataset.k.slice(6) : ''; })) + '"]').catch(() => {});
    await over(page, scheme + ' formulaire point');
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
    await over(page, scheme + ' tous details ouverts');
    await page.click('[data-k="ed-publish"]'); await over(page, scheme + ' fenêtre publier');
    if (scheme === 'dark') await page.screenshot({ path: CAP + '/maquette-400-sombre-publier.png', fullPage: false });
    await page.keyboard.press('Escape');
    // projet et décision
    await page.evaluate(() => { const d = document.querySelector('details.sommaire'); d.open = true; });
    await page.click('[data-k="jump-projet-avance"]');
    await over(page, scheme + ' E14');
    await page.click('[data-k^="dec-"]'); await over(page, scheme + ' fenêtre décider');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { const d = document.querySelector('details.sommaire'); d.open = true; });
    await page.click('[data-k="jump-comparer"]'); await over(page, scheme + ' E18');
    if (scheme === 'light') await page.screenshot({ path: CAP + '/maquette-400-clair-comparer.png', fullPage: true });
  }
  // 4. Clavier : frise, Échap, focus visible
  {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })).newPage();
    await page.goto(FILE + '#frise');
    await page.waitForTimeout(100);
    await page.focus('.step-btn >> nth=0');
    await page.keyboard.press('ArrowRight');
    log('Focus après flèche :', await page.evaluate(() => document.activeElement.textContent));
    await page.keyboard.press('Enter');
    log('Après Entrée :', await page.evaluate(() => document.activeElement.dataset.k));
    await page.focus('[data-k^="step-"][aria-pressed="true"]');
    await page.keyboard.press('Alt+ArrowRight');
    await page.waitForTimeout(100);
    log('Annonce :', await page.textContent('#annonce'), '| focus :', await page.evaluate(() => document.activeElement.textContent));
    const ol = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor; });
    log('Contour du focus (frise, sombre) :', ol);
    await page.click('[data-k^="ret-"]');
    log('Focus initial fenêtre retrait :', await page.evaluate(() => document.activeElement.dataset.k));
    await page.keyboard.press('Escape');
    log('Focus après Échap :', await page.evaluate(() => document.activeElement.dataset.k));
    // Tab depuis le haut : ordre et contours
    await page.goto(FILE); await page.waitForTimeout(50);
    const seen = [];
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return (e.dataset.k || e.id || e.tagName) + '[' + s.outlineStyle + ']'; })); }
    log('Tab x12 :', seen.join(' '));
    await page.screenshot({ path: CAP + '/maquette-1280-sombre-frise.png', fullPage: false });
  }
  log('ERREURS JS :', errs);
  await browser.close();
})();
