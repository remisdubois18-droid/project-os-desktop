/**
 * SONDAGES, tranche 6 — équipe, plusieurs postes (résultat attendu 16 de la fiche), sur deux postes et un point réels :
 * le poste de l'urne est gardé sur le sondage (identifiant du poste, jamais d'une personne) ; déposer un bulletin et clore
 * sont refusés ailleurs ; ailleurs, aucun nombre de bulletins ; la clôture reçue est appliquée telle quelle, rien n'est
 * recalculé ; une clôture reçue en second ne remplace jamais une synthèse.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { surveyDefinition, type Survey } from '../../src/core/contracts/api/surveys';
import { anonymousSummary, fromTemplate, INSUFFICIENT_MESSAGE, type Questionnaire } from '../../src/core/surveys';
import { sync, world, type World } from '../fixtures/sondages/monde';

let w: World | undefined;
afterEach(async () => {
  await w?.close();
  w = undefined;
});

const Q = fromTemplate('satisfaction');
const URN_ELSEWHERE = 'Les bulletins sont tenus sur le poste qui a ouvert le sondage.';
const defs = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT * FROM survey_defs ORDER BY id`));
const responses = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT * FROM survey_responses ORDER BY id`));
const count = (x: BackendApp, table: string) => Number(x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as Error).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function shared(world: World, options: { suppression?: boolean } = {}) {
  const project = await world.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
  await world.a.call('access.shareProject', { projectId: project.id, accountId: world.nina.id, level: 'write' });
  if (options.suppression !== false) await world.a.call('access.assign', { accountId: world.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  return project;
}

describe('SONDAGES — poste de l’urne', () => {
  it('le sondage garde le poste de l’urne ; ailleurs : ni bulletin, ni clôture, ni nombre de bulletins', async () => {
    w = await world();
    const project = await shared(w);
    const nodeA = (await w.a.call('sync.node')).node!;
    const nodeN = (await w.n.call('sync.node')).node!;
    expect(nodeA).not.toBe(nodeN);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    expect(draft.station).toBe(nodeA);
    // Le poste annoncé doit être celui qui ouvre : un autre identifiant est refusé, rien n'est écrit.
    await rejected(w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: nodeN }), 'VALIDATION');
    await rejected(w.a.call('survey.open', { id: draft.id, rev: draft.rev }), 'VALIDATION');
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    expect(open).toMatchObject({ urn: 'here', responses: 0 });
    for (let i = 0; i < 3; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4 } });
    await sync(w.a);
    await sync(w.n);

    // Le poste de l'urne est un identifiant de poste, jamais d'une personne.
    const row = w.n.requireSession().db.get<{ urn_station: string }>('SELECT urn_station FROM survey_defs WHERE id = ?', open.id)!;
    expect(row.urn_station).toBe(nodeA);
    expect([w.camille.id, w.nina.id, w.camille.name, w.nina.name]).not.toContain(row.urn_station);
    expect(defs(w.n)).toBe(defs(w.a));
    expect(defs(w.p)).toBe(defs(w.a));
    // Le rejeu de l'ouverture ne crée ni compteur ni bulletin ailleurs que sur le poste de l'urne.
    expect([count(w.n, 'survey_ballot_counts'), count(w.p, 'survey_ballot_counts'), count(w.a, 'survey_ballot_counts')]).toEqual([0, 0, 1]);

    // Sur l'autre poste : le sondage est lu, sans aucun nombre de bulletins ; bulletin, vérification et clôture refusés.
    const seen = await w.n.call('survey.get', { id: open.id });
    expect(seen).toMatchObject({ state: 'open', urn: 'elsewhere', responses: null, station: nodeN });
    expect(JSON.stringify(await w.n.call('survey.list', { projectId: project.id }))).not.toMatch(/"responses"/);
    for (const attempt of [
      w.n.call('survey.castBallot', { id: open.id, answers: { note: 5 } }),
      w.n.call('survey.checkUrn', { id: open.id }),
      w.n.call('survey.close', { id: open.id, rev: seen.rev }),
    ]) {
      const e = await rejected(attempt, 'FORBIDDEN');
      expect(e.message).toBe(URN_ELSEWHERE);
    }
    expect(count(w.n, 'survey_ballot_answers')).toBe(0);
    expect((await w.n.call('survey.get', { id: open.id })).state).toBe('open');
    // Le poste de l'urne compte toujours ses trois bulletins.
    expect((await w.a.call('survey.get', { id: open.id })).responses).toBe(3);
  });

  it('le sondage désigne le poste de l’urne : un poste qui tient des bulletins sans être désigné ne reçoit plus rien, ne clôt pas, et le dit', async () => {
    w = await world();
    const project = await shared(w);
    const open1 = await w.a.call('survey.open', { id: (await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q })).id, rev: 1, station: (await w.a.call('sync.node')).node });
    for (let i = 0; i < 5; i++) await w.a.call('survey.castBallot', { id: open1.id, answers: { note: 4 } });
    expect(await w.a.call('survey.get', { id: open1.id })).toMatchObject({ urn: 'here', responses: 5, uncounted: null });
    // Le sondage désigne un autre poste (ouverture concurrente arbitrée par le point, ou poste réinscrit sous un autre identifiant).
    w.a.requireSession().db.run(`UPDATE survey_defs SET urn_station = 'un-autre-poste' WHERE id = ?`, open1.id);
    expect(await w.a.call('survey.get', { id: open1.id })).toMatchObject({ urn: 'elsewhere', responses: null, uncounted: 5 });
    for (const attempt of [w.a.call('survey.castBallot', { id: open1.id, answers: { note: 5 } }), w.a.call('survey.checkUrn', { id: open1.id }), w.a.call('survey.close', { id: open1.id, rev: open1.rev })]) {
      expect((await rejected(attempt, 'FORBIDDEN')).message).toBe(URN_ELSEWHERE);
    }
    // Rien n'est supprimé : les cinq bulletins et leur compteur sont toujours là.
    expect([count(w.a, 'survey_ballot_answers'), count(w.a, 'survey_ballot_counts')]).toEqual([5, 1]);
    // Sondage ouvert hors équipe (aucun poste désigné) : le compteur local fait foi.
    w.a.requireSession().db.run(`UPDATE survey_defs SET urn_station = NULL WHERE id = ?`, open1.id);
    expect(await w.a.call('survey.get', { id: open1.id })).toMatchObject({ urn: 'here', responses: 5, uncounted: null });
    await w.a.call('survey.castBallot', { id: open1.id, answers: { note: 5 } });
    expect(await w.a.call('survey.close', { id: open1.id, rev: open1.rev })).toMatchObject({ state: 'closed', responses: 6, uncounted: null });
    // Compteur perdu sur le poste désigné : il clôt sur zéro bulletin (aucune synthèse), le sondage n'est pas bloqué ouvert.
    const d2 = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    const open2 = await w.a.call('survey.open', { id: d2.id, rev: d2.rev, station: d2.station });
    w.a.requireSession().db.run('DELETE FROM survey_ballot_counts WHERE survey_id = ?', open2.id);
    expect(await w.a.call('survey.get', { id: open2.id })).toMatchObject({ urn: 'here', responses: 0 });
    expect(await w.a.call('survey.close', { id: open2.id, rev: open2.rev })).toMatchObject({ state: 'closed', responses: null });
    expect((await w.a.call('survey.results', { id: open2.id })).status).toBe('insufficient');
  });

  it('ouvrir un brouillon dont ce poste tient encore des bulletins : refusé tant que leur suppression n’est pas dite', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    // Bulletins d'une ouverture que le point n'a pas retenue (poste réaligné sur un brouillon).
    const db = w.a.requireSession().db;
    db.run(`INSERT INTO survey_ballot_counts (survey_id, count) VALUES (?, 3)`, draft.id);
    for (let i = 1; i <= 3; i++) db.run(`INSERT INTO survey_ballot_answers (id, survey_id, question, value) VALUES (?, ?, 'note', '4')`, i, draft.id);
    expect(await w.a.call('survey.get', { id: draft.id })).toMatchObject({ state: 'draft', uncounted: 3 });
    const e = await rejected(w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station }), 'CONFLICT');
    expect(e.details).toMatchObject({ reason: 'uncounted_ballots', count: 3 });
    expect([count(w.a, 'survey_ballot_answers'), count(w.a, 'survey_ballot_counts')]).toEqual([3, 1]);
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station, discardBallots: true });
    expect(open).toMatchObject({ state: 'open', urn: 'here', responses: 0, uncounted: null });
    expect(count(w.a, 'survey_ballot_answers')).toBe(0);
  });

  it('clôture sur le poste de l’urne : la synthèse reçue ailleurs est celle de l’urne, rien n’est recalculé', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    const notes = [5, 4, 4, 3, 5, 2];
    for (const note of notes) await w.a.call('survey.castBallot', { id: open.id, answers: { note, duree: true, commentaire: `Note ${note}` } });
    await sync(w.a);
    await sync(w.n);
    const closed = await w.a.call('survey.close', { id: open.id, rev: open.rev });
    expect(closed).toMatchObject({ state: 'closed', responses: 6 });
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    expect(defs(w.p)).toBe(defs(w.a));
    expect(defs(w.n)).toBe(defs(w.a));
    const onN = await w.n.call('survey.results', { id: open.id });
    expect(onN).toEqual(await w.a.call('survey.results', { id: open.id }));
    expect(onN).toMatchObject({ status: 'ok', responses: 6 });
    expect(onN.questions.find((q) => q.key === 'note')).toMatchObject({ kind: 'number', answered: 6, mean: 3.83, min: 2, max: 5 });
    expect((await w.n.call('survey.get', { id: open.id })).responses).toBe(6);
    // Un sondage anonyme clos ne se rouvre nulle part.
    const seen = await w.n.call('survey.get', { id: open.id });
    await rejected(w.n.call('survey.open', { id: open.id, rev: seen.rev, station: seen.station }), 'VALIDATION');
  });

  it('deux clôtures : une seule gagne ; une clôture reçue en second ne vide ni ne remplace la synthèse', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4 } });
    await sync(w.a);
    await sync(w.n);
    const closed = await w.a.call('survey.close', { id: open.id, rev: open.rev });
    // Seconde clôture sur le même poste : refusée (déjà clos), rien ne change.
    await rejected(w.a.call('survey.close', { id: open.id, rev: closed.rev }), 'VALIDATION');
    await sync(w.a);
    await sync(w.n);
    const good = defs(w.n);
    expect(good).toBe(defs(w.a));
    // Une clôture « vide », rejouée après coup sur l'autre poste comme le ferait la synchronisation : acceptée sans effet.
    const replayCtx = w.contextsN.get('sync')!;
    const empty = { status: 'insufficient' as const, responses: null, message: INSUFFICIENT_MESSAGE, questions: [] };
    const second = await replayCtx.capture.replay({
      id: '01990000-0000-7000-8000-000000000001',
      method: 'survey.recordClosing',
      params: { id: open.id, rev: open.rev, results: empty },
      createdIds: [],
      accountId: w.camille.id,
      accountName: w.camille.name,
    });
    expect(second.ok).toBe(true);
    expect(defs(w.n)).toBe(good);
    expect((await w.n.call('survey.results', { id: open.id })).status).toBe('ok');
    // Appelée directement, la méthode de rejeu est refusée.
    await rejected(w.n.call('survey.recordClosing', { id: open.id, rev: open.rev, results: empty }), 'FORBIDDEN');
  });

  it('sondage nominatif : définition et réponses suivent le projet sur les trois postes, sans rejeu divergent', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev });
    await w.a.call('survey.answer', { surveyId: open.id, respondentName: 'Ana', answers: { note: 5 } });
    await sync(w.a);
    await sync(w.n);
    // Nina saisit une réponse et remplace celle d'Ana, pendant que Camille en saisit une autre.
    await w.n.call('survey.answer', { surveyId: open.id, respondentName: 'Bo', answers: { note: 3 } });
    await w.n.call('survey.answer', { surveyId: open.id, respondentName: 'Ana', answers: { note: 1 }, onDuplicate: 'replace' });
    await w.a.call('survey.answer', { surveyId: open.id, respondentName: 'Cy', answers: { note: 4 } });
    await sync(w.n);
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    expect(responses(w.a)).toBe(responses(w.p));
    expect(responses(w.n)).toBe(responses(w.p));
    expect((await w.a.call('survey.responses', { surveyId: open.id })).map((r) => [r.respondentName, r.answers.note]).sort()).toEqual([['Ana', 1], ['Bo', 3], ['Cy', 4]]);
    const current = await w.n.call('survey.get', { id: open.id });
    await w.n.call('survey.close', { id: open.id, rev: current.rev });
    await sync(w.n);
    await sync(w.a);
    expect(defs(w.a)).toBe(defs(w.p));
    expect(defs(w.n)).toBe(defs(w.p));
    expect((await w.a.call('survey.get', { id: open.id })).state).toBe('closed');
  });
});

describe('SONDAGES — relance 1 : deux postes ouvrent le même brouillon anonyme', () => {
  const answers = (x: BackendApp) => count(x, 'survey_ballot_answers');
  const counters = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT count FROM survey_ballot_counts`));

  async function bothOpen(world: World) {
    const project = await shared(world);
    const draft = await world.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    await sync(world.a);
    await sync(world.n);
    const onN = await world.n.call('survey.get', { id: draft.id });
    const openA = await world.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    const openN = await world.n.call('survey.open', { id: draft.id, rev: onN.rev, station: onN.station });
    expect([openA.urn, openN.urn]).toEqual(['here', 'here']);
    for (let i = 0; i < 6; i++) await world.a.call('survey.castBallot', { id: draft.id, answers: { note: 5, commentaire: `Poste A ${i}` } });
    for (let i = 0; i < 7; i++) await world.n.call('survey.castBallot', { id: draft.id, answers: { note: 1, commentaire: `Poste N ${i}` } });
    return { id: draft.id, openA, openN };
  }

  it('le point arbitre : le poste non retenu le sait dès sa synchronisation ; ses bulletins ne sont jamais supprimés sans que ce soit dit', async () => {
    w = await world();
    const { id, openA } = await bothOpen(w);
    await sync(w.a); // l'ouverture de A arrive la première au point : A est le poste de l'urne
    const run = await w.n.call('sync.syncNow');
    // L'ouverture de N est refusée par le point ; celle de A s'applique sur N (aucune opération reçue en échec).
    expect(run).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    expect(defs(w.n)).toBe(defs(w.a));
    expect(defs(w.p)).toBe(defs(w.a));
    // N n'est plus le poste de l'urne : ni bulletin, ni clôture ; il dit combien de bulletins il tient sans pouvoir les compter.
    const onN = await w.n.call('survey.get', { id });
    expect(onN).toMatchObject({ state: 'open', urn: 'elsewhere', responses: null, uncounted: 7 });
    for (const attempt of [w.n.call('survey.castBallot', { id, answers: { note: 2 } }), w.n.call('survey.checkUrn', { id }), w.n.call('survey.close', { id, rev: onN.rev })]) {
      expect((await rejected(attempt, 'FORBIDDEN')).message).toBe(URN_ELSEWHERE);
    }
    expect(answers(w.n)).toBe(14);
    expect(await w.a.call('survey.get', { id })).toMatchObject({ urn: 'here', responses: 6, uncounted: null });

    // Clôture sur le poste de l'urne : sa synthèse (six bulletins) ; sur N les bulletins bruts partent, leur nombre reste dit.
    const closed = await w.a.call('survey.close', { id, rev: openA.rev });
    expect(closed).toMatchObject({ state: 'closed', responses: 6, uncounted: null });
    await sync(w.a);
    await sync(w.n);
    expect(defs(w.n)).toBe(defs(w.a));
    expect(answers(w.n)).toBe(0);
    expect(counters(w.n)).toBe('[{"count":7}]');
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'closed', responses: 6, uncounted: 7 });
    const results = await w.n.call('survey.results', { id });
    expect(results.questions.find((q) => q.key === 'note')).toMatchObject({ answered: 6, mean: 5 });
    expect(JSON.stringify(results)).not.toContain('Poste N');
    expect([answers(w.a), counters(w.a)]).toEqual([0, '[]']);
  });

  it('clôture faite sur le poste non retenu, resté hors ligne : refusée par le point ; les bulletins du poste de l’urne restent et sont comptés', async () => {
    w = await world();
    const { id, openA, openN } = await bothOpen(w);
    await sync(w.a);
    // N clôt chez lui sans s'être synchronisé : sa synthèse ne vaut que pour ses sept bulletins.
    expect(await w.n.call('survey.close', { id, rev: openN.rev })).toMatchObject({ state: 'closed', responses: 7 });
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ refused: 2 }); // son ouverture et sa clôture
    await sync(w.a);
    // Rien n'a touché le poste de l'urne ni le point : sondage ouvert, six bulletins.
    expect(answers(w.a)).toBe(12);
    expect(await w.a.call('survey.get', { id })).toMatchObject({ state: 'open', urn: 'here', responses: 6 });
    expect(w.p.requireSession().db.get<{ state: string; results: string | null }>('SELECT state, results FROM survey_defs WHERE id = ?', id)).toEqual({ state: 'open', results: null });
    const closed = await w.a.call('survey.close', { id, rev: openA.rev });
    expect(closed).toMatchObject({ state: 'closed', responses: 6 });
    await sync(w.a);
    expect(defs(w.p)).toBe(defs(w.a));
    expect(JSON.stringify(await w.a.call('survey.results', { id }))).not.toContain('Poste N');
  });
});

describe('SONDAGES — relance 1 : poste de l’urne réaligné avant la clôture', () => {
  it('le réalignement garde les bulletins et le compteur du poste ; le poste de l’urne clôt ensuite sur tous ses bulletins', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, commentaire: `Avant le réalignement ${i}` } });
    await sync(w.a);
    const before = JSON.stringify(w.a.requireSession().db.all('SELECT * FROM survey_ballot_answers ORDER BY id'));
    w.a.requireSession().db.run(`INSERT OR REPLACE INTO sync_state (key, value) VALUES ('needs_realign', '1')`);
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(JSON.stringify(w.a.requireSession().db.all('SELECT * FROM survey_ballot_answers ORDER BY id'))).toBe(before);
    expect(await w.a.call('survey.get', { id: open.id })).toMatchObject({ state: 'open', urn: 'here', responses: 6, uncounted: null });
    expect(await w.a.call('survey.close', { id: open.id, rev: open.rev })).toMatchObject({ state: 'closed', responses: 6 });
  });
});

describe('SONDAGES — relance 2 : un seul résultat pour un même vote', () => {
  const answers = (x: BackendApp) => count(x, 'survey_ballot_answers');
  const counters = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT count FROM survey_ballot_counts`));

  /** Les deux postes ouvrent le même brouillon anonyme sans s'être synchronisés ; l'ouverture de A arrive la première au point. */
  async function race(world: World, onN: number) {
    const project = await shared(world);
    const draft = await world.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    await sync(world.a);
    await sync(world.n);
    const onNDraft = await world.n.call('survey.get', { id: draft.id });
    const openA = await world.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    const openN = await world.n.call('survey.open', { id: draft.id, rev: onNDraft.rev, station: onNDraft.station });
    for (let i = 0; i < 6; i++) await world.a.call('survey.castBallot', { id: draft.id, answers: { note: 5, commentaire: `Poste A ${i}` } });
    for (let i = 0; i < onN; i++) await world.n.call('survey.castBallot', { id: draft.id, answers: { note: 1, commentaire: `Poste N ${i}` } });
    await sync(world.a);
    return { id: draft.id, openA, openN };
  }

  for (const [label, onN, localResponses, uncounted] of [
    ['au-dessus du seuil', 7, 7, 7],
    ['sous le seuil (nombre jamais gardé)', 3, null, null],
  ] as const) {
    it(`le poste non retenu clôt chez lui avant de se synchroniser, ${label} : sa clôture est défaite, la synthèse de l’urne s’applique, les lignes du sondage sont égales partout`, async () => {
      w = await world();
      const { id, openA, openN } = await race(w, onN);
      // N clôt chez lui : sa synthèse ne vaut que pour ses propres bulletins, qu'il supprime par son geste.
      expect(await w.n.call('survey.close', { id, rev: openN.rev })).toMatchObject({ state: 'closed', responses: localResponses });
      expect([answers(w.n), counters(w.n)]).toEqual([0, '[]']);
      // Synchronisation : son ouverture et sa clôture sont refusées par le point ; l'ouverture de A, reçue, défait la clôture locale.
      const run = await w.n.call('sync.syncNow');
      expect(run).toMatchObject({ ok: true, refused: 2, receivedFailed: 0 });
      expect(defs(w.n)).toBe(defs(w.a));
      expect(defs(w.p)).toBe(defs(w.a));
      const undone = await w.n.call('survey.get', { id });
      expect(undone).toMatchObject({ state: 'open', urn: 'elsewhere', responses: null, uncounted, closingUndone: true });
      expect(await w.n.call('survey.results', { id })).toMatchObject({ status: 'not-closed', questions: [] });
      for (const attempt of [w.n.call('survey.castBallot', { id, answers: { note: 2 } }), w.n.call('survey.checkUrn', { id }), w.n.call('survey.close', { id, rev: undone.rev })]) {
        expect((await rejected(attempt, 'FORBIDDEN')).message).toBe(URN_ELSEWHERE);
      }
      // Le témoin de la clôture défaite n'est jamais pris pour le compteur d'une urne, même quand rien ne permet de comparer
      // les postes (aucun poste désigné sur la ligne).
      const dbN = w.n.requireSession().db;
      const designated = dbN.get<{ urn_station: string }>('SELECT urn_station FROM survey_defs WHERE id = ?', id)!.urn_station;
      dbN.run('UPDATE survey_defs SET urn_station = NULL WHERE id = ?', id);
      expect(await w.n.call('survey.get', { id })).toMatchObject({ urn: 'elsewhere', responses: null, closingUndone: true });
      expect((await rejected(w.n.call('survey.castBallot', { id, answers: { note: 2 } }), 'FORBIDDEN')).message).toBe(URN_ELSEWHERE);
      dbN.run('UPDATE survey_defs SET urn_station = ? WHERE id = ?', designated, id);
      // Le poste de l'urne et le point n'ont rien perdu.
      expect(await w.a.call('survey.get', { id })).toMatchObject({ state: 'open', urn: 'here', responses: 6, uncounted: null, closingUndone: false });
      // La clôture de l'urne s'applique partout : une seule synthèse.
      expect(await w.a.call('survey.close', { id, rev: openA.rev })).toMatchObject({ state: 'closed', responses: 6 });
      await sync(w.a);
      await sync(w.n);
      expect(defs(w.n)).toBe(defs(w.a));
      expect(defs(w.p)).toBe(defs(w.a));
      const onA = await w.a.call('survey.results', { id });
      expect(await w.n.call('survey.results', { id })).toEqual(onA);
      expect(onA).toMatchObject({ status: 'ok', responses: 6 });
      expect(JSON.stringify(onA)).not.toContain('Poste N');
      // Le poste concerné le dit encore, sondage clos ; aucun bulletin brut nulle part.
      expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'closed', responses: 6, uncounted, closingUndone: true });
      expect([answers(w.n), answers(w.a), counters(w.a)]).toEqual([0, 0, '[]']);
    });
  }

  it('au point, une ouverture arrivée en second ne rouvre jamais un sondage clos ; le poste en retard reçoit ouverture et clôture', async () => {
    w = await world();
    const { id, openA } = await race(w, 4);
    await w.a.call('survey.close', { id, rev: openA.rev });
    await sync(w.a);
    const closedAtPoint = defs(w.p);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    expect(defs(w.p)).toBe(closedAtPoint);
    expect(defs(w.n)).toBe(closedAtPoint);
    expect(defs(w.a)).toBe(closedAtPoint);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'closed', responses: 6, uncounted: 4, closingUndone: false });
    expect(answers(w.n)).toBe(0);
  });

  it('clôture rejouée sur le poste de l’urne lui-même (restauré puis rattrapé) : bulletins et compteur partent, aucun « non compté »', async () => {
    w = await world();
    const project = await shared(w);
    await sync(w.a);
    await sync(w.n);
    const draft = await w.n.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    const open = await w.n.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    for (let i = 0; i < 6; i++) await w.n.call('survey.castBallot', { id: open.id, answers: { note: 4 } });
    // État d'un poste de l'urne restauré depuis une sauvegarde prise sondage ouvert : il reçoit sa propre clôture du point.
    const results = anonymousSummary({ questions: Q.questions, answers: { note: [4, 4, 4, 4, 4, 4, 4, 4] }, ballots: 8, threshold: 5, closed: true, shuffle: (l) => [...l] });
    const replayed = await w.contextsN.get('sync')!.capture.replay({
      id: '01990000-0000-7000-8000-000000000002',
      method: 'survey.recordClosing',
      params: { id: open.id, rev: open.rev, results, station: draft.station },
      createdIds: [],
      accountId: w.nina.id,
      accountName: w.nina.name,
      source: 'received',
    });
    expect(replayed.ok, JSON.stringify(replayed)).toBe(true);
    expect([answers(w.n), counters(w.n)]).toEqual([0, '[]']);
    expect(await w.n.call('survey.get', { id: open.id })).toMatchObject({ state: 'closed', responses: 8, uncounted: null, closingUndone: false });
  });

  it('deux postes ouvrent le même brouillon nominatif : premier arrivé au point, même clé de formulaire partout, aucune opération reçue en échec', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.a.call('survey.open', { id: draft.id, rev: draft.rev });
    await w.n.call('survey.open', { id: draft.id, rev: onN.rev });
    await w.n.call('survey.answer', { surveyId: draft.id, respondentName: 'Bo', answers: { note: 3 } });
    await w.a.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 5 } });
    await sync(w.a);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    await sync(w.a);
    await sync(w.n);
    expect(defs(w.n)).toBe(defs(w.p));
    expect(defs(w.a)).toBe(defs(w.p));
    const keys = [w.a, w.p, w.n].map((x) => x.requireSession().db.get<{ form_key: string | null }>('SELECT form_key FROM survey_defs WHERE id = ?', draft.id)!.form_key);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).not.toBe(draft.id);
    // Les réponses saisies des deux côtés sont toutes là, partout.
    expect(responses(w.a)).toBe(responses(w.p));
    expect(responses(w.n)).toBe(responses(w.p));
    expect((await w.a.call('survey.responses', { surveyId: draft.id })).map((r) => r.respondentName).sort()).toEqual(['Ana', 'Bo']);
  });
});

describe('SONDAGES — relance 3 : même état, même questionnaire sur les trois postes', () => {
  const answers = (x: BackendApp) => count(x, 'survey_ballot_answers');
  const ballots = (x: BackendApp) => JSON.stringify(x.requireSession().db.all('SELECT * FROM survey_ballot_answers ORDER BY id'));
  const counters = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT count FROM survey_ballot_counts`));
  const keysOn = async (x: BackendApp, id: string) => (await x.call('survey.get', { id })).questions.map((q) => q.field.key);
  /** Ce que l'écran envoie avec une ouverture : le questionnaire, le mode et le seuil qu'elle fige. */
  const frozen = (s: Survey) => ({ definition: surveyDefinition(s) });
  /** Version retenue par l'équipe : une question retirée, une question ajoutée, un autre titre. */
  const Q2: Questionnaire = {
    ...Q,
    title: 'Satisfaction — version retenue',
    questions: [...Q.questions.filter((q) => q.field.key !== 'duree'), { field: { key: 'suite', label: 'Souhaitez-vous une suite ?', type: 'boolean' } }],
  };
  /** Version qu'un poste s'est donnée seul, jamais retenue. */
  const Q3: Questionnaire = { ...Q, title: 'Satisfaction — version d’un seul poste', questions: Q.questions.filter((q) => q.field.key !== 'commentaire') };

  /** Brouillon connu des deux postes ; N ouvre l'ancienne version sans se synchroniser. */
  async function oldVersionOpenedOnN(world: World, mode: 'named' | 'anonymous') {
    const project = await shared(world);
    const draft = await world.a.call('survey.create', { projectId: project.id, mode, questionnaire: Q });
    await sync(world.a);
    await sync(world.n);
    const onN = await world.n.call('survey.get', { id: draft.id });
    const openN = await world.n.call('survey.open', { id: draft.id, rev: onN.rev, station: mode === 'anonymous' ? onN.station : undefined, ...frozen(onN) });
    return { id: draft.id, draft, openN };
  }
  const sameEverywhere = (world: World) => {
    expect(defs(world.n)).toBe(defs(world.p));
    expect(defs(world.a)).toBe(defs(world.p));
  };

  it('nominatif : le poste retenu modifie le brouillon puis l’ouvre, un autre poste avait ouvert l’ancienne version — la modification reçue s’applique, mêmes questions partout', async () => {
    w = await world();
    const { id, draft } = await oldVersionOpenedOnN(w, 'named');
    // Avant de se synchroniser, N saisit deux réponses sur l'ancien questionnaire : l'une ne répond qu'à des questions gardées,
    // l'autre répond aussi à la question que l'équipe a retirée.
    await w.n.call('survey.answer', { surveyId: id, respondentName: 'Ana', answers: { note: 4 } });
    await w.n.call('survey.answer', { surveyId: id, respondentName: 'Cy', answers: { note: 2, duree: true } });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.open', { id, rev: updated.rev, ...frozen(updated) });
    await sync(w.a);
    const run = await w.n.call('sync.syncNow');
    // L'ouverture de N (ancienne version) est refusée par le point ; la modification puis l'ouverture de A s'appliquent sur N.
    // Le point juge les deux réponses sur le questionnaire de l'équipe : la première est gardée, la seconde (question retirée) refusée.
    expect(run).toMatchObject({ ok: true, sent: 1, refused: 2, receivedFailed: 0 });
    sameEverywhere(w);
    expect(await keysOn(w.n, id)).toEqual(['note', 'commentaire', 'suite']);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'open', title: Q2.title });
    // Une réponse saisie ensuite sur N l'est sur le questionnaire de l'équipe, et arrive partout.
    await w.n.call('survey.answer', { surveyId: id, respondentName: 'Bo', answers: { note: 3, suite: true } });
    await sync(w.n);
    await sync(w.a);
    expect(responses(w.a)).toBe(responses(w.p));
    const names = async (x: BackendApp) => (await x.call('survey.responses', { surveyId: id })).map((r) => r.respondentName).sort();
    expect(await names(w.a)).toEqual(['Ana', 'Bo']);
    // Limite dite au guide : la réponse refusée par le point reste sur le poste qui l'a saisie, et sur lui seul.
    expect(await names(w.n)).toEqual(['Ana', 'Bo', 'Cy']);
  });

  it('anonyme : même cas avec des bulletins sur le poste non retenu — mêmes questions partout, aucun bulletin touché, leur nombre est dit', async () => {
    w = await world();
    const { id, draft } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 7; i++) await w.n.call('survey.castBallot', { id, answers: { note: 1, duree: true, commentaire: `Poste N ${i}` } });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    const openA = await w.a.call('survey.open', { id, rev: updated.rev, station: updated.station, ...frozen(updated) });
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id, answers: { note: 5, suite: true } });
    await sync(w.a);
    const before = ballots(w.n);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    sameEverywhere(w);
    expect(await keysOn(w.n, id)).toEqual(['note', 'commentaire', 'suite']);
    // Les bulletins de N (déposés sur l'ancien questionnaire) ne sont ni comptés, ni touchés, ni tus.
    expect(ballots(w.n)).toBe(before);
    expect(answers(w.n)).toBe(21);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'open', urn: 'elsewhere', responses: null, uncounted: 7 });
    expect(await w.a.call('survey.get', { id })).toMatchObject({ state: 'open', urn: 'here', responses: 6, uncounted: null });
    // Clôture de l'urne : une seule synthèse, sur le questionnaire retenu ; rien de N n'y entre.
    expect(await w.a.call('survey.close', { id, rev: openA.rev })).toMatchObject({ state: 'closed', responses: 6 });
    await sync(w.a);
    await sync(w.n);
    sameEverywhere(w);
    expect([answers(w.n), counters(w.n)]).toEqual([0, '[{"count":7}]']);
    expect(JSON.stringify(await w.n.call('survey.results', { id }))).not.toContain('Poste N');
  });

  it('anonyme : l’autre poste modifie seulement le brouillon — le poste qui avait ouvert l’ancienne version revient au brouillon de l’équipe, bulletins gardés et dits', async () => {
    w = await world();
    const { id, draft } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 3; i++) await w.n.call('survey.castBallot', { id, answers: { note: 2 } });
    await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    await sync(w.a);
    const before = ballots(w.n);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    sameEverywhere(w);
    expect(ballots(w.n)).toBe(before);
    const onN = await w.n.call('survey.get', { id });
    expect(onN).toMatchObject({ state: 'draft', title: Q2.title, urn: 'none', uncounted: 3, closingUndone: false });
    // Ouvrir de nouveau : les bulletins de l'ancienne ouverture ne partent que si c'est dit ; l'ouverture est alors retenue.
    expect((await rejected(w.n.call('survey.open', { id, rev: onN.rev, station: onN.station, ...frozen(onN) }), 'CONFLICT')).details).toMatchObject({ reason: 'uncounted_ballots', count: 3 });
    await w.n.call('survey.open', { id, rev: onN.rev, station: onN.station, discardBallots: true, ...frozen(onN) });
    await sync(w.n);
    await sync(w.a);
    sameEverywhere(w);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'open', urn: 'here', responses: 0, uncounted: null });
  });

  it('anonyme : le poste non retenu avait ouvert l’ancienne version PUIS clos chez lui — clôture défaite, mêmes questions partout', async () => {
    w = await world();
    const { id, draft, openN } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 6; i++) await w.n.call('survey.castBallot', { id, answers: { note: 1 } });
    expect(await w.n.call('survey.close', { id, rev: openN.rev })).toMatchObject({ state: 'closed', responses: 6 });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.open', { id, rev: updated.rev, station: updated.station, ...frozen(updated) });
    await sync(w.a);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, refused: 2, receivedFailed: 0 });
    sameEverywhere(w);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'open', urn: 'elsewhere', responses: null, uncounted: 6, closingUndone: true });
    expect(await w.n.call('survey.results', { id })).toMatchObject({ status: 'not-closed', questions: [] });
  });

  it('anonyme : ancienne version ouverte PUIS close ici, l’équipe n’a que modifié le brouillon — retour au brouillon de l’équipe, clôture défaite dite, rien à supprimer pour rouvrir', async () => {
    w = await world();
    const { id, draft, openN } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 6; i++) await w.n.call('survey.castBallot', { id, answers: { note: 1 } });
    await w.n.call('survey.close', { id, rev: openN.rev });
    await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    await sync(w.a);
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 2, receivedFailed: 0 });
    sameEverywhere(w);
    const onN = await w.n.call('survey.get', { id });
    expect(onN).toMatchObject({ state: 'draft', title: Q2.title, uncounted: 6, closingUndone: true });
    expect(await w.n.call('survey.results', { id })).toMatchObject({ status: 'not-closed', questions: [] });
    expect([answers(w.n), counters(w.n)]).toEqual([0, '[{"count":-7}]']);
    // Le témoin n'est pas un nombre de bulletins tenus : ouvrir de nouveau ne demande aucune suppression, et l'ouverture est retenue.
    expect(await w.n.call('survey.open', { id, rev: onN.rev, station: onN.station, ...frozen(onN) })).toMatchObject({ state: 'open', urn: 'here', responses: 0, uncounted: null, closingUndone: false });
    await sync(w.n);
    await sync(w.a);
    sameEverywhere(w);
  });

  it('cas miroir : un poste modifie le brouillon de son côté pendant que l’autre l’ouvre — l’ouverture reçue porte le questionnaire qu’elle fige', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.update', { id: draft.id, rev: onN.rev, questionnaire: Q3, mode: 'anonymous' });
    await w.a.call('survey.open', { id: draft.id, rev: draft.rev, ...frozen(draft) });
    await sync(w.a);
    const run = await w.n.call('sync.syncNow');
    // La modification de N arrive après l'ouverture : refusée par le point ; l'ouverture reçue remet N sur le sondage de l'équipe.
    expect(run).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    sameEverywhere(w);
    expect(await keysOn(w.n, draft.id)).toEqual(['note', 'duree', 'commentaire']);
    expect(await w.n.call('survey.get', { id: draft.id })).toMatchObject({ state: 'open', mode: 'named', title: Q.title });
  });

  it('au point : une ouverture ne vaut que pour le sondage tel que l’appelant le voyait (révision et questionnaire), sinon elle est refusée', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    // Les deux postes modifient le brouillon chacun de son côté : même numéro de révision ensuite, questionnaires différents.
    await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: Q2 });
    const mine = await w.n.call('survey.update', { id: draft.id, rev: onN.rev, questionnaire: Q3 });
    await sync(w.a);
    await w.n.call('survey.open', { id: draft.id, rev: mine.rev, station: mine.station, ...frozen(mine) });
    for (let i = 0; i < 2; i++) await w.n.call('survey.castBallot', { id: draft.id, answers: { note: 4 } });
    const run = await w.n.call('sync.syncNow');
    // Sa modification et son ouverture sont refusées : le point n'ouvre pas, sous le nom de N, un questionnaire que N n'a pas montré.
    expect(run).toMatchObject({ ok: true, refused: 2, receivedFailed: 0 });
    await sync(w.a);
    sameEverywhere(w);
    expect(w.p.requireSession().db.get<{ state: string; urn_station: string | null }>('SELECT state, urn_station FROM survey_defs WHERE id = ?', draft.id)).toEqual({ state: 'draft', urn_station: null });
    expect(await w.n.call('survey.get', { id: draft.id })).toMatchObject({ state: 'draft', title: Q2.title, uncounted: 2 });
    expect(answers(w.n)).toBe(2);
  });

  it('au point : même questionnaire mais révision dépassée (brouillon modifié puis remis à l’identique) — l’ouverture faite sur l’ancienne révision est refusée', async () => {
    w = await world();
    const { id, draft } = await oldVersionOpenedOnN(w, 'anonymous');
    await w.n.call('survey.castBallot', { id, answers: { note: 3 } });
    const changed = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.update', { id, rev: changed.rev, questionnaire: Q });
    await sync(w.a);
    // Sans le contrôle de la révision, le point ouvrirait le sondage sous le nom de N, et N — qui reçoit ensuite les deux
    // modifications — reviendrait seul au brouillon.
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    await sync(w.a);
    sameEverywhere(w);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'draft', rev: 3, title: Q.title, uncounted: 1 });
  });

  it('limite dite au guide — nominatif ouvert puis clos ici avant la synchronisation, pendant qu’un autre poste l’ouvrait : ce poste le montre ouvert, l’équipe l’a clos', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.a.call('survey.open', { id: draft.id, rev: draft.rev, ...frozen(draft) });
    const openN = await w.n.call('survey.open', { id: draft.id, rev: onN.rev, ...frozen(onN) });
    await w.n.call('survey.close', { id: draft.id, rev: openN.rev });
    await sync(w.a);
    const state = (x: BackendApp) => x.requireSession().db.get<{ state: string; rev: number }>('SELECT state, rev FROM survey_defs WHERE id = ?', draft.id);
    // Son ouverture est refusée par le point (déjà ouvert), sa clôture y est acceptée (le sondage y est ouvert) ; l'ouverture de
    // l'autre poste, reçue ensuite, rouvre le sondage ici : aucun échec, mais ce poste n'est plus dans l'état de l'équipe.
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 1, receivedFailed: 0 });
    await sync(w.a);
    expect([state(w.a), state(w.p), state(w.n)]).toEqual([{ state: 'closed', rev: 3 }, { state: 'closed', rev: 3 }, { state: 'open', rev: 2 }]);
    // Issue dite au guide : clore de nouveau sur ce poste. Le point refuse cette clôture (déjà clos) ; l'état et la révision
    // concordent alors partout, mais la ligne de ce poste garde sa propre heure de clôture.
    const now = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.close', { id: draft.id, rev: now.rev });
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, receivedFailed: 0 });
    expect([state(w.a), state(w.p), state(w.n)]).toEqual([{ state: 'closed', rev: 3 }, { state: 'closed', rev: 3 }, { state: 'closed', rev: 3 }]);
    expect(defs(w.a)).toBe(defs(w.p));
    expect(defs(w.n)).not.toBe(defs(w.p));
  });
});

describe('SONDAGES — relance 4 : gestes périmés refusés au point, bulletins jamais tus quand l’équipe change de mode', () => {
  const answers = (x: BackendApp) => count(x, 'survey_ballot_answers');
  const ballots = (x: BackendApp) => JSON.stringify(x.requireSession().db.all('SELECT * FROM survey_ballot_answers ORDER BY id'));
  const counters = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT count FROM survey_ballot_counts`));
  const frozen = (s: Survey) => ({ definition: surveyDefinition(s) });
  const state = (x: BackendApp, id: string) => x.requireSession().db.get<{ state: string; rev: number }>('SELECT state, rev FROM survey_defs WHERE id = ?', id);
  const Q2: Questionnaire = {
    ...Q,
    title: 'Satisfaction — version retenue',
    questions: [...Q.questions.filter((q) => q.field.key !== 'duree'), { field: { key: 'suite', label: 'Souhaitez-vous une suite ?', type: 'boolean' } }],
  };
  const Q3: Questionnaire = { ...Q, title: 'Satisfaction — version d’un seul poste', questions: Q.questions.filter((q) => q.field.key !== 'commentaire') };
  const sameEverywhere = (world: World) => {
    expect(defs(world.n)).toBe(defs(world.p));
    expect(defs(world.a)).toBe(defs(world.p));
  };
  /** Brouillon connu des deux postes ; N ouvre l'ancienne version sans se synchroniser. */
  async function oldVersionOpenedOnN(world: World, mode: 'named' | 'anonymous') {
    const project = await shared(world);
    const draft = await world.a.call('survey.create', { projectId: project.id, mode, questionnaire: Q });
    await sync(world.a);
    await sync(world.n);
    const onN = await world.n.call('survey.get', { id: draft.id });
    const openN = await world.n.call('survey.open', { id: draft.id, rev: onN.rev, station: mode === 'anonymous' ? onN.station : undefined, ...frozen(onN) });
    return { id: draft.id, draft, openN };
  }

  it('nominatif : clôture périmée — N a ouvert puis clos l’ancienne version, l’équipe a modifié puis ouvert : le point refuse cette clôture, le sondage de l’équipe reste ouvert, N aussi', async () => {
    w = await world();
    const { id, draft, openN } = await oldVersionOpenedOnN(w, 'named');
    // Clôture faite sur N à la révision 2 de N (ancienne version ouverte chez lui seul).
    await w.n.call('survey.close', { id, rev: openN.rev });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.open', { id, rev: updated.rev, ...frozen(updated) });
    await w.a.call('survey.answer', { surveyId: id, respondentName: 'Ana', answers: { note: 4, suite: true } });
    await sync(w.a);
    // Au point : sondage ouvert à la révision 3 (modification puis ouverture de A). L'ouverture ET la clôture de N sont périmées.
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2, receivedFailed: 0 });
    await sync(w.a);
    expect([state(w.p, id), state(w.a, id), state(w.n, id)]).toEqual([{ state: 'open', rev: 3 }, { state: 'open', rev: 3 }, { state: 'open', rev: 3 }]);
    sameEverywhere(w);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'open', title: Q2.title, responses: 1 });
    // Le sondage de l'équipe reçoit encore des réponses, depuis N aussi.
    await w.n.call('survey.answer', { surveyId: id, respondentName: 'Bo', answers: { note: 3 } });
    await sync(w.n);
    await sync(w.a);
    expect(responses(w.a)).toBe(responses(w.p));
    expect(count(w.p, 'survey_responses')).toBe(2);
  });

  it('nominatif : retrait périmé — N retire l’ancienne version, l’équipe a modifié, ouvert et reçu une réponse : le point refuse ce retrait, rien n’est supprimé pour l’équipe', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.remove', { id: draft.id, rev: onN.rev });
    const updated = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.open', { id: draft.id, rev: updated.rev, ...frozen(updated) });
    await w.a.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 4 } });
    await sync(w.a);
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, refused: 1 });
    await sync(w.a);
    // L'équipe garde son sondage et sa réponse.
    expect([count(w.p, 'survey_defs'), count(w.p, 'survey_responses'), count(w.a, 'survey_defs'), count(w.a, 'survey_responses')]).toEqual([1, 1, 1, 1]);
    expect(defs(w.a)).toBe(defs(w.p));
    expect(state(w.p, draft.id)).toEqual({ state: 'open', rev: 3 });
    // Limite dite au guide : sur N, le sondage reste retiré (les écritures reçues n'y trouvent plus le sondage) jusqu'au réalignement.
    expect(count(w.n, 'survey_defs')).toBe(0);
    expect(run.receivedFailed).toBe(3);
  });

  it('retrait à la bonne révision : accepté au point et rejoué partout (le contrôle de révision ne bloque pas un retrait légitime)', async () => {
    w = await world();
    const { id, openN } = await oldVersionOpenedOnN(w, 'named');
    await w.n.call('survey.answer', { surveyId: id, respondentName: 'Ana', answers: { note: 4 } });
    await sync(w.n);
    await sync(w.a);
    expect(count(w.a, 'survey_responses')).toBe(1);
    await w.a.call('survey.remove', { id, rev: openN.rev });
    await sync(w.a);
    await sync(w.n);
    for (const x of [w.a, w.p, w.n]) expect([count(x, 'survey_defs'), count(x, 'survey_responses')]).toEqual([0, 0]);
  });

  it('retrait reçu du point : il s’applique sur un poste qui avait modifié le brouillon de son côté (sa révision locale diffère)', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.update', { id: draft.id, rev: onN.rev, questionnaire: Q3 });
    await w.a.call('survey.remove', { id: draft.id, rev: draft.rev });
    await sync(w.a);
    // La modification de N est refusée (le sondage n'existe plus au point) ; le retrait retenu par le point s'applique sur N.
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, receivedFailed: 0 });
    for (const x of [w.a, w.p, w.n]) expect(count(x, 'survey_defs')).toBe(0);
  });

  it('l’équipe passe le sondage en nominatif : les bulletins anonymes tenus par le poste non retenu sont dits, puis supprimés à la clôture reçue, leur nombre reste', async () => {
    w = await world();
    const { id, draft } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 4; i++) await w.n.call('survey.castBallot', { id, answers: { note: 2, commentaire: `Bulletin de N ${i}` } });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2, mode: 'named' });
    const openA = await w.a.call('survey.open', { id, rev: updated.rev, ...frozen(updated) });
    await w.a.call('survey.answer', { surveyId: id, respondentName: 'Ana', answers: { note: 4 } });
    await sync(w.a);
    const before = ballots(w.n);
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    sameEverywhere(w);
    // Nominatif et ouvert sur N ; ses bulletins ne sont ni comptés, ni touchés, ni tus.
    expect(ballots(w.n)).toBe(before);
    expect(answers(w.n)).toBe(8);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ mode: 'named', state: 'open', urn: 'none', responses: 1, uncounted: 4, closingUndone: false });
    // Sur le poste retenu, rien à dire.
    expect(await w.a.call('survey.get', { id })).toMatchObject({ mode: 'named', uncounted: null, closingUndone: false });
    // Clôture nominative faite par A, reçue sur N : les bulletins bruts partent, leur nombre reste dit.
    await w.a.call('survey.close', { id, rev: openA.rev });
    await sync(w.a);
    await sync(w.n);
    sameEverywhere(w);
    expect([answers(w.n), counters(w.n)]).toEqual([0, '[{"count":4}]']);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ mode: 'named', state: 'closed', uncounted: 4 });
    expect(JSON.stringify(await w.n.call('survey.results', { id }))).not.toContain('Bulletin de N');
    // Rouvrir puis reclore le sondage nominatif ne demande rien et ne perd pas ce nombre.
    const closed = await w.n.call('survey.get', { id });
    const reopened = await w.n.call('survey.open', { id, rev: closed.rev, ...frozen(closed) });
    expect(reopened).toMatchObject({ state: 'open', uncounted: 4 });
  });

  it('même cas, clôture nominative faite sur le poste qui tient les bulletins : ils partent par ce geste, leur nombre reste dit', async () => {
    w = await world();
    const { id, draft } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 3; i++) await w.n.call('survey.castBallot', { id, answers: { note: 2 } });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2, mode: 'named' });
    await w.a.call('survey.open', { id, rev: updated.rev, ...frozen(updated) });
    await sync(w.a);
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    const onN = await w.n.call('survey.get', { id });
    expect(onN).toMatchObject({ mode: 'named', state: 'open', uncounted: 3 });
    expect(await w.n.call('survey.close', { id, rev: onN.rev })).toMatchObject({ state: 'closed', uncounted: 3 });
    expect([answers(w.n), counters(w.n)]).toEqual([0, '[{"count":3}]']);
    await sync(w.n);
    await sync(w.a);
    sameEverywhere(w);
  });

  it('l’équipe passe en nominatif sans ouvrir : brouillon nominatif sur le poste non retenu, bulletins dits ; clos chez lui PUIS passage en nominatif : clôture défaite dite', async () => {
    w = await world();
    const { id, draft, openN } = await oldVersionOpenedOnN(w, 'anonymous');
    for (let i = 0; i < 6; i++) await w.n.call('survey.castBallot', { id, answers: { note: 1 } });
    await w.n.call('survey.close', { id, rev: openN.rev });
    const updated = await w.a.call('survey.update', { id, rev: draft.rev, questionnaire: Q2, mode: 'named' });
    await sync(w.a);
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 2, receivedFailed: 0 });
    sameEverywhere(w);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ mode: 'named', state: 'draft', uncounted: 6, closingUndone: true });
    await w.a.call('survey.open', { id, rev: updated.rev, ...frozen(updated) });
    await sync(w.a);
    await sync(w.n);
    sameEverywhere(w);
    expect(await w.n.call('survey.get', { id })).toMatchObject({ mode: 'named', state: 'open', uncounted: 6, closingUndone: true });
  });

  it('l’événement « Sondage ouvert » d’une ouverture reçue porte le titre que cette ouverture fige, pas l’ancien titre local', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.update', { id: draft.id, rev: onN.rev, questionnaire: Q3 });
    await w.a.call('survey.open', { id: draft.id, rev: draft.rev, ...frozen(draft) });
    await sync(w.a);
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    const opened = w.n.requireSession().db.all<{ data: string }>(`SELECT data FROM events WHERE entity_id = ? AND action = 'survey.opened'`, draft.id).map((e) => JSON.parse(e.data) as { title: string; summary: string });
    expect(opened).toEqual([{ title: Q.title, summary: `Sondage ouvert : « ${Q.title} »` }]);
  });
});

describe('SONDAGES — relance 5 : la révision est un compteur, pas une version — clôture et retrait portent le sondage vu', () => {
  const frozen = (s: Survey) => ({ definition: surveyDefinition(s) });
  const state = (x: BackendApp, id: string) => x.requireSession().db.get<{ state: string; rev: number }>('SELECT state, rev FROM survey_defs WHERE id = ?', id);
  /** Version retenue par l'équipe (A). */
  const Q2: Questionnaire = {
    ...Q,
    title: 'Satisfaction — version retenue',
    questions: [...Q.questions.filter((q) => q.field.key !== 'duree'), { field: { key: 'suite', label: 'Souhaitez-vous une suite ?', type: 'boolean' } }],
  };
  /** Version que N s'est donnée seul, jamais retenue. */
  const Q3: Questionnaire = { ...Q, title: 'Satisfaction — version d’un seul poste', questions: Q.questions.filter((q) => q.field.key !== 'commentaire') };
  const DEFINITION_CHANGED = 'Ce sondage n’est plus celui que vous aviez à l’écran : son questionnaire, son mode ou son seuil a changé entre-temps. Rechargez-le puis recommencez.';

  /**
   * Scénario de la relecture. Brouillon connu des deux postes (rév. 1). N le modifie (→ 2) et l'ouvre (→ 3) sans se
   * synchroniser ; A le modifie autrement (→ 2), l'ouvre (→ 3), reçoit une réponse et arrive le premier au point. Le point et N
   * sont alors tous deux à la révision 3, sur deux questionnaires différents.
   */
  async function sameRevisionTwoQuestionnaires(world: World) {
    const project = await shared(world);
    const draft = await world.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(world.a);
    await sync(world.n);
    const onN = await world.n.call('survey.get', { id: draft.id });
    const updatedN = await world.n.call('survey.update', { id: draft.id, rev: onN.rev, questionnaire: Q3 });
    const openN = await world.n.call('survey.open', { id: draft.id, rev: updatedN.rev, ...frozen(updatedN) });
    const updatedA = await world.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: Q2 });
    const openA = await world.a.call('survey.open', { id: draft.id, rev: updatedA.rev, ...frozen(updatedA) });
    await world.a.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 4, suite: true } });
    await sync(world.a);
    expect([openN.rev, openA.rev, state(world.p, draft.id)]).toEqual([3, 3, { state: 'open', rev: 3 }]);
    return { id: draft.id, openN, openA };
  }
  const refusals = (x: BackendApp) =>
    x
      .requireSession()
      .db.all<{ method: string; state: string }>(`SELECT method, state FROM sync_ops WHERE method LIKE 'survey.%' AND state NOT IN ('acked', 'received') ORDER BY local_seq`)
      .map((o) => `${o.method}:${o.state}`);

  it('clôture : N modifie, ouvre et clôt à la révision 3 un questionnaire que l’équipe n’a pas ; le point, lui aussi à la révision 3, refuse cette clôture — le sondage de l’équipe reste ouvert partout', async () => {
    w = await world();
    const { id, openN } = await sameRevisionTwoQuestionnaires(w);
    // L'écran de N envoie ce qu'il montre : la révision 3 de N et le questionnaire de N.
    const closedN = await w.n.call('survey.close', { id, rev: openN.rev, ...frozen(openN) });
    expect(closedN).toMatchObject({ state: 'closed', title: Q3.title });
    // La modification, l'ouverture ET la clôture de N sont refusées par le point.
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 3, receivedFailed: 0 });
    await sync(w.a);
    expect([state(w.p, id), state(w.a, id), state(w.n, id)]).toEqual([{ state: 'open', rev: 3 }, { state: 'open', rev: 3 }, { state: 'open', rev: 3 }]);
    expect(defs(w.n)).toBe(defs(w.p));
    expect(defs(w.a)).toBe(defs(w.p));
    expect(await w.n.call('survey.get', { id })).toMatchObject({ state: 'open', title: Q2.title, responses: 1 });
    expect(refusals(w.n).length).toBe(3);
  });

  it('retrait : N modifie, ouvre et retire à la révision 3 un sondage que l’équipe n’a pas ; le point refuse ce retrait — le sondage ouvert de l’équipe et sa réponse restent', async () => {
    w = await world();
    const { id, openN } = await sameRevisionTwoQuestionnaires(w);
    await w.n.call('survey.remove', { id, rev: openN.rev, ...frozen(openN) });
    const run = await w.n.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, refused: 3 });
    await sync(w.a);
    expect([count(w.p, 'survey_defs'), count(w.p, 'survey_responses'), count(w.a, 'survey_defs'), count(w.a, 'survey_responses')]).toEqual([1, 1, 1, 1]);
    expect(defs(w.a)).toBe(defs(w.p));
    expect(state(w.p, id)).toEqual({ state: 'open', rev: 3 });
    expect((await w.a.call('survey.get', { id })).title).toBe(Q2.title);
    // Limite écrite (choix de la coordination, D-260) : N garde le sondage absent jusqu'à son réalignement.
    expect(count(w.n, 'survey_defs')).toBe(0);
    expect(run.receivedFailed).toBe(3);
  });

  it('N n’a rien modifié : sa clôture, qui porte le sondage de l’équipe, est acceptée au point et rejouée partout', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    const updated = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.open', { id: draft.id, rev: updated.rev, ...frozen(updated) });
    await w.a.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 4, suite: true } });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    expect(onN).toMatchObject({ state: 'open', rev: 3, title: Q2.title });
    await w.n.call('survey.close', { id: draft.id, rev: onN.rev, ...frozen(onN) });
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, receivedFailed: 0 });
    await sync(w.a);
    expect([state(w.p, draft.id), state(w.a, draft.id), state(w.n, draft.id)]).toEqual([{ state: 'closed', rev: 4 }, { state: 'closed', rev: 4 }, { state: 'closed', rev: 4 }]);
    expect(defs(w.n)).toBe(defs(w.p));
    expect(defs(w.a)).toBe(defs(w.p));
  });

  it('N n’a rien modifié : son retrait, qui porte le sondage de l’équipe, est accepté au point et rejoué partout', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    const updated = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: Q2 });
    await w.a.call('survey.open', { id: draft.id, rev: updated.rev, ...frozen(updated) });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.remove', { id: draft.id, rev: onN.rev, ...frozen(onN) });
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0, receivedFailed: 0 });
    await sync(w.a);
    for (const x of [w.a, w.p, w.n]) expect(count(x, 'survey_defs')).toBe(0);
  });

  it('à l’origine : une clôture ou un retrait qui porte un autre sondage que celui du poste (écran périmé) est refusé avec une phrase claire, rien n’est écrit', async () => {
    w = await world();
    const project = await shared(w);
    const named = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    const openNamed = await w.a.call('survey.open', { id: named.id, rev: named.rev, ...frozen(named) });
    const anonymous = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    const openAnonymous = await w.a.call('survey.open', { id: anonymous.id, rev: anonymous.rev, station: anonymous.station, ...frozen(anonymous) });
    await w.a.call('survey.castBallot', { id: anonymous.id, answers: { note: 4 } });
    const before = [defs(w.a), count(w.a, 'survey_ballot_answers')];
    const other = { definition: { ...surveyDefinition(openNamed), questionnaire: Q2 } };
    for (const attempt of [
      w.a.call('survey.close', { id: named.id, rev: openNamed.rev, ...other }),
      w.a.call('survey.remove', { id: named.id, rev: openNamed.rev, ...other }),
      // Même contrôle pour un sondage anonyme : mode, seuil ou questionnaire différent.
      w.a.call('survey.close', { id: anonymous.id, rev: openAnonymous.rev, definition: { ...surveyDefinition(openAnonymous), threshold: 9 } }),
      w.a.call('survey.remove', { id: anonymous.id, rev: openAnonymous.rev, definition: { ...surveyDefinition(openAnonymous), mode: 'named' } }),
    ]) {
      const e = await rejected(attempt, 'CONFLICT');
      expect(e.message).toBe(DEFINITION_CHANGED);
      expect(e.details).toMatchObject({ reason: 'definition_changed' });
    }
    expect([defs(w.a), count(w.a, 'survey_ballot_answers')]).toEqual(before);
    // Avec le sondage tel qu'il est : acceptés.
    expect(await w.a.call('survey.close', { id: named.id, rev: openNamed.rev, ...frozen(openNamed) })).toMatchObject({ state: 'closed' });
    expect(await w.a.call('survey.close', { id: anonymous.id, rev: openAnonymous.rev, ...frozen(openAnonymous) })).toMatchObject({ state: 'closed' });
  });

  it('M1 — bulletins bruts encore tenus ou non : après la clôture nominative puis la réouverture, le nombre reste dit mais plus aucun bulletin brut n’est sur le poste (`uncountedRaw`)', async () => {
    w = await world();
    const project = await shared(w);
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.open', { id: draft.id, rev: onN.rev, station: onN.station, ...frozen(onN) });
    for (let i = 0; i < 3; i++) await w.n.call('survey.castBallot', { id: draft.id, answers: { note: 2 } });
    const updated = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: Q2, mode: 'named' });
    await w.a.call('survey.open', { id: draft.id, rev: updated.rev, ...frozen(updated) });
    await sync(w.a);
    expect(await w.n.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1, receivedFailed: 0 });
    const rawRows = () => count(w!.n, 'survey_ballot_answers');
    // Avant la clôture : les bulletins bruts sont sur ce poste.
    const held = await w.n.call('survey.get', { id: draft.id });
    expect([held.state, held.uncounted, held.uncountedRaw, rawRows()]).toEqual(['open', 3, true, 3]);
    // Clôture nominative : les bulletins bruts partent, leur nombre reste.
    const closed = await w.n.call('survey.close', { id: draft.id, rev: held.rev, ...frozen(held) });
    expect([closed.state, closed.uncounted, closed.uncountedRaw, rawRows()]).toEqual(['closed', 3, false, 0]);
    // Réouverture : le nombre reste dit, et le sondage dit qu'il ne reste rien de brut ici.
    const reopened = await w.n.call('survey.open', { id: draft.id, rev: closed.rev, ...frozen(closed) });
    expect([reopened.state, reopened.uncounted, reopened.uncountedRaw, rawRows()]).toEqual(['open', 3, false, 0]);
    // Le poste retenu, lui, n'a rien à dire.
    expect(await w.a.call('survey.get', { id: draft.id })).toMatchObject({ uncounted: null, uncountedRaw: false });
  });
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * ne retire plus un sondage (`survey.remove`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : SONDAGES, second compte en Modification seule', () => {
  it('retirer un brouillon (survey.remove) : FORBIDDEN, rien d’écrit', async () => {
    w = await world();
    const project = await shared(w, { suppression: false });
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const n = w.n;
    const ops = () => n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    const before = defs(n);
    const onN = await n.call('survey.get', { id: draft.id });
    await expect(n.call('survey.remove', { id: draft.id, rev: onN.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect(defs(n)).toBe(before);
    await sync(n);
    await sync(w.a);
    expect(defs(w.p)).toBe(before);
  });
});
