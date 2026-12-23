/**
 * Écart EC-26 : une capacité saisie en jours par semaine n'est ni appliquée ni convertie quand la méthode du projet
 * passe en heures par mois ; l'onglet « Charge » la signale, et une nouvelle saisie est mémorisée dans l'unité actuelle.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { setPersonCapacity } from './helpers/capacite';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

type Draft = { key: string; version: string; definition: MethodDefinition };

test('capacité saisie dans une autre unité : signalée, non appliquée, ressaisie dans l’unité de la méthode (EC-26)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Capacités');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Capacités'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Capacités');

  // Méthode de test (configuration de charge d'exemple : j par semaine), projet, action d'Alice, capacité de 5 j.
  const v1 = await api<Draft>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.charge', name: 'Méthode de test charge' });
  await api(page, 'methods.updateDraft', { key: v1.key, version: v1.version, definition: withRecommendedFinance(v1.definition) });
  await api(page, 'methods.publish', { key: v1.key, version: v1.version });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet chargé', methodKey: 'test.charge' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Analyse', fields: { responsable: 'Alice', charge: 4, echeance: '2026-10-06' } });
  await setPersonCapacity(page, 'Alice', 5);

  // Version 1.1.0 : la charge se compte en heures par mois ; le projet y migre explicitement.
  const v2 = await api<Draft>(page, 'methods.createDraft', { from: { key: 'test.charge', version: '1.0.0' } });
  const definition = structuredClone(v2.definition);
  const finance = definition.modules!.finance as { workload: { unit: string; period: string } };
  finance.workload = { ...finance.workload, unit: 'h', period: 'month' };
  await api(page, 'methods.updateDraft', { key: v2.key, version: v2.version, definition });
  await api(page, 'methods.publish', { key: v2.key, version: v2.version });
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: project.id });
  await api(page, 'projects.migrate', { id: project.id, rev: detail.project.rev, toVersion: v2.version });

  await ouvrirProjet(page, 'Projet chargé');
  await ongletProjet(page, 'Charge', { exact: true });
  const ignored = page.locator('[data-finance="capacites-ignorees"]');
  await expect(ignored).toContainText('Capacités non appliquées');
  await expect(ignored.locator('li[data-resource="Alice"]')).toHaveText('Alice : 5 j par semaine');
  const alice = page.locator('tr[data-resource="Alice"]');
  await expect(alice.getByLabel('Capacité de Alice (h par mois, pour tous les projets)')).toHaveValue('');

  // Nouvelle saisie dans l'unité de la méthode : appliquée, le signalement disparaît.
  await alice.getByLabel('Capacité de Alice (h par mois, pour tous les projets)').fill('120');
  await alice.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(ignored).toHaveCount(0);
  await expect(alice.getByLabel('Capacité de Alice (h par mois, pour tous les projets)')).toHaveValue('120');
  await app.close();
});
