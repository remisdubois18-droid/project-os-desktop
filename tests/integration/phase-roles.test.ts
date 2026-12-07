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

  it('projet clôturé : attribution refusée (M4) ; compte associé inconnu refusé, compte de l’espace accepté (MC11-R-4)', async () => {
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await expect(app.call('phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Alex', accountId: 'pas-un-id' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const o = await app.call('phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Alex', accountId: owner.id });
    expect(o.roles!.find((r) => r.key === 'chef')).toMatchObject({ person: 'Alex', accountId: owner.id });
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
 * Mandat D-288, tranche J1 (EXT-A-3) : l'écart entre le décideur réel et le décideur attendu se trace par compte, jamais par le
 * nom (règle de BAO-21 : le nom n'est qu'un libellé). Information seulement : qui peut décider ne change pas (question Q3 ouverte).
 */
describe('EXT-A-3 : écart de décideur tracé par compte (équipe)', () => {
  /** v2 : première étape avec un point de validation « pour information » et une sortie, décidés par le Sponsor. */
  function methodePoints(): MethodDefinition {
    const d = method('1.0.0') as MethodDefinition & { formatVersion?: number };
    const first = d.phases[0]!;
    return {
      ...d,
      key: 'exemple.roles_points',
      formatVersion: 2,
      phases: [{ ...first, points: [{ id: 'pt_revue', label: 'Revue du dossier', level: 'info', deciderRole: 'sponsor', checks: [] }] }, ...d.phases.slice(1)],
    } as MethodDefinition;
  }
  /** Sans étape : seule la clôture est en jeu, décidée par le Sponsor. */
  function methodeCloture(): MethodDefinition {
    return { ...method('1.0.0'), key: 'exemple.roles_cloture', phases: [], closure: { checks: [], deciderRole: 'sponsor' } };
  }

  /**
   * Espace d'équipe : Camille (propriétaire), le compte de Dominique (Sponsor attribué, puis renommé « Dominique Durand (DSI) »)
   * et un second compte nommé « Dominique Durand », homonyme du libellé de l'attribution. Les deux peuvent décider.
   */
  async function equipe(def: MethodDefinition) {
    await app.call('methods.importDefinition', { definition: def });
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: def.key, methodVersion: def.version });
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const titulaire = await app.call('access.createAccount', { name: 'Dominique Durand' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand', accountId: titulaire.id });
    const renomme = await app.call('access.updateAccount', { id: titulaire.id, rev: titulaire.rev, name: 'Dominique Durand (DSI)' });
    const homonyme = await app.call('access.createAccount', { name: 'Dominique Durand' });
    const pilotes = await app.call('access.createRole', { name: 'Pilotes', fromPreset: 'responsable-projet' });
    for (const a of [titulaire, homonyme]) await app.call('access.assign', { accountId: a.id, roleId: pilotes.id, scope: { kind: 'workspace' } });
    const as = (a: { id: string }) => app.call('access.selectAccount', { accountId: a.id });
    const rev = async () => (await app.call('projects.get', { id: project.id })).project.rev;
    const last = async (action: string) => (await app.call('history.list', { projectId: project.id })).find((e) => e.action === action)!.data as Record<string, unknown> & { summary: string };
    return { project, camille, titulaire: renomme, homonyme, as, rev, last };
  }

  it('sortie d’étape : le compte homonyme est tracé ; le compte attribué, même renommé, ne l’est pas', async () => {
    const w = await equipe(method('1.0.0'));
    const phaseKey = (await app.call('phases.overview', { projectId: w.project.id })).current!;
    await w.as(w.homonyme);
    await app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, kind: 'rejected', comment: 'Dossier incomplet' });
    let data = await w.last('milestone_decided');
    expect(data.expectedDecider).toMatchObject({ roleKey: 'sponsor', label: 'Sponsor', person: 'Dominique Durand', accountId: w.titulaire.id, comparedBy: 'account' });
    expect(data.summary).toContain('décision prise par Dominique Durand (autre compte), décideur attendu : Dominique Durand (rôle « Sponsor »)');
    await w.as(w.titulaire);
    await app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, kind: 'rejected', comment: 'Toujours incomplet' });
    data = await w.last('milestone_decided');
    expect(data).not.toHaveProperty('expectedDecider');
    expect(data.summary).toBe(`Jalon « ${method('1.0.0').phases[0]!.exit?.label ?? method('1.0.0').phases[0]!.label} » : refusé — « Toujours incomplet »`);
  });

  it('point de validation : même règle que la sortie (compte homonyme tracé, compte attribué non)', async () => {
    const w = await equipe(methodePoints());
    const phaseKey = (await app.call('phases.overview', { projectId: w.project.id })).current!;
    await w.as(w.homonyme);
    await app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, pointKey: 'pt_revue', kind: 'approved' });
    expect((await w.last('milestone_decided')).expectedDecider).toMatchObject({ person: 'Dominique Durand', accountId: w.titulaire.id, comparedBy: 'account' });
    await w.as(w.titulaire);
    await app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, pointKey: 'pt_revue', kind: 'approved' });
    expect(await w.last('milestone_decided')).not.toHaveProperty('expectedDecider');
  });

  it('clôture : le compte homonyme est tracé', async () => {
    const w = await equipe(methodeCloture());
    await w.as(w.homonyme);
    await app.call('projects.close', { id: w.project.id, rev: await w.rev(), kind: 'approved', comment: 'Bilan' });
    const data = await w.last('closed');
    expect(data.expectedDecider).toMatchObject({ person: 'Dominique Durand', accountId: w.titulaire.id, comparedBy: 'account' });
    expect(data.summary).toContain('décideur attendu : Dominique Durand (rôle « Sponsor »)');
  });

  it('personne attribuée sans compte : comparaison des noms ; un nom différent est tracé avec la mention « personne sans compte »', async () => {
    const w = await equipe(method('1.0.0'));
    await w.as(w.camille);
    await app.call('phases.assignRole', { projectId: w.project.id, roleKey: 'sponsor', person: 'Dominique Durand', accountId: null });
    const phaseKey = (await app.call('phases.overview', { projectId: w.project.id })).current!;
    // Compte du même nom que la personne attribuée : rien ne distingue l'auteur de la personne, aucun écart n'est tracé.
    await w.as(w.homonyme);
    await app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, kind: 'rejected', comment: 'Non' });
    expect(await w.last('milestone_decided')).not.toHaveProperty('expectedDecider');
    // Compte d'un autre nom : écart tracé, la personne attribuée est signalée sans compte.
    await w.as(w.camille);
    await app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, kind: 'rejected', comment: 'Toujours non' });
    const data = await w.last('milestone_decided');
    expect(data.expectedDecider).toMatchObject({ person: 'Dominique Durand', accountId: null, comparedBy: 'name' });
    expect(data.summary).toContain('décision prise par Camille, décideur attendu : Dominique Durand, personne sans compte (rôle « Sponsor »)');
  });

  it('espace existant passé en équipe : la personne attribuée par son nom, devenue un compte du même nom, n’est pas tracée', async () => {
    const project = await app.call('projects.create', { name: 'Ancien projet', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Camille' });
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    expect(camille.name).toBe('Camille');
    const phaseKey = (await app.call('phases.overview', { projectId: project.id })).current!;
    const rev = async () => (await app.call('projects.get', { id: project.id })).project.rev;
    await app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey, kind: 'rejected', comment: 'Dossier incomplet' });
    const data = (await app.call('history.list', { projectId: project.id })).find((e) => e.action === 'milestone_decided')!.data as Record<string, unknown> & { summary: string };
    expect(data).not.toHaveProperty('expectedDecider');
    expect(data.summary).not.toContain('décideur attendu');
  });

  it('retour au mode individuel : la personne du poste, attribuée par son nom, n’est pas tracée ; une autre l’est, par nom, sans mention de compte', async () => {
    const project = await app.call('projects.create', { name: 'Poste seul', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    await app.call('access.enableTeam', { confirm: true });
    // Compte créé pendant le mode d'équipe : conservé en base après le retour au mode individuel.
    const dominique = await app.call('access.createAccount', { name: 'Dominique Durand' });
    await app.call('access.disableTeam', { reason: 'Retour au poste seul' });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Testeur' });
    const phaseKey = (await app.call('phases.overview', { projectId: project.id })).current!;
    const rev = async () => (await app.call('projects.get', { id: project.id })).project.rev;
    const last = async () => (await app.call('history.list', { projectId: project.id })).find((e) => e.action === 'milestone_decided')!.data as Record<string, unknown> & { summary: string };
    await app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey, kind: 'rejected', comment: 'Dossier incomplet' });
    expect(await last()).not.toHaveProperty('expectedDecider');
    // Attribution qui garde un compte de l'espace : en poste seul, la comparaison reste celle des noms, comme avant.
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand', accountId: dominique.id });
    await app.call('phases.decide', { projectId: project.id, rev: await rev(), phaseKey, kind: 'rejected', comment: 'Toujours incomplet' });
    const data = await last();
    expect(data.expectedDecider).toMatchObject({ person: 'Dominique Durand', accountId: dominique.id, comparedBy: 'name' });
    expect(data.summary).toBe(`Jalon « ${method('1.0.0').phases[0]!.exit?.label ?? method('1.0.0').phases[0]!.label} » : refusé — « Toujours incomplet » — décision prise par Testeur, décideur attendu : Dominique Durand (rôle « Sponsor »)`);
  });

  it('rôle cité par la méthode mais non attribué : « aucun décideur attribué » est tracé dans les données de la ligne', async () => {
    const project = await app.call('projects.create', { name: 'Sans sponsor', methodKey: 'exemple.roles', methodVersion: '1.0.0' });
    const { project: fresh } = await app.call('projects.get', { id: project.id });
    await app.call('phases.decide', { projectId: project.id, rev: fresh.rev, phaseKey: fresh.currentPhase!, kind: 'rejected', comment: 'Non' });
    const data = (await app.call('history.list', { projectId: project.id })).find((e) => e.action === 'milestone_decided')!.data as Record<string, unknown>;
    expect(data.unassignedDecider).toEqual({ roleKey: 'sponsor', label: 'Sponsor' });
    expect(data).not.toHaveProperty('expectedDecider');
  });

  it('accès limité et panne : un Observateur ne décide pas, une décision refusée ou périmée n’écrit aucune trace', async () => {
    const w = await equipe(method('1.0.0'));
    const phaseKey = (await app.call('phases.overview', { projectId: w.project.id })).current!;
    const observatrice = await app.call('access.createAccount', { name: 'Olga' });
    const lecture = await app.call('access.createRole', { name: 'Observation', fromPreset: 'observateur' });
    await app.call('access.assign', { accountId: observatrice.id, roleId: lecture.id, scope: { kind: 'workspace' } });
    const before = (await app.call('history.list', { projectId: w.project.id })).filter((e) => e.action === 'milestone_decided').length;
    await w.as(observatrice);
    await expect(app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, kind: 'rejected', comment: 'Non' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.homonyme);
    // Motif manquant (refus de validation) puis version périmée (conflit) : rien n'est écrit.
    await expect(app.call('phases.decide', { projectId: w.project.id, rev: await w.rev(), phaseKey, kind: 'rejected' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('phases.decide', { projectId: w.project.id, rev: (await w.rev()) + 5, phaseKey, kind: 'rejected', comment: 'Non' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('history.list', { projectId: w.project.id })).filter((e) => e.action === 'milestone_decided')).toHaveLength(before);
    expect((await app.call('phases.overview', { projectId: w.project.id })).decisions).toHaveLength(0);
  });
});
