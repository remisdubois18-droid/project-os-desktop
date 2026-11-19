/**
 * SONDAGES, tranche 6 — équipe, plusieurs postes (résultat attendu 16 de la fiche), sur deux postes et un point réels :
 * le poste de l'urne est gardé sur le sondage (identifiant du poste, jamais d'une personne) ; déposer un bulletin et clore
 * sont refusés ailleurs ; ailleurs, aucun nombre de bulletins ; la clôture reçue est appliquée telle quelle, rien n'est
 * recalculé ; une clôture reçue en second ne remplace jamais une synthèse.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { anonymousSummary, fromTemplate, INSUFFICIENT_MESSAGE } from '../../src/core/surveys';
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

async function shared(world: World) {
  const project = await world.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
  await world.a.call('access.shareProject', { projectId: project.id, accountId: world.nina.id, level: 'write' });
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
