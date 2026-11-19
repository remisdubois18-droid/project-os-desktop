/**
 * BAO-13 — parcours réel sur le produit construit : les sept modèles fournis sont visibles, l'aperçu de la note de
 * cadrage, « Ajouter à mes modèles », « Choisir la méthode », correspondances, génération dans un projet : version 1 et
 * compte rendu qui signale les valeurs absentes.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';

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

test('modèles de livrables : sept modèles, aperçu, ajout, méthode, génération avec valeurs absentes signalées', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace livrables');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace livrables'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace livrables');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet livrables', methodKey: 'test.documents' });

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const lib = page.locator('.documents-library');
  await expect(lib.locator('[data-library]')).toHaveCount(7);
  for (const n of ['Note de cadrage', 'Fiche projet', 'Procès-verbal de recette', 'Bilan de projet']) await expect(lib.getByRole('button', { name: `Aperçu de ${n} (modèle générique)` })).toBeVisible();

  await lib.getByRole('button', { name: 'Aperçu de Note de cadrage (modèle générique)' }).click();
  await expect(dialog.locator('.documents-preview')).toContainText('Besoin et objectifs');
  await expect(dialog.locator('.documents-preview')).toContainText('Critères de réussite');
  await dialog.getByRole('button', { name: 'Ajouter à mes modèles' }).click();
  await expect(dialog).toBeHidden();

  const tpl = page.locator('.documents-template[data-template="Note de cadrage (modèle générique)"]');
  await expect(tpl.locator('.documents-header')).toContainText('Bibliothèque générique (generique.note_cadrage v1)');
  await tpl.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode de test documentaire (1.0.0)' });
  await tpl.getByRole('button', { name: 'Choisir la méthode', exact: true }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Note · méthode Méthode de test documentaire');

  // Correspondances (par l'API, comme les autres parcours documentaires), publication, génération.
  type Detail = { id: string; versions: { id: string; slots: { slot: string; kind: string; columns?: string[] }[] }[] };
  const found = (await api<{ id: string; name: string }[]>(page, 'documents.listTemplates', {})).find((x) => x.name.startsWith('Note de cadrage'))!;
  const t = await api<Detail>(page, 'documents.getTemplate', { templateId: found.id });
  const v = t.versions[0]!;
  const bindings = v.slots.map((x) =>
    x.kind === 'list'
      ? { slot: x.slot, kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: x.columns!.map((c) => ({ column: c, source: c === 'ref' ? 'ref' : c === 'statut' ? 'state' : c === 'titre' ? 'title' : `fields.${c}`, label: c })) }
      : x.slot === 'nom'
        ? { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' }
        : { slot: x.slot, kind: 'scalar', source: 'doc.fields.redacteur', label: 'Note — Rédacteur' },
  );
  await api(page, 'documents.setBindings', { versionId: v.id, bindings });
  await api(page, 'documents.publishTemplateVersion', { versionId: v.id });
  const g = await api<{ version: { version: number }; report: { missing: { slot: string }[] } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Note de cadrage du projet' });
  expect(g.version.version).toBe(1);
  expect(g.report.missing.length).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Projet livrables' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await expect(page.locator('.documents-row').first()).toContainText('Note de cadrage du projet');
  await app.close();
});
