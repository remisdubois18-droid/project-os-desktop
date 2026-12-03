/**
 * D-260, essais d'intégration d'ORCH — rejeu AVEC le juge, après un réalignement, des écritures d'une analyse (`analysis.update`,
 * `analysis.archive`) et d'un sondage (`survey.update`, `survey.open`) encore « en attente » sur le poste. Vrais modules, deux postes
 * (A : Camille, N : Nina) et un point réels, en processus (montage `tests/fixtures/sondages/monde.ts`).
 *
 * Cause : une écriture en attente n'a jamais été acceptée par le point. Rejouée comme « reçue » après le réalignement, elle sautait le
 * contrôle de révision et prenait la révision de l'opération + 1 : la copie réalignée portait l'effet local sous la révision du point,
 * et l'écriture suivante de ce poste pouvait écraser au point une modification qu'il n'avait jamais vue. Attendu (`JUDGED_AT_REAPPLY`,
 * `sync/service.ts`) : rejouée avec son juge, elle est refusée si la révision du point a changé, reste « à appliquer au retour »
 * (`reason = 'at-return'`, gardée « à envoyer ») et la copie réalignée est celle du point.
 *
 * Comment l'écriture reste en attente au réalignement : la synchronisation de N se fait pendant que l'horloge du point (`Date.now`,
 * espionnée) retarde de 30 min ; le point répond `retry` (CLOCK) à l'écriture de N, gardée « à envoyer ». Le réalignement, lui, est
 * provoqué comme dans `sync-realign.test.ts` (« perte de projet ») : A retire à Nina un second projet qu'elle lisait, la portée de N change.
 *
 * Chaque essai rassemble ses constats dans un seul objet comparé à la fin : sans le correctif (méthode retirée de `JUDGED_AT_REAPPLY`),
 * la sortie rouge montre à la fois la marque absente, la copie réalignée qui n'est pas celle du point et l'effet au point.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { surveyDefinition, type Survey } from '../../src/core/contracts/api/surveys';
import { fromTemplate, type Questionnaire } from '../../src/core/surveys';
import { sync, world, type World } from '../fixtures/sondages/monde';

let w: World | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await w?.close();
  w = undefined;
});

const SWOT = { strengths: ['Équipe stable'], weaknesses: [], opportunities: [], threats: [] };
const SWOT_A = { ...SWOT, threats: ['Menace vue par A'] };
const Q = fromTemplate('satisfaction');
/** Version de A, retenue par le point : une question retirée, une ajoutée, un autre titre. */
const QA: Questionnaire = {
  ...Q,
  title: 'Satisfaction — version de A',
  questions: [...Q.questions.filter((q) => q.field.key !== 'duree'), { field: { key: 'suite', label: 'Souhaitez-vous une suite ?', type: 'boolean' } }],
};
/** Version que N s'est donnée seul, jamais retenue. */
const QN: Questionnaire = { ...Q, title: 'Satisfaction — version de N', questions: Q.questions.filter((q) => q.field.key !== 'commentaire') };

/** Projet partagé avec Nina en écriture, et un second projet qu'elle lit aussi (retiré ensuite pour provoquer le réalignement). */
let secondProject: string | undefined;
async function shared(x: World, options: { suppression?: boolean } = {}): Promise<string> {
  const project = await x.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
  await x.a.call('access.shareProject', { projectId: project.id, accountId: x.nina.id, level: 'write' });
  if (options.suppression !== false) await x.a.call('access.assign', { accountId: x.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  const other = await x.a.call('projects.create', { name: 'Second projet', methodKey: 'builtin.simple' });
  await x.a.call('access.shareProject', { projectId: other.id, accountId: x.nina.id, level: 'write' });
  if (options.suppression !== false) await x.a.call('access.assign', { accountId: x.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: other.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  secondProject = other.id;
  return project.id;
}

/** A retire à Nina le second projet et synchronise : la portée de N change, sa prochaine synchronisation se réaligne (« perte de projet », `sync-realign.test.ts`). */
async function narrowScopeOfN(x: World): Promise<void> {
  await x.a.call('access.shareProject', { projectId: secondProject!, accountId: x.nina.id, level: 'none' });
  await sync(x.a);
}

/** Synchronisation pendant laquelle l'horloge du point retarde de 30 min : chaque écriture de ce poste reçoit `retry` (CLOCK), gardée « à envoyer ». */
async function syncWithPointLate(x: BackendApp) {
  const late = Date.now() - 30 * 60_000;
  const spy = vi.spyOn(Date, 'now').mockReturnValue(late);
  try {
    return await x.call('sync.syncNow');
  } finally {
    spy.mockRestore();
  }
}

/** Écritures du journal de ce poste pour une méthode, dans l'ordre des saisies. */
const opsOf = (x: BackendApp, method: string) =>
  x.requireSession().db.all<{ state: string; reason: string | null; code: string | null }>(
    `SELECT state, reason, json_extract(error, '$.code') AS code FROM sync_ops WHERE method = ? ORDER BY local_seq`,
    method,
  );

const analysisRow = (x: BackendApp, id: string) =>
  x.requireSession().db.get<{ title: string; data: string; archived_at: string | null; rev: number; updated_at: string; updated_by: string }>(
    'SELECT title, data, archived_at, rev, updated_at, updated_by FROM analyses WHERE id = ?',
    id,
  );
const surveyRow = (x: BackendApp, id: string) =>
  x.requireSession().db.get<{ title: string; questions: string; state: string; rev: number; opened_at: string | null; updated_by: string }>(
    'SELECT title, questions, state, rev, opened_at, updated_by FROM survey_defs WHERE id = ?',
    id,
  );
const keysOf = (row: { questions: string } | undefined) => (row ? (JSON.parse(row.questions) as { field: { key: string } }[]).map((q) => q.field.key) : null);
const keysOfQ = (q: Questionnaire) => q.questions.map((x) => x.field.key);

describe('D-260 — une écriture d’analyse en attente au réalignement est rejouée avec son juge', () => {
  it('analysis.update : N modifie (en attente), A modifie le contenu ; après le réalignement, l’écriture de N reste « à appliquer au retour » et la copie de N est celle du point ; N enregistre de nouveau : le contenu de A tient au point', async () => {
    w = await world();
    const projectId = await shared(w);
    const created = await w.a.call('analysis.create', { projectId, kind: 'swot', title: 'Analyse partagée', data: SWOT });
    await sync(w.a);
    await sync(w.n);
    const id = created.id;
    // N modifie le titre sur la révision 1 ; son écriture restera en attente.
    const onN = await w.n.call('analysis.get', { projectId, id });
    await w.n.call('analysis.update', { projectId, id, rev: onN.rev, title: 'Titre de N', data: onN.data });
    // A modifie le contenu sur la révision 1 et synchronise : le point est à la révision 2, contenu de A.
    await w.a.call('analysis.update', { projectId, id, rev: 1, title: created.title, data: SWOT_A });
    await sync(w.a);
    await narrowScopeOfN(w);

    const run = await syncWithPointLate(w.n);
    const afterRealign = {
      ok: run.ok,
      realigned: run.realigned,
      ops: opsOf(w.n, 'analysis.update'),
      copyIsPoint: JSON.stringify(analysisRow(w.n, id)) === JSON.stringify(analysisRow(w.p, id)),
      dataOnN: JSON.parse(analysisRow(w.n, id)!.data),
    };
    // N enregistre de nouveau, depuis ce que son écran montre : la ligne relue, un autre titre.
    const seen = await w.n.call('analysis.get', { projectId, id });
    await w.n.call('analysis.update', { projectId, id, rev: seen.rev, title: 'Titre de N, repris', data: seen.data });
    const back = await w.n.call('sync.syncNow');
    await sync(w.a);
    await sync(w.n);
    const atPoint = analysisRow(w.p, id)!;

    expect({
      afterRealign,
      back: { ok: back.ok, refused: back.refused, realigned: back.realigned ?? false },
      pointTitle: atPoint.title,
      pointData: JSON.parse(atPoint.data),
      sameEverywhere: [analysisRow(w.a, id), analysisRow(w.n, id)].map((r) => JSON.stringify(r) === JSON.stringify(atPoint)),
    }).toEqual({
      afterRealign: { ok: true, realigned: true, ops: [{ state: 'pending', reason: 'at-return', code: 'CONFLICT' }], copyIsPoint: true, dataOnN: SWOT_A },
      // L'écriture d'avant le réalignement est refusée au point (révision 1 dépassée) ; la seconde, faite sur la ligne du point, passe.
      back: { ok: true, refused: 1, realigned: false },
      pointTitle: 'Titre de N, repris',
      pointData: SWOT_A,
      sameEverywhere: [true, true],
    });
  });

  it('analysis.archive : N archive (en attente), A modifie le contenu ; après le réalignement, l’archivage reste « à appliquer au retour », la copie de N est celle du point (non archivée), et elle le reste après l’envoi', async () => {
    w = await world();
    const projectId = await shared(w);
    const created = await w.a.call('analysis.create', { projectId, kind: 'swot', title: 'Analyse partagée', data: SWOT });
    await sync(w.a);
    await sync(w.n);
    const id = created.id;
    await w.n.call('analysis.archive', { projectId, id, rev: 1 });
    await w.a.call('analysis.update', { projectId, id, rev: 1, title: created.title, data: SWOT_A });
    await sync(w.a);
    await narrowScopeOfN(w);

    const run = await syncWithPointLate(w.n);
    const afterRealign = {
      ok: run.ok,
      realigned: run.realigned,
      ops: opsOf(w.n, 'analysis.archive'),
      archivedOnN: analysisRow(w.n, id)!.archived_at !== null,
      copyIsPoint: JSON.stringify(analysisRow(w.n, id)) === JSON.stringify(analysisRow(w.p, id)),
    };
    const back = await w.n.call('sync.syncNow');
    await sync(w.a);
    await sync(w.n);
    const atPoint = analysisRow(w.p, id)!;

    expect({
      afterRealign,
      back: { ok: back.ok, refused: back.refused },
      pointArchived: atPoint.archived_at !== null,
      pointData: JSON.parse(atPoint.data),
      sameEverywhere: [analysisRow(w.a, id), analysisRow(w.n, id)].map((r) => JSON.stringify(r) === JSON.stringify(atPoint)),
    }).toEqual({
      afterRealign: { ok: true, realigned: true, ops: [{ state: 'pending', reason: 'at-return', code: 'CONFLICT' }], archivedOnN: false, copyIsPoint: true },
      back: { ok: true, refused: 1 },
      pointArchived: false,
      pointData: SWOT_A,
      sameEverywhere: [true, true],
    });
  });
});

describe('D-260 — une écriture de sondage en attente au réalignement est rejouée avec son juge', () => {
  /** Brouillon nominatif connu des deux postes. */
  async function draftOnBoth(x: World): Promise<Survey> {
    const projectId = await shared(x);
    const draft = await x.a.call('survey.create', { projectId, mode: 'named', questionnaire: Q });
    await sync(x.a);
    await sync(x.n);
    return draft;
  }

  it('survey.update : N modifie le brouillon (en attente), A le modifie ; après le réalignement, la modification de N reste « à appliquer au retour » ; N enregistre de nouveau : les questions de A tiennent au point', async () => {
    w = await world();
    const draft = await draftOnBoth(w);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.update', { id: draft.id, rev: onN.rev, questionnaire: QN });
    await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: QA });
    await sync(w.a);
    await narrowScopeOfN(w);

    const run = await syncWithPointLate(w.n);
    const afterRealign = {
      ok: run.ok,
      realigned: run.realigned,
      ops: opsOf(w.n, 'survey.update'),
      copyIsPoint: JSON.stringify(surveyRow(w.n, draft.id)) === JSON.stringify(surveyRow(w.p, draft.id)),
      keysOnN: keysOf(surveyRow(w.n, draft.id)),
    };
    // N enregistre de nouveau, depuis ce que son écran montre : le questionnaire relu, un autre titre.
    const seen = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.update', { id: draft.id, rev: seen.rev, questionnaire: { ...surveyDefinition(seen).questionnaire, title: 'Satisfaction — titre repris par N' } });
    const back = await w.n.call('sync.syncNow');
    await sync(w.a);
    await sync(w.n);
    const atPoint = surveyRow(w.p, draft.id)!;

    expect({
      afterRealign,
      back: { ok: back.ok, refused: back.refused, realigned: back.realigned ?? false },
      pointTitle: atPoint.title,
      pointKeys: keysOf(atPoint),
      sameEverywhere: [surveyRow(w.a, draft.id), surveyRow(w.n, draft.id)].map((r) => JSON.stringify(r) === JSON.stringify(atPoint)),
    }).toEqual({
      afterRealign: { ok: true, realigned: true, ops: [{ state: 'pending', reason: 'at-return', code: 'CONFLICT' }], copyIsPoint: true, keysOnN: keysOfQ(QA) },
      back: { ok: true, refused: 1, realigned: false },
      pointTitle: 'Satisfaction — titre repris par N',
      pointKeys: keysOfQ(QA),
      sameEverywhere: [true, true],
    });
  });

  it('survey.open : N ouvre l’ancienne version (en attente), A modifie puis ouvre ; après le réalignement, l’ouverture de N reste « à appliquer au retour », la copie de N montre ouvert le questionnaire de A, celui du point', async () => {
    w = await world();
    const draft = await draftOnBoth(w);
    const onN = await w.n.call('survey.get', { id: draft.id });
    await w.n.call('survey.open', { id: draft.id, rev: onN.rev, definition: surveyDefinition(onN) });
    const changed = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: QA });
    await w.a.call('survey.open', { id: draft.id, rev: changed.rev, definition: surveyDefinition(changed) });
    await sync(w.a);
    await narrowScopeOfN(w);

    const run = await syncWithPointLate(w.n);
    const afterRealign = {
      ok: run.ok,
      realigned: run.realigned,
      ops: opsOf(w.n, 'survey.open'),
      copyIsPoint: JSON.stringify(surveyRow(w.n, draft.id)) === JSON.stringify(surveyRow(w.p, draft.id)),
      onN: { state: surveyRow(w.n, draft.id)!.state, rev: surveyRow(w.n, draft.id)!.rev, keys: keysOf(surveyRow(w.n, draft.id)) },
    };
    const back = await w.n.call('sync.syncNow');
    await sync(w.a);
    await sync(w.n);
    const atPoint = surveyRow(w.p, draft.id)!;

    expect({
      afterRealign,
      back: { ok: back.ok, refused: back.refused },
      point: { state: atPoint.state, rev: atPoint.rev, title: atPoint.title, keys: keysOf(atPoint), by: atPoint.updated_by },
      sameEverywhere: [surveyRow(w.a, draft.id), surveyRow(w.n, draft.id)].map((r) => JSON.stringify(r) === JSON.stringify(atPoint)),
    }).toEqual({
      afterRealign: { ok: true, realigned: true, ops: [{ state: 'pending', reason: 'at-return', code: 'CONFLICT' }], copyIsPoint: true, onN: { state: 'open', rev: 3, keys: keysOfQ(QA) } },
      // L'ouverture de N, sur la révision 1, est refusée au point : le point n'ouvre que le questionnaire de A.
      back: { ok: true, refused: 1 },
      point: { state: 'open', rev: 3, title: QA.title, keys: keysOfQ(QA), by: 'Camille' },
      sameEverywhere: [true, true],
    });
  });

  /** Réponses nominatives d'un sondage sur un poste (nom et réponses, sans heures). */
  const responsesOf = (x: BackendApp, id: string) =>
    JSON.stringify(x.requireSession().db.all('SELECT id, respondent_name, answers FROM survey_responses WHERE survey_id = ? ORDER BY id', id));

  it('survey.close (nominatif) : N ouvre l’ancienne version puis la clôt (en attente), A modifie puis ouvre et reçoit une réponse ; après le réalignement, N ne clôt pas chez lui le sondage de l’équipe, sa clôture reste « à appliquer au retour », copie de N égale au point', async () => {
    w = await world();
    const draft = await draftOnBoth(w);
    const onN = await w.n.call('survey.get', { id: draft.id });
    const openedN = await w.n.call('survey.open', { id: draft.id, rev: onN.rev, definition: surveyDefinition(onN) });
    await w.n.call('survey.close', { id: draft.id, rev: openedN.rev });
    // A modifie le brouillon puis l'ouvre : au point, le sondage ouvert est celui de A, en révision 3 ; Ana y répond.
    const changed = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: QA });
    await w.a.call('survey.open', { id: draft.id, rev: changed.rev, definition: surveyDefinition(changed) });
    await w.a.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 4 } });
    await sync(w.a);
    await narrowScopeOfN(w);

    const run = await syncWithPointLate(w.n);
    const afterRealign = {
      ok: run.ok,
      realigned: run.realigned,
      closeOps: opsOf(w.n, 'survey.close'),
      copyIsPoint: JSON.stringify(surveyRow(w.n, draft.id)) === JSON.stringify(surveyRow(w.p, draft.id)),
      stateOnN: surveyRow(w.n, draft.id)?.state ?? null,
      responsesAsPoint: responsesOf(w.n, draft.id) === responsesOf(w.p, draft.id),
    };
    const back = await w.n.call('sync.syncNow');
    await sync(w.a);
    await sync(w.n);
    const atPoint = surveyRow(w.p, draft.id)!;

    expect({
      afterRealign,
      back: { ok: back.ok, refused: back.refused },
      point: { state: atPoint.state, rev: atPoint.rev, keys: keysOf(atPoint) },
      sameEverywhere: [surveyRow(w.a, draft.id), surveyRow(w.n, draft.id)].map((r) => JSON.stringify(r) === JSON.stringify(atPoint)),
      responsesEverywhere: [w.a, w.n].map((x) => responsesOf(x, draft.id) === responsesOf(w!.p, draft.id)),
    }).toEqual({
      afterRealign: { ok: true, realigned: true, closeOps: [{ state: 'pending', reason: 'at-return', code: 'CONFLICT' }], copyIsPoint: true, stateOnN: 'open', responsesAsPoint: true },
      // L'ouverture et la clôture de N, faites sur l'ancienne version, sont refusées au point.
      back: { ok: true, refused: 2 },
      point: { state: 'open', rev: 3, keys: keysOfQ(QA) },
      sameEverywhere: [true, true],
      responsesEverywhere: [true, true],
    });
  });

  it('survey.remove : N retire le brouillon (en attente), A le modifie, l’ouvre et reçoit une réponse ; après le réalignement, le sondage et ses réponses restent sur N, le retrait reste « à appliquer au retour », copie de N égale au point', async () => {
    w = await world();
    const draft = await draftOnBoth(w);
    await w.n.call('survey.remove', { id: draft.id, rev: 1 });
    const changed = await w.a.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: QA });
    await w.a.call('survey.open', { id: draft.id, rev: changed.rev, definition: surveyDefinition(changed) });
    await w.a.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: { note: 4 } });
    await sync(w.a);
    await narrowScopeOfN(w);

    const run = await syncWithPointLate(w.n);
    const afterRealign = {
      ok: run.ok,
      realigned: run.realigned,
      removeOps: opsOf(w.n, 'survey.remove'),
      surveyOnN: surveyRow(w.n, draft.id) !== undefined,
      copyIsPoint: JSON.stringify(surveyRow(w.n, draft.id)) === JSON.stringify(surveyRow(w.p, draft.id)),
      responsesOnN: (JSON.parse(responsesOf(w.n, draft.id)) as unknown[]).length,
    };
    const back = await w.n.call('sync.syncNow');
    // Synchronisations brutes : sans le correctif, N n'a plus le sondage et les écritures de A qu'il reçoit n'y trouvent rien.
    await sync(w.a);
    const last = await w.n.call('sync.syncNow');
    const atPoint = surveyRow(w.p, draft.id);

    expect({
      afterRealign,
      back: { ok: back.ok, refused: back.refused },
      last: { ok: last.ok, receivedFailed: last.receivedFailed },
      point: atPoint ? { state: atPoint.state, rev: atPoint.rev } : null,
      sameEverywhere: [surveyRow(w.a, draft.id), surveyRow(w.n, draft.id)].map((r) => JSON.stringify(r) === JSON.stringify(atPoint)),
      responsesEverywhere: [w.a, w.n].map((x) => responsesOf(x, draft.id) === responsesOf(w!.p, draft.id)),
    }).toEqual({
      afterRealign: { ok: true, realigned: true, removeOps: [{ state: 'pending', reason: 'at-return', code: 'CONFLICT' }], surveyOnN: true, copyIsPoint: true, responsesOnN: 1 },
      // Le retrait de N, fait sur la révision 1, est refusé au point : le sondage de l'équipe et ses réponses restent partout.
      back: { ok: true, refused: 1 },
      last: { ok: true, receivedFailed: 0 },
      point: { state: 'open', rev: 3 },
      sameEverywhere: [true, true],
      responsesEverywhere: [true, true],
    });
  });
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * n'archive plus une analyse (`analysis.archive`) et ne retire plus un sondage (`survey.remove`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : D-260, second compte en Modification seule', () => {
  it('archiver une analyse, retirer un brouillon de sondage : FORBIDDEN, rien d’écrit, rien en attente', async () => {
    w = await world();
    const projectId = await shared(w, { suppression: false });
    const analysis = await w.a.call('analysis.create', { projectId, kind: 'swot', title: 'Analyse partagée', data: SWOT });
    const draft = await w.a.call('survey.create', { projectId, mode: 'named', questionnaire: Q });
    await sync(w.a);
    await sync(w.n);
    const n = w.n;
    const ops = () => n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    await expect(n.call('analysis.archive', { projectId, id: analysis.id, rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(n.call('survey.remove', { id: draft.id, rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect((await n.call('analysis.get', { projectId, id: analysis.id })).archivedAt ?? null).toBeNull();
    expect(await n.call('survey.get', { id: draft.id })).toMatchObject({ id: draft.id, rev: 1 });
  });
});
