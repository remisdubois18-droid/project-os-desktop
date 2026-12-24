/**
 * « Synchroniser » cliqué de nouveau sur la même connexion (UC-39, connecteurs-10), dans l'application assemblée : l'analyse est
 * refaite ; les choix des lignes inchangées sont gardés, ceux des lignes changées sont à refaire et l'écran le dit. Même geste
 * dans l'onglet du projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConnectorAnalysis } from '../../src/core/contracts/api/connectors';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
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

test('« Synchroniser » cliqué de nouveau : analyse refaite, choix des lignes inchangées gardés', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi.csv');
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace analyse');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Analyse'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace analyse');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const known = await api<{ ref: string; title: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: {} });
    const write = (...titles: string[]) => writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], [known.ref, known.title], ...titles.map((t) => ['', t])], ';'));
    write();
    const c = await api<{ id: string }>(page, 'connectors.create', {
      projectId: project.id,
      kind: 'spreadsheet',
      label: 'Suivi partagé',
      filePath: file,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    const first = await api<ConnectorAnalysis>(page, 'connectors.analyse', { id: c.id });
    await api(page, 'connectors.apply', { id: c.id, fingerprint: first.fingerprint, choices: {} });

    // Deux lignes nouvelles, ignorées toutes les deux.
    write('Former les agents', 'Publier la note');
    await rubrique(page, 'Connecteurs');
    const synchronise = page.getByRole('button', { name: 'Synchroniser « Suivi partagé »' });
    await synchronise.click();
    const decision = (title: string) => page.getByLabel(`Décision pour « ${title} »`);
    const row = (line: number) => page.locator(`tr[data-row="ligne-${line}"]`);
    for (const [line, title] of [[3, 'Former les agents'], [4, 'Publier la note']] as const) {
      await expect(row(line)).toHaveAttribute('data-status', 'create');
      await decision(title).selectOption('skip');
      await expect(row(line)).toHaveAttribute('data-status', 'skip');
    }

    // Le fichier change hors de Project OS, puis « Synchroniser » de nouveau.
    write('Former les agents', 'Publier la note de cadrage');
    await synchronise.click();
    await expect(decision('Publier la note de cadrage')).toHaveValue('create');
    await expect(decision('Former les agents')).toHaveValue('skip');
    await expect(row(3)).toHaveAttribute('data-status', 'skip');
    await expect(page.locator('[data-sync-redo]')).toHaveText('1 choix à refaire : la ligne a changé depuis l’analyse précédente. Les autres choix sont gardés.');
    await shot(page, 'connecteurs-10-choix-a-refaire');

    // Rien n'a changé : plus rien à refaire, les choix restent.
    await decision('Publier la note de cadrage').selectOption('skip');
    await expect(row(4)).toHaveAttribute('data-status', 'skip');
    await synchronise.click();
    await expect(decision('Publier la note de cadrage')).toHaveValue('skip');
    await expect(row(4)).toHaveAttribute('data-status', 'skip');
    await expect(page.locator('[data-sync-redo]')).toHaveCount(0);

    // Onglet du projet : même geste.
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Connecteurs');
    const again = page.locator('li[data-connection="Suivi partagé"]').getByRole('button', { name: 'Synchroniser', exact: true });
    await again.click();
    await expect(decision('Publier la note de cadrage')).toBeVisible();
    write('Former les agents', 'Publier la note de cadrage', 'Ouvrir le service');
    await again.click();
    await expect(decision('Ouvrir le service')).toHaveValue('create');
  } finally {
    await app.close();
  }
});
