/** D-594 — dans l'application assemblée : visas attendus dits dans la liste, puis mêmes relecteurs sur la nouvelle version. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('retrouver les visas attendus, faire viser la version suivante', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  const create = (title: string) => api<{ item: { id: string }; versions: { id: string }[] }>(page, 'documents.createPage', { projectId, typeKey: 'document', title });
  await create('Annexe');
  const doc = await create('Cadrage');
  const documentId = doc.item.id;
  await api(page, 'docReview.open', { documentId, versionId: doc.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Alix' }, { accountId: null, name: 'Sacha' }], dueOn: '2026-01-15' });
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [{ kind: 'text', text: 'Suite' }] });

  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  const rows = page.locator('.documents-row');
  await expect(rows).toHaveCount(2);
  await page.getByLabel('Statut', { exact: true }).selectOption({ label: 'Visas attendus' });
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Visas : 0 sur 2, en retard (15/01/2026)');
  await rows.click();
  await shot(page, 'd594-liste');

  await page.getByRole('button', { name: 'Fiche et statut' }).click();
  const panel = page.getByTestId('visa-panel');
  await panel.getByRole('button', { name: 'Faire viser la version 2 par les mêmes relecteurs' }).click();
  await panel.scrollIntoViewIfNeeded();
  await shot(page, 'd594-reconduire');
  await panel.getByRole('button', { name: 'Demander ces visas' }).click();
  await expect(panel).toContainText('Circuits précédents (1)');
  await expect(panel.getByTestId('visa-renew')).toHaveCount(0);
  const { circuits } = await api<{ circuits: { version: number; state: string }[] }>(page, 'docReview.list', { documentId });
  expect(circuits.map((c) => [c.version, c.state])).toEqual([[2, 'open'], [1, 'closed']]);

  // D-610 : un circuit où chacun donne son visa à son tour.
  await panel.getByRole('button', { name: 'Clore le circuit' }).click();
  await panel.getByTestId('visa-end-submit').click();
  await panel.getByRole('button', { name: 'Ouvrir un circuit de visa' }).click();
  for (const name of ['Sacha', 'Alix']) {
    await panel.getByLabel('Relecteur', { exact: false }).first().fill(name);
    await panel.getByRole('button', { name: 'Ajouter ce relecteur' }).click();
  }
  await panel.getByLabel('L’un après l’autre, dans cet ordre').check();
  await panel.getByRole('button', { name: 'Consulter Alix plus tôt' }).click();
  await panel.getByTestId('visa-open-named').scrollIntoViewIfNeeded();
  await shot(page, 'd610-ouvrir');
  await panel.getByRole('button', { name: 'Ouvrir le circuit' }).click();
  await expect(panel).toContainText('Alix : visa attendu');
  await expect(panel).toContainText('Sacha : visa attendu après Alix');
  await expect(panel.getByRole('button', { name: /^Inscrire le visa reçu\s: / })).toHaveCount(1);
  await shot(page, 'd610-tour');
  await app.close();
});
