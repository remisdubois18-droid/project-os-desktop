/**
 * Mandat D-288, tranche x-c-connecteurs (CH-388), sur l'application construite ; tableur d'échange local (aucun outil réel).
 *
 * Gestes de Claire :
 * 1. Panne : le fichier du prestataire est protégé au moment d'« Appliquer » ; sous l'alerte, la cause est dite en mots
 *    (« Accès refusé (droits, identifiants ou fichier protégé) — durable… ») ; l'historique de la connexion dit la même cause, avec le texte exact.
 * 2. Rejeu après la panne : un seul élément par ligne.
 * 3. Fiche d'un élément repris : « Repris de Suivi du prestataire le … » et l'issue de la dernière synchronisation,
 *    sans ouvrir le journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

test('S35-a et S35-c : cause d’un échec dite en mots dans l’historique, rejeu sans doublon, provenance lisible sur la fiche', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const sheet = join(s.root, 'suivi-prestataire.csv');
  writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Commander les badges'], ['', 'Réserver le monte-charge']], ';'));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Déménagement');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Demenagement'));
    await page.getByLabel('Votre nom').fill('Claire Petit');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Déménagement');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement des services', methodKey: 'builtin.simple' });
    await api(page, 'connectors.create', {
      projectId: project.id,
      kind: 'spreadsheet',
      label: 'Suivi du prestataire',
      filePath: sheet,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    const items = async () => (await api<{ ref: string; deletedAt: string | null }[]>(page, 'items.list', { projectId: project.id, typeKeys: ['action'] })).filter((i) => !i.deletedAt);

    // 1. Panne : fichier protégé au moment de le réécrire.
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Détail de « Suivi du prestataire »' }).click();
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.locator('tr[data-status="create"]')).toHaveCount(2);
    chmodSync(sheet, 0o444);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByTestId('apply-cause')).toHaveText('Accès refusé (droits, identifiants ou fichier protégé) — durable : une action est nécessaire avant de réessayer');
    const history = page.getByRole('list', { name: 'Historique des synchronisations' });
    await expect(history.getByTestId('sync-cause')).toHaveText('Accès refusé (droits, identifiants ou fichier protégé) — durable : une action est nécessaire avant de réessayer');
    await expect(history).toContainText('Cause : Le fichier « suivi-prestataire.csv » ne peut pas être écrit');
    await shot(page, 'mandat-x-c-cause-historique', { hideNotifications: true });
    expect(await items()).toHaveLength(0);

    // 2. Rejeu : protection retirée, nouvelle analyse, application ; un seul élément par ligne.
    chmodSync(sheet, 0o644);
    await page.getByRole('button', { name: 'Relancer l’analyse' }).click();
    await expect(page.locator('tr[data-status="create"]')).toHaveCount(2);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi du prestataire » appliquée' })).toContainText('2 lignes reportées dans le projet');
    expect(await items()).toHaveLength(2);
    await expect(history.locator('> li')).toHaveCount(2);

    // 3. Fiche d'un élément repris : outil, date, dernière synchronisation.
    await page.getByRole('button', { name: 'Déménagement des services' }).first().click();
    await ongletProjet(page, 'Actions');
    await page.locator('.view-list tr[data-item-ref="A-1"]').getByText('Commander les badges').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('provenance-reprise')).toHaveText(/^Repris de Suivi du prestataire le \d{2}\/\d{2}\/\d{4}/);
    await expect(dialog.getByTestId('provenance-derniere-synchro')).toContainText('réussie');
    await expect(dialog).toContainText('Issue d’une synchronisation de connecteur : connexion « Suivi du prestataire », suivi-prestataire.csv, ligne 2');
    await shot(page, 'mandat-x-c-provenance-fiche', { hideNotifications: true });
  } finally {
    try {
      chmodSync(sheet, 0o644);
    } catch {
      /* fichier absent */
    }
    await app.close();
  }
});
