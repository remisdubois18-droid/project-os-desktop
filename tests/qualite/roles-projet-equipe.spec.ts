/**
 * Chantier Q — rôles de projet (UC-09, ADR-R7 du chantier R) dans un espace d'équipe à deux postes et un point réel
 * (UC-42) : l'attribution d'un rôle faite sur un poste arrive sur l'autre après synchronisation (stockage choisi par R :
 * colonne de `projects`), dans les deux sens, affichée dans « Phases et jalons » et tracée au nom de son auteur ; un
 * compte observateur ne peut pas attribuer. Même prérequis que `equipe-deux-instances.spec.ts` (trousseau).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { BOOT, api, apiRaw, createWorkspace, launchAvecCoffre, nav, sandbox, startPoint, choisirCompte, donnerLeDroitDInviter } from './aides';
import { ongletProjet } from '../e2e/helpers/onglets-projet';
import { archiveInitiale } from '../e2e/helpers/archive-initiale';

function methodeARoles(): MethodDefinition {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'qualite.roles',
    version: '1.0.0',
    name: 'Méthode à rôles (essai Q)',
    projectRoles: [
      { key: 'chef', label: 'Chef de projet' },
      { key: 'sponsor', label: 'Sponsor' },
    ],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, ownerRole: 'chef', exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' } } : p)),
  };
}

type Overview = { rev: number; roles?: { key: string; person: string | null; accountId: string | null }[] };
const role = (o: Overview, key: string) => o.roles?.find((r) => r.key === key);

/** Espace d'équipe à deux postes ; `corps` reçoit les pages, le projet et les comptes. */
async function deuxPostes(corps: (c: { pa: Page; pb: Page; project: { id: string }; lou: { id: string }; obs: { id: string } }) => Promise<void>): Promise<void> {
  const sA = sandbox();
  const sB = sandbox();
  const pointDir = join(sA.root, '..', `${basename(sA.root)}-point`);
  mkdirSync(pointDir, { recursive: true });
  let point: Awaited<ReturnType<typeof startPoint>> | null = null;
  const A = await launchAvecCoffre(sA);
  const B = await launchAvecCoffre(sB).catch(async (e: unknown) => {
    await A.close();
    throw e;
  });
  try {
    const pa = A.page;
    const pb = B.page;
    await createWorkspace(pa, sA, 'Équipe rôles', 'Camille');
    await api(pa, 'methods.importDefinition', { definition: methodeARoles() });
    const project = await api<{ id: string }>(pa, 'projects.create', { name: 'Projet à rôles', methodKey: 'qualite.roles', methodVersion: '1.0.0' });
    const camille = (await api<{ currentAccount: { id: string } }>(pa, 'access.enableTeam', { confirm: true })).currentAccount;
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const obs = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Obs' });
    const rw = await api<{ id: string }>(pa, 'access.createRole', { name: 'Responsable', fromPreset: 'responsable-projet' });
    const ro = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture', fromPreset: 'observateur' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: project.id } });
    await api(pa, 'access.assign', { accountId: obs.id, roleId: ro.id, scope: { kind: 'project', projectId: project.id } });
    await donnerLeDroitDInviter(pa, lou.id);
    const archive = join(pointDir, 'etat-initial.zip');
    await archiveInitiale(pa, archive);
    point = await startPoint(pointDir, archive);
    await api(pa, 'sync.configure', { url: point.url, profile: 'poste' });
    const stored = await apiRaw(pa, 'sync.setToken', { token: (await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    test.skip(!stored.ok && stored.code === 'UNSUPPORTED', `coffre du poste indisponible (${stored.message}) : lancer par tests/qualite/avec-trousseau.sh`);
    await api(pa, 'sync.register', undefined);
    const tokLou = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
    await api(pb, 'sync.join', { url: point.url, profile: 'poste', token: tokLou.token, directory: join(sB.workspaces, 'Équipe rôles') });
    await choisirCompte(pb, lou.id);
    await pb.reload();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe rôles');

    await corps({ pa, pb, project, lou, obs });
  } finally {
    await A.close();
    await B.close();
    await point?.stop();
  }
}

test('rôles de projet : attribution faite sur un poste (administrateur), reçue et affichée sur l’autre', async () => {
  test.setTimeout(300_000);
  await deuxPostes(async ({ pa, pb, project, lou }) => {
    // 1. A attribue « Sponsor » (avec le compte de Lou) ; B le reçoit.
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand', accountId: lou.id });
    const runA = await api<{ ok: boolean; sent: number }>(pa, 'sync.syncNow', undefined);
    const runB = await api<{ ok: boolean; received: number; receivedFailed: number }>(pb, 'sync.syncNow', undefined);
    console.log('Rôle A → B :', JSON.stringify({ runA, runB }));
    expect(runA).toMatchObject({ ok: true, sent: 1 });
    expect(runB).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    expect(role(await api<Overview>(pb, 'phases.overview', { projectId: project.id }), 'sponsor')).toMatchObject({ person: 'Dominique Durand', accountId: lou.id });
    // Affiché sur B dans « Phases et jalons ».
    await nav(pb).getByRole('button', { name: 'Projets', exact: true }).click();
    await pb.getByRole('button', { name: 'Projet à rôles' }).first().click();
    await ongletProjet(pb, 'Étapes et jalons');
    await expect(pb.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');

  });
});

// QA-06 (corrigée par K, LK9, assemblage `cde9ca3` ; marque retirée) : `phases.assignRole` était absente du catalogue des droits (règle par défaut : portée « espace », permission
// explicite) : un responsable de projet ne peut pas attribuer les rôles de son projet ; seul un administrateur le peut.
test('QA-06 rôles de projet : un responsable du projet attribue un rôle (écran), l’autre poste le reçoit ; observateur refusé', async () => {
  test.setTimeout(300_000);
  await deuxPostes(async ({ pa, pb, project, lou, obs }) => {
    await nav(pb).getByRole('button', { name: 'Projets', exact: true }).click();
    await pb.getByRole('button', { name: 'Projet à rôles' }).first().click();
    await ongletProjet(pb, 'Étapes et jalons');
    // 2. B (Lou, responsable du projet) attribue « Chef de projet » par l'écran ; A le reçoit, tracé au nom de Lou.
    await pb.getByLabel('Personne du rôle « Chef de projet »').fill('Lou Martin');
    await pb.locator('[data-phases="roles"] tr[data-role="chef"]').getByRole('button', { name: 'Enregistrer' }).click();
    await expect(pb.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (Lou Martin)');
    expect(await api<{ ok: boolean; sent: number; refused: number }>(pb, 'sync.syncNow', undefined)).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await api<{ ok: boolean; received: number }>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });
    expect(role(await api<Overview>(pa, 'phases.overview', { projectId: project.id }), 'chef')).toMatchObject({ person: 'Lou Martin' });
    const hist = await api<{ actorName: string; data?: { summary?: string } }[]>(pa, 'history.list', { projectId: project.id, limit: 50 });
    const trace = hist.find((h) => JSON.stringify(h).includes('Lou Martin'));
    console.log('Trace sur A :', JSON.stringify(trace));
    expect(trace?.actorName).toBe('Lou');

    // 3. Observateur (Obs) sur B : attribution refusée, rien n'est écrit ni envoyé.
    await choisirCompte(pb, obs.id);
    expect(await apiRaw(pb, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Obs' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(role(await api<Overview>(pb, 'phases.overview', { projectId: project.id }), 'chef')).toMatchObject({ person: 'Lou Martin' });
    await choisirCompte(pb, lou.id);
  });
});
