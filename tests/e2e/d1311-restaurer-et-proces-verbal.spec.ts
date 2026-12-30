/**
 * D-1311 et D-1312, par l'écran, dans l'application assemblée.
 * 1. Une sauvegarde restaurée depuis les Paramètres s'ouvre : le mot de passe est demandé dans la fenêtre, l'espace en cours reste ouvert tant
 *    que ce mot de passe manque ou se trompe.
 * 2. Le bouton « Procès-verbal » d'une campagne, sur la méthode par phases fournie : l'échec, l'anomalie et la réserve sont dans le document,
 *    la décision et les signataires écrits dans la fenêtre aussi.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot, type Sandbox } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const PW = 'essai-chiffrement';

/** Espace créé à l'écran, sans mémoriser le mot de passe : la restauration devra le demander. */
async function creer(s: Sandbox, nom: string) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill(PW);
  await page.locator('#ws-password2').fill(PW);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  return { app, page };
}

test('restaurer depuis les Paramètres ouvre l’espace restauré, sans quitter l’espace en cours avant le bon mot de passe', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await creer(s, 'Bureau');
  try {
    await appelPont(page, 'projects.create', { name: 'Projet sauvegardé', methodKey: 'builtin.simple' });
    const fichier = join(s.root, 'bureau.posbackup');
    await appelPont(page, 'backup.create', { destination: fichier, password: 'mot-de-passe-sauvegarde' });
    await appelPont(page, 'projects.create', { name: 'Projet d’après', methodKey: 'builtin.simple' });

    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await fenetre.getByLabel('Fichier de sauvegarde').fill(fichier);
    await fenetre.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await fenetre.locator('input[type="password"]').fill('mot-de-passe-sauvegarde');
    await fenetre.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await fenetre.getByLabel('Dossier du nouvel Espace de travail').fill(join(s.workspaces, 'Bureau restauré'));
    await fenetre.getByRole('button', { name: 'Restaurer', exact: true }).click();

    const fini = page.getByRole('dialog', { name: 'Espace de travail restauré' });
    const ouvrir = fini.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' });
    await ouvrir.click();
    // Le mot de passe est demandé ici même ; derrière, l'espace en cours est toujours ouvert.
    const motDePasse = fini.getByLabel('Mot de passe de l’Espace de travail');
    await expect(motDePasse).toBeFocused();
    await expect(ouvrir).toBeDisabled();
    expect((await appelPont<{ name: string }>(page, 'workspace.current')).name).toBe('Bureau');
    await motDePasse.fill('un-autre-mot-de-passe');
    await page.keyboard.press('Enter');
    await expect(fini.locator('.banner-error')).toBeVisible();
    expect((await appelPont<{ name: string }>(page, 'workspace.current')).name).toBe('Bureau');
    await shot(page, 'd1311-01-mot-de-passe');

    await motDePasse.fill(PW);
    await page.keyboard.press('Enter');
    await expect(fini).toHaveCount(0);
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau (copie)');
    expect((await appelPont<{ name: string }[]>(page, 'projects.list', {})).map((p) => p.name)).toEqual(['Projet sauvegardé']);
  } finally {
    await app.close();
  }
});

test('procès-verbal d’une campagne : l’échec, l’anomalie, la réserve et la décision écrite sont dans le document', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await creer(s, 'Recette');
  try {
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Portail fictif', methodKey: 'builtin.phases' })).id;
    const mk = (typeKey: string, title: string, fields: Record<string, string> = {}) => appelPont<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey, title, fields });
    const campagne = await mk('campagne', 'Campagne du portail');
    const cas = await mk('cas_de_test', 'Se connecter');
    const execution = await mk('execution', 'Connexion refusée', { cas_de_test: cas.id, campagne: campagne.id, resultat_obtenu: 'Le mot de passe est refusé.' });
    await appelPont(page, 'items.transition', { id: execution.id, rev: execution.rev, to: 'en_echec' });
    await mk('anomalie', 'Message d’erreur vide', { execution: execution.id });
    await mk('reserve', 'Page d’accueil à corriger', { campagne: campagne.id });

    await ouvrirProjet(page, 'Portail fictif');
    await ongletProjet(page, 'Recette');
    await page.locator('[data-quality="onglet"]').getByRole('button', { name: /^Procès-verbal de la campagne/ }).click();
    const fenetre = page.getByRole('dialog', { name: 'Générer un document' });
    const aEcrire = fenetre.locator('[data-generate-written]');
    await expect(aEcrire).toBeVisible({ timeout: 30_000 });
    await aEcrire.getByLabel('Version recettée').fill('2.4');
    await aEcrire.getByLabel('Signataires').fill('Camille Test, Nadia Leroy');
    await aEcrire.getByLabel('Date de la décision').fill('2031-10-31');
    await shot(page, 'd1312-01-a-ecrire');
    await fenetre.getByRole('button', { name: 'Générer', exact: true }).click();
    await expect(fenetre).toBeHidden({ timeout: 30_000 });

    const [document] = await appelPont<{ item: { id: string } }[]>(page, 'documents.list', { projectId });
    const texte = (await appelPont<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: document!.item.id })).paragraphs.join('\n');
    expect(texte).toMatch(/Connexion refusée[\s\S]*En échec/);
    for (const dit of ['Message d’erreur vide', 'Page d’accueil à corriger', '2.4', 'Camille Test, Nadia Leroy', '31/10/2031']) expect(texte, dit).toContain(dit);
    expect(texte).not.toContain('Aucun élément');
    // La décision n'a pas été écrite : le document le dit, l'application n'en propose aucune.
    expect(texte).toContain('À rédiger');
  } finally {
    await app.close();
  }
});
