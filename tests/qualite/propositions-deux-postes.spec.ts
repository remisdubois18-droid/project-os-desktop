/**
 * Chantier Q — conflits de synchronisation autour des propositions (UC-34, UC-42), deux postes et un point réel :
 * une proposition de modification faite sur B est acceptée sur A pendant que B modifie le même objet hors ligne.
 * Parcours : conflit présenté sur B avec les deux valeurs, arbitrage par l'écran, convergence du titre ; après ce refus,
 * une nouvelle proposition faite sur B part, est acceptée sur A et l'objet arrive sur B. QA-07 : l'état de la proposition
 * reste contradictoire entre les postes. Prérequis : trousseau (`sh tests/qualite/avec-trousseau.sh propositions`).
 */
import { expect, test, type Page } from '@playwright/test';
import { anomalie, api, equipeDeuxPostes, nav, type EquipeDeuxPostes } from './aides';

type Item = { id: string; title: string; rev: number };
type Run = { ok: boolean; sent: number; refused: number; received: number; receivedFailed: number };
type Conflict = { id: string; kind: string; state: string; fields: { key: string; mine: unknown; theirs: unknown }[] };
type Proposal = { id: string; status: string };

const sync = (p: Page) => api<Run>(p, 'sync.syncNow', undefined);
const statut = async (p: Page, projectId: string, id: string) => (await api<Proposal[]>(p, 'proposals.list', { projectId })).find((x) => x.id === id)?.status;

/** Proposition de B acceptée sur A pendant une modification locale de B ; rend l'objet et la proposition. */
async function acceptationApresModificationLocale({ pa, pb, project }: EquipeDeuxPostes): Promise<{ x: Item; prop: { id: string }; runB: Run }> {
  const x = await api<Item>(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Titre initial' });
  expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
  expect(await sync(pb)).toMatchObject({ ok: true, received: 1 });
  const onB = await api<Item>(pb, 'items.get', { id: x.id });
  const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', kind: 'update', itemId: x.id, baseRev: onB.rev, payload: { title: 'Titre proposé par Lou' } });
  expect(await sync(pb)).toMatchObject({ ok: true, sent: 1, refused: 0 });
  expect(await sync(pa)).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
  await api(pb, 'items.update', { id: x.id, rev: onB.rev, title: 'Titre local de Lou' });
  await api(pa, 'proposals.accept', { id: prop.id });
  expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe('Titre proposé par Lou');
  expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
  const runB = await sync(pb);
  return { x, prop, runB };
}

test('proposition acceptée sur A pendant une modification locale sur B : conflit présenté, arbitré, convergence ; nouvelle proposition après le refus', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async (e) => {
    const { pa, pb, project } = e;
    const { x, runB } = await acceptationApresModificationLocale(e);
    expect(runB).toMatchObject({ ok: true, refused: 1 });
    // Aucune perte : conflit ouvert sur B avec la valeur locale et celle du point.
    const open = (await api<Conflict[]>(pb, 'sync.conflicts', {})).filter((c) => c.state === 'open');
    expect(open).toHaveLength(1);
    expect(open[0]!.fields).toEqual([expect.objectContaining({ key: 'title', mine: 'Titre local de Lou', theirs: 'Titre proposé par Lou' })]);
    // Arbitrage par l'écran : « Garder celle du point » ; les deux postes convergent, plus de conflit ouvert.
    await nav(pb).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
    await pb.getByTestId('sync-conflict').getByRole('button', { name: 'Garder celle du point' }).click();
    await expect(pb.getByTestId('sync-conflict')).toHaveCount(0);
    await sync(pb);
    await sync(pa);
    expect((await api<Item>(pb, 'items.get', { id: x.id })).title).toBe('Titre proposé par Lou');
    expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe('Titre proposé par Lou');
    expect((await api<Conflict[]>(pb, 'sync.conflicts', {})).filter((c) => c.state === 'open')).toEqual([]);

    // Après ce refus, une nouvelle proposition (création) faite sur B part, est acceptée sur A, l'objet arrive sur B.
    const p2 = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Action proposée après le refus' } });
    expect(await sync(pb)).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    const accepted = await api<{ item: { id: string } }>(pa, 'proposals.accept', { id: p2.id });
    expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pb)).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await api<Item>(pb, 'items.get', { id: accepted.item.id })).title).toBe('Action proposée après le refus');
    expect(await statut(pb, project.id, p2.id)).toBe('accepted');
  });
});

// QA-07 : l'acceptation faite sur A arrive sur B « reçue, non appliquée ici » (« Proposition périmée ») ; sur B la
// proposition reste « en attente », même après l'arbitrage du titre, et peut y être rejetée : acceptée sur A et au point,
// rejetée sur B, sans conflit ni divergence présentés.
test('QA-07 proposition acceptée sur A : son état sur B rejoint celui du point, ou l’écart est présenté', async () => {
  test.setTimeout(300_000);
  anomalie('QA-07', 'proposition acceptée sur A et au point, « en attente » puis rejetable sur B, sans divergence présentée');
  await equipeDeuxPostes({}, async (e) => {
    const { pa, pb, project } = e;
    const { prop } = await acceptationApresModificationLocale(e);
    await nav(pb).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
    await pb.getByTestId('sync-conflict').getByRole('button', { name: 'Garder celle du point' }).click();
    await expect(pb.getByTestId('sync-conflict')).toHaveCount(0);
    await sync(pb);
    await sync(pa);
    const etat = { a: await statut(pa, project.id, prop.id), b: await statut(pb, project.id, prop.id), divergences: (await api<{ divergences: unknown[] }>(pb, 'sync.journal', {})).divergences };
    console.log('QA-07 état :', JSON.stringify(etat));
    expect(etat.a).toBe('accepted');
    // Attendu : B montre la proposition acceptée, ou présente l'écart (conflit ou divergence à arbitrer).
    expect(etat.b === 'accepted' || etat.divergences.length > 0 || (await api<Conflict[]>(pb, 'sync.conflicts', {})).some((c) => c.state === 'open')).toBe(true);
  });
});
