/**
 * Chantier Q — conflits de synchronisation autour des propositions (UC-34, UC-42), deux postes et un point réel :
 * une proposition de modification faite sur B est acceptée sur A pendant que B modifie le même objet hors ligne.
 * Parcours : conflit présenté sur B avec les deux valeurs, arbitrage par l'écran, convergence du titre ; après ce refus,
 * des propositions faites sur B (création, modification, changement d'état) partent et sont acceptées sur A ou sur B.
 * QA-07 et QA-08 (corrigées par K, LK10) : gardes de non-régression. QA-09 et QA-10 : réserves MC15-K-1 et MC15-K-2 de
 * la revue de K, jouées dans l'application assemblée à deux postes (anomalies connues).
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
    // Aucune perte : exactement un conflit ouvert sur B pour le titre (garde de MC14-K-1, MC15-Q-2), avec la valeur
    // locale et celle du point.
    const open = await ouverts(pb);
    expect(open).toHaveLength(1);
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

// QA-07 (corrigée par K, LK10, assemblage `45e3c65` ; marque retirée, garde de non-régression) : l'acceptation faite
// sur A arrivait sur B « reçue, non appliquée ici » ; la proposition restait « en attente » sur B, rejetable.
test('QA-07 proposition acceptée sur A : son état sur B rejoint celui du point, ou l’écart est présenté', async () => {
  test.setTimeout(300_000);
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

// QA-08 (régression MC14-K-1 ; corrigée par K, LK10, assemblage `45e3c65` ; marque retirée) : une même divergence
// ouvrait deux conflits sur B, et des choix différents laissaient les postes divergents. Garde de non-régression (MC15-Q-2) :
// un seul conflit pour le titre, et chaque choix fait converger les deux postes sur la valeur choisie.
for (const [choix, attendu] of [
  ['mine', 'Titre local de Lou'],
  ['theirs', 'Titre proposé par Lou'],
] as const) {
  test(`QA-08 garde : un conflit pour le titre ; « ${choix} » fait converger les deux postes`, async () => {
    test.setTimeout(300_000);
    await equipeDeuxPostes({}, async (e) => {
      const { pa, pb } = e;
      const { x } = await acceptationApresModificationLocale(e);
      const open = await ouverts(pb);
      expect(open.filter((c) => c.fields.some((f) => f.key === 'title'))).toHaveLength(1);
      await api(pb, 'sync.resolveConflict', { id: open[0]!.id, choice: choix });
      await sync(pb);
      await sync(pa);
      await sync(pb);
      expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe(attendu);
      expect((await api<Item>(pb, 'items.get', { id: x.id })).title).toBe(attendu);
      expect(await ouverts(pb)).toEqual([]);
    });
  });
}

/** Arbitre chaque conflit ouvert de `p` : la valeur du point si le choix existe, sinon « prendre acte ». */
async function aligner(p: Page): Promise<string[]> {
  const faits: string[] = [];
  for (const c of await api<(Conflict & { choices: string[] })[]>(p, 'sync.conflicts', {})) {
    if (c.state !== 'open') continue;
    const choice = c.choices.includes('theirs') ? 'theirs' : 'acknowledge';
    await api(p, 'sync.resolveConflict', { id: c.id, choice });
    faits.push(`${c.kind}:${choice}`);
  }
  return faits;
}

// QA-09 (réserve MC15-K-1 de la revue `revues/2026-10-01-moment-C-MC15-K.md`, scénario T3b, joué à deux postes) : la
// même proposition acceptée hors ligne sur A et sur B avec des modifications différentes : B garde sa version, sans
// conflit ni divergence.
test('QA-09 même proposition acceptée hors ligne sur deux postes avec des valeurs différentes : convergence ou écart présenté', async () => {
  test.setTimeout(300_000);
  anomalie('QA-09', 'deux acceptations hors ligne aux valeurs différentes : B garde sa version, sans conflit (MC15-K-1)');
  await equipeDeuxPostes({}, async ({ pa, pb, project }) => {
    const x = await api<Item>(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Titre initial' });
    await sync(pa);
    await sync(pb);
    const onB = await api<Item>(pb, 'items.get', { id: x.id });
    const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', kind: 'update', itemId: x.id, baseRev: onB.rev, payload: { title: 'Titre proposé' } });
    await sync(pb);
    await sync(pa);
    await api(pa, 'proposals.accept', { id: prop.id, overrides: { title: 'Version de Camille' } });
    await api(pb, 'proposals.accept', { id: prop.id, overrides: { title: 'Version de Lou' } });
    await sync(pa);
    await sync(pb);
    await sync(pa);
    const etat = { a: (await api<Item>(pa, 'items.get', { id: x.id })).title, b: (await api<Item>(pb, 'items.get', { id: x.id })).title, ouvertsB: (await ouverts(pb)).length, divergences: (await api<{ divergences: unknown[] }>(pb, 'sync.journal', {})).divergences.length };
    console.log('QA-09 état :', JSON.stringify(etat));
    expect(etat.a === etat.b || etat.ouvertsB > 0 || etat.divergences > 0).toBe(true);
  });
});

// QA-10 (réserve MC15-K-2, scénarios RJ2t, RJ2c, T3e, joués à deux postes) : la décision converge, l'effet non.
test('QA-10 RJ2t : transition rejetée sur A, acceptée hors ligne sur B : l’état de l’objet converge après arbitrage', async () => {
  test.setTimeout(300_000);
  anomalie('QA-10', 'transition rejetée au point, acceptée sur B : objet « en_cours » sur B seul, non réalignable (MC15-K-2, RJ2t)');
  await equipeDeuxPostes({}, async ({ pa, pb, project }) => {
    const x = await api<Item>(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Objet de la transition' });
    await sync(pa);
    await sync(pb);
    const onB = await api<Item>(pb, 'items.get', { id: x.id });
    const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', kind: 'transition', itemId: x.id, baseRev: onB.rev, to: 'en_cours' });
    await sync(pb);
    await sync(pa);
    await api(pa, 'proposals.reject', { id: prop.id, note: 'Rejetée sur A' });
    await sync(pa);
    await api(pb, 'proposals.accept', { id: prop.id });
    await sync(pb);
    const faits = await aligner(pb);
    await sync(pb);
    await sync(pa);
    const etat = { a: (await api<{ state: string }>(pa, 'items.get', { id: x.id })).state, b: (await api<{ state: string }>(pb, 'items.get', { id: x.id })).state, faits, statutB: await statut(pb, project.id, prop.id) };
    console.log('QA-10 RJ2t état :', JSON.stringify(etat));
    expect(etat.b).toBe(etat.a);
  });
});

test('QA-10 RJ2c : création rejetée sur A, acceptée hors ligne sur B : l’objet créé sur B seul est présenté ou retiré', async () => {
  test.setTimeout(300_000);
  anomalie('QA-10', 'création rejetée au point, acceptée sur B : objet présent sur B seul, sans signalement (MC15-K-2, RJ2c)');
  await equipeDeuxPostes({}, async ({ pa, pb, project }) => {
    const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée par proposition' } });
    await sync(pb);
    await sync(pa);
    await api(pa, 'proposals.reject', { id: prop.id, note: 'Rejetée sur A' });
    await sync(pa);
    await api(pb, 'proposals.accept', { id: prop.id });
    await sync(pb);
    const faits = await aligner(pb);
    await sync(pb);
    await sync(pa);
    const titres = async (p: Page) => (await api<{ title: string }[]>(p, 'items.list', { projectId: project.id })).map((i) => i.title).sort();
    const etat = { a: await titres(pa), b: await titres(pb), faits, ouvertsB: (await ouverts(pb)).length };
    console.log('QA-10 RJ2c état :', JSON.stringify(etat));
    expect(etat.b).toEqual(etat.a);
  });
});

test('QA-10 T3e : création acceptée hors ligne sur A et sur B : un seul objet, le même sur les deux postes', async () => {
  test.setTimeout(300_000);
  anomalie('QA-10', 'création acceptée sur deux postes : B garde son propre objet, absent du point, sans signalement (MC15-K-2, T3e)');
  await equipeDeuxPostes({}, async ({ pa, pb, project }) => {
    const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée deux fois ?' } });
    await sync(pb);
    await sync(pa);
    await api(pa, 'proposals.accept', { id: prop.id });
    await api(pb, 'proposals.accept', { id: prop.id });
    await sync(pa);
    await sync(pb);
    const faits = await aligner(pb);
    await sync(pb);
    await sync(pa);
    const objets = async (p: Page) => (await api<{ id: string; title: string }[]>(p, 'items.list', { projectId: project.id })).map((i) => `${i.id}:${i.title}`).sort();
    const etat = { a: await objets(pa), b: await objets(pb), faits };
    console.log('QA-10 T3e état :', JSON.stringify(etat));
    expect(etat.b).toEqual(etat.a);
    expect(etat.a).toHaveLength(1);
  });
});
