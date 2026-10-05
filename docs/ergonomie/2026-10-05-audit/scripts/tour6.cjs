// Partie 6 : décision (le bouton de transition se débloque-t-il avant « Enregistrer » ?), retards depuis le
// portefeuille, carte Kanban d'une action en retard.
const { launch, shot, step, log } = require('./lib.cjs');

(async () => {
  const { app, page } = await launch([1280, 800]);
  const dialog = page.getByRole('dialog');
  page.on('dialog', async (d) => {
    log('DIALOGUE_NATIF', d.type(), d.message());
    await d.dismiss();
  });
  await page.waitForTimeout(1500);
  if (!(await page.locator('.sidebar-ws-name').count())) await page.getByRole('button', { name: /Bureau Projets/ }).first().click();
  await page.locator('.sidebar-ws-name').waitFor();

  await step('décision champs remplis', async () => {
    await page.locator('.sidebar .nav-sub', { hasText: 'Déploiement' }).first().click();
    await page.getByRole('tab', { name: 'Décisions', exact: true }).click();
    await page.getByRole('button', { name: 'Choisir l’hébergement du serveur d’appels' }).click();
    await dialog.getByLabel('Décideur').fill('Directeur DSI');
    await dialog.getByLabel('Date de décision').fill('2026-10-02');
    await page.waitForTimeout(300);
    const btn = dialog.getByRole('button', { name: 'Enregistrer la décision' });
    log('Enregistrer la décision désactivé après saisie, avant Enregistrer ?', await btn.isDisabled());
    await shot(page, '57-fiche-decision-champs-remplis', { hideToasts: true });
    await dialog.getByRole('button', { name: 'Annuler' }).click();
  });

  await step('retard depuis portefeuille', async () => {
    let clicks = 0;
    await page.locator('.sidebar .nav-item', { hasText: 'Portefeuille' }).first().click();
    clicks++;
    await page.waitForTimeout(500);
    const card = page.locator('.content', { hasText: 'Éléments en retard' });
    const link = page.getByRole('button', { name: 'Déploiement de la téléphonie IP' }).first();
    log('liens projets dans la carte retard', await page.locator('text=Éléments en retard').count());
    if (await link.count()) {
      await link.click();
      clicks++;
      await page.waitForTimeout(600);
      const tab = await page.locator('[role="tab"][aria-selected="true"]').first().innerText();
      log('après clic depuis le portefeuille, onglet ouvert :', tab, 'clics', clicks);
      await shot(page, '58-retard-depuis-portefeuille', { hideToasts: true });
    }
  });

  await step('kanban retard', async () => {
    await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
    const html = await page.locator('.kanban-card[data-item-ref="A-1"]').evaluate((el) => el.outerHTML.slice(0, 700));
    log('carte kanban A-1', html);
  });

  await app.close();
})().catch((e) => {
  log('FATAL', String(e));
  process.exit(1);
});
