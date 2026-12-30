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
const revDe = async (o: Ordinateur, id: string) => o.s.db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev;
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
  o.triche = true;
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
    expect(gardees.map((e) => e.lines.map((l) => l.text))).toEqual(expect.arrayContaining([expect.arrayContaining(['7 j'])]));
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

  it('des heures déjà là puis changées : l’ancienne valeur revient, la nouvelle reste chez son auteur et se propose au responsable', async () => {
    const { bo, projet, item, lui } = await monter();
    await saisir(bo, projet, lui, item, LUN, 2);
    await tour(bo, ana, bo);
    await acces(ana, projet, bo, 'Lecture');
    await ana.echange();
    await saisir(bo, projet, lui, item, LUN, 3);
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) expect(heures(o), o.nom).toEqual([`${LUN} 2`]);
    const [gardee, ...autres] = await aVerifier(bo, 'refused');
    expect(autres).toEqual([]);
    expect(gardee!.lines.map((l) => [l.text, l.now])).toEqual([['3 j', '2 j']]);
    const [proposee] = await aVerifier(ana, 'late');
    expect(JSON.stringify(proposee!.lines)).toContain('3');
    // Le responsable les reprend : il n'y a plus rien à dire à personne.
    await saisir(ana, projet, lui, item, LUN, 3);
    await tour(ana, bo);
    expect([...(await aVerifier(bo, 'refused')), ...(await aVerifier(ana, 'late'))]).toEqual([]);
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
    // Ajoutées, elles comptent aussi chez leur auteur, encore en Lecture : son avis part.
    const [ajout] = await aVerifier(ana, 'late');
    await ana.call('team.proposeAgain', { id: ajout!.id, mark: ajout!.mark });
    await tour(ana, bo, bo);
    expect(heures(bo)).toContain(`${MER} 1`);
    expect((await aVerifier(bo, 'refused')).flatMap((e) => e.lines.map((l) => l.text))).not.toContain('1');
  });

  it('ce qui est effacé n’est pas proposé ; une horloge qui recule ne change pas la dernière valeur', async () => {
    const { bo, projet, item, lui } = await monter();
    fige();
    await acces(ana, projet, bo, null);
    await tour(ana);
    await saisir(bo, projet, lui, item, LUN, 7);
    await bo.call('timesheets.setFor', { projectId: projet, personId: lui, entries: [{ itemId: item, day: LUN, quantity: null }] });
    await saisir(bo, projet, lui, item, MAR, 7);
    bo.s.db.run("UPDATE team_ops SET at = '2030-01-01T00:00:00.000Z' WHERE state = 'accepted' AND scope LIKE 'time.%' AND seq = (SELECT max(seq) FROM team_ops WHERE scope LIKE 'time.%' AND device_id = ?)", soi(bo).device_id);
    await saisir(bo, projet, lui, item, MAR, 2);
    await enCachette(bo);
    await tour(ana);
    expect((await aVerifier(ana, 'late')).map((e) => e.lines.map((l) => l.text))).toEqual([['2 j']]);
  });

  it('un jour validé attend son visa, une fiche réunie se compte, un élément à la corbeille revient avec ses temps', async () => {
    const { bo, projet, item, lui } = await monter();
    const autre = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Essai', fields: { charge: 1 } })).id;
    await ana.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    await saisir(bo, projet, lui, item, LUN, 1);
    const bob = (await ana.call('people.add', { name: 'Bob' })).people.find((p) => p.name === 'Bob')!.id;
    const suivant = '2026-11-24';
    await saisir(ana, projet, bob, item, suivant, 3);
    await ana.call('people.merge', { keep: 'Bo', absorb: 'Bob', confirmed: true });
    await tour(ana, bo, ana);
    await ana.call('timesheets.approve', semaine(projet, lui));
    await tour(ana, bo);
    fige();
    await acces(ana, projet, bo, null);
    await ana.call('items.delete', { id: autre, rev: await revDe(ana, autre) });
    await tour(ana);
    await bo.call('timesheets.setFor', { projectId: projet, personId: lui, entries: [{ itemId: item, day: suivant, quantity: 5 }, { itemId: autre, day: suivant, quantity: 2 }] });
    triche(bo, 'time', ligne('insert', 'timesheets_entries', [item, lui, MAR], { project_id: projet, item_id: item, person_id: lui, day: MAR, quantity: 4, unit: 'j', updated_at: '2026-12-01T00:00:00.000Z', updated_by: 'Bo' }));
    await enCachette(bo);
    await tour(ana);
    const [carte] = await aVerifier(ana, 'late');
    expect(carte!.lines).toMatchObject([{ text: '4 j', now: null }, { text: '5 j', now: '3 j' }]);
    expect(carte!.message).toContain('retirez d’abord son visa');
    await ana.call('team.proposeAgain', { id: carte!.id, mark: carte!.mark });
    expect(heures(ana)).toEqual([`${LUN} 1`, `${suivant} 5`]);
    const [reste] = await aVerifier(ana, 'late');
    expect(reste).toMatchObject({ actions: ['seen'], lines: [{ text: '4 j' }] });
    await ana.call('timesheets.unapprove', semaine(projet, lui));
    const [libre] = await aVerifier(ana, 'late');
    expect(libre!.actions).toEqual(['again', 'seen']);
    await ana.call('team.readReview', { entries: [{ id: libre!.id, mark: libre!.mark }] });
    expect(await aVerifier(ana, 'late')).toEqual([]);
    await ana.call('items.restore', { id: autre, rev: await revDe(ana, autre) });
    expect((await aVerifier(ana, 'late')).map((e) => e.lines.map((l) => l.text))).toEqual([['2 j']]);
  });

  it('écarter une heure n’en cache pas d’autres, refusées plus tard par un retrait plus ancien', async () => {
    const dan = await ordinateur('Dan');
    const bo = await ordinateur('Bo');
    await admet(ana, dan);
    await admet(ana, bo);
    await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
    const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(dan)).id, access: { kind: 'owner' } }, { memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
    await tour(ana, dan, bo, ana);
    const lui = await idDe(bo, 'Bo');
    await acces(dan, projet, bo, null);
    await saisir(bo, projet, lui, item, LUN, 5);
    await saisir(bo, projet, lui, item, MAR, 6);
    await tour(bo, ana);
    expect(heures(ana)).toEqual([`${LUN} 5`, `${MAR} 6`]);
    fige();
    await acces(ana, projet, bo, 'Lecture');
    await tour(ana);
    await saisir(bo, projet, lui, item, MER, 1);
    await enCachette(bo);
    await tour(ana);
    const [carte] = await aVerifier(ana, 'late');
    expect(carte!.lines.map((l) => l.text)).toEqual(['1 j']);
    await ana.call('team.readReview', { entries: [{ id: carte!.id, mark: carte!.mark }] });
    await tour(dan, ana);
    const apres = (await aVerifier(ana, 'late')).flatMap((e) => e.lines.map((l) => l.text));
    expect(apres).toEqual(heures(ana).length === 0 ? ['5 j', '6 j'] : []);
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
    // Ce qui s'en lit encore ne s'ajoute pas d'un clic.
    expect((await aVerifier(ana, 'late')).filter((e) => e.actions.includes('again'))).toEqual([]);
  });

  it.each(['membre', 'ordinateur'])('en attente quand le %s est retiré, elles restent à lire', async (quoi) => {
    const { bo, projet, item, lui } = await monter();
    fige();
    await acces(ana, projet, bo, null);
    await tour(ana);
    await saisir(bo, projet, lui, item, LUN, 5);
    await enCachette(bo);
    await tour(ana);
    expect((await aVerifier(ana, 'late')).map((e) => e.actions)).toEqual([['again', 'seen']]);
    if (quoi === 'membre') await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    else await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
    await tour(ana);
    const [carte] = await aVerifier(ana, 'late');
    expect(carte).toMatchObject({ actions: ['seen'], lines: [{ text: '5 j' }] });
    expect(carte!.message).toContain('vérifiez ces temps avec la personne');
    await saisir(ana, projet, lui, item, LUN, 4);
    expect(await aVerifier(ana, 'late')).toEqual([]);
  });

  it('plus de douze : le nombre, le total et les plus grands se lisent', async () => {
    const { bo, projet, item, lui } = await monter();
    fige();
    await acces(ana, projet, bo, null);
    await tour(ana);
    const jours = Array.from({ length: 14 }, (_, i) => ({ itemId: item, day: `2026-11-${String(i + 1).padStart(2, '0')}`, quantity: i === 13 ? 900 : 1 }));
    await bo.call('timesheets.setFor', { projectId: projet, personId: lui, entries: jours });
    await enCachette(bo);
    await tour(ana);
    const [carte] = await aVerifier(ana, 'late');
    expect(carte!.message).toContain('14 temps, 913 j en tout');
    expect(carte!.more).toBe(true);
    expect(carte!.lines).toHaveLength(12);
    expect(carte!.lines.at(-1)!.text).toBe('900 j');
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

  it('ni un visa ni un temps ne s’efface « pour de bon », même avec la Suppression : la case resterait fermée à tous', async () => {
    const eve = await ordinateur('Eve');
    const { bo, projet, item, lui } = await monter([eve, 'Suppression']);
    await ana.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    const elle = await idDe(eve, 'Eve');
    await saisir(eve, projet, elle, item, LUN, 3);
    await saisir(bo, projet, lui, item, MAR, 4);
    await tour(eve, bo, ana);
    await ana.call('timesheets.approve', semaine(projet, elle));
    await tour(ana, eve);
    triche(eve, 'time', ligne('purge', 'timesheets_visas', [projet, elle, LUN, DIM]));
    triche(eve, 'time', ligne('purge', 'timesheets_entries', [item, lui, MAR]));
    await tour(eve, ana, bo);
    for (const o of [ana, bo]) expect([visas(o).length, heures(o)], o.nom).toEqual([1, [`${LUN} 3`, `${MAR} 4`]]);
    expect(refusDe(ana, eve, 'time.%')).toHaveLength(2);
    // Un élément effacé pour de bon emporte encore ses temps, partout.
    const autre = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Essai', fields: { charge: 1 } })).id;
    await saisir(ana, projet, await idDe(ana, 'Ana'), autre, MER, 2);
    await tour(ana, bo);
    expect(heures(bo)).toContain(`${MER} 2`);
    await ana.call('items.delete', { id: autre, rev: await revDe(ana, autre) });
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: autre }] });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(heures(o), o.nom).not.toContain(`${MER} 2`);
  });

  it('corbeille vidée sans savoir son droit baissé : l’effacement est refusé, les heures de tous restent', async () => {
    const chloe = await ordinateur('Chloé');
    const eve = await ordinateur('Eve');
    const { projet, item } = await monter([eve, 'Suppression'], [chloe, 'Modification']);
    await saisir(chloe, projet, await idDe(chloe, 'Chloé'), item, LUN, 5);
    await tour(chloe, ana, eve);
    await ana.call('items.delete', { id: item, rev: await revDe(ana, item) });
    await tour(ana, eve, chloe);
    fige();
    await acces(ana, projet, eve, 'Modification');
    await tour(ana, chloe);
    await eve.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: item }] });
    expect(heures(eve)).toEqual([]);
    await enCachette(eve);
    await tour(ana, chloe, eve, ana);
    await ana.call('items.restore', { id: item, rev: await revDe(ana, item) });
    await tour(ana, chloe, eve);
    for (const o of [ana, chloe, eve]) expect(heures(o), o.nom).toEqual([`${LUN} 5`]);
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
    for (const [jour, n] of [['pas un jour', 5], ['2026-02-30', 5], [MAR, -500], [MAR, 1e9], [MAR, 0.001]] as const) triche(bo, 'time', temps(jour, n));
    triche(bo, 'time', temps(LUN, 1));
    await tour(bo, ana);
    expect((await personnes(ana)).find((p) => p.id === cousine)).toMatchObject({ name: 'Cousine Zoé', aliases: [] });
    expect((await ana.call('resources.capacities', undefined)).map((c) => c.capacity)).toEqual([4]);
    // Changée ici ensuite, elle ne part pas non plus.
    await ana.call('resources.setCapacity', { personId: cousine, unit: 'j', period: 'week', capacity: 5 });
    await ana.call('resources.setCapacity', { personId: cousine, unit: 'j', period: 'week', capacity: 4 });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(o.s.db.all("SELECT 1 AS x FROM team_rows WHERE tbl = 'people_cited' AND key LIKE ? AND device_id = ?", `%${cousine}%`, soi(ana).device_id), o.nom).toEqual([]);
    // En deux envois non plus.
    triche(bo, 'time', ligne('update', 'people_cited', [projet, cousine], { name: 'Encore autre', capacities: '[{"unit":"j","period":"week","capacity":98}]' }));
    await tour(bo, ana);
    expect((await personnes(ana)).find((p) => p.id === cousine)).toMatchObject({ name: 'Cousine Zoé', aliases: [] });
    expect((await ana.call('resources.capacities', undefined)).map((c) => c.capacity)).toEqual([4]);
    expect(heures(ana)).toEqual([`${LUN} 1`]);
    expect(refusDe(ana, bo, 'time.%')).toHaveLength(5);
  });
});
