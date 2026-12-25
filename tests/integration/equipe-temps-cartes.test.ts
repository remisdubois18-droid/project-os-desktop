/** Carte « À vérifier » des heures refusées, chez leur auteur (D-539) : elle reste tant qu'il y a quelque chose à dire, puis part. */
import { expect, it } from 'vitest';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const [LUN, MAR] = ['2026-11-16', '2026-11-17'];
const idDe = async (o: Ordinateur, name: string) => (await o.call('people.list', undefined)).people.find((p) => p.name === name)!.id;
const heures = (o: Ordinateur) => o.s.db.all<{ day: string; quantity: number; unit: string }>('SELECT day, quantity, unit FROM timesheets_entries ORDER BY day').map((r) => `${r.day.slice(-2)}: ${r.quantity} ${r.unit}`);
const cartes = async (o: Ordinateur, kind: string) => (await o.call('team.review', {})).entries.filter((e) => e.kind === kind).map((e) => ({ lignes: e.lines.map((l) => `${l.label} ${l.text} (ici ${l.now})`), actions: e.actions.join() })).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
const acces = async (projectId: string, qui: Ordinateur, nom: string) => ana.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: { kind: 'profile', profileId: (await profil(nom)).id } });

type Entree = { day: string; quantity: number | null; note?: string };
async function monter(avant: Entree[] = []) {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(ana, bo);
  const lui = await idDe(bo, 'Bo');
  const saisir = (o: Ordinateur, ...e: Entree[]) => o.call('timesheets.setFor', { projectId: projet, personId: lui, entries: e.map((x) => ({ itemId: item, ...x })) });
  if (avant.length > 0) await saisir(bo, ...avant);
  await tour(bo, ana, bo);
  await acces(projet, bo, 'Lecture');
  await ana.echange();
  return { bo, projet, item, lui, saisir };
}

it('plusieurs saisies de suite, la dernière reprise : plus rien à dire', async () => {
  const { bo, saisir } = await monter([{ day: LUN, quantity: 2 }]);
  for (const quantity of [3, 4, 5]) await saisir(bo, { day: LUN, quantity });
  await tour(bo, ana, bo);
  await saisir(ana, { day: LUN, quantity: 5 });
  await tour(ana, bo);
  const reste = await cartes(bo, 'refused');
  expect(reste).toEqual([]);
});

it('plusieurs saisies d’une case neuve, la dernière ajoutée d’un clic', async () => {
  const { bo, saisir } = await monter();
  for (const quantity of [3, 4]) await saisir(bo, { day: LUN, quantity });
  await tour(bo, ana, bo);
  const [e] = (await ana.call('team.review', {})).entries.filter((x) => x.kind === 'late');
  await ana.call('team.proposeAgain', { id: e!.id, mark: e!.mark });
  await tour(ana, bo);
  const reste = await cartes(bo, 'refused');
  expect(reste).toEqual([]);
});

it('reprise puis corrigée ensuite par le responsable : la carte ne revient pas', async () => {
  const { bo, saisir } = await monter();
  await saisir(bo, { day: LUN, quantity: 3 });
  await tour(bo, ana, bo);
  await saisir(ana, { day: LUN, quantity: 3 });
  await tour(ana, bo);
  const reprise = await cartes(bo, 'refused');
  await saisir(ana, { day: LUN, quantity: 4 });
  await tour(ana, bo);
  const corrigee = await cartes(bo, 'refused');
  expect([reprise, corrigee]).toEqual([[], []]);
});

it('accès rendu : l’auteur note lui-même une autre valeur ; l’ancien refus n’a plus d’objet', async () => {
  const { bo, projet, saisir } = await monter();
  await saisir(bo, { day: LUN, quantity: 3 });
  await tour(bo, ana, bo);
  await acces(projet, bo, 'Modification');
  await tour(ana, bo);
  await saisir(bo, { day: LUN, quantity: 4 });
  await tour(bo, ana, bo);
  const reste = await cartes(bo, 'refused');
  expect(reste).toEqual([]);
});

it('deux cases dans un lot, l’une n’ayant que sa note changée : la quantité reprise suffit', async () => {
  const { bo, saisir } = await monter([{ day: MAR, quantity: 1 }]);
  await saisir(bo, { day: LUN, quantity: 3 }, { day: MAR, quantity: 1, note: 'relu' });
  await tour(bo, ana, bo);
  await saisir(ana, { day: LUN, quantity: 3 });
  await tour(ana, bo);
  const reste = await cartes(bo, 'refused');
  expect(reste).toEqual([]);
});

it('un retrait refusé, puis fait par le responsable ; et un retrait avec une saisie dans le même lot', async () => {
  const { bo, saisir } = await monter([{ day: LUN, quantity: 2 }]);
  await saisir(bo, { day: LUN, quantity: null }, { day: MAR, quantity: 4 });
  await tour(bo, ana, bo);
  const avant = await cartes(bo, 'refused');
  await saisir(ana, { day: MAR, quantity: 4 });
  await tour(ana, bo);
  const ajoute = await cartes(bo, 'refused');
  await saisir(ana, { day: LUN, quantity: null });
  await tour(ana, bo);
  const tout = await cartes(bo, 'refused');
  expect([avant.length, ajoute.length, tout.length]).toEqual([1, 1, 0]);
});

it('seule la note change : son auteur la relit', async () => {
  const { bo, saisir } = await monter([{ day: LUN, quantity: 2 }]);
  await saisir(bo, { day: LUN, quantity: 2, note: 'relu' });
  await tour(bo, ana, bo);
  const reste = await cartes(bo, 'refused');
  expect(reste.map((c) => c.lignes)).toEqual([[expect.stringContaining('relu')]]);
});

it('la carte devenue sans objet propose encore de refaire : ce que cela écrit', async () => {
  const { bo, projet, saisir } = await monter();
  await saisir(bo, { day: LUN, quantity: 3 });
  await tour(bo, ana, bo);
  await acces(projet, bo, 'Modification');
  await tour(ana, bo);
  await saisir(bo, { day: LUN, quantity: 4 });
  await tour(bo, ana, bo);
  const e = (await bo.call('team.review', {})).entries.find((x) => x.kind === 'refused');
  if (e) await bo.call('team.proposeAgain', { id: e.id, mark: e.mark });
  await tour(bo, ana);
  expect(heures(ana)).toEqual(['16: 4 j']);
});
