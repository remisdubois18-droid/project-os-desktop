const { chromium } = require('/home/user/project-os-desktop/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await p.goto('file://' + process.argv[2]);
  await p.click('[data-k="path-empty"]'); await p.fill('#vd-name', 'Ma méthode'); await p.click('[data-k="vd-ok"]');
  console.log('E04 frise :', (await p.evaluate(() => document.querySelector('main').innerText)).split('\n').filter(Boolean).slice(0, 12).join(' | '));
  await p.click('[data-k="ed-publish"]');
  console.log('Publier :', await p.textContent('[data-k="pub-ok"]'), '| désactivé =', await p.isDisabled('[data-k="pub-ok"]'));
  await p.click('[data-k="pub-ok"]');
  console.log('Après :', (await p.evaluate(() => document.querySelector('main').innerText)).split('\n').filter(Boolean).slice(0, 3).join(' | '));
  // E12 : archiver une version sans motif
  await p.click('[data-k="mp-arch"]');
  console.log('Fenêtre archiver :', (await p.evaluate(() => document.getElementById('modal-root').innerText)).replace(/\n+/g, ' | '));
  await p.click('[data-k="arch-ok"]');
  console.log('Après archivage sans motif :', (await p.evaluate(() => document.querySelector('main').innerText)).split('\n').filter(Boolean).slice(0, 2).join(' | '));
  // Assistant page 7 : légende
  await p.click('[data-k="side-Méthodes"]'); await p.click('[data-k="path-assistant"]');
  for (let i = 0; i < 6; i++) await p.click('[data-k="w-next"]');
  console.log('Page 7 :', (await p.evaluate(() => document.querySelector('main').innerText)).split('\n').filter(Boolean).slice(0, 14).join(' | '));
  await b.close();
})();
