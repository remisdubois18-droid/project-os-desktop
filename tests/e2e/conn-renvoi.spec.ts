/**
 * Renvoi vers l'outil de bout en bout à l'écran (D-589, UC-39), contre un Jira simulé local : source lue, renvoi activé avec la
 * correspondance des statuts confirmée, aperçu ancien → nouveau sans écriture, conflit tranché, envoi, résultat ligne par ligne,
 * lecture suivante sans changement, puis désactivation. Aucun appel à un vrai site.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import { RENVOI_SOURCES, RENVOI_TOKEN, renvoiRecord, startSimulatedRenvoi } from '../helpers/simulated/rest-profiles/renvoi';
import { ensureTestVault, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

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
type Item = { id: string; rev: number; title: string };

test('renvoyer vers Jira : activer, vérifier, trancher, envoyer (UC-39)', async () => {
  const jira = await startSimulatedRenvoi('jira');
  jira.records.push(renvoiRecord('1', 'Réseau', { status: '11', due: '2026-10-01' }), renvoiRecord('2', 'Serveur', { status: '11' }));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Renvoi');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Renvoi'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Renvoi');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const src = RENVOI_SOURCES.jira;
    const c = await api<{ id: string }>(page, 'connectors.create', sourceCreateRequest({
      projectId: project.id, label: 'Tickets Jira', typeKey: 'action', kind: 'rest', url: jira.url, auth: src.auth, username: src.username, allowInsecure: true, source: src.source,
      fields: [{ target: 'title', column: 'Titre' }, { target: 'state', column: 'Statut' }, { target: 'field:echeance', column: 'Échéance' }],
      valueMappings: { state: { 'À étudier': 'a_faire', 'Livré': 'terminee' } },
    }));
    await api(page, 'connectors.setSecret', { id: c.id, secret: RENVOI_TOKEN });
    const a = await api<{ fingerprint: string }>(page, 'connectors.analyse', { id: c.id });
    await api(page, 'connectors.apply', { id: c.id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });

    // Changé dans Project OS ; « Serveur » change aussi dans l'outil : conflit.
    const items = await api<Item[]>(page, 'items.list', { projectId: project.id });
    const by = (t: string) => items.find((i) => i.title === t)!;
    await api(page, 'items.update', { id: by('Réseau').id, rev: by('Réseau').rev, title: 'Réseau du site', fields: { echeance: '2026-11-15' } });
    await api(page, 'items.update', { id: by('Serveur').id, rev: by('Serveur').rev, title: 'Serveur A' });
    jira.records[1]!.title = 'Serveur B';

    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Détail de « Tickets Jira »', exact: true }).click();
    await page.getByRole('button', { name: /^(Synchroniser|Lire)/ }).first().click();
    await expect(page.getByRole('button', { name: 'Renvoyer vers Jira…' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Activer le renvoi vers Jira…' }).click();

    // Réglages : droits dits, statuts proposés, à confirmer.
    await expect(page.getByText(/effectuer les transitions/)).toBeVisible();
    await expect(page.getByLabel('À faire', { exact: true })).toHaveValue('À étudier');
    await expect(page.getByLabel('Terminée', { exact: true })).toHaveValue('Livré');
    await expect(page.getByLabel('En cours', { exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Activer le renvoi vers Jira', exact: true }).click();

    // Aperçu : ancien → nouveau, conflit non tranché, rien d'écrit.
    const first = page.locator('[data-writeback-line]').filter({ hasText: 'Réseau du site' });
    await expect(first).toContainText('« Réseau » → « Réseau du site »');
    const second = page.locator('[data-writeback-line]').filter({ hasText: 'Serveur A' });
    await expect(second).toHaveAttribute('data-status', 'waiting');
    await expect(page.getByRole('button', { name: 'Envoyer 1 élément vers Jira' })).toBeEnabled();
    expect(jira.writes).toHaveLength(0);
    await second.getByLabel('Envoyer ma valeur').click();
    await page.getByRole('button', { name: 'Envoyer 2 éléments vers Jira' }).click();

    await expect(page.getByRole('status').filter({ hasText: '2 éléments enregistrés dans Jira' })).toBeVisible();
    await expect(page.locator('[data-writeback-result="sent"]')).toHaveCount(2);
    expect(jira.records.map((r) => [r.title, r.due])).toEqual([['Réseau du site', '2026-11-15'], ['Serveur A', null]]);

    // Retour à la lecture : rien à reprendre, et le bouton est maintenant offert.
    await page.getByRole('button', { name: 'Revenir à la lecture' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();
    await page.getByRole('button', { name: 'Renvoyer vers Jira…' }).click();
    await expect(page.getByText('Rien à renvoyer')).toBeVisible();
    await page.getByRole('button', { name: 'Régler le renvoi…' }).click();
    await page.getByRole('button', { name: 'Désactiver le renvoi' }).click();
    await expect(page.getByRole('button', { name: 'Activer le renvoi vers Jira…' })).toBeVisible();
  } finally {
    await app.close();
    await jira.close();
  }
});
