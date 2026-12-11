/**
 * Mandat D-288, tranche x-t-essais (CH-379), situation 28 sur l'application construite — réserve de recette suivie par un ticket GLPI
 * repris par le profil CSV (D-284). Fichiers GLPI **fabriqués** (`tests/fixtures/mandat-x-t/`) ; aucun GLPI réel (Q12).
 *
 * Préparation (pont, comme le fait « Suivre ces réserves ») : réserve RS-1 suivie par l'action A-1, lien simple. Gestes de Claire :
 * 1. Import du premier export GLPI (profil GLPI) : le ticket 312 est rapproché de A-1 par son titre, son statut repris ; la fiche de
 *    la réserve (onglet « Recette ») nomme l'action reliée « En cours ».
 * 2. Panne (donnée manquante) : un export sans le ticket 312 ne touche pas A-1.
 * 3. Second export : ticket renommé dans GLPI puis résolu. Attendu par la situation : retrouvé par son numéro, sans doublon.
 *
 * ÉCART CONSTATÉ (étape 3, classe b) : le rapprochement par titre n'inscrit pas le numéro du ticket sur l'action créée à la main (seule
 * une provenance `import` porte une clé externe : contrat `entities.ts`, limite écrite de CONN-S1b) ; renommé, le ticket n'est plus
 * reconnu et A-3 est créée. L'essai épingle ce comportement ; il changera avec la décision (note x-t-essais).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const FIX = join(__dirname, '..', 'fixtures', 'mandat-x-t');
const GLPI = 'GLPI (export CSV d’une recherche de tickets, français ou anglais ; versions 9.5, 10 et 11)';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function importGlpi(app: ElectronApplication, page: Page, projectId: string, file: string): Promise<void> {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Projet', { exact: true }).selectOption(projectId);
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, join(FIX, file));
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByLabel('Type d’élément à importer').selectOption('action');
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await page.getByLabel('Profil d’outil', { exact: true }).selectOption({ label: GLPI });
  await page.getByRole('button', { name: 'Appliquer le profil' }).click();
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toBeVisible();
  await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
}

async function reserveSays(page: Page, text: string): Promise<void> {
  await ongletProjet(page, 'Recette');
  await page.locator('tr[data-reserve="RS-1"]').getByRole('button', { name: /RS-1 Imprimante du hall/ }).click();
  await expect(page.getByRole('dialog').getByTestId('related-items')).toContainText(text);
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
}

test('S28 : réserve suivie par un ticket GLPI repris en CSV ; statut repris ; ticket renommé : non reconnu, doublon A-3 (écart constaté, classe b, question 1 de la note)', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Recette accueil');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Recette accueil'));
    await page.getByLabel('Votre nom').fill('Claire Petit');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette accueil');
    const project = (await api<{ id: string }>(page, 'projects.create', { name: 'Accueil du public', methodKey: 'builtin.phases' })).id;
    const reserve = await api<{ id: string }>(page, 'items.create', { projectId: project, typeKey: 'reserve', title: 'Imprimante du hall non raccordée', fields: { description: 'Constatée à la recette.' } });
    const action = await api<{ id: string }>(page, 'items.create', { projectId: project, typeKey: 'action', title: 'Raccorder l’imprimante du hall', fields: { responsable: 'Marie Martin' } });
    await api(page, 'links.create', { projectId: project, fromId: action.id, toId: reserve.id, kind: 'relates' });
    type Row = { id: string; ref: string; title: string; state: string; deletedAt: string | null };
    const actions = async () => (await api<Row[]>(page, 'items.list', { projectId: project, typeKeys: ['action'] })).filter((i) => !i.deletedAt);

    // 1. Premier export : rapproché par le titre, statut repris.
    await importGlpi(app, page, project, 'glpi-s28-1.csv');
    expect((await actions()).find((i) => i.id === action.id)!.state).toBe('en_cours');
    await reserveSays(page, 'A-1 « Raccorder l’imprimante du hall » (En cours)');
    await shot(page, 'mandat-x-t-s28-reserve-ticket', { hideNotifications: true });

    // 2. Panne : ticket absent de l'export, A-1 inchangée.
    const before = (await actions()).find((i) => i.id === action.id)!;
    await importGlpi(app, page, project, 'glpi-s28-3-sans-312.csv');
    expect((await actions()).find((i) => i.id === action.id)).toEqual(before);

    // 3. Second export : ticket renommé puis résolu. Écart constaté (classe b) : non reconnu, A-3 est créée ; la réserve lit
    //    toujours A-1 « En cours ».
    await importGlpi(app, page, project, 'glpi-s28-2.csv');
    const after = await actions();
    expect(after).toHaveLength(3);
    expect(after.find((i) => i.id === action.id)!.state).toBe('en_cours');
    expect(after.find((i) => i.ref === 'A-3')).toMatchObject({ state: 'terminee' });
    await reserveSays(page, 'A-1 « Raccorder l’imprimante du hall » (En cours)');
  } finally {
    await app.close();
  }
});
