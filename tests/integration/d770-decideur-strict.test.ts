/**
 * D-770 à D-772 : une méthode peut refuser la décision d'une autre personne que le décideur prévu, pour un point, une sortie d'étape et la clôture.
 * Ordinateur seul et équipe de deux vrais Espaces de travail, délégataire pendant une absence, décision reçue, attribution des rôles.
 */
import { expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';
import { admet, ana, equipeAssemblee, membre, ordinateur, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const STRICT = { approval: 'reserved' as const, deciderRole: 'sponsor', delegateRoles: ['suppleant'], strict: true as const };
const phaseKey = phasesMethod.phases[0]!.key;
/** Une seule étape sans prérequis, avec un point : la décision ne tient qu'à la personne. */
function methode(strict = true): MethodDefinition {
  const d = structuredClone(phasesMethod);
  const { strict: _s, ...reserved } = STRICT;
  const r = strict ? STRICT : reserved;
  return {
    ...d,
    key: strict ? 'user.strict' : 'user.reservee',
    version: '1.0.0',
    name: 'Décideur strict',
    formatVersion: 2,
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }, { key: 'suppleant', label: 'Suppléant' }],
    phases: [{ key: phaseKey, label: 'Unique', exit: { label: 'Fin', checks: [], ...r }, points: [{ id: 'pt_go', label: 'Go', level: 'info', checks: [], ...r }] }],
    closure: { checks: [], ...r },
  } as unknown as MethodDefinition;
}
const today = toIsoDate(new Date());
const rev = async (o: Ordinateur, id: string) => (await o.call('projects.get', { id })).project.rev;
const point = async (o: Ordinateur, id: string, more: object = {}) => o.call('phases.decide', { projectId: id, rev: await rev(o, id), phaseKey, pointKey: 'pt_go', kind: 'approved', ...more } as never);
const sortie = async (o: Ordinateur, id: string, more: object = {}) => o.call('phases.decide', { projectId: id, rev: await rev(o, id), phaseKey, kind: 'approved', ...more } as never);
const clore = async (o: Ordinateur, id: string, more: object = {}) => o.call('projects.close', { id, rev: await rev(o, id), kind: 'approved', comment: 'Bilan.', ...more } as never);
const role = (o: Ordinateur, projectId: string, roleKey: string, person: string | null, more: object = {}) => o.call('phases.assignRole', { projectId, roleKey, person, ...more } as never);
const derniere = async (o: Ordinateur, id: string, action = 'milestone_decided') => (await o.call('history.list', { projectId: id, limit: 50 })).find((e) => e.action === action)!.data as Record<string, unknown>;
const refuse = (message: string) => ({ code: 'FORBIDDEN', message: expect.stringContaining(message) as string });

async function seul(def = methode()): Promise<string> {
  await ana.call('methods.importDefinition', { definition: def });
  return (await ana.call('projects.create', { name: 'Seul', methodKey: def.key })).id;
}

it('sans ce réglage, rien ne change : la décision d’une autre personne est acceptée et notée', async () => {
  const id = await seul(methode(false));
  await role(ana, id, 'sponsor', 'Marie Martin');
  expect((await ana.call('phases.overview', { projectId: id })).approval).not.toHaveProperty('strict');
  await point(ana, id);
  expect((await derniere(ana, id)).summary).toBe('Point « Go » : validé — décision prise par Ana, décideur attendu : Marie Martin (rôle « Sponsor »)');
  await expect(sortie(ana, id, { received: { person: 'Marie Martin', source: 'comité' } })).rejects.toMatchObject({ code: 'VALIDATION' });
}, 60_000);

it('ordinateur seul : personne au rôle, refusé ; une autre personne, seulement sa décision reçue', async () => {
  const id = await seul();
  for (const essai of [point, sortie]) {
    await expect(essai(ana, id)).rejects.toMatchObject(refuse('Personne ne tient le rôle « Sponsor »'));
    await expect(essai(ana, id, { kind: 'rejected', comment: 'Non' })).rejects.toMatchObject(refuse('Personne ne tient le rôle « Sponsor »'));
  }
  await role(ana, id, 'sponsor', 'Marie Martin');
  expect((await ana.call('phases.overview', { projectId: id })).approval!.strict).toEqual({ deciders: ['Marie Martin'], mine: false, receive: true, refusal: null });
  await expect(point(ana, id)).rejects.toMatchObject(refuse('Cette décision revient à Marie Martin'));
  await expect(point(ana, id, { received: { person: 'Paul Durand', source: 'comité' } })).rejects.toMatchObject(refuse('doit venir de Marie Martin'));
  expect((await ana.call('phases.overview', { projectId: id })).decisions).toEqual([]);

  const vue = await point(ana, id, { comment: 'D’accord', received: { person: 'Marie Martin', source: 'comité du 12 janvier' } });
  expect(vue.decisions[0]).toMatchObject({ decidedBy: 'Ana', comment: 'D’accord — Décision de Marie Martin, inscrite par Ana : comité du 12 janvier' });
  expect(await derniere(ana, id)).toMatchObject({ strict: true, receivedDecision: { person: 'Marie Martin', source: 'comité du 12 janvier' }, summary: 'Point « Go » : validé — « D’accord » — décision de Marie Martin, inscrite par Ana (comité du 12 janvier)' });

  // La personne de l'ordinateur tient le rôle : elle décide sans rien préciser.
  await role(ana, id, 'sponsor', 'Ana');
  await sortie(ana, id);
  expect((await derniere(ana, id)).summary).toBe('Jalon « Fin » : validé');
  await role(ana, id, 'sponsor', 'Marie Martin');
  await expect(clore(ana, id)).rejects.toMatchObject(refuse('Cette décision revient à Marie Martin'));
  expect(await clore(ana, id, { received: { person: 'Marie Martin', source: 'courriel du 3 mars' } })).toMatchObject({ status: 'closed' });
  expect((await ana.call('projects.closureOverview', { id })).decisions[0]!.comment).toBe('Bilan. — Décision de Marie Martin, inscrite par Ana : courriel du 3 mars');
}, 60_000);

it('délégataire : seulement pendant une absence déclarée du titulaire', async () => {
  const id = await seul();
  await role(ana, id, 'sponsor', 'Marie Martin');
  await role(ana, id, 'suppleant', 'Ana');
  await expect(point(ana, id)).rejects.toMatchObject(refuse('Cette décision revient à Marie Martin'));
  // Absence à venir : elle ne compte pas encore.
  await role(ana, id, 'sponsor', 'Marie Martin', { absence: { from: addDays(today, 5), to: addDays(today, 6) } });
  await expect(point(ana, id)).rejects.toMatchObject(refuse('Cette décision revient à Marie Martin'));
  await role(ana, id, 'sponsor', 'Marie Martin', { absence: { from: addDays(today, -1), to: addDays(today, 1) } });
  expect((await ana.call('phases.overview', { projectId: id })).approval!.strict).toMatchObject({ deciders: ['Marie Martin', 'Ana'], mine: true });
  await point(ana, id);
  expect((await derniere(ana, id)).summary).toContain('pendant l’absence de Marie Martin');
}, 60_000);

it('en équipe : refusé aux autres, permis au décideur ; seule la personne responsable inscrit et attribue', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: methode() });
  const id = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'user.strict' })).id;
  await role(ana, id, 'sponsor', 'Ana');
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: id, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);

  expect((await bo.call('phases.overview', { projectId: id })).approval!.strict).toMatchObject({ mine: false, receive: false, refusal: expect.stringContaining('revient à Ana') as string });
  await expect(point(bo, id)).rejects.toMatchObject(refuse('Cette décision revient à Ana'));
  await expect(point(bo, id, { received: { person: 'Ana', source: 'téléphone' } })).rejects.toMatchObject(refuse('Cette décision revient à Ana'));
  // Se nommer, ou déclarer l'absence d'un autre, lèverait le blocage.
  await expect(role(bo, id, 'sponsor', 'Bo')).rejects.toMatchObject(refuse('seule la personne responsable'));
  await expect(role(bo, id, 'suppleant', 'Bo')).rejects.toMatchObject(refuse('seule la personne responsable'));
  await expect(role(bo, id, 'sponsor', 'Ana', { absence: { from: today, to: today } })).rejects.toMatchObject(refuse('seule la personne responsable'));

  await role(ana, id, 'sponsor', 'Bo');
  await tour(ana, bo);
  await expect(point(ana, id)).rejects.toMatchObject(refuse('Cette décision revient à Bo'));
  await point(bo, id);
  await tour(ana, bo);
  await sortie(ana, id, { received: { person: 'Bo', source: 'comité' } });
  await tour(ana, bo);
  expect((await bo.call('phases.overview', { projectId: id })).decisions.map((d) => d.decidedBy).sort()).toEqual(['Ana', 'Bo']);
  // Clôturer reste au responsable (D-535) : il inscrit la décision de Bo.
  await tour(ana, bo);
  await expect(clore(bo, id)).rejects.toMatchObject({ message: expect.stringContaining('responsable') as string });
  await expect(clore(ana, id)).rejects.toMatchObject(refuse('Cette décision revient à Bo'));
  expect(await clore(ana, id, { received: { person: 'Bo', source: 'comité' } })).toMatchObject({ status: 'closed' });
}, 120_000);

it('en équipe : ni le nom de l’ordinateur, ni la réunion de deux fiches ne font d’un membre le décideur', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: methode() });
  const id = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'user.strict' })).id;
  await role(ana, id, 'sponsor', 'Paul Durand');
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: id, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);
  await bo.call('people.merge', { keep: 'Bo', absorb: 'Paul Durand', confirmed: true });
  expect((await bo.call('phases.overview', { projectId: id })).roles!.find((r) => r.key === 'sponsor')!.person).toBe('Paul Durand');
  await expect(point(bo, id)).rejects.toMatchObject(refuse('Cette décision revient à Paul Durand'));
  await bo.call('profile.update', { name: 'Paul Durand', acknowledged: true } as never);
  await expect(point(bo, id)).rejects.toMatchObject(refuse('Cette décision revient à Paul Durand'));
}, 90_000);

it('en équipe : un désaccord sur le rôle qui décide se règle par la personne responsable seulement', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: methode() });
  const id = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'user.strict' })).id;
  await role(ana, id, 'sponsor', 'Bo');
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: id, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);
  // Une saisie qu'un ancien programme aurait encore permise à Bo, en même temps que le changement de titulaire.
  bo.s.tx(() => bo.s.db.run('UPDATE projects SET role_assignments = ? WHERE id = ?', JSON.stringify({ sponsor: { person: 'Bo', accountId: null, label: 'Sponsor ' } }), id));
  await new Promise((fait) => setTimeout(fait, 20));
  await role(ana, id, 'sponsor', 'Paul Durand');
  await tour(ana, bo, ana, bo);
  const avis = async (o: Ordinateur) => (await o.call('team.review', {} as never)).entries.find((e) => e.projectId === id && e.kind === 'value');
  expect((await avis(ana))?.actions).toContain('other');
  const chezBo = await avis(bo);
  expect(chezBo).toMatchObject({ actions: [], message: expect.stringContaining('seule la personne responsable') as string });
}, 90_000);
