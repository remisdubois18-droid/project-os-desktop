// Point « pour information » seul dans une étape : accepté ? signalé ? bloque-t-il le passage ?
const { chromium } = require('/home/user/project-os-desktop/node_modules/playwright');
const FILE = 'file://' + process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto(FILE + '#frise'); await page.waitForTimeout(100);
  // étape Bilan
  await page.click('[data-k="step-s4"]');
  await page.click('[data-k="add-pt"]');
  await page.fill('#fp-name', 'Revue finale');
  await page.check('#fp-lv-info');
  await page.click('[data-k="fp-ok"]');
  const err = await page.evaluate(() => (document.querySelector('.field-error') || {}).textContent || '');
  console.log('Erreur à l’enregistrement :', JSON.stringify(err));
  console.log('Panneau :', (await page.evaluate(() => document.querySelector('.panel').innerText)).split('\n').filter(Boolean).slice(0, 14).join(' | '));
  await page.click('[data-k="tab-problemes"]');
  console.log('E09 :', (await page.evaluate(() => document.querySelector('#h-prob').parentElement.innerText)).replace(/\n+/g, ' | '));
  // Étape Étude : ajouter un point « pour information » en plus du point bloquant, publier, puis décider sur le projet
  await page.click('[data-k="tab-frise"]');
  await page.click('[data-k="step-s2"]');
  await page.click('[data-k="add-pt"]');
  await page.fill('#fp-name', 'Avis du service juridique');
  await page.check('#fp-lv-info');
  await page.click('[data-k="fp-ok"]');
  await page.click('[data-k="ed-publish"]');
  console.log('Bouton :', await page.textContent('[data-k="pub-ok"]'), 'désactivé =', await page.isDisabled('[data-k="pub-ok"]'));
  await page.click('[data-k="pub-ok"]');
  await page.click('[data-k="mp-use"]'); await page.click('[data-k="np-ok"]'); await page.click('[data-k="dp-open"]');
  // créer et valider la fiche de demande, passer Demande
  await page.click('[data-k="pd-d1"]'); await page.click('[data-k="pd-d1"]'); await page.click('[data-k="pd-d1"]');
  await page.click('[data-k="pp"]');
  // Étude : fournir les documents demandés
  for (const d of ['d2', 'd4']) { for (let i = 0; i < 3; i++) { const b = await page.$(`[data-k="pd-${d}"]`); if (b) await b.click(); } }
  const pBlock = await page.evaluate(() => Array.from(document.querySelectorAll('[data-k^="dec-"]')).map(b => b.textContent));
  console.log('Boutons de décision :', pBlock);
  await page.click('[data-k^="dec-p"]'); // premier : Validation de l’étude
  await page.check('#dec-0'); await page.click('[data-k="dec-ok"]');
  console.log('Après décision du point bloquant :', (await page.evaluate(() => document.querySelector('main').innerText)).split('\n').filter(Boolean).slice(0, 10).join(' | '));
  await browser.close();
})();
