/**
 * Mandat D-288, tranche x-t-essais (CH-379), S35-b (reprise de connecteur coupée en cours) sur l'application construite.
 * Connecteur simulé : tableur d'échange local (aucun outil réel). Données fictives.
 *
 * Gestes de Claire (Connecteurs, « Détail ») : analyse ; coupure pendant « Appliquer la synchronisation » (le fichier devient protégé
 * en écriture au moment où il doit être réécrit) : message, rien n'est créé, le fichier est intact, l'échec est à l'historique ;
 * protection retirée : nouvelle analyse, application : un seul objet par ligne ; rejeu à l'identique : rien de reporté, aucun doublon.
 */
import { expect, test, type Page } from '@playwright/test';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { launch, sandbox, shot } from './app';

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

test('S35-b : reprise coupée au milieu d’« Appliquer », rejeu sans doublon, rejeu à l’identique sans effet', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const sheet = join(s.root, 'suivi-prestataire.csv');
  writeFileSync(sheet, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Commander les badges'], ['', 'Réserver le monte-charge'], ['', 'Prévenir l’accueil']], ';'));
  const fileText = () => readFileSync(sheet, 'utf8').replace(/^﻿/, '');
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
    const conn = await api<{ id: string }>(page, 'connectors.create', {
      projectId: project.id,
      kind: 'spreadsheet',
      label: 'Suivi du prestataire',
      filePath: sheet,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    const items = async () => (await api<{ ref: string; title: string; deletedAt: string | null }[]>(page, 'items.list', { projectId: project.id, typeKeys: ['action'] })).filter((i) => !i.deletedAt).map((i) => [i.ref, i.title]);
    const before = fileText();

    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Détail de « Suivi du prestataire »' }).click();
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.locator('tr[data-status="create"]')).toHaveCount(3);

    // Coupure : le fichier est protégé au moment où l'application doit le réécrire (dernier pas, dans la transaction).
    chmodSync(sheet, 0o444);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'protégé en écriture' }).first()).toBeVisible();
    await shot(page, 'mandat-x-t-s35-coupure');
    expect(await items()).toEqual([]);
    expect(fileText()).toBe(before);
    const failed = await api<{ outcome: string }[]>(page, 'connectors.syncs', { connectionId: conn.id });
    expect(failed.map((x) => x.outcome)).toEqual(['failed']);

    // Rejeu : protection retirée, nouvelle analyse, application ; un seul objet par ligne, références écrites dans le fichier.
    chmodSync(sheet, 0o644);
    await expect(page.getByRole('alert').filter({ hasText: 'Fermez-le, puis relancez l’analyse. Rien n’a été modifié.' })).toBeVisible();
    await page.getByRole('button', { name: 'Relancer l’analyse' }).click();
    await expect(page.locator('tr[data-status="create"]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi du prestataire » appliquée' })).toContainText('3 lignes reportées dans le projet');
    expect(await items()).toEqual([
      ['A-1', 'Commander les badges'],
      ['A-2', 'Réserver le monte-charge'],
      ['A-3', 'Prévenir l’accueil'],
    ]);
    expect(fileText()).toBe('Référence;Titre\r\nA-1;Commander les badges\r\nA-2;Réserver le monte-charge\r\nA-3;Prévenir l’accueil\r\n');

    // Rejeu à l'identique : rien de reporté, aucun doublon.
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.locator('tr[data-status="create"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Synchronisation de « Suivi du prestataire » appliquée' })).toContainText('0 ligne reportée dans le projet');
    expect(await items()).toHaveLength(3);
  } finally {
    try {
      chmodSync(sheet, 0o644);
    } catch {
      /* fichier absent */
    }
    await app.close();
  }
});
