// Partie 7 : la transition de la décision se débloque-t-elle après « Enregistrer » ?
const { launch, shot, step, log } = require('./lib.cjs');
(async () => {
  const { app, page } = await launch([1280, 800]);
  const dialog = page.getByRole('dialog');
  page.on('dialog', async (d) => { log('DIALOGUE_NATIF', d.type(), d.message()); await d.dismiss(); });
  await page.waitForTimeout(1500);
  if (!(await page.locator('.sidebar-ws-name').count())) await page.getByRole('button', { name: /Bureau Projets/ }).first().click();
  await page.locator('.sidebar-ws-name').waitFor();
  await step('décision après enregistrer', async () => {
    await page.locator('.sidebar .nav-sub', { hasText: 'Déploiement' }).first().click();
    await page.getByRole('tab', { name: 'Décisions', exact: true }).click();
    await page.getByRole('button', { name: 'Choisir l’hébergement du serveur d’appels' }).click();
    await dialog.getByLabel('Décideur').fill('Directeur DSI');
    await dialog.getByLabel('Date de décision').fill('2026-10-02');
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await page.waitForTimeout(500);
    log('fiche encore ouverte après Enregistrer ?', await dialog.isVisible());
    if (!(await dialog.isVisible())) await page.getByRole('button', { name: 'Choisir l’hébergement du serveur d’appels' }).click();
    await page.waitForTimeout(300);
    log('Enregistrer la décision désactivé après enregistrement ?', await dialog.getByRole('button', { name: 'Enregistrer la décision' }).isDisabled());
    await shot(page, '57b-fiche-decision-apres-enregistrement', { hideToasts: true });
    await dialog.getByRole('button', { name: 'Annuler' }).click();
  });
  await app.close();
})().catch((e) => { log('FATAL', String(e)); process.exit(1); });
