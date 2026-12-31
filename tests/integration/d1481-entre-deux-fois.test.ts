/** D-1481 : le même fichier de téléphone, importé par deux personnes avant que leurs ordinateurs échangent. Le double se dit, et se réunit d'un geste. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { Item } from '../../src/core/contracts/entities';
import { GUEST_TITLE } from '../../src/core/guests';
import { simpleMethod_1_17_0 } from '../../src/core/methods/builtin/simple-1.17.0';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { withRecommendedVisits } from '../../src/core/visits';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const mark = (n: number) => n.toString(16).padStart(32, '0');
const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('photo')]).toString('base64');

async function monte(def: MethodDefinition, profilBo = 'Modification', autres: string[] = []) {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const tiers: Ordinateur[] = [];
  for (const nom of autres) {
    tiers.push(await ordinateur(nom));
    await admet(ana, tiers.at(-1)!);
  }
  const access = { kind: 'profile' as const, profileId: (await profil(profilBo)).id };
  await ana.call('methods.importDefinition', { definition: def });
  const projectId = (await ana.call('projects.create', { name: 'Fête', code: 'FET', methodKey: def.key })).id;
  await ana.call('team.shareProject', { projectId, access: await Promise.all([bo, ...tiers].map(async (o) => ({ memberId: (await membre(o)).id, access }))) });
  await tour(ana, bo, ...tiers, ana, bo, ...tiers);
  return { bo, tiers, projectId };
}
const fichier = (nom: string, contenu: object) => {
  const path = join(env.root, nom);
  writeFileSync(path, JSON.stringify(contenu));
  return path;
};
const fiches = (o: Ordinateur, projectId: string, type: string) => o.call('items.list', { projectId, typeKeys: [type] }) as Promise<Item[]>;
const EVENEMENT = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition;
const VISITES = withRecommendedVisits({ ...simpleMethod_1_17_0, key: 'test.visites', name: 'Méthode avec visites', version: '1.0.0' });

async function arrivees(o: Ordinateur, projectId: string, filePath: string) {
  const { digest } = await o.call('guests.readArrivals', { projectId, filePath });
  return o.call('guests.importArrivals', { projectId, filePath, digest, companions: true, skip: [] });
}
async function notes(o: Ordinateur, projectId: string, filePath: string) {
  const { digest } = await o.call('visits.readNotes', { projectId, filePath });
  return o.call('visits.importNotes', { projectId, filePath, digest, skip: [] });
}

it('deux personnes ajoutées à l’accueil, entrées par Ana et par Bo : une seule fiche reste, partout', async () => {
  const { bo, projectId } = await monte(EVENEMENT, 'Suppression');
  const alix = await ana.call('items.create', { projectId, typeKey: 'invite', title: GUEST_TITLE, fields: { nom: 'Alix', accompagnants: 3 } } as never);
  await tour(ana, bo);
  const added = [{ id: mark(1), name: 'Eli Roux', organisation: 'Asso', companions: 1 }, { id: mark(2), name: 'Noa Petit', organisation: '', companions: 0 }];
  const filePath = fichier('a.posaccueil', { format: 'project-os/accueil', version: 1, projectId, arrived: [{ id: alix.id, companions: 2 }], added });
  await arrivees(ana, projectId, filePath);
  expect(await ana.call('guests.twins', { projectId })).toEqual([]);
  await arrivees(bo, projectId, filePath);
  await tour(ana, bo, ana, bo);
  expect(await fiches(bo, projectId, 'invite')).toHaveLength(5);

  const twins = await bo.call('guests.twins', { projectId });
  expect(twins).toEqual(await ana.call('guests.twins', { projectId }));
  expect(twins.map((t) => t.same)).toEqual([true, true]);
  // Bo a complété sa fiche d'une personne : ce double-là se regarde avant de choisir.
  const noa = (await fiches(bo, projectId, 'invite')).find((i) => i.fields.nom === 'Noa Petit' && i.createdBy === 'Bo')!;
  await bo.call('items.update', { id: noa.id, rev: noa.rev, fields: { courriel: 'noa@exemple.test' } } as never);
  const now = await bo.call('guests.twins', { projectId });
  expect(now.map((t) => [t.ids.includes(noa.id), t.same])).toEqual(expect.arrayContaining([[true, false], [false, true]]));

  // Un choix qui ne correspond à aucun double ne retire rien.
  await expect(bo.call('guests.keepTwins', { projectId, keep: [{ id: noa.id, over: [alix.id] }] })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(await bo.call('guests.keepTwins', { projectId, keep: now.map(({ ids }) => (ids.includes(noa.id) ? { id: noa.id, over: ids.filter((x) => x !== noa.id) } : { id: ids[0]!, over: ids.slice(1) })) })).toEqual({ removed: 2, restored: 0 });
  await tour(bo, ana);
  for (const o of [ana, bo]) {
    expect((await fiches(o, projectId, 'invite')).map((i) => [i.fields.nom, i.fields.courriel ?? null]).sort()).toEqual([['Alix', null], ['Eli Roux', null], ['Noa Petit', 'noa@exemple.test']]);
    expect(await o.call('guests.twins', { projectId })).toEqual([]);
    // Importé une troisième fois, le fichier ne ramène personne.
    expect(await arrivees(o, projectId, filePath)).toEqual({ arrived: 0, corrected: 0, added: [] });
  }
}, 120_000);

it('chacun garde une fiche différente avant d’échanger : l’avis le dit, et celle qu’on choisit revient', async () => {
  const { bo, projectId } = await monte(EVENEMENT, 'Suppression');
  const added = [{ id: mark(1), name: 'Eli Roux', organisation: '', companions: 0 }, { id: mark(2), name: 'Noa Petit', organisation: '', companions: 0 }];
  const filePath = fichier('a.posaccueil', { format: 'project-os/accueil', version: 1, projectId, arrived: [], added });
  for (const o of [ana, bo]) await arrivees(o, projectId, filePath);
  await tour(ana, bo, ana, bo);
  const twins = await ana.call('guests.twins', { projectId });
  await ana.call('guests.keepTwins', { projectId, keep: twins.map(({ ids: [un, deux] }) => ({ id: un!, over: [deux!] })) });
  await bo.call('guests.keepTwins', { projectId, keep: [{ id: twins[0]!.ids[1]!, over: [twins[0]!.ids[0]!] }] });
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    expect(await fiches(o, projectId, 'invite')).toHaveLength(1);
    const [croise, ...autres] = await o.call('guests.twins', { projectId });
    expect([croise!.ids, croise!.same, croise!.lost?.map((i) => i.fields.nom), autres]).toEqual([twins[0]!.ids, true, ['Eli Roux', 'Eli Roux'], []]);
  }
  const [garde, reste] = twins[0]!.ids as [string, string];
  expect(await bo.call('guests.keepTwins', { projectId, keep: [{ id: garde, over: [reste] }] })).toEqual({ removed: 0, restored: 1 });
  await tour(bo, ana);
  for (const o of [ana, bo]) {
    expect((await fiches(o, projectId, 'invite')).map((i) => i.id).sort()).toEqual([garde, twins[1]!.ids[0]!].sort());
    expect(await o.call('guests.twins', { projectId })).toEqual([]);
  }
  // Retirée exprès ensuite, la fiche gardée ne se propose plus.
  await ana.call('items.delete', { id: garde, rev: (await fiches(ana, projectId, 'invite')).find((i) => i.id === garde)!.rev });
  expect(await ana.call('guests.twins', { projectId })).toEqual([]);
}, 120_000);

it('à trois, chacun en garde une autre au même moment : tous voient la même chose, et un seul choix suffit', async () => {
  const { bo, tiers, projectId } = await monte(EVENEMENT, 'Suppression', ['Cy']);
  const tous = [ana, bo, ...tiers];
  const filePath = fichier('a.posaccueil', { format: 'project-os/accueil', version: 1, projectId, arrived: [], added: [{ id: mark(1), name: 'Eli Roux', organisation: '', companions: 0 }] });
  for (const o of tous) await arrivees(o, projectId, filePath);
  await tour(...tous, ...tous);
  const { ids } = (await ana.call('guests.twins', { projectId }))[0]!;
  const garde = (id: string) => ({ projectId, keep: [{ id, over: ids.filter((x) => x !== id) }] });
  for (const [n, o] of tous.entries()) await o.call('guests.keepTwins', garde(ids[n]!));
  await tour(...tous, ...tous);
  for (const o of tous) {
    expect(await fiches(o, projectId, 'invite')).toEqual([]);
    expect((await o.call('guests.twins', { projectId })).map((t) => [t.ids, t.lost?.length])).toEqual([[ids, 3]]);
  }
  expect(await tiers[0]!.call('guests.keepTwins', garde(ids[1]!))).toEqual({ removed: 0, restored: 1 });
  await tour(...tiers, ana, bo);
  for (const o of tous) {
    expect((await fiches(o, projectId, 'invite')).map((i) => i.id)).toEqual([ids[1]]);
    expect(await o.call('guests.twins', { projectId })).toEqual([]);
  }
}, 180_000);

it('une visite et sa réserve créées deux fois : la réserve gardée désigne la visite gardée', async () => {
  const { bo, projectId } = await monte(VISITES);
  const filePath = fichier('n.posvisite', {
    format: 'project-os/notes-de-visite', version: 1, projectId, visitId: null, notesId: mark(1), title: 'Visite du hall', date: '2026-12-15', notes: 'Porte rayée.', points: [],
    reserves: [{ id: mark(2), title: 'Joint à refaire', place: 'Hall', company: '', photos: [{ id: mark(3), data: PHOTO }] }], photos: [],
  });
  for (const o of [ana, bo]) expect(await notes(o, projectId, filePath)).toMatchObject({ visit: { created: true }, photos: 1, failed: [] });
  await tour(ana, bo, ana, bo);
  const twins = await ana.call('visits.twins', { projectId });
  expect(twins.map((t) => [t.ids.length, t.same])).toEqual([[2, true], [2, true]]);

  // La visite de Bo est gardée, avec la réserve d'Ana.
  const [visites, reserves] = [await fiches(ana, projectId, 'visite'), await fiches(ana, projectId, 'reserve')];
  const de = (all: Item[], qui: string) => all.find((i) => i.createdBy === qui)!.id;
  await ana.call('visits.keepTwins', { projectId, keep: [{ id: de(visites, 'Bo'), over: [de(visites, 'Ana')] }, { id: de(reserves, 'Ana'), over: [de(reserves, 'Bo')] }] });
  await tour(ana, bo);
  for (const o of [ana, bo]) {
    expect((await fiches(o, projectId, 'visite')).map((i) => i.id)).toEqual([de(visites, 'Bo')]);
    const [reste, ...autres] = await fiches(o, projectId, 'reserve');
    expect(autres).toEqual([]);
    expect(reste).toMatchObject({ id: de(reserves, 'Ana'), createdBy: 'Ana' });
    expect(Object.values(reste!.fields)).toContain(de(visites, 'Bo'));
    // Les mêmes notes, importées de nouveau, retrouvent ce qui a été gardé.
    expect(await notes(o, projectId, filePath)).toMatchObject({ visit: { id: de(visites, 'Bo'), created: false }, reserves: [], photos: 0, failed: [] });
  }
}, 120_000);

it('sans le droit de supprimer, rien ne part ; un lien posé sur une fiche fait regarder avant de choisir', async () => {
  const { bo, projectId } = await monte(VISITES);
  const visite = await ana.call('items.create', { projectId, typeKey: 'visite', title: 'Visite du hall', fields: { date_visite: '2026-12-15' } } as never);
  await tour(ana, bo);
  const filePath = fichier('n.posvisite', { format: 'project-os/notes-de-visite', version: 1, projectId, visitId: visite.id, notesId: mark(1), title: '', date: null, notes: '', points: [], reserves: [{ id: mark(2), title: 'Joint à refaire', place: '', company: '', photos: [] }], photos: [] });
  for (const o of [ana, bo]) await notes(o, projectId, filePath);
  await tour(ana, bo, ana, bo);
  const [un, ...reste] = await ana.call('visits.twins', { projectId });
  expect([un!.same, reste]).toEqual([true, []]);
  // Une pièce que l'autre n'a pas : elle partirait avec sa fiche.
  writeFileSync(join(env.root, 'plan.txt'), 'plan');
  const [piece] = (await ana.call('cardfile.add', { itemId: un!.ids[1]!, sourcePath: join(env.root, 'plan.txt') })).files;
  expect(await ana.call('visits.twins', { projectId })).toEqual([{ ids: un!.ids, same: false }]);
  await ana.call('cardfile.remove', { id: piece!.id });
  expect(await ana.call('visits.twins', { projectId })).toEqual([{ ids: un!.ids, same: true }]);
  await ana.call('comment.add', { itemId: un!.ids[1]!, text: 'Vu avec l’entreprise' });
  expect(await ana.call('visits.twins', { projectId })).toEqual([{ ids: un!.ids, same: false }]);
  await tour(ana, bo);
  await expect(bo.call('visits.keepTwins', { projectId, keep: [{ id: un!.ids[0]!, over: un!.ids.slice(1) }] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(await fiches(bo, projectId, 'reserve')).toHaveLength(2);
}, 120_000);

it('une ligne du Journal d’une autre sorte, au même repère, ne compte ni comme une arrivée ni comme un double', async () => {
  const { projectId } = await monte(EVENEMENT);
  const filePath = fichier('a.posaccueil', { format: 'project-os/accueil', version: 1, projectId, arrived: [], added: [{ id: mark(7), name: 'Eli Roux', organisation: '', companions: 0 }] });
  ana.s.tx(() => ana.s.record({ projectId, entityKind: 'autre' as never, entityId: projectId, action: 'guests.arrival_noted', data: { summary: 'Arrivée notée', mark: mark(7) } }));
  expect(await ana.call('guests.readArrivals', { projectId, filePath })).toMatchObject({ added: [{ id: mark(7) }], known: 0 });
  expect(await arrivees(ana, projectId, filePath)).toMatchObject({ added: ['INV-1'] });
  expect(await ana.call('guests.twins', { projectId })).toEqual([]);
}, 60_000);
