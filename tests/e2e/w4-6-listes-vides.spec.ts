/**
 * W4-6 (D-222), demande 1 de W3-1 : quand tous les projets sont clôturés ou archivés, « Mon travail » et « Projets » (filtre
 * « Actifs ») ne disent plus « Aucun projet pour l’instant » ni « Créer mon premier projet » : la personne ne croit pas avoir perdu
 * son projet. L’espace vraiment vide garde le texte d’origine. Décor par l’API : clôture et archivage d’un projet.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { appelPont as appel } from './helpers/pont';
import { fenetre } from './helpers/w3-1-ecran';
import { ACTIFS_RESTENT, AUCUN_ACTIF } from '../helpers/w4-6-textes';

async function espace(nom: string, avecProjetArchive: boolean) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app);
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  if (avecProjetArchive) {
    const projet = await appel<{ id: string }>(page, 'projects.create', { name: 'Migration terminée', methodKey: 'builtin.simple', fields: {} });
    const detail = await appel<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
    const clos = await appel<{ rev: number }>(page, 'projects.close', { id: projet.id, rev: detail.project.rev, kind: 'approved', comment: 'Fini' });
    await appel(page, 'projects.archive', { id: projet.id, rev: clos.rev });
  }
  return { app, page };
}
const aller = (page: import('@playwright/test').Page, nom: string) =>
  page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: nom, exact: true }).click();

test('W4-6 : projets tous clôturés ou archivés, « Mon travail » dit où ils sont', async () => {
  const { app, page } = await espace('Tout archivé', true);
  await aller(page, 'Mon travail');
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByText(AUCUN_ACTIF, { exact: true })).toBeVisible();
  await expect(page.getByText(ACTIFS_RESTENT, { exact: false })).toBeVisible();
  await expect(page.getByText('Aucun projet pour l’instant')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Créer un projet', exact: true })).toBeVisible();
  // Le lien mène aux projets, où le projet archivé se retrouve.
  await page.getByRole('button', { name: 'Voir mes projets clôturés ou archivés' }).click();
  await expect(page.getByRole('heading', { name: 'Projets', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Archivés', exact: true }).click();
  await expect(page.getByText('Migration terminée').first()).toBeVisible();
  await app.close();
});

test('W4-6 : « Projets », filtre « Actifs », même message quand il n’existe que des projets clôturés ou archivés', async () => {
  const { app, page } = await espace('Projets archivés', true);
  await aller(page, 'Projets');
  await expect(page.getByText(AUCUN_ACTIF, { exact: true })).toBeVisible();
  await expect(page.getByText(ACTIFS_RESTENT, { exact: false })).toBeVisible();
  await expect(page.getByText('Aucun projet pour l’instant')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Créer un projet', exact: true })).toBeVisible();
  await app.close();
});

test('W4-6 : l’espace vraiment vide garde « Aucun projet pour l’instant » et « Créer mon premier projet »', async () => {
  const { app, page } = await espace('Espace vide', false);
  for (const ecran of ['Mon travail', 'Projets']) {
    await aller(page, ecran);
    await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toBeVisible();
    await expect(page.getByText(AUCUN_ACTIF)).toHaveCount(0);
  }
  await app.close();
});
