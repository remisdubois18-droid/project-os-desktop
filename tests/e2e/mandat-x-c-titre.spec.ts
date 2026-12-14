/**
 * Mandat D-288, tranche x-c-titre (CH-393 ; D-310 Q9) — parcours court dans l'application assemblée, deux outils simulés
 * locaux (Redmine puis OpenProject ; aucun outil réel, données fictives) : Redmine a repris trois demandes, dont deux du même
 * titre, puis la connexion est retirée. Claire analyse la nouvelle connexion OpenProject : l'écran dit, sur chaque ligne,
 * le rapprochement par le titre ou le titre ambigu (ignoré par défaut) ; elle applique ; ni doublon ni perte, et l'état vient
 * d'OpenProject ; la fiche de l'élément dit « Repris de Redmine … · suivi aujourd'hui par OpenProject, numéro 1001 ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import { OPENPROJECT_API_KEY, OPENPROJECT_USER, OP_DONE, openProjectWorkPackages, startSimulatedOpenProject } from '../helpers/simulated/rest-profiles/openproject';
import { REDMINE_API_KEY, redmineIssues, startSimulatedRedmine } from '../helpers/simulated/rest-profiles/redmine';
import { ensureTestVault, launch, sandbox, shot } from './app';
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

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
type Item = { id: string; ref: string; title: string; state: string | null; deletedAt: string | null };

test('outil connecté remplacé : rapprochement par le titre montré puis appliqué, titre ambigu signalé', async () => {
  test.setTimeout(120_000);
  const redmine = await startSimulatedRedmine();
  const op = await startSimulatedOpenProject();
  redmine.issues.push(...['Commander les badges', 'Réunion de suivi', 'Réunion de suivi'].map((subject, i) => ({ ...redmineIssues(1, 41 + i)[0]!, subject })));
  op.workPackages.push({ ...openProjectWorkPackages(1, 1001, OP_DONE)[0]!, subject: 'Commander les badges' }, { ...openProjectWorkPackages(1, 1002)[0]!, subject: 'Réunion de suivi' });
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace outils');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Outils'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace outils');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const actions = async () => (await api<Item[]>(page, 'items.list', { projectId: project.id, typeKeys: ['action'] })).filter((i) => !i.deletedAt);

    // Décor : Redmine a repris ses demandes, puis la connexion est retirée (passage à OpenProject).
    const r = await api<{ id: string; rev: number }>(page, 'connectors.create', sourceCreateRequest({
      projectId: project.id, label: 'Demandes Redmine', typeKey: 'action', kind: 'rest', url: redmine.url, auth: 'bearer', allowInsecure: true,
      source: { descriptor: 'redmine-issues', version: 1, params: {} }, fields: FIELDS, valueMappings: { state: { 'À instruire': 'a_faire', 'Clôturée': 'terminee' } },
    }));
    await api(page, 'connectors.setSecret', { id: r.id, secret: REDMINE_API_KEY });
    const ra = await api<{ fingerprint: string }>(page, 'connectors.analyse', { id: r.id });
    await api(page, 'connectors.apply', { id: r.id, fingerprint: ra.fingerprint, confirmDecisionsTaken: true });
    const rc = await api<{ rev: number }>(page, 'connectors.get', { id: r.id });
    await api(page, 'connectors.archive', { id: r.id, rev: rc.rev, reason: 'Passage à OpenProject' });
    const before = await actions();
    expect(before).toHaveLength(3);
    const badges = before.find((i) => i.title === 'Commander les badges')!;
    const o = await api<{ id: string }>(page, 'connectors.create', sourceCreateRequest({
      projectId: project.id, label: 'Lots OpenProject', typeKey: 'action', kind: 'rest', url: op.url, auth: 'basic', username: OPENPROJECT_USER, allowInsecure: true,
      source: { descriptor: 'openproject-work-packages', version: 1, params: {} }, fields: FIELDS, valueMappings: { state: { 'À instruire': 'a_faire', 'Clôturé': 'terminee' } },
    }));
    await api(page, 'connectors.setSecret', { id: o.id, secret: OPENPROJECT_API_KEY });

    // Claire ouvre la nouvelle connexion et analyse le premier échange.
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Détail de « Lots OpenProject »' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Lots OpenProject »' })).toBeVisible();
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.getByText(new RegExp(`ligne rapprochée de ${badges.ref} \\(« Commander les badges ».*\\) par son titre`))).toBeVisible();
    await expect(page.getByText(/2 objets repris d’un outil portent déjà ce titre \(A-\d, A-\d\) : aucun rapprochement proposé/)).toBeVisible();
    await shot(page, 'x-c-titre-01-premier-echange');
    await page.getByRole('button', { name: 'Appliquer la synchronisation' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'appliquée' })).toBeVisible();

    // Ni perte : l'élément repris de Redmine est le même, son état vient d'OpenProject ; ni doublon pour lui.
    const after = await actions();
    expect(after.filter((i) => i.title === 'Commander les badges')).toEqual([expect.objectContaining({ id: badges.id, state: 'terminee' })]);
    // Titre ambigu : rien n'a été rapproché au hasard ni créé (ligne ignorée par défaut).
    expect(after.filter((i) => i.title === 'Réunion de suivi')).toHaveLength(2);
    expect(after).toHaveLength(3);
    expect(new Set([...redmine.log, ...op.log].map((l) => l.method))).toEqual(new Set(['GET']));

    // Fiche de l'élément retrouvé : reprise d'origine gardée, et l'outil qui le suit aujourd'hui avec son numéro.
    await page.getByRole('button', { name: 'Intranet' }).first().click();
    await ongletProjet(page, 'Actions');
    await page.locator(`.view-list tr[data-item-ref="${badges.ref}"]`).getByText('Commander les badges').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('provenance-reprise')).toHaveText(/^Repris de Redmine : demandes le \d{2}\/\d{2}\/\d{4}.* · suivi aujourd’hui par OpenProject : lots de travaux, numéro 1001$/);
    await shot(page, 'x-c-titre-02-fiche-suivi');
  } finally {
    await app.close();
    await redmine.close();
    await op.close();
  }
});
