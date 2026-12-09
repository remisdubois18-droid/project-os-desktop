/**
 * Mandat D-288, tranche j4a (S04-b, UC-20, UC-09 ; D-297, D-64) : absence datée du titulaire d'un rôle du projet, sur l'application
 * réelle (backend sur un dossier temporaire, horloge fixée au 15/12/2026, poste seul).
 * Méthode à la manière de s05 : point « Arbitrage budgétaire » réservé au « Responsable du budget », délégataire prévu « Suppléant ».
 * Marie Martin tient « Responsable du budget », Luc Petit « Suppléant ».
 * - enregistrer (une absence seule est une écriture), relire après réouverture, retirer (marquée, jamais effacée) ;
 * - changer la personne du rôle : absence gardée, sans effet ; changer le Suppléant : le délégataire relevé reste Luc (A+) ;
 * - refus : dates, début après fin, rôle non attribué, rôle absent de la méthode, personne différente du titulaire, projet clôturé ;
 * - trace de l'historique ; décision du point pendant l'absence (trace) et hors absence (rien de plus) ;
 * - vue d'avant inchangée sans absence.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const POINT = 'pt_arbitrage';
const clock = { at: new Date(2026, 11, 15, 10, 0, 0).getTime() };
let env: TestEnv;
let app: BackendApp;
let dir: string;
beforeEach(async () => {
  env = testEnv();
  clock.at = new Date(2026, 11, 15, 10, 0, 0).getTime();
  app = env.makeApp({ clock: () => new Date(clock.at) });
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Quartiers' });
});
afterEach(() => env.cleanup());

function methode(): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  return {
    ...d,
    key: 'user.j4a_absence',
    version: '1.0.0',
    name: 'Aménagement (absence)',
    formatVersion: 2,
    projectRoles: [
      { key: 'resp_budget', label: 'Responsable du budget' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    phases: d.phases.map((p, i) =>
      i === 0 ? { ...p, points: [{ id: POINT, label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }] } : p,
    ),
  } as MethodDefinition;
}

async function projet(): Promise<string> {
  await app.call('methods.importDefinition', { definition: methode() });
  const p = await app.call('projects.create', { name: 'Square des Tilleuls', methodKey: 'user.j4a_absence', methodVersion: '1.0.0' });
  await app.call('phases.assignRole', { projectId: p.id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await app.call('phases.assignRole', { projectId: p.id, roleKey: 'suppleant', person: 'Luc Petit' });
  return p.id;
}
const ABS = { from: '2026-12-10', to: '2026-12-20' };
/** Relevé que l'écran montre et envoie (titulaire, délégataires prévus) ; le noyau le contrôle (relance 1, C1 à C3). */
const RELEVE = { holder: { person: 'Marie Martin', accountId: null }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] };
const absent = (projectId: string, absence: Json, person = 'Marie Martin') =>
  app.call('phases.assignRole', { projectId, roleKey: 'resp_budget', person, absence: 'from' in absence && !('holder' in absence) ? { ...absence, ...RELEVE } : absence } as never) as Promise<Json>;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const role = (v: Json, key = 'resp_budget'): Json => (v.roles as Json[]).find((r) => r.key === key)!;
const point = (v: Json): Json => (v.points as Json[]).find((p) => p.key === POINT)!;
const rolesText = (id: string) => app.requireSession().db.get<{ r: string | null }>('SELECT role_assignments AS r FROM projects WHERE id = ?', id)!.r;
const events = (id: string) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', id)!.n;
const lastEvent = (id: string, action: string): Json => {
  const row = app.requireSession().db.get<{ data: string; changes: string; at: string }>(`SELECT data, changes, at FROM events WHERE project_id = ? AND action = ? ORDER BY seq DESC LIMIT 1`, id, action)!;
  return { data: JSON.parse(row.data), changes: JSON.parse(row.changes), at: row.at };
};
async function refus(id: string, attempt: () => Promise<unknown>): Promise<{ code: string; message: string }> {
  const before = { events: events(id), roles: rolesText(id) };
  let err: { code: string; message: string } | null = null;
  try {
    await attempt();
  } catch (e) {
    err = e as { code: string; message: string };
  }
  if (!err) throw new Error('appel accepté');
  expect({ events: events(id), roles: rolesText(id) }).toEqual(before);
  return err;
}

describe('j4a — absence datée du titulaire, poste seul', () => {
  it('sans absence : la vue d’avant, sans membre nouveau', async () => {
    const id = await projet();
    const v = await vue(id);
    expect('absences' in role(v)).toBe(false);
    expect('holderAbsence' in point(v).approval).toBe(false);
    expect(JSON.parse(rolesText(id)!)).toEqual({
      resp_budget: { person: 'Marie Martin', accountId: null, label: 'Responsable du budget' },
      suppleant: { person: 'Luc Petit', accountId: null, label: 'Suppléant' },
    });
  });

  it('enregistrer : absence gardée avec le titulaire et le délégataire relevés ; historique ; note du point ; relue après réouverture', async () => {
    const id = await projet();
    const before = events(id);
    const v = await absent(id, ABS);
    // Une absence seule est une écriture (la personne du rôle ne change pas).
    expect(events(id)).toBe(before + 1);
    const abs = role(v).absences as Json[];
    expect(abs).toHaveLength(1);
    expect(abs[0]).toMatchObject({
      from: '2026-12-10',
      to: '2026-12-20',
      holder: { person: 'Marie Martin', accountId: null },
      delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }],
      state: 'current',
    });
    expect(abs[0]!.withdrawnAt).toBeUndefined();
    expect(typeof abs[0]!.id).toBe('string');
    const e = lastEvent(id, 'role_assigned');
    expect(e.data.summary).toBe('Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12');
    expect(e.data.absence).toMatchObject({ id: abs[0]!.id, from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: ['Luc Petit'] });
    // Clé de changement hors du préfixe `roles.` (la reprise ne la lit pas comme une personne).
    // Valeur de la trace : l'absence entière (dates, titulaire, délégataires relevés).
    expect(e.changes).toEqual([{ field: `absences.resp_budget.${abs[0]!.id}`, before: null, after: 'du 10/12/2026 au 20/12/2026, Marie Martin ; délégataire prévu : Luc Petit (« Suppléant »)' }]);
    expect(point(v).approval.holderAbsence).toEqual({ id: abs[0]!.id, from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] });
    // Relecture après réouverture.
    await app.call('workspace.close');
    app = env.makeApp({ clock: () => new Date(clock.at) });
    await app.call('workspace.open', { directory: dir });
    expect(role(await vue(id)).absences).toEqual(abs);
  });

  it('forme canonique : absences triées par début puis identifiant, quel que soit l’ordre de saisie', async () => {
    const id = await projet();
    await absent(id, { from: '2027-02-01', to: '2027-02-03' });
    await absent(id, ABS);
    const stored = JSON.parse(rolesText(id)!) as Json;
    expect(Object.keys(stored)).toEqual(['resp_budget', 'suppleant']);
    expect((stored.resp_budget.absences as Json[]).map((a) => a.from)).toEqual(['2026-12-10', '2027-02-01']);
    expect(Object.keys(stored.resp_budget)).toEqual(['person', 'accountId', 'label', 'absences']);
    expect(Object.keys(stored.resp_budget.absences[0])).toEqual(['id', 'from', 'to', 'holder', 'delegates']);
    expect('absences' in stored.suppleant).toBe(false);
    expect(role(await vue(id)).absences.map((a: Json) => a.state)).toEqual(['current', 'upcoming']);
  });

  it('retirer : marquée retirée, jamais effacée ; historique ; plus de note au point', async () => {
    const id = await projet();
    const v = await absent(id, ABS);
    const absId = role(v).absences[0].id as string;
    clock.at += 60_000;
    const w = await absent(id, { withdraw: absId });
    const abs = role(w).absences as Json[];
    expect(abs).toHaveLength(1);
    expect(abs[0]).toMatchObject({ id: absId, state: 'withdrawn', withdrawnAt: new Date(clock.at).toISOString() });
    expect('holderAbsence' in point(w).approval).toBe(false);
    const e = lastEvent(id, 'role_assigned');
    expect(e.data.summary).toBe('Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12 retirée');
    expect(e.changes).toEqual([{ field: `absences.resp_budget.${absId}`, before: 'du 10/12/2026 au 20/12/2026, Marie Martin ; délégataire prévu : Luc Petit (« Suppléant »)', after: null }]);
    // Réenregistrer les mêmes dates après le retrait : une absence nouvelle, la retirée reste marquée.
    const again = role(await absent(id, ABS)).absences as Json[];
    expect(again.map((a) => a.state).sort()).toEqual(['current', 'withdrawn']);
    expect(new Set(again.map((a) => a.id)).size).toBe(2);
    // Déjà retirée, ou inconnue : refus sans écriture.
    expect((await refus(id, () => absent(id, { withdraw: absId }))).message).toBe('Cette absence est déjà retirée.');
    expect((await refus(id, () => absent(id, { withdraw: '0190d8c4-0000-7000-8000-000000000000' }))).message).toBe('Absence inconnue pour ce rôle.');
  });

  it('A+ : le Suppléant change, l’absence garde Luc ; la même absence en place est refusée ; retirée puis déclarée de nouveau : Paul relevé', async () => {
    const id = await projet();
    const v = await absent(id, ABS);
    const absId = role(v).absences[0].id as string;
    await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Paul Durand' });
    let x = await vue(id);
    expect(role(x).absences[0].delegates[0].person).toBe('Luc Petit');
    expect(point(x).approval.holderAbsence.delegates[0].person).toBe('Luc Petit');
    // Relevé périmé envoyé (Luc) : refus, rien d'écrit.
    expect((await refus(id, () => absent(id, { from: '2027-01-04', to: '2027-01-08', ...RELEVE }))).message).toBe(
      'Les délégataires prévus ont changé depuis l’ouverture de la fenêtre : rouvrez-la pour voir les personnes à jour.',
    );
    const paul = { ...RELEVE, delegates: [{ ...RELEVE.delegates[0]!, person: 'Paul Durand' }] };
    expect((await refus(id, () => absent(id, { ...ABS, ...paul }))).message).toBe(
      'Cette absence est déjà déclarée (du 10/12 au 20/12). Pour mettre à jour ses délégataires, retirez-la puis déclarez-la de nouveau.',
    );
    await absent(id, { withdraw: absId });
    x = await absent(id, { ...ABS, ...paul });
    expect(role(x).absences.map((a: Json) => [a.state, a.delegates[0].person]).sort()).toEqual([['current', 'Paul Durand'], ['withdrawn', 'Luc Petit']]);
  });

  it('changer la personne du rôle, ou le vider : absences gardées (D-64), sans effet ; Marie reprend le rôle : son absence vaut de nouveau', async () => {
    const id = await projet();
    await absent(id, ABS);
    let v = (await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Paul Durand' })) as Json;
    expect(role(v).absences).toHaveLength(1);
    expect(role(v).absences[0]).toMatchObject({ holder: { person: 'Marie Martin' }, state: 'stale' });
    expect('holderAbsence' in point(v).approval).toBe(false);
    v = (await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin' })) as Json;
    expect(role(v).absences[0].state).toBe('current');
    // Vider le rôle (relance 1, C4) : le rôle n'est plus attribué, ses absences restent (même forme canonique, personne nulle).
    v = (await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: null })) as Json;
    expect(lastEvent(id, 'role_assigned').data.summary).toBe('Rôle « Responsable du budget » : attribution retirée (Marie Martin)');
    expect(role(v)).toMatchObject({ person: null, accountId: null });
    expect(role(v).absences).toHaveLength(1);
    expect(role(v).absences[0].state).toBe('stale');
    expect(point(v).approval.role.person).toBeNull();
    expect('holderAbsence' in point(v).approval).toBe(false);
    const stored = JSON.parse(rolesText(id)!) as Json;
    expect(Object.keys(stored.resp_budget)).toEqual(['person', 'accountId', 'label', 'absences']);
    expect(stored.resp_budget).toMatchObject({ person: null, accountId: null, label: 'Responsable du budget' });
    // Déclarer une absence sur le rôle vidé : refusé comme un rôle non attribué.
    expect((await refus(id, () => absent(id, { from: '2027-01-04', to: '2027-01-08' }))).message).toBe(
      'Le rôle « Responsable du budget » n’est attribué à personne : attribuez-le avant de déclarer l’absence de son titulaire.',
    );
    // Marie → personne → Marie : l'absence revaut, comme Marie → Paul → Marie.
    v = (await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin' })) as Json;
    expect(role(v).absences[0].state).toBe('current');
    expect(point(v).approval.holderAbsence.holder).toBe('Marie Martin');
    // Rôle sans absence vidé : l'entrée disparaît, comme avant.
    await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: null });
    expect('suppleant' in (JSON.parse(rolesText(id)!) as Json)).toBe(false);
  });

  it('équipe simulée : un compte qui tient le rôle délégataire ne déclare pas l’absence du titulaire (C7) ; un autre compte, si', async () => {
    const id = await projet();
    const claire = (await app.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
    const luc = await app.call('access.createAccount', { name: 'Luc Petit' });
    const admin = (await app.call('access.roles')).find((r: Json) => r.preset === 'admin' || /admin/i.test(r.name))!;
    await app.call('access.assign', { accountId: luc.id, roleId: admin.id, scope: { kind: 'workspace' } });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Luc Petit', accountId: luc.id });
    const releve = { ...RELEVE, delegates: [{ ...RELEVE.delegates[0]!, accountId: luc.id }] };
    await app.call('access.selectAccount', { accountId: luc.id });
    const err = await refus(id, () => absent(id, { ...ABS, ...releve }));
    expect(err.code).toBe('FORBIDDEN');
    expect(err.message).toBe(
      'Vous ne pouvez pas déclarer l’absence de Marie Martin : vous tenez le rôle « Suppléant », délégataire prévu de ce rôle. Un autre compte autorisé à attribuer les rôles du projet doit la déclarer.',
    );
    await app.call('access.selectAccount', { accountId: claire.id });
    expect(role(await absent(id, { ...ABS, ...releve })).absences).toHaveLength(1);
  });

  it('refus sans écriture : dates, début après fin, rôle non attribué, rôle absent de la méthode, autre personne, projet clôturé', async () => {
    const id = await projet();
    expect((await refus(id, () => absent(id, { from: '2026-12-21', to: '2026-12-20' }))).message).toBe('La date de début (21/12/2026) est après la date de fin (20/12/2026).');
    expect((await refus(id, () => absent(id, { from: '1999-12-21', to: '2026-12-20' }))).message).toBe('Date de début invalide : choisissez une date entre 2000 et 2999.');
    expect((await refus(id, () => absent(id, { from: '2026-12-10', to: '2026-02-30' }))).message).toBe('Date de fin invalide : choisissez une date entre 2000 et 2999.');
    expect((await refus(id, () => app.call('phases.assignRole', { projectId: id, roleKey: 'chef', person: 'Claire', absence: { ...ABS, ...RELEVE } } as never))).message).toBe(
      'Le rôle « Chef de projet » n’est attribué à personne : attribuez-le avant de déclarer l’absence de son titulaire.',
    );
    expect((await refus(id, () => app.call('phases.assignRole', { projectId: id, roleKey: 'inconnu', person: 'Claire', absence: { ...ABS, ...RELEVE } } as never))).message).toBe(
      'Rôle inconnu pour la méthode du projet : inconnu.',
    );
    expect((await refus(id, () => absent(id, ABS, 'Paul Durand'))).message).toBe(
      'L’absence se déclare pour la personne qui tient le rôle « Responsable du budget » (Marie Martin) ; changez d’abord l’attribution.',
    );
    // Titulaire porté par l'appel autre que le titulaire actuel : même refus.
    expect((await refus(id, () => absent(id, { ...ABS, ...RELEVE, holder: { person: 'Paul Durand', accountId: null } }))).message).toContain('changez d’abord l’attribution');
    // Délégataire hors méthode porté par l'appel : refus (jamais un délégataire choisi, D-297).
    expect((await refus(id, () => absent(id, { ...ABS, ...RELEVE, delegates: [{ roleKey: 'chef', label: 'Chef de projet', person: 'Claire', accountId: null }] }))).code).toBe('CONFLICT');
    // Projet clôturé (passage de clôture par exception justifiée) : refus habituel d'un projet non modifiable.
    const p = (await app.call('projects.get', { id })).project;
    await app.call('projects.close', { id, rev: p.rev, kind: 'derogation', comment: 'Fin anticipée (essai)' });
    expect((await app.call('projects.get', { id })).project.status).toBe('closed');
    const err = await refus(id, () => absent(id, ABS));
    expect(err.code).not.toBe('INTERNAL');
    expect(err.message).toMatch(/clôtur/);
  });

  it('décision du point pendant l’absence : la trace la cite ; hors absence : rien de plus', async () => {
    const id = await projet();
    const v = await absent(id, ABS);
    const absId = role(v).absences[0].id as string;
    const rev = async () => (await app.call('projects.get', { id })).project.rev;
    const phaseKey = phasesMethod.phases[0]!.key;
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey, pointKey: POINT, kind: 'approved' });
    let e = lastEvent(id, 'milestone_decided');
    expect(e.data.summary).toContain(' — pendant l’absence de Marie Martin du 10/12 au 20/12');
    expect(e.data.reservedApproval).toMatchObject({ as: 'station', holder: 'Marie Martin', holderAbsence: { id: absId, from: '2026-12-10', to: '2026-12-20' } });
    // Le 21/12, hors absence : la décision suivante n'en dit rien.
    clock.at = new Date(2026, 11, 21, 10, 0, 0).getTime();
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey, pointKey: POINT, kind: 'approved' });
    e = lastEvent(id, 'milestone_decided');
    expect(e.data.summary).not.toContain('absence');
    expect('holderAbsence' in e.data.reservedApproval).toBe(false);
  });
});
