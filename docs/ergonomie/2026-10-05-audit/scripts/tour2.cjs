// Partie 2 : tous les écrans de l'espace (barre latérale), hauteur de chaque écran, focus clavier.
const { launch, shot, step, log } = require('./lib.cjs');

(async () => {
  const { app, page } = await launch([1280, 800]);
  await page.locator('.sidebar-ws-name').waitFor();
  const items = await page.locator('.sidebar .nav-item').allInnerTexts();
  let n = 40;
  for (const label of items) {
    await step(`section ${label}`, async () => {
      await page.locator('.sidebar .nav-item', { hasText: label }).first().click();
      await page.waitForTimeout(700);
      const slug = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
      await page.evaluate(() => document.querySelector('.content')?.scrollTo(0, 0));
      await shot(page, `${n}-section-${slug}`, { hideToasts: true });
      const metrics = await page.evaluate(() => {
        const c = document.querySelector('.content');
        const btns = c ? c.querySelectorAll('button').length : 0;
        const inputs = c ? c.querySelectorAll('input,select,textarea').length : 0;
        const words = c ? c.innerText.split(/\s+/).filter(Boolean).length : 0;
        const h = c ? c.scrollHeight : 0;
        return { h, btns, inputs, words };
      });
      log('MESURE', label, metrics);
      n++;
    });
  }

  await step('focus clavier', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Projets' }).first().click();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await shot(page, '60-focus-clavier-barre-laterale');
  });

  await app.close();
})().catch((e) => {
  log('FATAL', String(e));
  process.exit(1);
});
