/**
 * UC-09, ADR-R7 (lot R7 du chantier R) : rôles de projet attribués dans un projet (`phases.assignRole`), visibles dans
 * `phases.overview` ; information seulement : une décision de jalon prise par une autre personne que le décideur
 * attendu est acceptée et tracée ; un rôle retiré d'une nouvelle version garde son attribution.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

function method(version: string, withSponsor = true): MethodDefinition {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'exemple.roles',
    version,
    name: 'Méthode à rôles (exemple)',
    projectRoles: [{ key: 'chef', label: 'Chef de projet' }, ...(withSponsor ? [{ key: 'sponsor', label: 'Sponsor' }] : [])],
    phases: d.phases.map((p, i) =>
      i === 0 ? { ...p, ownerRole: 'chef', ...(withSponsor ? { exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' } } : {}) } : p,
    ),
  };
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method('1.0.0') });
});
afterEach(() => env.cleanup());

describe('rôles de projet (ADR-R7)', () => {
  it('attribution tracée, visible dans les phases ; retrait ; rôle inconnu refusé', async () => {
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    let o = await app.call('phases.overview', { projectId: project.id });
    expect(o.roles).toEqual([
      { key: 'chef', label: 'Chef de projet', description: null, person: null, accountId: null, inMethod: true, phases: [{ key: o.phases[0]!.key, label: o.phases[0]!.label, as: 'owner' }] },
      { key: 'sponsor', label: 'Sponsor', description: null, person: null, accountId: null, inMethod: true, phases: [{ key: o.phases[0]!.key, label: o.phases[0]!.label, as: 'decider' }] },
    ]);
    o = await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: '  Dominique Durand ' });
    expect(o.roles!.find((r) => r.key === 'sponsor')!.person).toBe('Dominique Durand');
    const history = await app.call('history.list', { projectId: project.id });
    expect(history.find((e) => e.action === 'role_assigned')?.data).toMatchObject({ roleKey: 'sponsor', summary: 'Rôle « Sponsor » attribué à Dominique Durand' });
    // Même valeur : aucun nouvel événement.
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand' });
    expect((await app.call('history.list', { projectId: project.id })).filter((e) => e.action === 'role_assigned')).toHaveLength(1);
    await expect(app.call('phases.assignRole', { projectId: project.id, roleKey: 'inconnu', person: 'X' })).rejects.toMatchObject({ code: 'VALIDATION' });
    o = await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: null });
    expect(o.roles!.find((r) => r.key === 'sponsor')!.person).toBeNull();
  });

  it('décision de jalon par une autre personne que le décideur attendu : acceptée et tracée', async () => {
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand' });
    const o = await app.call('phases.overview', { projectId: project.id });
    const { project: fresh } = await app.call('projects.get', { id: project.id });
    await app.call('phases.decide', { projectId: project.id, rev: fresh.rev, phaseKey: o.current!, kind: 'rejected', comment: 'Dossier incomplet' });
    const decided = (await app.call('history.list', { projectId: project.id })).find((e) => e.action === 'milestone_decided')!;
    expect(decided.data).toMatchObject({ expectedDecider: { roleKey: 'sponsor', label: 'Sponsor', person: 'Dominique Durand' } });
    expect((decided.data as { summary: string }).summary).toContain('décideur attendu : Dominique Durand (rôle « Sponsor »)');
  });

  it('rôle retiré d’une nouvelle version : attribution conservée, signalée, seulement retirable', async () => {
    await app.call('methods.importDefinition', { definition: method('1.1.0', false) });
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand' });
    const { project: p } = await app.call('projects.get', { id: project.id });
    await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.1.0' });
    const o = await app.call('phases.overview', { projectId: project.id });
    expect(o.roles!.find((r) => r.key === 'sponsor')).toMatchObject({ label: 'Sponsor', person: 'Dominique Durand', inMethod: false, phases: [] });
    await expect(app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Autre' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const after = await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: null });
    expect(after.roles!.some((r) => r.key === 'sponsor')).toBe(false);
  });

  it('méthode sans rôle : aucun rôle listé', async () => {
    const project = await app.call('projects.create', { name: 'Sans rôle', methodKey: 'builtin.phases' });
    expect((await app.call('phases.overview', { projectId: project.id })).roles).toEqual([]);
  });

  it('projet clôturé : attribution refusée (M4) ; un compte n’est plus un paramètre', async () => {
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await expect(app.call('phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Alex', accountId: 'pas-un-id' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Alex' });
    // Projet clôturé (statut posé directement en base pour isoler la règle) : consultable, plus modifiable.
    app.currentSession!.db.run("UPDATE projects SET status = 'closed' WHERE id = ?", project.id);
    await expect(app.call('phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Autre' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('clôturé ou archivé'),
    });
    const after = await app.call('phases.overview', { projectId: project.id });
    expect(after.roles!.find((r) => r.key === 'chef')!.person).toBe('Alex');
  });
});

/**
 * Mandat D-288, tranche J1 (EXT-A-3) : l'écart entre le décideur réel et le décideur attendu, en poste seul (D-313 : plus de
 * comptes). Information seulement : qui peut décider ne change pas (question Q3 ouverte).
 */
describe('EXT-A-3 : écart de décideur (poste seul)', () => {
  it('poste seul : la personne du poste, attribuée par son nom, n’est pas tracée', async () => {
    const project = await app.call('projects.create', { name: 'Poste seul', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Testeur' });
    const phaseKey = (await app.call('phases.overview', { projectId: project.id })).current!;
    const rev = async () => (await app.call('projects.get', { id: project.id })).project.rev;
    const last = async () => (await app.call('history.list', { projectId: project.id })).find((e) => e.action === 'milestone_decided')!.data as Record<string, unknown> & { summary: string };
    await app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey, kind: 'rejected', comment: 'Dossier incomplet' });
    expect(await last()).not.toHaveProperty('expectedDecider');
  });

  it('rôle cité par la méthode mais non attribué : « aucun décideur attribué » est tracé dans les données de la ligne', async () => {
    const project = await app.call('projects.create', { name: 'Sans sponsor', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    const { project: fresh } = await app.call('projects.get', { id: project.id });
    await app.call('phases.decide', { projectId: project.id, rev: fresh.rev, phaseKey: fresh.currentPhase!, kind: 'rejected', comment: 'Non' });
    const data = (await app.call('history.list', { projectId: project.id })).find((e) => e.action === 'milestone_decided')!.data as Record<string, unknown>;
    expect(data.unassignedDecider).toEqual({ roleKey: 'sponsor', label: 'Sponsor' });
    expect(data).not.toHaveProperty('expectedDecider');
  });
});
