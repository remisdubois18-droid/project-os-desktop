/**
 * Mandat D-288, tranche J3 (EXT-A-1, EXT-A-2, EXT-A-6 à EXT-A-9, S04-d ; D-289 Q3 et Q4) : approbation réservée au rôle décideur.
 * Espace d'équipe simulé sur un poste (`access.selectAccount`) : Paul (chef de projet, Administrateur), Marie (Sponsor, titulaire),
 * Luc (Suppléant, délégataire prévu par la méthode), Nina (Valideur non désignée), Olga (Observatrice, sans droit de décider), un
 * compte homonyme de Marie. Une seule garde (`assertReservedDecider`, `phases.ts`) pour la sortie, le point et la clôture ; le refus
 * de passage reste ouvert ; refus `FORBIDDEN` sans aucune écriture ; poste seul : la personne du poste décide, avec la trace.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const RESERVED = { approval: 'reserved' as const, deciderRole: 'sponsor', delegateRoles: ['suppleant'] };

/** Première étape : sortie réservée (prérequis non remplis, exception permise) et point « Go MEP » réservé ; clôture réservée. */
function methode(opts: { reserved?: boolean } = {}): MethodDefinition {
  const reserved = opts.reserved ?? true;
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  const r = reserved ? RESERVED : { deciderRole: 'sponsor' };
  return {
    ...d,
    key: reserved ? 'user.go_mep' : 'user.go_mep_indicatif',
    version: '1.0.0',
    name: 'Go MEP strict',
    formatVersion: 2,
    projectRoles: [
      { key: 'sponsor', label: 'Sponsor' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...p.exit!, ...r }, points: [{ id: 'pt_go', label: 'Go MEP', level: 'info', checks: [], ...r }] } : p)),
  } as MethodDefinition;
}
/** Sans étape : seule la clôture, réservée. */
function methodeCloture(): MethodDefinition {
  return { ...methode(), key: 'user.cloture_reservee', phases: [], closure: { checks: [], ...RESERVED } };
}

async function projet(def: MethodDefinition) {
  await app.call('methods.importDefinition', { definition: def });
  return app.call('projects.create', { name: 'Mise en production', methodKey: def.key, methodVersion: def.version });
}

/** Espace d'équipe : comptes, rôles d'espace, attributions des rôles de la méthode (Sponsor → Marie, Suppléant → Luc). */
async function equipe(def: MethodDefinition, assign = true) {
  const project = await projet(def);
  const paul = (await app.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
  const marie = await app.call('access.createAccount', { name: 'Marie Martin' });
  const luc = await app.call('access.createAccount', { name: 'Luc Petit' });
  const nina = await app.call('access.createAccount', { name: 'Nina' });
  const olga = await app.call('access.createAccount', { name: 'Olga' });
  const valideurs = await app.call('access.createRole', { name: 'Valideurs', fromPreset: 'valideur' });
  const lecture = await app.call('access.createRole', { name: 'Observation', fromPreset: 'observateur' });
  for (const a of [marie, luc, nina]) await app.call('access.assign', { accountId: a.id, roleId: valideurs.id, scope: { kind: 'workspace' } });
  await app.call('access.assign', { accountId: olga.id, roleId: lecture.id, scope: { kind: 'workspace' } });
  if (assign) {
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Marie Martin', accountId: marie.id });
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'suppleant', person: 'Luc Petit', accountId: luc.id });
  }
  /** Compte homonyme : le compte de Marie est renommé, puis un autre compte prend le nom attribué « Marie Martin ». */
  const homonyme = async () => {
    const m = (await app.call('access.accounts')).find((a) => a.id === marie.id)!;
    await app.call('access.updateAccount', { id: marie.id, rev: m.rev, name: 'Marie Martin (DSI)' });
    const h = await app.call('access.createAccount', { name: 'Marie Martin' });
    await app.call('access.assign', { accountId: h.id, roleId: valideurs.id, scope: { kind: 'workspace' } });
    return h;
  };
  const as = async (a: { id: string }) => {
    await app.call('access.selectAccount', { accountId: a.id });
  };
  return { project, paul, marie, luc, nina, olga, homonyme, as };
}

const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev;
const phaseKey = phasesMethod.phases[0]!.key;
const decisionRows = (projectId: string) => app.requireSession().db.all<Json>('SELECT * FROM milestone_decisions WHERE project_id = ?', projectId);
const eventCount = (projectId: string) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', projectId)!.n;
const lastData = async (projectId: string, action: string) => (await app.call('history.list', { projectId })).find((e) => e.action === action)!.data as Json & { summary: string };
async function refus(p: Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('appel accepté');
}
/**
 * Un refus n'écrit rien : aucune décision, aucun événement, révision inchangée. `rights` : refus des droits de l'espace (service
 * d'accès, avant le noyau), qui inscrit déjà son propre événement d'audit « refusé » (règle d'EQUIPE-DROITS, inchangée) : on compte
 * alors les seules lignes de décision du jalon.
 */
async function sansEcriture(projectId: string, attempt: () => Promise<unknown>, code = 'FORBIDDEN', rights = false): Promise<string> {
  const events = () => (rights ? app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND action IN ('milestone_decided', 'closed', 'milestone_proof')`, projectId)!.n : eventCount(projectId));
  const before = { rows: decisionRows(projectId).length, events: events(), rev: await rev(projectId) };
  const err = await refus(attempt());
  expect(err.code).toBe(code);
  expect({ rows: decisionRows(projectId).length, events: events(), rev: await rev(projectId) }).toEqual(before);
  return err.message;
}

describe('EXT-A-6 : seul le titulaire (ou un délégataire prévu) valide un jalon réservé', () => {
  it('Paul (Administrateur), Nina (Valideur) et l’homonyme : refus FORBIDDEN sans écriture, pour la validation et l’exception justifiée', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    // Paul : chef de projet, tous les droits ; le Go MEP ne lui appartient pas.
    const message = await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' }));
    expect(message).toBe('L’approbation de ce jalon est réservée à Marie Martin (rôle « Sponsor ») ou à un délégataire prévu par la méthode : Luc Petit (rôle « Suppléant »).');
    // Exception justifiée de la sortie (prérequis non remplis, exception permise) : réservée comme la validation.
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Urgence' }));
    await w.as(w.nina);
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved_with_reserves', reserves: 'R' }));
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Urgence' }));
    // Homonyme : même nom que la personne attribuée, autre compte.
    await w.as(w.paul);
    const h = await w.homonyme();
    await w.as(h);
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' }));
    expect(decisionRows(id)).toEqual([]);
  });

  it('refus de passage : ouvert à qui a le droit de décider (Nina), tracé ; Olga, sans droit, est refusée par les droits', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    await w.as(w.olga);
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'rejected', comment: 'Non' }), 'FORBIDDEN', true);
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' }), 'FORBIDDEN', true);
    expect((await app.call('phases.overview', { projectId: id })).approval).toMatchObject({ canDecide: false });
    await w.as(w.nina);
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'rejected', comment: 'Dossier incomplet' });
    const data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'other', holder: 'Marie Martin' });
    expect(data.expectedDecider).toMatchObject({ person: 'Marie Martin', accountId: w.marie.id, comparedBy: 'account' });
    expect(data.summary).toContain('décision prise par Nina, décideur attendu : Marie Martin (rôle « Sponsor »)');
  });

  it('Marie, titulaire : valide le point et passe la sortie par exception justifiée ; trace `reservedApproval` (titulaire)', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    await w.as(w.marie);
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' });
    let data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'holder', holder: 'Marie Martin' });
    expect(data).not.toHaveProperty('expectedDecider');
    expect(data.summary).toBe('Point « Go MEP » : validé');
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Mise en production urgente' });
    data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toMatchObject({ as: 'holder' });
    expect((await app.call('phases.overview', { projectId: id })).current).not.toBe(phaseKey);
    expect(decisionRows(id).map((r) => [r.kind, r.decided_by])).toEqual(
      expect.arrayContaining([
        ['approved', 'Marie Martin'],
        ['derogation', 'Marie Martin'],
      ]),
    );
  });
});

describe('EXT-A-7 : délégation prévue par la méthode, avec motif', () => {
  it('Luc (Suppléant) : motif obligatoire, puis décision tracée « par délégation » ; un rôle non prévu (Chef de projet) ne délègue pas', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    await app.call('phases.assignRole', { projectId: id, roleKey: 'chef', person: 'Nina', accountId: w.nina.id });
    await w.as(w.luc);
    const msg = await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' }), 'VALIDATION');
    expect(msg).toContain('Précisez le motif de la décision par délégation (rôle « Suppléant »)');
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved', comment: 'Marie en congé' });
    const data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'delegate', holder: 'Marie Martin', delegateRoleKey: 'suppleant', delegateLabel: 'Suppléant' });
    expect(data.summary).toBe('Point « Go MEP » : validé — « Marie en congé » — décidé par délégation (rôle « Suppléant ») à la place de Marie Martin (rôle « Sponsor »)');
    // L'écart reste dans les données de la ligne (S04-d : qui a décidé, et à la place de qui).
    expect(data.expectedDecider).toMatchObject({ person: 'Marie Martin', comparedBy: 'account' });
    // Nina tient un rôle de la méthode, mais pas un rôle délégataire du jalon.
    await w.as(w.nina);
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Je suis cheffe de projet' }));
  });

  it('Luc (Suppléant) passe la sortie par exception justifiée : la ligne dit la délégation, pas seulement l’écart de décideur (relecture R1)', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    await w.as(w.luc);
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Marie absente' });
    const data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'delegate', holder: 'Marie Martin', delegateRoleKey: 'suppleant', delegateLabel: 'Suppléant' });
    expect(data.summary).toBe(
      `Jalon « ${phasesMethod.phases[0]!.exit!.label} » : passage par exception justifiée — « Marie absente » — décidé par délégation (rôle « Suppléant ») à la place de Marie Martin (rôle « Sponsor »)`,
    );
    expect(data.expectedDecider).toMatchObject({ person: 'Marie Martin', comparedBy: 'account' });
    expect((await app.call('phases.overview', { projectId: id })).current).not.toBe(phaseKey);
    expect(decisionRows(id).map((r) => [r.kind, r.decided_by, r.comment])).toEqual([['derogation', 'Luc Petit', 'Marie absente']]);
  });
});

describe('B1 (relecture) : un compte ne se nomme pas lui-même au rôle qui décide un jalon réservé', () => {
  /** Lignes d'attribution de rôle et attributions du projet : rien ne doit changer sur un refus. */
  const roleState = (projectId: string) => ({
    events: app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND action = 'role_assigned'`, projectId)!.n,
    assignments: app.requireSession().db.get<{ role_assignments: string | null }>('SELECT role_assignments FROM projects WHERE id = ?', projectId)!.role_assignments,
  });

  it('Paul (Administrateur) ne se nomme ni Sponsor ni Suppléant : FORBIDDEN, rien d’écrit ; un autre rôle reste libre ; le Go MEP lui reste refusé', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    for (const roleKey of ['sponsor', 'suppleant']) {
      const before = roleState(id);
      const err = await refus(app.call('phases.assignRole', { projectId: id, roleKey, person: 'Paul', accountId: w.paul.id }));
      expect(err.code).toBe('FORBIDDEN');
      expect(err.message).toContain('Vous ne pouvez pas vous attribuer le rôle');
      expect(err.message).toContain('Un autre compte autorisé à attribuer les rôles du projet doit vous nommer.');
      expect(roleState(id)).toEqual(before);
    }
    // Rôle qui ne décide ni ne délègue aucun jalon réservé : l'attribution à soi-même reste permise (comme avant).
    await app.call('phases.assignRole', { projectId: id, roleKey: 'chef', person: 'Paul', accountId: w.paul.id });
    expect((await app.call('phases.overview', { projectId: id })).roles!.find((r) => r.key === 'chef')).toMatchObject({ person: 'Paul', accountId: w.paul.id });
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' }));
    expect(decisionRows(id)).toEqual([]);
  });

  it('un autre compte qui a le droit d’attribuer les rôles nomme Paul : Paul décide, sans trace d’auto-désignation ; il peut se retirer', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const admins = await app.call('access.createRole', { name: 'Administration', fromPreset: 'administrateur' });
    await app.call('access.assign', { accountId: zoe.id, roleId: admins.id, scope: { kind: 'workspace' } });
    await w.as(zoe);
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Paul', accountId: w.paul.id });
    await w.as(w.paul);
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' });
    const data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'holder', holder: 'Paul' });
    expect(data.summary).toBe('Point « Go MEP » : validé');
    // Se retirer d'un rôle réservé n'est pas se nommer : permis.
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: null });
    expect((await app.call('phases.overview', { projectId: id })).roles!.find((r) => r.key === 'sponsor')!.person).toBeNull();
  });

  it('auto-désignation antérieure (rôle pris quand le jalon était indicatif, puis version réservée) : la décision le trace', async () => {
    const indicatif = { ...methode({ reserved: false }), key: 'user.go_mep' };
    const project = await projet(indicatif);
    const id = project.id;
    const paul = (await app.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
    // Jalon indicatif : se nommer Sponsor est permis (information seulement, comme avant).
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Paul', accountId: paul.id });
    const assignedAt = (await app.call('history.list', { projectId: id })).find((e) => e.action === 'role_assigned')!.at;
    await app.call('methods.importDefinition', { definition: { ...methode(), version: '1.1.0' } });
    await app.call('projects.migrate', { id, rev: await rev(id), toVersion: '1.1.0' });
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' });
    const data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'holder', holder: 'Paul', selfAssigned: { at: assignedAt } });
    const jour = `${assignedAt.slice(8, 10)}/${assignedAt.slice(5, 7)}/${assignedAt.slice(0, 4)}`;
    expect(data.summary).toBe(`Point « Go MEP » : validé — rôle « Sponsor » que Paul s’était attribué le ${jour}`);
  });

  it('poste seul, y compris après un retour au mode individuel : attribuer reste permis (aucun compte n’agit), comme avant', async () => {
    const project = await projet(methode());
    await app.call('phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Marie Martin' });
    expect((await app.call('phases.overview', { projectId: project.id })).roles!.find((r) => r.key === 'sponsor')!.person).toBe('Marie Martin');
    // Retour au mode individuel : les comptes restent en base, le poste n'agit plus par eux (même critère que la garde des décisions).
    const w = await equipe(methode());
    await app.call('access.disableTeam', { reason: 'Retour au poste seul' });
    await app.call('phases.assignRole', { projectId: w.project.id, roleKey: 'sponsor', person: 'Paul', accountId: w.paul.id });
    expect((await app.call('phases.overview', { projectId: w.project.id })).roles!.find((r) => r.key === 'sponsor')).toMatchObject({ person: 'Paul', accountId: w.paul.id });
  });
});

describe('EXT-A-8 : personne nommée au rôle, ou attribution sans compte', () => {
  it('rôle non nommé : « Nommez le décideur » pour tous (aucun repli sur l’Administrateur, délégataire compris)', async () => {
    const w = await equipe(methode(), false);
    const id = w.project.id;
    await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Luc Petit', accountId: w.luc.id });
    for (const a of [w.paul, w.marie, w.luc]) {
      await w.as(a);
      const msg = await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved', comment: 'Motif' }));
      expect(msg).toBe('Nommez le décideur (rôle « Sponsor ») dans Étapes et jalons : l’approbation de ce jalon est réservée à la personne qui tient ce rôle.');
    }
    // Le refus de passage reste possible ; la ligne dit « aucun décideur attribué » (mode réservé seulement).
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'rejected', comment: 'Personne pour décider' });
    const data = await lastData(id, 'milestone_decided');
    expect(data.unassignedDecider).toEqual({ roleKey: 'sponsor', label: 'Sponsor' });
    expect(data.summary).toBe(`Jalon « ${phasesMethod.phases[0]!.exit!.label} » : refusé — « Personne pour décider » — aucun décideur attribué (rôle « Sponsor »)`);
  });

  it('attribution sans compte : traitée comme non nommée (« Associez un compte »), même pour le compte du même nom', async () => {
    const w = await equipe(methode(), false);
    const id = w.project.id;
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Marie Martin', accountId: null });
    for (const a of [w.marie, w.paul]) {
      await w.as(a);
      const msg = await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' }));
      expect(msg).toBe('Associez un compte à Marie Martin, décideur (rôle « Sponsor »), dans Étapes et jalons : l’approbation de ce jalon est réservée au compte de la personne qui tient ce rôle.');
    }
  });

  it('poste seul : la personne du poste décide, avec la trace « station » (et « aucun décideur attribué » si personne n’est nommé)', async () => {
    const project = await projet(methode());
    const id = project.id;
    const o = await app.call('phases.overview', { projectId: id });
    expect(o.approval).toMatchObject({ canDecide: true, as: 'station', reason: null, role: { key: 'sponsor', person: null } });
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' });
    let data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'station', holder: null, unassigned: true });
    expect(data.summary).toBe('Point « Go MEP » : validé — aucun décideur attribué (rôle « Sponsor »)');
    // Nommé : la personne du poste décide encore (un seul poste, pas de compte) ; l'écart se trace par le nom, comme avant.
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Marie Martin' });
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Pour Marie' });
    data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'station', holder: 'Marie Martin' });
    expect(data.expectedDecider).toMatchObject({ person: 'Marie Martin', comparedBy: 'name' });
  });

  it('retour au mode individuel : la garde ne bloque plus (les comptes restent en base, le poste n’agit plus par eux)', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    await app.call('access.disableTeam', { reason: 'Retour au poste seul' });
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' });
    expect((await lastData(id, 'milestone_decided')).reservedApproval).toMatchObject({ as: 'station' });
  });
});

describe('vues `approval` (calculées par la garde)', () => {
  it('sortie, point et clôture : titulaire, délégataire, non désignée ; absentes pour une méthode indicative', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    const vue = async () => app.call('phases.overview', { projectId: id });
    const base = { mode: 'reserved', role: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' }, delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] };
    await w.as(w.marie);
    let o = await vue();
    expect(o.approval).toEqual({ ...base, canDecide: true, as: 'holder', reason: null });
    expect(o.points![0]!.approval).toEqual(o.approval);
    await w.as(w.luc);
    o = await vue();
    expect(o.approval).toEqual({ ...base, canDecide: true, as: 'delegate', delegateRole: { key: 'suppleant', label: 'Suppléant' }, reason: null });
    await w.as(w.nina);
    o = await vue();
    expect(o.approval).toMatchObject({ ...base, canDecide: false, as: null, reason: expect.stringContaining('réservée à Marie Martin') });
    expect(o.points![0]!.approval!.canDecide).toBe(false);
    // Méthode indicative : vue d'avant, sans `approval`.
    await w.as(w.paul);
    const indicatif = await projet(methode({ reserved: false }));
    const vi = await app.call('phases.overview', { projectId: indicatif.id });
    expect(vi).not.toHaveProperty('approval');
    expect(vi.points![0]).not.toHaveProperty('approval');
    expect(await app.call('projects.closureOverview', { id: indicatif.id })).not.toHaveProperty('approval');
  });

  it('lecteur partiel : la raison ne cite que des rôles et des personnes rendus dans `roles` (vue filtrée par le service d’accès)', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    const item = await app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'Livrable lisible', phase: phaseKey });
    const WS = { kind: 'workspace' } as const;
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const role = await app.call('access.createRole', { name: 'Lecture limitée', permissions: [group('projects'), group('milestones'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: item.id } }] });
    const partiel = await app.call('access.createAccount', { name: 'Pia' });
    await app.call('access.assign', { accountId: partiel.id, roleId: role.id, scope: WS });
    await w.as(partiel);
    const o = await app.call('phases.overview', { projectId: id });
    expect(o.approval!.canDecide).toBe(false);
    const reason = o.approval!.reason!;
    const shown = new Set((o.roles ?? []).flatMap((r) => [r.label, r.person].filter((x): x is string => !!x)));
    const cited = [...reason.matchAll(/rôle « ([^»]+) »/g)].map((m) => m[1]!.trim());
    for (const c of cited) expect(shown.has(c)).toBe(true);
    for (const p of ['Marie Martin', 'Luc Petit']) {
      if (reason.includes(p)) expect(shown.has(p)).toBe(true);
    }
    for (const autre of ['Paul', 'Nina', 'Olga', w.marie.id, w.luc.id]) expect(reason).not.toContain(autre);
    for (const x of [o.approval!.role, ...o.approval!.delegates]) {
      expect(shown.has(x.label)).toBe(true);
      if (x.person) expect(shown.has(x.person)).toBe(true);
    }
  });
});

describe('EXT-A-6, EXT-A-9 : clôture réservée', () => {
  it('Paul refusé sans écriture ; Luc clôture par délégation (le bilan tient lieu de motif), tracé', async () => {
    const w = await equipe(methodeCloture());
    const id = w.project.id;
    const c = await app.call('projects.closureOverview', { id });
    expect(c.approval).toMatchObject({ canDecide: false, reason: expect.stringContaining('réservée à Marie Martin') });
    expect(c.canClose).toBe(true);
    await sansEcriture(id, async () => app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan de Paul' }));
    await w.as(w.nina);
    await sansEcriture(id, async () => app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan de Nina' }));
    await w.as(w.luc);
    await app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan par délégation' });
    const data = await lastData(id, 'closed');
    expect(data.reservedApproval).toMatchObject({ as: 'delegate', delegateRoleKey: 'suppleant' });
    expect(data.summary).toBe('Projet clôturé (validé) — bilan : « Bilan par délégation » — décidé par délégation (rôle « Suppléant ») à la place de Marie Martin (rôle « Sponsor »)');
  });

  it('Marie clôture ; panne : révision périmée (CONFLICT) sans aucune trace', async () => {
    const w = await equipe(methodeCloture());
    const id = w.project.id;
    await w.as(w.marie);
    await sansEcriture(id, async () => app.call('projects.close', { id, rev: (await rev(id)) + 3, kind: 'approved', comment: 'Bilan' }), 'CONFLICT');
    await app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Bilan' });
    expect((await lastData(id, 'closed')).reservedApproval).toMatchObject({ as: 'holder' });
  });
});

describe('pannes : aucune trace sur un refus', () => {
  it('révision périmée (CONFLICT), motif manquant, jalon d’une autre étape : rien n’est écrit, titulaire compris', async () => {
    const w = await equipe(methode());
    const id = w.project.id;
    await w.as(w.marie);
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: (await rev(id)) + 1, phaseKey, pointKey: 'pt_go', kind: 'approved' }), 'CONFLICT');
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation' }), 'VALIDATION');
    await sansEcriture(id, async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: phasesMethod.phases[1]!.key, kind: 'approved' }), 'CONFLICT');
    expect(decisionRows(id)).toEqual([]);
  });
});

describe('EXT-A-9 : balayage des points d’entrée', () => {
  /** Fichiers source du produit (src/**), hors rendu. */
  function sources(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) sources(p, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(p);
    }
    return out;
  }
  it('un seul `INSERT INTO milestone_decisions` ; trois appels de `recordDecision(`, chacun précédé de la garde dans sa méthode', () => {
    const root = join(__dirname, '..', '..', 'src');
    const writers = sources(root).filter((f) => /INSERT\s+(OR\s+\w+\s+)?INTO\s+milestone_decisions|UPDATE\s+milestone_decisions\s+SET|DELETE\s+FROM\s+milestone_decisions/.test(readFileSync(f, 'utf8')));
    expect(writers.map((f) => f.slice(root.length + 1).replace(/\\/g, '/'))).toEqual(['backend/modules/core/phases.ts']);
    const text = readFileSync(join(root, 'backend', 'modules', 'core', 'phases.ts'), 'utf8');
    expect(text.match(/INSERT INTO milestone_decisions/g)).toHaveLength(1);
    const lines = text.split('\n');
    const calls = lines.map((l, i) => [l, i] as const).filter(([l]) => l.includes('this.recordDecision('));
    expect(calls).toHaveLength(3);
    const owners = new Set<string>();
    for (const [, i] of calls) {
      // Début de la méthode qui appelle : la dernière déclaration de méthode (deux espaces d'indentation) au-dessus de l'appel.
      let start = i;
      while (start > 0 && !/^ {2}(private |public )?[a-zA-Z]+\(/.test(lines[start]!)) start--;
      const body = lines.slice(start, i).join('\n');
      owners.add(/^ {2}(?:private |public )?([a-zA-Z]+)\(/.exec(lines[start]!)![1]!);
      expect(body).toContain('this.assertReservedDecider(');
      expect(body.indexOf('this.assertReservedDecider(')).toBeLessThan(body.lastIndexOf('this.validateDecision(') < 0 ? Infinity : body.lastIndexOf('this.validateDecision('));
    }
    expect([...owners].sort()).toEqual(['close', 'decide', 'decidePoint']);
  });
});
