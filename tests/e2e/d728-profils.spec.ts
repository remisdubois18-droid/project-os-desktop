/** D-728 à D-730 dans la vraie application : profil inscrit, compétences notées, profil confié à une personne depuis le plan de l'équipe. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('un profil à pourvoir porte une tâche, puis est confié à une personne qui a les compétences', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  for (const name of ['Bruno Leroy', 'Nadia Benali', 'Zoé Petit', 'Alix Moreau']) await appelPont(page, 'people.add', { name });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Liste des personnes');
  const ligne = (nom: string) => page.locator(`tr[data-person="${nom}"]`);

  await test.step('inscrire un profil et noter des compétences', async () => {
    await page.getByLabel('C’est un profil à pourvoir').check();
    await page.getByLabel('Profil à inscrire').fill('Développeur');
    await page.getByRole('button', { name: 'Inscrire dans la liste' }).click();
    await expect(ligne('Développeur').locator('[data-people="profil"]')).toHaveText('Profil à pourvoir');
    for (const [nom, mots] of [['Développeur', 'Java, SQL'], ['Nadia Benali', 'sql, java'], ['Bruno Leroy', 'SQL']] as const) {
      await page.getByRole('button', { name: `Noter les compétences de ${nom}` }).click();
      await page.getByLabel(`Compétences de ${nom}, séparées par des virgules`).fill(mots);
      await page.keyboard.press('Enter');
      await expect(ligne(nom).getByRole('button', { name: `Modifier les compétences de ${nom}` })).toBeVisible();
    }
    await expect(ligne('Nadia Benali').locator('[data-people="competences"]')).toContainText('Java, SQL');
    await page.getByLabel('Chercher un nom ou une compétence').fill('java');
    await expect(page.locator('tr[data-person]')).toHaveCount(2);
    await page.getByLabel('Chercher un nom ou une compétence').fill('');
    await lisibleClairEtSombre(page, 'liste des personnes avec un profil');
    await shot(page, 'd728-liste');
  });

  const site = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'builtin.simple', fields: {} })).id;
  const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const tache = await appelPont<{ id: string }>(page, 'items.create', { projectId: site, typeKey: 'action', title: 'Développer le formulaire', fields: { responsable: 'Développeur', debut: jour(1), echeance: jour(4) } });

  await test.step('le confier depuis le plan de l’équipe', async () => {
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Nouveau site');
    await ongletProjet(page, 'Planning', { exact: true });
    await page.getByTestId('planning-switch').getByText('Équipe', { exact: true }).click();
    const profil = page.getByRole('region', { name: 'Développeur', exact: true });
    await expect(profil.locator('[data-team="profil"]')).toHaveText('Profil à pourvoir');
    await shot(page, 'd728-plan');
    await profil.getByRole('button', { name: 'Confier « Développeur » à une personne' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Confier « Développeur » à une personne' });
    await expect(fenetre.locator('optgroup')).toHaveCount(3);
    await expect(fenetre.locator('optgroup[label="Ont toutes les compétences demandées"] option')).toHaveText(['Nadia Benali']);
    await expect(fenetre.locator('optgroup[label="En ont une partie"] option')).toHaveText(['Bruno Leroy (SQL)']);
    await lisibleClairEtSombre(page, 'confier un profil');
    await shot(page, 'd728-confier');
    await fenetre.getByLabel('Personne').selectOption({ label: 'Nadia Benali' });
    await fenetre.getByRole('button', { name: 'Confier', exact: true }).click();
    await expect(fenetre).toBeHidden();
    await expect(page.getByRole('region', { name: 'Nadia Benali', exact: true }).locator('.team-bar')).toHaveCount(1);
    await expect(profil).toHaveCount(0);
    expect((await appelPont<{ fields: Record<string, unknown> }>(page, 'items.get', { id: tache.id })).fields.responsable).toBe('Nadia Benali');
  });

  await test.step('depuis la liste : plus aucun projet ne cite le profil', async () => {
    await rubrique(nav, 'Liste des personnes');
    await ligne('Développeur').getByRole('button', { name: 'Confier « Développeur » à une personne' }).click();
    await expect(page.locator('[data-profile="nulle-part"]')).toContainText('Aucun projet ne cite ce profil');
  });
  await app.close();
});
