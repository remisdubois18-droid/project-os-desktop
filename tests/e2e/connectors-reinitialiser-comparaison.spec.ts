/**
 * « Réinitialiser la comparaison » de bout en bout (UC-39 ; CF-FINALISATION, tranche T1 = CF-Tb de la fiche
 * `connecteurs-familles` §3.5), contre un Redmine simulé local (aucune clé réelle) : source appliquée, titre changé dans
 * Project OS, puis coffre du poste remplacé par un coffre neuf (déclaration retirée, nouveau coffre créé : la clé de
 * comparaison n'y est plus) ; l'analyse est refusée et l'écran propose la sortie ; le premier geste ne fait que demander la
 * confirmation (rien n'est changé), la confirmation réinitialise ; la nouvelle analyse montre un seul conflit, sur le titre
 * qui diffère, arbitré « source » puis appliqué ; la relance ne trouve plus rien. Rien n'est jamais écrit dans l'outil.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import { REDMINE_API_KEY, redmineIssues, startSimulatedRedmine } from '../helpers/simulated/rest-profiles/redmine';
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

test('réinitialiser la comparaison d’une source Redmine après un coffre remplacé (UC-39)', async () => {
  const redmine = await startSimulatedRedmine();
  redmine.issues.push(...redmineIssues(3));
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace sources');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Sources'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sources');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const conn = await api<{ id: string; rev: number }>(
      page,
      'connectors.create',
      sourceCreateRequest({
        projectId: project.id,
        label: 'Demandes Redmine',
        typeKey: 'action',
        kind: 'rest',
        url: redmine.url,
        auth: 'bearer',
        source: { descriptor: 'redmine-issues', version: 1, params: {} },
        fields: [{ target: 'title', column: 'Titre' }],
      }),
    );
    await api(page, 'connectors.setSecret', { id: conn.id, secret: REDMINE_API_KEY });

    // Première synchronisation, appliquée à l'écran.
    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Synchroniser « Demandes Redmine »' }).click();
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    const items = await api<{ id: string; rev: number; title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(items.map((i) => i.title).sort()).toEqual(['Demande 1', 'Demande 2', 'Demande 3']);
    const first = items.find((i) => i.title === 'Demande 1')!;
    await api(page, 'items.update', { id: first.id, rev: first.rev, title: 'Demande 1 reformulée dans Project OS' });
    await page.getByRole('button', { name: 'Fermer', exact: true }).click();

    // Coffre du poste remplacé : déclaration retirée, coffre neuf (la clé de comparaison n'y est plus) ; jeton ressaisi.
    await api(page, 'vault.forget', undefined);
    const status = await api<{ status: string }>(page, 'vault.status', undefined);
    // Sous Windows, le coffre du système (« os-keyring ») reste disponible après le retrait : le coffre neuf de
    // l'application le remplace de même (recette Windows du 2026-12-16).
    if (status.status === 'none' || status.status === 'os-keyring') await api(page, 'vault.create', { path: join(s.root, 'coffre-neuf.posvault'), password: 'mot-de-passe-coffre-neuf-QA-T1' });
    await api(page, 'connectors.setSecret', { id: conn.id, secret: REDMINE_API_KEY });

    // Analyse refusée, sortie proposée.
    await page.getByRole('button', { name: 'Synchroniser « Demandes Redmine »' }).click();
    await expect(page.getByText('L’analyse n’a pas pu être faite')).toBeVisible();
    await expect(page.getByText(/Clé de comparaison absente sur ce poste/)).toBeVisible();
    await page.getByRole('button', { name: 'Réinitialiser la comparaison de cette connexion…' }).click();

    // Premier geste : confirmation demandée, rien n'est changé.
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Aucun lien n’est supprimé et aucun objet n’est modifié');
    const revBefore = (await api<{ rev: number }>(page, 'connectors.get', { id: conn.id })).rev;
    await page.waitForTimeout(300); // attente voulue : vérification négative : le premier geste ne change rien
    expect((await api<{ rev: number }>(page, 'connectors.get', { id: conn.id })).rev).toBe(revBefore);
    await dialog.getByRole('button', { name: 'Confirmer la réinitialisation' }).click();

    // Réinitialisée : nouvelle analyse, un seul conflit (le titre qui diffère), aucune création, rien d'écrit.
    await expect(page.getByRole('status').filter({ hasText: 'Comparaison réinitialisée : 3 liens à comparer de nouveau' })).toBeVisible();
    expect((await api<{ rev: number }>(page, 'connectors.get', { id: conn.id })).rev).toBe(revBefore + 1);
    await expect(page.locator('tr[data-status="conflict"]')).toHaveCount(1);
    await expect(page.locator('tr[data-status="create"]')).toHaveCount(0);
    expect((await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title).sort()).toEqual(['Demande 1 reformulée dans Project OS', 'Demande 2', 'Demande 3']);

    // Arbitrage « source », application, relance.
    await page.getByRole('radio', { name: 'Prendre la valeur de la source' }).check();
    await expect(page.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeEnabled();
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();
    expect((await api<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title).sort()).toEqual(['Demande 1', 'Demande 2', 'Demande 3']);
    await page.getByRole('button', { name: 'Nouvelle analyse' }).click();
    await expect(page.getByText('Rien à synchroniser').first()).toBeVisible();
    expect(new Set(redmine.log.map((l) => l.method))).toEqual(new Set(['GET']));
  } finally {
    await app.close();
    await redmine.close();
  }
});
