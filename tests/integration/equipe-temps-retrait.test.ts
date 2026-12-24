/**
 * D-539, équipe assemblée : heures d'un membre dont l'accès est retiré ou réduit, noms et visas écrits par un programme modifié. Un ordinateur retiré
 * travaille ici sur une vieille copie du dossier : il tait tout ce qui a suivi.
 */
import { cpSync, readdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import { cardIdOf } from '../../src/backend/modules/team/changes/people-cards';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, profil, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

equipeAssemblee();

const [LUN, MAR, MER, DIM] = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-22'] as const;
const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number) => o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity }] });
const heures = (o: Ordinateur) => o.s.db.all<{ day: string; quantity: number }>('SELECT day, quantity FROM timesheets_entries ORDER BY day').map((r) => `${r.day} ${r.quantity}`);
const visas = (o: Ordinateur) => o.s.db.all('SELECT state, created_by FROM timesheets_visas ORDER BY person_id');
const refusDe = (o: Ordinateur, qui: Ordinateur, scope: string) => o.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused' AND scope LIKE ? AND device_id = ? ORDER BY seq", scope, soi(qui).device_id).map((r) => r.reason);
const aVerifier = async (o: Ordinateur, kind: string) => (await o.call('team.review', {})).entries.filter((e) => e.kind === kind);
const acces = async (o: Ordinateur, projectId: string, qui: Ordinateur, nom: string | null) =>
  o.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: nom === null ? { kind: 'none' } : { kind: 'profile', profileId: (await profil(nom)).id } });
const ligne = (kind: TeamRow['kind'], table: string, key: TeamRow['key'], cells: Record<string, TeamValue> = {}): TeamRow => ({ table, key, kind, cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });

/** Programme modifié : écrit ces lignes sans aucun contrôle de son côté. */
function triche(o: Ordinateur, kind: 'team' | 'time', ...rows: TeamRow[]): void {
  o.marque();
  const changes = teamChangesOf(o.s) as unknown as { law: unknown; register: { scopes(): { key: string; scope: { kind: string } }[] }; writeAll(x: unknown): void };
  const { law } = changes;
  changes.law = regles();
  try {
    o.s.tx(() => changes.writeAll([{ scope: changes.register.scopes().find((x) => x.scope.kind === kind)!.key, rows, files: [] }]));
  } finally {
    changes.law = law;
  }
}

const vieux = (): string => `${dossier}-vieux`;
const fige = (): void => cpSync(dossier, vieux(), { recursive: true });
const arbre = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? arbre(join(d, f)) : [join(d, f)]));
/** Échange avec la vieille copie, puis dépose ses seuls fichiers dans le vrai dossier. */
async function enCachette(o: Ordinateur): Promise<void> {
  renameSync(dossier, `${dossier}-vrai`);
  renameSync(vieux(), dossier);
  try {
    await o.echange();
  } finally {
    renameSync(dossier, vieux());
    renameSync(`${dossier}-vrai`, dossier);
  }
  for (const f of arbre(vieux())) if (f.includes(soi(o).device_id)) cpSync(f, f.replace(vieux(), dossier), { recursive: true });
}

async function monter(...autres: [Ordinateur, string][]) {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  for (const [o] of autres) await admet(ana, o);
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  const tous: [Ordinateur, string][] = [[bo, 'Modification'], ...autres];
  const access = [];
  for (const [o, nom] of tous) access.push({ memberId: (await membre(o)).id, access: { kind: 'profile' as const, profileId: (await profil(nom)).id } });
  await ana.call('team.shareProject', { projectId: projet, access });
  await tour(ana, bo, ...autres.map(([o]) => o));
  return { bo, projet, item, lui: await idDe(bo, 'Bo'), elle: await idDe(ana, 'Ana') };
}
const semaine = (projectId: string, personId: string) => ({ projectId, personId, start: LUN, end: DIM });

describe('heures notées après la coupure', () => {
  it('déjà envoyées, elles sont refusées partout ; l’auteur les garde, un responsable les ajoute, une seule fois', async () => {
    const chloe = await ordinateur('Chloé');
    const { bo, projet, item, lui } = await monter([chloe, 'Lecture']);
    await saisir(bo, projet, lui, item, LUN, 5);
    await tour(bo, ana, chloe);
    fige();
    await acces(ana, projet, bo, null);
    await tour(ana, chloe);
    await saisir(bo, projet, lui, item, LUN, 6);
    await saisir(bo, projet, lui, item, MAR, 7);
    await saisir(bo, projet, lui, item, MAR, 2);
    await enCachette(bo);
    await tour(ana, chloe);
    // Ce qui était reçu avant reste ; le reste ne compte nulle part.
    for (const o of [ana, chloe]) expect(heures(o), o.nom).toEqual([`${LUN} 5`]);
    // Chloé, en Lecture, ne reçoit pas la question.
    expect(await aVerifier(chloe, 'late')).toEqual([]);
    const [carte, ...reste] = await aVerifier(ana, 'late');
    expect(reste).toEqual([]);
    expect(carte).toMatchObject({ subject: 'Temps de Bo', mine: false, actions: ['again', 'seen'], lines: [{ text: '6 j', now: '5 j' }, { text: '2 j', now: null }] });
    expect((await ana.call('team.review', {})).mine).toBe(1);
    await ana.call('team.proposeAgain', { id: carte!.id, mark: carte!.mark });
    expect(await aVerifier(ana, 'late')).toEqual([]);
    await tour(ana, chloe);
    for (const o of [ana, chloe]) expect(heures(o), o.nom).toEqual([`${LUN} 6`, `${MAR} 2`]);
    // Changées ensuite par Ana, elles ne sont pas proposées de nouveau.
    await saisir(ana, projet, lui, item, MAR, 1);
    expect(await aVerifier(ana, 'late')).toEqual([]);
    // Bo apprend le retrait : ses saisies sont chez lui, avec la raison.
    await tour(bo);
    const gardees = await aVerifier(bo, 'refused');
    expect(gardees.map((e) => e.lines.map((l) => l.text))).toEqual(expect.arrayContaining([expect.arrayContaining(['7'])]));
    for (const e of gardees) expect(e.message).toContain('Donnez ces temps à la personne responsable du projet');
  });

  it('pas encore envoyées, elles restent chez leur auteur, qui le lit', async () => {
    const { bo, projet, item, lui } = await monter();
    await saisir(bo, projet, lui, item, LUN, 5);
    await acces(ana, projet, bo, null);
    await tour(ana, bo, ana);
    expect(heures(ana)).toEqual([]);
    const [gardee] = await aVerifier(bo, 'refused');
    expect(gardee!.message).toContain('elle est gardée ici');
    expect(gardee!.message).toContain('Donnez ces temps à la personne responsable du projet');
    expect(gardee!.actions).toEqual(['seen']);
  });

  it('écartées, elles ne reviennent pas ; de nouvelles se montrent seules', async () => {
    const { bo, projet, item, lui, elle } = await monter();
    fige();
    await acces(ana, projet, bo, 'Lecture');
    await tour(ana);
    await saisir(bo, projet, lui, item, LUN, 6);
    await saisir(bo, projet, elle, item, LUN, 9);
    await enCachette(bo);
    await tour(ana);
    const [carte] = await aVerifier(ana, 'late');
    // Les temps d'une autre personne ne sont pas proposés.
    expect(carte!.lines.map((l) => l.text)).toEqual(['6 j']);
    await ana.call('team.readReview', { entries: [{ id: carte!.id, mark: carte!.mark }] });
    expect(await aVerifier(ana, 'late')).toEqual([]);
    await saisir(bo, projet, lui, item, MER, 1);
    await enCachette(bo);
    await tour(ana);
    expect((await aVerifier(ana, 'late')).map((e) => e.lines.map((l) => l.text))).toEqual([['1 j']]);
    expect(heures(ana)).toEqual([]);
  });

  it.each([['membre', true], ['ordinateur', true], ['membre', false]] as const)('exclusion (%s, accès retiré d’abord : %s) : rien n’est écrit, rien n’est proposé', async (quoi, dAbord) => {
    const { bo, projet, item, lui } = await monter();
    await saisir(bo, projet, lui, item, LUN, 5);
    await tour(bo, ana);
    await ana.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    await ana.call('timesheets.approve', semaine(projet, lui));
    await tour(ana, bo);
    fige();
    if (dAbord) await acces(ana, projet, bo, null);
    await tour(ana, ana);
    if (quoi === 'membre') await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    else await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
    await tour(ana, ana);
    triche(bo, 'time', ligne('delete', 'timesheets_visas', [projet, lui, LUN, DIM]), ligne('delete', 'timesheets_entries', [item, lui, LUN]));
    await saisir(bo, projet, lui, item, MAR, 9);
    await enCachette(bo);
    await tour(ana, ana);
    expect(heures(ana)).toEqual([`${LUN} 5`]);
    expect(visas(ana)).toEqual([{ state: 'approved', created_by: 'Ana' }]);
    expect(await aVerifier(ana, 'late')).toEqual([]);
  });

  it('deux responsables jugent pareil, quel que soit l’ordre d’arrivée', async () => {
    const [dan, eve, bo, chloe] = [await ordinateur('Dan'), await ordinateur('Eve'), await ordinateur('Bo'), await ordinateur('Chloé')];
    await admet(ana, dan, true);
    await admet(ana, eve, true);
    await admet(ana, bo);
    await admet(ana, chloe);
    await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
    const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
    const edition = { kind: 'profile' as const, profileId: (await profil('Modification')).id };
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(dan)).id, access: { kind: 'owner' } }, { memberId: (await membre(eve)).id, access: { kind: 'owner' } }, { memberId: (await membre(chloe)).id, access: edition }] });
    await tour(ana, dan, eve, chloe, bo, ana);
    await dan.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: edition });
    await tour(dan, bo, eve, chloe, dan, bo);
    fige();
    await acces(eve, projet, bo, null);
    await tour(eve, eve, chloe);
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, MAR, 9);
    await enCachette(bo);
    await tour(chloe, eve);
    await ana.call('team.removeMember', { memberId: (await membre(dan)).id });
    await tour(ana, chloe, eve, ana, chloe, eve, ana);
    for (const o of [ana, chloe, eve]) expect(heures(o), o.nom).toEqual([]);
  }, 60_000);
});

describe('écritures d’un programme modifié', () => {
  it('le nom d’une fiche ne se prend pas à un autre membre, même antidaté, et ne se vide pas', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo);
    const lui = await idDe(bo, 'Bo');
    await expect(bo.call('people.rename', { id: lui, name: 'Chloé' })).rejects.toThrow('se change par un administrateur');
    fige();
    triche(bo, 'team', ligne('update', 'people', [lui], { name: 'Chloé' }));
    const chloe = await ordinateur('Chloé');
    await admet(ana, chloe);
    await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const prive = (await ana.call('projects.create', { name: 'Privé', code: 'PRIV', methodKey: 'exemple.simple_pilotage' })).id;
    const tache = async (responsable: string) => (await ana.call('items.create', { projectId: prive, typeKey: 'action', title: 'À faire', fields: { responsable } })).id;
    const [a, b] = [await tache('Bo'), await tache('Chloé')];
    await enCachette(bo);
    await tour(ana, chloe);
    for (const nom of ['', 'x\u0000y', 'x'.repeat(5000)]) triche(bo, 'team', ligne('update', 'people', [lui], { name: nom }));
    await tour(bo, ana, chloe, ana);
    for (const o of [ana, chloe]) expect((await personnes(o)).map((p) => p.name), o.nom).toEqual(['Ana', 'Bo', 'Chloé']);
    expect([(await ana.call('items.get', { id: a })).fields.responsable, (await ana.call('items.get', { id: b })).fields.responsable]).toEqual(['Bo', 'Chloé']);
    expect(refusDe(ana, bo, 'team')).toHaveLength(4);
    // Un administrateur, lui, le peut, et tout suit.
    await ana.call('people.rename', { id: lui, name: 'Bo Martin' });
    await tour(ana, bo, ana);
    expect(await idDe(bo, 'Bo Martin')).toBe(lui);
  });

  it('un visa : ni changé sous la signature d’un autre, ni retiré par la personne visée ; elle lève un refus en corrigeant', async () => {
    const { bo, projet, item, lui, elle } = await monter();
    await ana.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    await saisir(ana, projet, elle, item, LUN, 3);
    await saisir(bo, projet, lui, item, LUN, 4);
    await tour(bo, ana);
    await ana.call('timesheets.approve', semaine(projet, lui));
    await tour(ana, bo);
    await expect(bo.call('timesheets.unapprove', semaine(projet, lui))).rejects.toThrow('Une autre personne');
    triche(bo, 'time', ligne('insert', 'timesheets_visas', [projet, elle, LUN, DIM], { project_id: projet, person_id: elle, period_start: LUN, period_end: DIM, state: 'approved', reason: null, covered: null }));
    triche(bo, 'time', ligne('delete', 'timesheets_visas', [projet, lui, LUN, DIM]));
    await tour(bo, ana);
    expect(visas(ana)).toEqual([{ state: 'approved', created_by: 'Ana' }]);
    expect(refusDe(ana, bo, 'time.%')).toHaveLength(2);
    await ana.call('timesheets.unapprove', semaine(projet, lui));
    await ana.call('timesheets.refuse', { ...semaine(projet, lui), reason: 'Trop' });
    await tour(ana, bo);
    await saisir(bo, projet, lui, item, LUN, 2);
    await tour(bo, ana);
    expect(visas(ana)).toEqual([]);
    expect(refusDe(ana, bo, 'time.%')).toHaveLength(2);
  });

  it('une fiche privée ne change pas quand un autre la cite à l’aveugle ; un jour ou une quantité impossibles sont refusés', async () => {
    const { bo, projet, item, lui } = await monter();
    const cousine = (await ana.call('people.add', { name: 'Cousine Zoé' })).people.find((p) => p.name === 'Cousine Zoé')!.id;
    await ana.call('resources.setCapacity', { personId: cousine, unit: 'j', period: 'week', capacity: 4 });
    expect(cardIdOf(soi(bo).team_id, 'Cousine Zoé')).toBe(cousine);
    triche(bo, 'time', ligne('insert', 'people_cited', [projet, cousine], { project_id: projet, person_id: cousine, name: 'Autre', capacities: '[{"unit":"j","period":"week","capacity":99}]' }));
    const temps = (day: string, quantity: number) => ligne('insert', 'timesheets_entries', [item, lui, day], { project_id: projet, item_id: item, person_id: lui, day, quantity, unit: 'j', updated_at: '2026-12-01T00:00:00.000Z', updated_by: 'Bo' });
    for (const [jour, n] of [['pas un jour', 5], ['2026-02-30', 5], [MAR, -500], [MAR, 1e9]] as const) triche(bo, 'time', temps(jour, n));
    triche(bo, 'time', temps(LUN, 1));
    await tour(bo, ana);
    expect((await personnes(ana)).find((p) => p.id === cousine)).toMatchObject({ name: 'Cousine Zoé', aliases: [] });
    expect((await ana.call('resources.capacities', undefined)).map((c) => c.capacity)).toEqual([4]);
    expect(heures(ana)).toEqual([`${LUN} 1`]);
    expect(refusDe(ana, bo, 'time.%')).toHaveLength(4);
  });
});
