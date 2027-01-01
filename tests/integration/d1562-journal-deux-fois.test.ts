/** D-1562 : le même journal de chantier, repris du téléphone par deux personnes avant que leurs ordinateurs échangent. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { fileLinks } from '../../src/core/domain/link-fields';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedSitelog } from '../../src/core/sitelog';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const mark = (n: number) => n.toString(16).padStart(32, '0');
const photo = (n: number) => ({ id: `${mark(n).slice(16)}${mark(0).slice(16)}`, data: Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 2, 3, 4, 0xff, 0xd9]).toString('base64') });
const JOURNAL = withRecommendedSitelog({ ...simpleMethod, key: 'test.journal', name: 'Méthode avec journal', version: '1.0.0' });

async function monte() {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: JOURNAL });
  const projectId = (await ana.call('projects.create', { name: 'Salle', code: 'SAL', methodKey: JOURNAL.key })).id;
  await ana.call('team.shareProject', { projectId, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Suppression')).id } }] });
  await tour(ana, bo, ana, bo);
  return { bo, projectId };
}
const day = (id: number, date: string, over: Record<string, unknown> = {}) => ({ id: mark(id), date, morning: 'Pluie', afternoon: '', low: '', high: '', lost: '', crew: [{ company: 'Maçonnerie', people: '4' }], work: 'Dalle', deliveries: '', incidents: '', photos: [photo(3)], ...over });
let n = 0;
const fichier = (projectId: string, ...days: object[]) => telephone(99, projectId, ...days);
const telephone = (id: number, projectId: string, ...days: object[]) => {
  const path = join(env.root, `j-${++n}.posjournal`);
  writeFileSync(path, JSON.stringify({ format: 'project-os/journal-de-chantier', version: 1, projectId, notesId: mark(id), days }));
  return path;
};
async function reprend(o: Ordinateur, projectId: string, filePath: string) {
  const { digest } = await o.call('sitelog.readNotes', { projectId, filePath });
  return o.call('sitelog.importNotes', { projectId, filePath, digest, skip: [] });
}
const journees = (o: Ordinateur, projectId: string) => o.call('items.list', { projectId, typeKeys: ['journee_chantier'] }) as Promise<Item[]>;
const photosOf = (i: Item) => Object.values(i.fields).flatMap((v) => (Array.isArray(v) ? fileLinks(v) : []));

it('le même fichier repris deux fois : l’avis le dit partout, une seule journée reste, et le fichier suivant la complète', async () => {
  const { bo, projectId } = await monte();
  const midi = fichier(projectId, day(1, '2026-12-15', { photos: [photo(3)] }));
  for (const o of [ana, bo]) expect(await reprend(o, projectId, midi)).toMatchObject({ created: ['2026-12-15'], photos: 1, failed: [] });
  expect(await ana.call('sitelog.twins', { projectId })).toEqual([]);
  await tour(ana, bo, ana, bo);
  const twins = await ana.call('sitelog.twins', { projectId });
  expect(twins.map((t) => [t.ids.length, t.same])).toEqual([[2, true]]);
  expect(await bo.call('sitelog.twins', { projectId })).toEqual(twins);

  const [garde, reste] = twins[0]!.ids as [string, string];
  expect(await bo.call('sitelog.keepTwins', { projectId, keep: [{ id: garde, over: [reste] }] })).toEqual({ removed: 1, restored: 0 });
  await tour(bo, ana, bo);
  for (const o of [ana, bo]) {
    expect((await journees(o, projectId)).map((i) => i.id)).toEqual([garde]);
    expect(await o.call('sitelog.twins', { projectId })).toEqual([]);
    expect(await reprend(o, projectId, midi)).toMatchObject({ created: [], completed: [], photos: 0, toReport: [] });
  }
  const soir = fichier(projectId, day(1, '2026-12-15', { work: 'Dalle\nMurs', photos: [photo(3), photo(4)] }));
  expect(await reprend(ana, projectId, soir)).toMatchObject({ created: [], completed: ['2026-12-15'], photos: 1 });
}, 120_000);

it('garder la journée la moins complète ne perd rien : le fichier du soir lui apporte ses lignes et ses photos', async () => {
  const { bo, projectId } = await monte();
  const soir = fichier(projectId, day(1, '2026-12-15', { work: 'Dalle\nMurs', crew: [{ company: 'Maçonnerie', people: '5' }, { company: 'Peinture', people: '2' }], photos: [photo(3), photo(4)] }));
  await reprend(ana, projectId, fichier(projectId, day(1, '2026-12-15')));
  await reprend(bo, projectId, soir);
  await tour(ana, bo, ana, bo);
  const [un] = await ana.call('sitelog.twins', { projectId });
  expect(un!.same).toBe(false);
  // Pas encore choisi : un import de plus ne crée pas de troisième journée.
  expect(await ana.call('sitelog.readNotes', { projectId, filePath: soir })).toMatchObject({ days: [{ gone: false, itemId: un!.ids[0] }] });
  const deAna = (await journees(ana, projectId)).find((i) => i.createdBy === 'Ana')!.id;
  await ana.call('sitelog.keepTwins', { projectId, keep: [{ id: deAna, over: un!.ids.filter((id) => id !== deAna) }] });
  expect(await reprend(ana, projectId, soir)).toMatchObject({ created: [], completed: ['2026-12-15'], photos: 1, toReport: [] });
  const [seule, ...autres] = await journees(ana, projectId);
  expect(autres).toEqual([]);
  expect(seule).toMatchObject({ id: deAna, fields: { travaux: 'Dalle\nMurs', effectifs: 'Maçonnerie : 5\nPeinture : 2' } });
  expect(photosOf(seule!)).toHaveLength(2);
}, 120_000);

it('deux téléphones, ou une journée que tous avaient déjà, ne sont pas un double', async () => {
  const { bo, projectId } = await monte();
  await reprend(ana, projectId, fichier(projectId, day(1, '2026-12-15')));
  await tour(ana, bo);
  const suite = fichier(projectId, day(1, '2026-12-15', { work: 'Dalle\nMurs' }));
  for (const o of [ana, bo]) await reprend(o, projectId, suite);
  await reprend(bo, projectId, telephone(98, projectId, day(1, '2026-12-14', { photos: [] })));
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    expect(await journees(o, projectId)).toHaveLength(2);
    expect(await o.call('sitelog.twins', { projectId })).toEqual([]);
  }
}, 120_000);

it('un second téléphone avait complété la journée écartée : son fichier complète celle qui reste ; supprimée exprès, elle ne revient pas', async () => {
  const { bo, projectId } = await monte();
  const [un, deux] = [fichier(projectId, day(1, '2026-12-15')), telephone(98, projectId, day(5, '2026-12-15', { work: 'Toiture', incidents: 'Fuite', photos: [photo(7)] }))];
  await reprend(ana, projectId, un);
  await reprend(ana, projectId, deux);
  await reprend(bo, projectId, un);
  await tour(ana, bo, ana, bo);
  const de = (qui: string, all: Item[]) => all.find((i) => i.createdBy === qui)!.id;
  const all = await journees(ana, projectId);
  await ana.call('sitelog.keepTwins', { projectId, keep: [{ id: de('Bo', all), over: [de('Ana', all)] }] });
  expect(await reprend(ana, projectId, deux)).toMatchObject({ created: [], completed: ['2026-12-15'], photos: 1 });
  const [seule, ...autres] = await journees(ana, projectId);
  expect(autres).toEqual([]);
  expect(seule).toMatchObject({ id: de('Bo', all), fields: { travaux: 'Dalle\nToiture', incidents: 'Fuite' } });
  await ana.call('items.delete', { id: seule!.id, rev: seule!.rev });
  for (const f of [un, deux]) expect(await reprend(ana, projectId, f)).toMatchObject({ created: [], completed: [], photos: 0 });
}, 120_000);

it('date corrigée sur le téléphone avant le choix : la journée suivante ne se mêle pas au double', async () => {
  const { bo, projectId } = await monte();
  const un = fichier(projectId, day(1, '2026-12-15'));
  for (const o of [ana, bo]) await reprend(o, projectId, un);
  await tour(ana, bo, ana, bo);
  expect(await reprend(ana, projectId, fichier(projectId, day(1, '2026-12-14'), day(2, '2026-12-15', { work: 'Toiture', photos: [photo(8)] })))).toMatchObject({ created: ['2026-12-15'], photos: 1 });
  expect((await journees(ana, projectId)).map((i) => i.fields.travaux).sort()).toEqual(['Dalle', 'Dalle', 'Toiture']);
}, 120_000);
