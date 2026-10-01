/**
 * Chantier Q — conflits de synchronisation autour des propositions (UC-34, UC-42), deux postes et un point réel :
 * une proposition de modification faite sur B est acceptée sur A pendant que B modifie le même objet hors ligne.
 * Parcours : conflit présenté sur B avec les deux valeurs, arbitrage par l'écran, convergence du titre ; après ce refus,
 * des propositions faites sur B (création, modification, changement d'état) partent et sont acceptées sur A ou sur B.
 * QA-07 : l'état de la proposition reste contradictoire entre les postes. QA-08 (régression MC14-K-1 de la revue de K) :
 * deux conflits pour une même divergence ; des choix différents sur les deux laissent les postes divergents.
 * Prérequis : trousseau (`sh tests/qualite/avec-trousseau.sh propositions`).
 */
import { expect, test, type Page } from '@playwright/test';
import { anomalie, api, equipeDeuxPostes, nav, type EquipeDeuxPostes } from './aides';

type Item = { id: string; title: string; rev: number };
type Run = { ok: boolean; sent: number; refused: number; received: number; receivedFailed: number };
type Conflict = { id: string; kind: string; state: string; message: string; fields: { key: string; mine: unknown; theirs: unknown }[] };
type Proposal = { id: string; status: string };

const sync = (p: Page) => api<Run>(p, 'sync.syncNow', undefined);
const statut = async (p: Page, projectId: string, id: string) => (await api<Proposal[]>(p, 'proposals.list', { projectId })).find((x) => x.id === id)?.status;

const ouverts = async (p: Page) => (await api<Conflict[]>(p, 'sync.conflicts', {})).filter((c) => c.state === 'open');

/** Arbitre par l'écran chaque conflit ouvert de `p` avec le bouton `choix` ; rend le nombre de cartes arbitrées. */
async function arbitrerTout(p: Page, choix: string): Promise<number> {
  await nav(p).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
  const cartes = p.getByTestId('sync-conflict');
  let n = 0;
  while ((await cartes.count()) > 0) {
    const avant = await cartes.count();
    await cartes.first().getByRole('button', { name: choix }).click();
    await expect(cartes).toHaveCount(avant - 1);
    n++;
  }
  return n;
}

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

test('proposition acceptée sur A pendant une modification locale sur B : conflit présenté, arbitré, convergence ; propositions (création, modification, changement d’état) après le refus', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async (e) => {
    const { pa, pb, project } = e;
    const { x, runB } = await acceptationApresModificationLocale(e);
    expect(runB).toMatchObject({ ok: true, refused: 1 });
    // Aucune perte : au moins un conflit ouvert sur B porte la valeur locale et celle du point (nombre : voir QA-08).
    const open = await ouverts(pb);
    expect(open.length).toBeGreaterThanOrEqual(1);
    for (const c of open) expect(c.fields).toEqual([expect.objectContaining({ key: 'title', mine: 'Titre local de Lou', theirs: 'Titre proposé par Lou' })]);
    // Arbitrage par l'écran de chaque carte : « Garder celle du point » ; convergence, plus de conflit ouvert.
    expect(await arbitrerTout(pb, 'Garder celle du point')).toBe(open.length);
    await sync(pb);
    await sync(pa);
    expect((await api<Item>(pb, 'items.get', { id: x.id })).title).toBe('Titre proposé par Lou');
    expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe('Titre proposé par Lou');
    expect(await ouverts(pb)).toEqual([]);

    // Après ce refus (MC14-Q-3) : création proposée sur B, acceptée sur A.
    const p2 = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Action proposée après le refus' } });
    expect(await sync(pb)).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
    const accepted = await api<{ item: { id: string } }>(pa, 'proposals.accept', { id: p2.id });
    expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pb)).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await api<Item>(pb, 'items.get', { id: accepted.item.id })).title).toBe('Action proposée après le refus');
    expect(await statut(pb, project.id, p2.id)).toBe('accepted');

    // Modification de X proposée sur B (révision lue sur B après l'arbitrage), acceptée sur A ; les deux postes convergent.
    const xb = await api<Item>(pb, 'items.get', { id: x.id });
    const p3 = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', kind: 'update', itemId: x.id, baseRev: xb.rev, payload: { title: 'Titre modifié après le refus' } });
    const s3 = await sync(pb);
    const r3 = await sync(pa);
    const acc3 = await api<unknown>(pa, 'proposals.accept', { id: p3.id }).then(() => 'acceptée', (err: Error) => `refusée : ${err.message}`);
    const s3a = await sync(pa);
    const r3b = await sync(pb);
    console.log('Modification proposée après le refus :', JSON.stringify({ s3, r3, acc3, s3a, r3b }));
    expect(acc3).toBe('acceptée');
    expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe('Titre modifié après le refus');
    expect((await api<Item>(pb, 'items.get', { id: x.id })).title).toBe('Titre modifié après le refus');
    expect(await statut(pb, project.id, p3.id)).toBe('accepted');

    // Changement d'état de X proposé sur B, accepté sur B (Lou, responsable du projet) ; A le reçoit.
    const xb2 = await api<Item>(pb, 'items.get', { id: x.id });
    const p4 = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', kind: 'transition', itemId: x.id, baseRev: xb2.rev, to: 'en_cours' });
    const acc4 = await api<unknown>(pb, 'proposals.accept', { id: p4.id }).then(() => 'acceptée', (err: Error) => `refusée : ${err.message}`);
    const s4 = await sync(pb);
    const r4 = await sync(pa);
    console.log('Changement d’état proposé après le refus :', JSON.stringify({ acc4, s4, r4 }));
    expect(acc4).toBe('acceptée');
    expect(s4).toMatchObject({ ok: true, refused: 0 });
    expect(r4).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await api<{ state: string }>(pa, 'items.get', { id: x.id })).state).toBe('en_cours');
    expect(await ouverts(pb)).toEqual([]);
    expect(await ouverts(pa)).toEqual([]);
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
    await arbitrerTout(pb, 'Garder celle du point');
    await sync(pb);
    await sync(pa);
    const etat = { a: await statut(pa, project.id, prop.id), b: await statut(pb, project.id, prop.id), divergences: (await api<{ divergences: unknown[] }>(pb, 'sync.journal', {})).divergences };
    console.log('QA-07 état :', JSON.stringify(etat));
    expect(etat.a).toBe('accepted');
    // Attendu : B montre la proposition acceptée, ou présente l'écart (conflit ou divergence à arbitrer).
    expect(etat.b === 'accepted' || etat.divergences.length > 0 || (await ouverts(pb)).length > 0).toBe(true);
  });
});

// QA-08 (régression MC14-K-1, revue `revues/2026-10-01-moment-C-MC14-K.md`) : une même divergence (le titre de X)
// ouvre deux conflits sur B ; des choix différents sur ces deux cartes laissent B et A divergents, sans signalement.
test('QA-08 une divergence, un conflit ; et des choix sur les conflits ouverts font toujours converger les postes', async () => {
  test.setTimeout(300_000);
  anomalie('QA-08', 'deux conflits pour une même divergence ; choix mixtes : B et A divergents, aucun conflit ni divergence');
  await equipeDeuxPostes({}, async (e) => {
    const { pa, pb } = e;
    const { x } = await acceptationApresModificationLocale(e);
    const open = await ouverts(pb);
    console.log('QA-08 conflits ouverts :', JSON.stringify(open.map((c) => ({ kind: c.kind, message: c.message, fields: c.fields }))));
    expect.soft(open.filter((c) => c.fields.some((f) => f.key === 'title'))).toHaveLength(1);
    // Choix mixtes (essai QA07m) : « garder la mienne » sur le conflit issu de l'acceptation, « garder celle du point »
    // sur l'autre ; puis synchronisations.
    for (const c of open) await api(pb, 'sync.resolveConflict', { id: c.id, choice: /accept/i.test(c.message) ? 'mine' : 'theirs' });
    await sync(pb);
    await sync(pa);
    await sync(pb);
    const titres = { a: (await api<Item>(pa, 'items.get', { id: x.id })).title, b: (await api<Item>(pb, 'items.get', { id: x.id })).title, ouvertsB: (await ouverts(pb)).length, divergences: (await api<{ divergences: unknown[] }>(pb, 'sync.journal', {})).divergences.length };
    console.log('QA-08 après choix mixtes :', JSON.stringify(titres));
    expect(titres.a === titres.b || titres.ouvertsB > 0 || titres.divergences > 0).toBe(true);
  });
});
