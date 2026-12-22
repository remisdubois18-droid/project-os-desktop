/**
 * SONDAGES, tranche 2 — module `surveys` (résultats attendus 5 et 6 de la fiche) : inscription, états, saisie par le chef de
 * projet (façon C), projet clos ou prêté.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { surveyParams } from '../../src/core/contracts/api/surveys';
import { PosError } from '../../src/core/contracts/errors';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';

let env: TestEnv | undefined;
let kit: RelayKit | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
  kit?.env.cleanup();
  kit = undefined;
});

async function setup(password?: string) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace', ...(password ? { password } : {}) });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  return { app, project };
}

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as Error).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

const QUESTIONNAIRE = fromTemplate('satisfaction');
const ANSWERS = { note: 4, duree: true, commentaire: 'Bien menée' };
const events = (app: BackendApp) => app.requireSession().db.all<{ action: string; data: string | null; changes: string }>(`SELECT action, data, changes FROM events WHERE entity_kind = 'survey' ORDER BY rowid`);
const count = (app: BackendApp, table: string) => Number(app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);

async function opened(app: BackendApp, projectId: string, mode: 'named' | 'anonymous') {
  const draft = await app.call('survey.create', { projectId, mode, questionnaire: QUESTIONNAIRE });
  return app.call('survey.open', { id: draft.id, rev: draft.rev });
}

describe('SONDAGES — module inscrit', () => {
  it('migrations `surveys.0001_init`, `surveys.0002_meeting` (SONDAGES-REUNIONS) puis `surveys.0003_trash` (D-326), quatre tables, tables de bulletins propres au poste', async () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'surveys')!;
    expect(mod.migrations!.map((m) => m.id)).toEqual(['surveys.0001_init', 'surveys.0002_meeting', 'surveys.0003_trash']);
    expect(mod.replication).toMatchObject({
      replicatedTables: ['survey_defs', 'survey_responses'],
      stationTables: ['survey_ballot_answers', 'survey_ballot_counts'],
    });
    expect(mod.tableScopes).toEqual({
      survey_defs: { kind: 'project', project: { column: 'project_id' } },
      survey_responses: { kind: 'project', project: { column: 'project_id' } },
    });
    const { app } = await setup();
    const tables = app.requireSession().db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'survey_%' ORDER BY name`).map((t) => t.name);
    expect(tables).toEqual(['survey_ballot_answers', 'survey_ballot_counts', 'survey_defs', 'survey_responses']);
  });

  it('espace repris sur un autre ordinateur, sondage anonyme ouvert : l’urne suit avec ses bulletins et se clôt', async () => {
    const password = 'essai-chiffrement';
    const { app, project } = await setup(password);
    const s = await opened(app, project.id, 'anonymous');
    for (let i = 0; i < 2; i++) await app.call('survey.castBallot', { id: s.id, answers: ANSWERS });
    expect(await app.call('survey.get', { id: s.id })).toMatchObject({ urn: 'here', responses: 2 });
    await app.call('workspace.close', {});

    const other = env!.makeApp({ settingsDir: join(env!.root, 'autre-poste') });
    await other.call('workspace.open', { directory: join(env!.workspacesDir, 'ws'), password });
    const seen = await other.call('survey.get', { id: s.id });
    expect(seen).toMatchObject({ urn: 'here', responses: 2 });
    for (let i = 0; i < 3; i++) await other.call('survey.castBallot', { id: s.id, answers: ANSWERS });
    expect(await other.call('survey.close', { id: s.id, rev: seen.rev })).toMatchObject({ state: 'closed', responses: 5 });
    expect(count(other, 'survey_ballot_answers')).toBe(0);
  });

  it('projet effacé définitivement : aucun bulletin anonyme ni compteur ne reste dans la base ; ceux d’un autre projet restent', async () => {
    const { app, project } = await setup();
    const kept = await app.call('projects.create', { name: 'Gardé', methodKey: 'builtin.simple' });
    for (const id of [project.id, kept.id]) await app.call('survey.castBallot', { id: (await opened(app, id, 'anonymous')).id, answers: ANSWERS });
    const answers = count(app, 'survey_ballot_answers');
    expect(count(app, 'survey_ballot_counts')).toBe(2);
    await app.call('projects.delete', { id: project.id, rev: (await app.call('projects.get', { id: project.id })).project.rev });
    await app.call('trash.purgeProject', { projectId: project.id, confirmName: 'Alpha' });
    expect(count(app, 'survey_defs')).toBe(1);
    expect(count(app, 'survey_ballot_counts')).toBe(1);
    expect(count(app, 'survey_ballot_answers')).toBe(answers / 2);
  });

  it('`survey.recordClosing` (ancienne méthode de rejeu, retirée, D-460) : méthode inconnue, le sondage reste ouvert', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'anonymous');
    const forged = { status: 'ok' as const, responses: 99, message: null, questions: [] };
    const e = await rejected(app.call('survey.recordClosing' as never, { id: s.id, rev: s.rev, results: forged } as never), 'UNSUPPORTED');
    expect(e.message).toContain('Opération inconnue');
    expect((await app.call('survey.get', { id: s.id })).state).toBe('open');
  });
});

describe('SONDAGES — états', () => {
  it('brouillon → ouvert → clos ; ouvert, il n’est plus modifiable ; nominatif : se rouvre', async () => {
    const { app, project } = await setup();
    const draft = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: QUESTIONNAIRE });
    expect(draft).toMatchObject({ state: 'draft', mode: 'named', threshold: 5, rev: 1, responses: 0, urn: 'none', title: QUESTIONNAIRE.title });
    const renamed = await app.call('survey.update', { id: draft.id, rev: draft.rev, questionnaire: { ...QUESTIONNAIRE, title: 'Réunion du 4 mai' }, mode: 'anonymous', threshold: 7 });
    expect(renamed).toMatchObject({ title: 'Réunion du 4 mai', mode: 'anonymous', threshold: 7, rev: 2 });
    const back = await app.call('survey.update', { id: draft.id, rev: renamed.rev, mode: 'named' });
    // Révision périmée : refusée.
    await rejected(app.call('survey.open', { id: draft.id, rev: 1 }), 'CONFLICT');
    await rejected(app.call('survey.close', { id: draft.id, rev: back.rev }), 'VALIDATION');
    const open = await app.call('survey.open', { id: draft.id, rev: back.rev });
    expect(open).toMatchObject({ state: 'open', openedAt: expect.any(String), closedAt: null });
    const frozen = await rejected(app.call('survey.update', { id: draft.id, rev: open.rev, questionnaire: QUESTIONNAIRE }), 'IMMUTABLE');
    expect(frozen.message).toContain('ne se modifie plus');
    await rejected(app.call('survey.update', { id: draft.id, rev: open.rev, mode: 'anonymous' }), 'IMMUTABLE');
    await rejected(app.call('survey.open', { id: draft.id, rev: open.rev }), 'VALIDATION');
    const closed = await app.call('survey.close', { id: draft.id, rev: open.rev });
    expect(closed).toMatchObject({ state: 'closed', closedAt: expect.any(String) });
    await rejected(app.call('survey.update', { id: draft.id, rev: closed.rev, threshold: 9 }), 'IMMUTABLE');
    const reopened = await app.call('survey.open', { id: draft.id, rev: closed.rev });
    expect(reopened).toMatchObject({ state: 'open', closedAt: null });
    expect(events(app).map((e) => e.action)).toEqual(['survey.created', 'survey.updated', 'survey.updated', 'survey.opened', 'survey.closed', 'survey.opened']);
  });

  it('un sondage anonyme clos ne se rouvre pas ; une copie repart en brouillon, sans réponse', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'anonymous');
    expect(s).toMatchObject({ state: 'open', urn: 'here', responses: 0 });
    for (let i = 0; i < 5; i++) await app.call('survey.castBallot', { id: s.id, answers: ANSWERS });
    const closed = await app.call('survey.close', { id: s.id, rev: s.rev });
    expect(closed).toMatchObject({ state: 'closed', urn: 'none', responses: 5 });
    const e = await rejected(app.call('survey.open', { id: s.id, rev: closed.rev }), 'VALIDATION');
    expect(e.message).toContain('ne se rouvre pas');
    const copy = await app.call('survey.copy', { id: s.id });
    expect(copy).toMatchObject({ state: 'draft', mode: 'anonymous', responses: 0, title: `${QUESTIONNAIRE.title} (copie)`, questions: QUESTIONNAIRE.questions });
    expect((await app.call('survey.results', { id: copy.id })).status).toBe('not-closed');
    expect((await app.call('survey.list', { projectId: project.id })).map((x) => [x.title, x.state]).sort()).toEqual([[QUESTIONNAIRE.title, 'closed'], [`${QUESTIONNAIRE.title} (copie)`, 'draft']].sort());
  });

  it('questionnaire refusé : type interdit, clé interdite, seuil sous 5', async () => {
    const { app, project } = await setup();
    const bad = (field: Record<string, unknown>) => ({ ...QUESTIONNAIRE, questions: [{ field }] });
    await rejected(app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: bad({ key: 'qui', label: 'Qui', type: 'person' }) as never }), 'VALIDATION');
    await rejected(app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: bad({ key: 'a', label: 'A', type: 'text', defaultValue: 'x' }) as never }), 'VALIDATION');
    await rejected(app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: bad({ key: 'a', label: 'A', type: 'enum' }) as never }), 'VALIDATION');
    await rejected(app.call('survey.create', { projectId: project.id, mode: 'anonymous', threshold: 4, questionnaire: QUESTIONNAIRE }), 'VALIDATION');
    expect(count(app, 'survey_defs')).toBe(0);
  });

  // D-326 (DATA-03) : retirer met le sondage en corbeille avec ses réponses et ses bulletins ; seule la suppression définitive les efface.
  it('retirer un sondage le met en corbeille avec ses réponses et ses bulletins ; la suppression définitive les efface', async () => {
    const { app, project } = await setup();
    const named = await opened(app, project.id, 'named');
    await app.call('survey.answer', { surveyId: named.id, respondentName: 'Ana', answers: ANSWERS });
    const anonymous = await opened(app, project.id, 'anonymous');
    await app.call('survey.castBallot', { id: anonymous.id, answers: ANSWERS });
    expect([count(app, 'survey_responses'), count(app, 'survey_ballot_answers'), count(app, 'survey_ballot_counts')]).toEqual([1, 3, 1]);
    await app.call('survey.remove', { id: named.id, rev: named.rev });
    await app.call('survey.remove', { id: anonymous.id, rev: anonymous.rev });
    expect([count(app, 'survey_defs'), count(app, 'survey_responses'), count(app, 'survey_ballot_answers'), count(app, 'survey_ballot_counts')]).toEqual([2, 1, 3, 1]);
    await rejected(app.call('survey.get', { id: named.id }), 'NOT_FOUND');
    await rejected(app.call('survey.castBallot', { id: anonymous.id, answers: ANSWERS }), 'NOT_FOUND');
    expect(await app.call('survey.list', { projectId: project.id })).toEqual([]);
    await app.call('trash.empty', { projectId: project.id });
    expect([count(app, 'survey_defs'), count(app, 'survey_responses'), count(app, 'survey_ballot_answers'), count(app, 'survey_ballot_counts')]).toEqual([0, 0, 0, 0]);
  });
});

describe('SONDAGES — saisie par le chef de projet (façon C)', () => {
  it('nominatif : réponse posée en entier, remplacée et jamais fusionnée ; même nom : jamais en silence', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'named');
    const first = await app.call('survey.answer', { surveyId: s.id, respondentName: '  Ana Dupont ', answers: ANSWERS });
    expect(first).toMatchObject({ respondentName: 'Ana Dupont', answers: ANSWERS });
    const dup = await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana Dupont', answers: { note: 2 } }), 'CONFLICT');
    expect(dup.details).toMatchObject({ reason: 'duplicate_respondent' });
    expect(count(app, 'survey_responses')).toBe(1);
    // Remplacer : la réponse entière est posée ; le commentaire d'avant n'est pas gardé (aucune fusion).
    const replaced = await app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana Dupont', answers: { note: 2 }, onDuplicate: 'replace' });
    expect(replaced.answers).toEqual({ note: 2 });
    expect((await app.call('survey.responses', { surveyId: s.id })).map((r) => [r.respondentName, r.answers])).toEqual([['Ana Dupont', { note: 2 }]]);
    // Garder les deux (homonymes).
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana Dupont', answers: { note: 5 }, onDuplicate: 'keep' });
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Bo', answers: { note: 3, duree: false } });
    expect((await app.call('survey.get', { id: s.id })).responses).toBe(3);
    const summary = await app.call('survey.results', { id: s.id });
    expect(summary).toMatchObject({ status: 'ok', responses: 3 });
    expect(summary.questions.find((x) => x.key === 'note')).toMatchObject({ kind: 'number', answered: 3, mean: 3.33, min: 2, max: 5 });
    // Retirer une réponse.
    await app.call('survey.removeResponse', { id: replaced.id });
    expect((await app.call('survey.get', { id: s.id })).responses).toBe(2);
  });

  it('nominatif : réponse invalide refusée, rien d’écrit ; sondage non ouvert : refusé', async () => {
    const { app, project } = await setup();
    const draft = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: QUESTIONNAIRE });
    await rejected(app.call('survey.answer', { surveyId: draft.id, respondentName: 'Ana', answers: ANSWERS }), 'VALIDATION');
    const s = await app.call('survey.open', { id: draft.id, rev: draft.rev });
    const missing = await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana', answers: { duree: true } }), 'VALIDATION');
    expect(JSON.stringify(missing.details)).toContain('obligatoire');
    await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana', answers: { note: 9 } }), 'VALIDATION');
    await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana', answers: { note: 3, inconnue: 'x' } }), 'VALIDATION');
    await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: '   ', answers: ANSWERS }), 'VALIDATION');
    expect(count(app, 'survey_responses')).toBe(0);
    const closed = await app.call('survey.close', { id: s.id, rev: s.rev });
    await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana', answers: ANSWERS }), 'VALIDATION');
    expect(closed.state).toBe('closed');
  });

  it('les événements d’un sondage nominatif ne portent ni nom de répondant ni contenu de réponse', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'named');
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Zoé Repère-Nom', answers: { note: 4, commentaire: 'Texte repère du commentaire' } });
    const text = JSON.stringify(events(app));
    expect(text).toContain('survey.answered');
    expect(text).not.toContain('Repère-Nom');
    expect(text).not.toContain('Texte repère');
  });

  it('anonyme : « recopier un bulletin » sans aucun champ de nom ; la réponse sous un nom est refusée', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'anonymous');
    expect(Object.keys(surveyParams['survey.castBallot'].shape).sort()).toEqual(['answers', 'id']);
    await rejected(app.call('survey.castBallot', { id: s.id, answers: ANSWERS, respondentName: 'Ana' } as never), 'VALIDATION');
    const e = await rejected(app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana', answers: ANSWERS }), 'VALIDATION');
    expect(e.message).toContain('anonyme');
    await rejected(app.call('survey.responses', { surveyId: s.id }), 'VALIDATION');
    expect(await app.call('survey.castBallot', { id: s.id, answers: ANSWERS })).toEqual({ recorded: true });
    await rejected(app.call('survey.castBallot', { id: s.id, answers: { duree: true } }), 'VALIDATION');
    await rejected(app.call('survey.castBallot', { id: s.id, answers: { note: 3.5 } }), 'VALIDATION');
    expect((await app.call('survey.get', { id: s.id })).responses).toBe(1);
    expect(count(app, 'survey_responses')).toBe(0);
    // Tant que le sondage est ouvert : aucune synthèse, aucun chiffre.
    expect(await app.call('survey.results', { id: s.id })).toMatchObject({ status: 'not-closed', responses: null, questions: [] });
    // Un bulletin n'entre pas dans un sondage nominatif.
    const named = await opened(app, project.id, 'named');
    await rejected(app.call('survey.castBallot', { id: named.id, answers: ANSWERS }), 'VALIDATION');
  });

  it('anonyme, clôture sous le seuil : « pas assez de réponses », aucun chiffre, bulletins supprimés', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'anonymous');
    for (let i = 0; i < 4; i++) await app.call('survey.castBallot', { id: s.id, answers: ANSWERS });
    const closed = await app.call('survey.close', { id: s.id, rev: s.rev });
    expect(closed.responses).toBeNull();
    const summary = await app.call('survey.results', { id: s.id });
    expect(summary).toMatchObject({ status: 'insufficient', responses: null, questions: [] });
    expect(JSON.stringify(summary)).not.toMatch(/\d/);
    expect([count(app, 'survey_ballot_answers'), count(app, 'survey_ballot_counts')]).toEqual([0, 0]);
    expect(events(app).at(-1)!.data).toContain('pas assez de réponses');
  });
});

describe('SONDAGES — projet clos ou prêté : écriture refusée', () => {
  it('projet clôturé : ni création, ni ouverture, ni réponse, ni bulletin, ni clôture', async () => {
    const { app, project } = await setup();
    const named = await opened(app, project.id, 'named');
    const anonymous = await opened(app, project.id, 'anonymous');
    const draft = await app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: QUESTIONNAIRE });
    // Relance 1 (limite dite au guide) : projet clos avec un sondage anonyme ouvert — ses bulletins bruts restent, sans purge possible.
    for (let i = 0; i < 3; i++) await app.call('survey.castBallot', { id: anonymous.id, answers: ANSWERS });
    const held = () => Number(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_ballot_answers WHERE survey_id = ?', anonymous.id)!.n);
    const heldBefore = held();
    expect(heldBefore).toBeGreaterThanOrEqual(3);
    const p = (await app.call('projects.get', { id: project.id })).project;
    await app.call('projects.close', { id: project.id, rev: p.rev, kind: 'approved', comment: 'Terminé' });
    const before = spaceFingerprint(app.requireSession().db, []);
    for (const attempt of [
      app.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: QUESTIONNAIRE }),
      app.call('survey.update', { id: draft.id, rev: draft.rev, threshold: 6 }),
      app.call('survey.copy', { id: draft.id }),
      app.call('survey.open', { id: draft.id, rev: draft.rev }),
      app.call('survey.answer', { surveyId: named.id, respondentName: 'Ana', answers: ANSWERS }),
      app.call('survey.castBallot', { id: anonymous.id, answers: ANSWERS }),
      app.call('survey.checkUrn', { id: anonymous.id }),
      app.call('survey.close', { id: named.id, rev: named.rev }),
      app.call('survey.close', { id: anonymous.id, rev: anonymous.rev }),
      app.call('survey.remove', { id: draft.id, rev: draft.rev }),
      app.call('survey.remove', { id: anonymous.id, rev: anonymous.rev }),
    ]) {
      await rejected(attempt, 'FORBIDDEN');
    }
    expect(spaceFingerprint(app.requireSession().db, [])).toBe(before);
    expect(held()).toBe(heldBefore);
    expect((await app.call('survey.get', { id: anonymous.id })).state).toBe('open');
    // La lecture reste permise.
    expect((await app.call('survey.list', { projectId: project.id })).length).toBe(3);
  });

  it('projet prêté : création, réponse et bulletin refusés sans accord, rien d’écrit', async () => {
    kit = await relayKit();
    const app = kit.paul.app;
    const projectId = kit.seed.projectId;
    const named = await opened(app, projectId, 'named');
    const anonymous = await opened(app, projectId, 'anonymous');
    await call(app, 'projectfile.give', { projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const db = app.requireSession().db;
    const before = spaceFingerprint(db, []);
    for (const attempt of [
      () => app.call('survey.create', { projectId, mode: 'named', questionnaire: QUESTIONNAIRE }),
      () => app.call('survey.answer', { surveyId: named.id, respondentName: 'Ana', answers: ANSWERS }),
      () => app.call('survey.castBallot', { id: anonymous.id, answers: ANSWERS }),
      () => app.call('survey.close', { id: anonymous.id, rev: anonymous.rev }),
    ]) {
      const e = await rejected(attempt(), 'FORBIDDEN');
      expect(e.details).toMatchObject({ reason: 'lent_confirmation_required' });
    }
    expect(spaceFingerprint(db, [])).toBe(before);
  });
});
