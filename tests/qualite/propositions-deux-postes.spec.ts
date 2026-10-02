/**
 * Chantier Q — conflits de synchronisation autour des propositions (UC-34, UC-42), deux postes et un point réel :
 * une proposition de modification faite sur B est acceptée sur A pendant que B modifie le même objet hors ligne.
 * Parcours : conflit présenté sur B avec les deux valeurs, arbitrage par l'écran, convergence du titre ; après ce refus,
 * des propositions faites sur B (création, modification, changement d'état) partent et sont acceptées sur A ou sur B.
 * QA-07 à QA-12 (corrigées par K, LK10 à LK14) : gardes de non-régression.
 * Prérequis : trousseau (`sh tests/qualite/avec-trousseau.sh propositions`).
 */
import { expect, test, type Page } from '@playwright/test';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { api, apiRaw, equipeDeuxPostes, nav, type EquipeDeuxPostes } from './aides';

type Item = { id: string; title: string; rev: number };
type Run = { ok: boolean; sent: number; refused: number; received: number; receivedFailed: number };
type Conflict = { id: string; kind: string; state: string; message: string; fields: { key: string; mine: unknown; theirs: unknown }[] };
type Proposal = { id: string; status: string };

const sync = (p: Page) => api<Run>(p, 'sync.syncNow', undefined);
const statut = async (p: Page, projectId: string, id: string) => (await api<Proposal[]>(p, 'proposals.list', { projectId })).find((x) => x.id === id)?.status;

const ouverts = async (p: Page) => (await api<Conflict[]>(p, 'sync.conflicts', {})).filter((c) => c.state === 'open');

/**
 * Arbitre par l'écran chaque conflit ouvert de `p` avec le bouton `choix` ; rend le nombre de cartes arbitrées.
 * `attendu` (nombre de conflits ouverts lu par l'API) : l'écran doit d'abord afficher ce nombre de cartes, sinon le
 * comptage, qui n'attend pas, pouvait lire 0 avant l'affichage et ne rien arbitrer (MC28-Q-1).
 */
async function arbitrerTout(p: Page, choix: string, attendu: number): Promise<number> {
  await nav(p).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
  const cartes = p.getByTestId('sync-conflict');
  await expect(cartes).toHaveCount(attendu);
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
    expect(await arbitrerTout(pb, 'Garder celle du point', open.length)).toBe(open.length);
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
test('QA-07 garde : proposition acceptée sur A : son état sur B rejoint celui du point', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async (e) => {
    const { pa, pb, project } = e;
    const { prop, runB } = await acceptationApresModificationLocale(e);
    expect(runB).toMatchObject({ ok: true, refused: 1 });
    // Un seul conflit (titre) attendu sur B, arbitré par l'écran ; le nombre arbitré est vérifié (MC28-Q-1).
    expect(await ouverts(pb)).toHaveLength(1);
    expect(await arbitrerTout(pb, 'Garder celle du point', 1)).toBe(1);
    await sync(pb);
    await sync(pa);
    const etat = { a: await statut(pa, project.id, prop.id), b: await statut(pb, project.id, prop.id), divergences: (await api<{ divergences: unknown[] }>(pb, 'sync.journal', {})).divergences };
    console.log('QA-07 état :', JSON.stringify(etat));
    expect(etat.a).toBe('accepted');
    // Attendu : B montre la proposition acceptée (`divergences` ne porte que les écarts de références, MC16-Q-2).
    expect(etat.b).toBe('accepted');
    expect(await ouverts(pb)).toEqual([]);
  });
});

// QA-08 (régression MC14-K-1 ; corrigée par K, LK10, assemblage `45e3c65` ; marque retirée) : une même divergence
// ouvrait deux conflits sur B, et des choix différents laissaient les postes divergents. Garde de non-régression (MC15-Q-2) :
// un seul conflit pour le titre, et chaque choix fait converger les deux postes sur la valeur choisie.
// « manual » (valeur saisie) converge sur la valeur saisie ; « acknowledge » (MC16-Q-3) : B garde sciemment sa valeur,
// A garde celle du point, la carte est close (écart voulu par la personne, non synchronisé).
for (const [choix, attenduA, attenduB] of [
  ['mine', 'Titre local de Lou', 'Titre local de Lou'],
  ['theirs', 'Titre proposé par Lou', 'Titre proposé par Lou'],
  ['manual', 'Titre saisi à l’arbitrage', 'Titre saisi à l’arbitrage'],
  ['acknowledge', 'Titre proposé par Lou', 'Titre local de Lou'],
] as const) {
  test(`QA-08 garde : un conflit pour le titre ; « ${choix} »`, async () => {
    test.setTimeout(300_000);
    await equipeDeuxPostes({}, async (e) => {
      const { pa, pb } = e;
      const { x } = await acceptationApresModificationLocale(e);
      const open = await ouverts(pb);
      expect(open).toHaveLength(1);
      expect(open[0]!.fields).toEqual([expect.objectContaining({ key: 'title' })]);
      await api(pb, 'sync.resolveConflict', { id: open[0]!.id, choice: choix, ...(choix === 'manual' ? { values: { title: 'Titre saisi à l’arbitrage' } } : {}) });
      await sync(pb);
      await sync(pa);
      await sync(pb);
      expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe(attenduA);
      expect((await api<Item>(pb, 'items.get', { id: x.id })).title).toBe(attenduB);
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

// QA-09 (réserve MC15-K-1, scénario T3b à deux postes ; corrigée par K, LK11, assemblage `79f6d36` ; marque retirée,
// garde de non-régression, MC16-Q-2) : la même proposition acceptée hors ligne sur A et sur B avec des valeurs
// différentes ouvre un conflit sur le titre portant les deux valeurs ; « theirs » fait converger les deux postes.
test('QA-09 garde : même proposition acceptée hors ligne sur deux postes aux valeurs différentes : conflit du titre, puis convergence', async () => {
  test.setTimeout(300_000);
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
    const open = await ouverts(pb);
    console.log('QA-09 conflits :', JSON.stringify(open.map((c) => ({ kind: c.kind, fields: c.fields }))));
    const titre = open.filter((c) => c.fields.some((f) => f.key === 'title'));
    expect(titre).toHaveLength(1);
    expect(titre[0]!.fields).toEqual([expect.objectContaining({ key: 'title', mine: 'Version de Lou', theirs: 'Version de Camille' })]);
    for (const c of open) await api(pb, 'sync.resolveConflict', { id: c.id, choice: 'theirs' });
    await sync(pb);
    await sync(pa);
    expect((await api<Item>(pa, 'items.get', { id: x.id })).title).toBe('Version de Camille');
    expect((await api<Item>(pb, 'items.get', { id: x.id })).title).toBe('Version de Camille');
    expect(await ouverts(pb)).toEqual([]);
  });
});

// QA-10 (réserve MC15-K-2, scénarios RJ2t, RJ2c, T3e, joués à deux postes). RJ2t et RJ2c corrigés par K (LK11,
// assemblage `79f6d36`), T3e par K-15 (assemblage `20825d9`) : marques retirées, gardes de non-régression.
test('QA-10 garde RJ2t : transition rejetée sur A, acceptée hors ligne sur B : l’état de l’objet converge après arbitrage', async () => {
  test.setTimeout(300_000);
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

test('QA-10 garde RJ2c : création rejetée sur A, acceptée hors ligne sur B : l’objet créé sur B seul est présenté ou retiré', async () => {
  test.setTimeout(300_000);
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

test('QA-10 garde T3e : création acceptée hors ligne sur A et sur B : un seul objet, le même sur les deux postes', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async ({ pa, pb, project }) => {
    const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Créée deux fois ?' } });
    await sync(pb);
    await sync(pa);
    await api(pa, 'proposals.accept', { id: prop.id });
    await api(pb, 'proposals.accept', { id: prop.id });
    await sync(pa);
    const runB1 = await sync(pb);
    const faits = await aligner(pb);
    const runB2 = await sync(pb);
    await sync(pa);
    console.log('QA-10 T3e comptes rendus de B :', JSON.stringify({ avant: (runB1 as unknown as { message: string }).message, apres: (runB2 as unknown as { message: string }).message }));
    const objets = async (p: Page) => (await api<{ id: string; title: string }[]>(p, 'items.list', { projectId: project.id })).map((i) => `${i.id}:${i.title}`).sort();
    const etat = { a: await objets(pa), b: await objets(pb), faits };
    console.log('QA-10 T3e état :', JSON.stringify(etat));
    expect(etat.b).toEqual(etat.a);
    expect(etat.a).toHaveLength(1);
  });
});

// QA-11 (régression MC16-K-1 de la revue `revues/2026-10-01-moment-C-MC16-K.md`, essai FB1 ; corrigée par K, LK12,
// assemblage `6221106` ; marque retirée, garde de non-régression) : le droit de Lou passe en
// lecture au point pendant que B, hors ligne, accepte une proposition ; le refus du point (droit retiré) est présenté
// comme « Proposition déjà décidée au point… » avec le code `CONFLICT`, alors que la proposition est en attente.
test('QA-11 garde : droit retiré pendant une acceptation hors ligne : refus présenté comme droit retiré (FORBIDDEN), pas comme décision déjà prise', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async ({ pa, pb, project, lou }) => {
    const prop = await api<{ id: string }>(pa, 'proposals.create', { projectId: project.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Proposée par Camille' } });
    await sync(pa);
    await sync(pb);
    // A retire à Lou l'écriture sur Alpha (rôle « Lecture » à la place de « Responsable ») et synchronise.
    const attributions = await api<{ id: string; accountId: string; roleId: string }[]>(pa, 'access.assignments', undefined);
    const roles = await api<{ id: string; name: string }[]>(pa, 'access.roles', undefined);
    const lecture = roles.find((r) => r.name === 'Lecture')!;
    for (const a of attributions.filter((x) => x.accountId === lou.id)) await api(pa, 'access.unassign', { id: a.id });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: project.id } });
    await sync(pa);
    // B, hors ligne (droit local encore en place), accepte ; puis synchronise.
    await api(pb, 'proposals.accept', { id: prop.id });
    const run = await sync(pb);
    const journal = await api<{ entries: { method: string; state: string; error?: { code: string; message: string } }[] }>(pb, 'sync.journal', {});
    const refus = journal.entries.find((x) => x.method === 'proposals.accept');
    const conflits = (await api<Conflict[]>(pb, 'sync.conflicts', {})).filter((c) => c.state === 'open');
    const etat = { run, refus, conflits: conflits.map((c) => ({ kind: c.kind, message: c.message })), statutA: await statut(pa, project.id, prop.id) };
    console.log('QA-11 état :', JSON.stringify(etat));
    expect(etat.statutA).toBe('pending');
    expect(refus?.error?.code).toBe('FORBIDDEN');
    for (const c of conflits) expect(c.message).not.toMatch(/déjà décidée/);
  });
});

/** Méthode simple copiée (`qualite.tb`) ; en 1.1.0, le passage « À faire » → « En cours » des actions n'existe plus. */
function methodeTb(version: '1.0.0' | '1.1.0'): MethodDefinition {
  const d = structuredClone(simpleMethod);
  const def = { ...d, key: 'qualite.tb', version, name: 'Méthode simple (essai Q, transitions)' };
  if (version === '1.1.0') {
    def.workflows = def.workflows.map((w) =>
      w.key === 'action'
        ? { ...w, transitions: [{ from: ['a_faire'], to: 'annulee', label: 'Annuler' }, { from: ['annulee'], to: 'a_faire', label: 'Rouvrir' }] }
        : w,
    );
  }
  return def;
}

/**
 * Scénario de QA-12 : A migre le projet vers une version où « À faire » → « En cours » n'existe plus ; B, hors ligne,
 * accepte une proposition de ce changement d'état, puis synchronise ; chaque conflit ouvert de B est arbitré « Garder celle
 * du point » ou, si ce choix est refusé, « prendre acte » (jamais d'erreur levée, MC18-Q-2) ; synchronisations B, A.
 */
async function transitionDevenueImpossible(e: EquipeDeuxPostes) {
  const { pa, pb, project } = e;
  const x = await api<Item>(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action à démarrer' });
  await sync(pa);
  await sync(pb);
  const onB = await api<Item>(pb, 'items.get', { id: x.id });
  const prop = await api<{ id: string }>(pb, 'proposals.create', { projectId: project.id, sourceKind: 'manual', kind: 'transition', itemId: x.id, baseRev: onB.rev, to: 'en_cours' });
  await sync(pb);
  await sync(pa);
  await api(pa, 'methods.importDefinition', { definition: methodeTb('1.1.0') });
  const p = await api<{ project: { rev: number } }>(pa, 'projects.get', { id: project.id });
  await api(pa, 'projects.migrate', { id: project.id, rev: p.project.rev, toVersion: '1.1.0' });
  await sync(pa);
  await api(pb, 'proposals.accept', { id: prop.id });
  const runB = await sync(pb);
  const arbitrages: string[] = [];
  for (const c of await api<(Conflict & { entityId: string; entityKind: string; choices: string[] })[]>(pb, 'sync.conflicts', {})) {
    if (c.state !== 'open') continue;
    const t = await apiRaw(pb, 'sync.resolveConflict', { id: c.id, choice: 'theirs' });
    if (t.ok) arbitrages.push(`${c.kind} (${c.entityId === x.id ? 'objet X' : c.entityId === prop.id ? 'proposition' : c.entityKind}, ${JSON.stringify(c.fields)}) : theirs`);
    else {
      arbitrages.push(`${c.kind} : theirs refusé (${t.message}) ; acknowledge`);
      await api(pb, 'sync.resolveConflict', { id: c.id, choice: 'acknowledge' });
    }
  }
  const apres = { b: await sync(pb), a: await sync(pa), b2: await sync(pb) };
  const etat = {
    etatA: (await api<{ state: string }>(pa, 'items.get', { id: x.id })).state,
    etatB: (await api<{ state: string }>(pb, 'items.get', { id: x.id })).state,
    propA: await statut(pa, project.id, prop.id),
    propB: await statut(pb, project.id, prop.id),
    ouvertsB: (await ouverts(pb)).length,
    messages: [runB, apres.b, apres.b2].map((r) => (r as unknown as { message: string }).message),
    arbitrages,
  };
  console.log('QA-12 état :', JSON.stringify(etat));
  return etat;
}

// QA-12 (réserve MC17-K-1 de la revue `revues/2026-10-01-moment-C-MC17-K.md`, essai TB1b, joué par une migration de
// méthode). LK13 (MC18-Q-1) : le conflit désigne X avec ses valeurs, « Garder celle du point » est refusé avec un message
// exact. Décision MC18-Q-1 de la coordination (choix réversible) : l'écart d'état de l'objet que le workflow du poste
// interdit de réaligner est une limite acceptée **à condition de rester signalé** ; l'écart de statut de la proposition
// est une anomalie. Deux attendus séparés (MC18-Q-2). Corrigées par K (LK14, assemblage `20825d9`) : marques retirées,
// gardes de non-régression.
test('QA-12a garde : transition devenue impossible au point : l’état de X converge, ou l’écart de statut reste dit à chaque synchronisation', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({ methode: { key: 'qualite.tb', version: '1.0.0', definition: methodeTb('1.0.0') } }, async (e) => {
    const etat = await transitionDevenueImpossible(e);
    // Texte exact de l'écart (MC19-Q-2) : chaque compte rendu suivant de B le dit, tant que X diffère du point.
    if (etat.etatB !== etat.etatA) for (const m of etat.messages.slice(1)) expect(m).toMatch(/\b1 objet\(s\) au statut différent de celui du point \(conflit pris en acte, statut non réalignable ici\)[.,]/); // nombre borné (MC21-Q-1), partie suivie de « . » ou « , » (MC21-Q-2)
  });
});

test('QA-12b garde : transition devenue impossible au point : le statut de la proposition sur B rejoint celui du point', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({ methode: { key: 'qualite.tb', version: '1.0.0', definition: methodeTb('1.0.0') } }, async (e) => {
    const etat = await transitionDevenueImpossible(e);
    expect(etat.propB).toBe(etat.propA);
  });
});
