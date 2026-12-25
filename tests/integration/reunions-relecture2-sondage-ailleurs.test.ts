/**
 * Relecture des réunions, G-reunions-6 : un sondage anonyme ouvert sur un ordinateur qui ne revient pas peut être clos sans résultat
 * depuis un autre, sans rien dire du nombre de bulletins ni de leur contenu. Deux vrais Espaces de travail d'une équipe.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { surveyDefinition, type Survey } from '../../src/core/contracts/api/surveys';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv } from '../helpers/backend';
import { echanger, fermerPostes, memeEtat, partage, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const MARK = 'repere-du-bulletin';
const ballots = (p: Poste) => [
  Number(p.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_ballot_answers')!.n),
  Number(p.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_ballot_counts')!.n),
];
const seen = (s: Survey) => ({ id: s.id, rev: s.rev, definition: surveyDefinition(s) });

/** Ana ouvre un sondage anonyme et y reçoit `n` bulletins ; Bo le voit, sans les bulletins. */
async function opened(n: number) {
  const { postes, scope, projet } = await partage('Ana', 'Bo');
  const [ana, bo] = postes as [Poste, Poste];
  const draft = await ana.app.call('survey.create', { projectId: projet, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
  await ana.app.call('survey.open', seen(draft));
  for (let i = 0; i < n; i++) await ana.app.call('survey.castBallot', { id: draft.id, answers: { note: 4, duree: true, commentaire: `${MARK}-${i}` } });
  echanger(postes);
  return { postes, scope, projet, ana, bo, there: await bo.app.call('survey.get', { id: draft.id }) };
}

describe('sondage anonyme ouvert ailleurs : clore sans résultat', () => {
  it('sans l’accord explicite, la clôture reste refusée là où l’urne n’est pas', async () => {
    const { bo, there } = await opened(6);
    expect(there).toMatchObject({ state: 'open', urn: 'elsewhere', responses: null });
    await expect(bo.app.call('survey.close', seen(there))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await bo.app.call('survey.get', { id: there.id })).state).toBe('open');
  });

  it('clos sans résultat : aucune synthèse, aucun nombre, ni à l’écran ni dans l’historique', async () => {
    const { bo, there } = await opened(6);
    const closed = await bo.app.call('survey.close', { ...seen(there), withoutResults: true });
    expect(closed).toMatchObject({ state: 'closed', urn: 'none', responses: null });
    const results = await bo.app.call('survey.results', { id: there.id });
    expect(results).toMatchObject({ status: 'insufficient', responses: null, questions: [] });
    expect(results.message).toContain('sans résultat');
    const events = bo.s.db.all<{ data: string }>("SELECT data FROM events WHERE action = 'survey.closed'").map((e) => e.data);
    expect(events).toHaveLength(1);
    expect(events[0]).toContain('sans résultat');
    expect(events[0]!.replace(/"title":"[^"]*"/, '')).not.toMatch(/\d/);
  });

  it('les bulletins disparaissent du poste de l’urne, sans être comptés ; les deux postes disent la même chose', async () => {
    const { postes, scope, ana, bo, there } = await opened(6);
    expect(ballots(ana)).toEqual([18, 1]);
    await bo.app.call('survey.close', { ...seen(there), withoutResults: true });
    echanger(postes);
    expect(ballots(ana)).toEqual([0, 0]);
    memeEtat(postes, scope);
    expect(await ana.app.call('survey.results', { id: there.id })).toEqual(await bo.app.call('survey.results', { id: there.id }));
    expect(JSON.stringify(postes.map((p) => p.s.db.all('SELECT * FROM events')))).not.toContain(MARK);
    await expect(ana.app.call('survey.castBallot', { id: there.id, answers: { note: 1 } })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Anonyme et clos : il ne se rouvre nulle part.
    for (const p of postes) await expect(p.app.call('survey.open', seen(await p.app.call('survey.get', { id: there.id })))).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('le poste de l’urne avait déjà clos de son côté : sa synthèse n’est pas effacée', async () => {
    const { postes, scope, ana, bo, there } = await opened(6);
    await ana.app.call('survey.close', seen(await ana.app.call('survey.get', { id: there.id })));
    await bo.app.call('survey.close', { ...seen(there), withoutResults: true });
    echanger(postes);
    memeEtat(postes, scope);
    for (const p of postes) expect(await p.app.call('survey.results', { id: there.id })).toMatchObject({ status: 'ok', responses: 6 });
  });

  it('sur le poste de l’urne, l’accord ne change rien : la clôture calcule la synthèse', async () => {
    const { ana, there } = await opened(6);
    await ana.app.call('survey.close', { ...seen(await ana.app.call('survey.get', { id: there.id })), withoutResults: true });
    expect(await ana.app.call('survey.results', { id: there.id })).toMatchObject({ status: 'ok', responses: 6 });
    expect(ballots(ana)).toEqual([0, 0]);
  });

  it('un sondage encore ouvert garde ses bulletins, quoi qu’il arrive d’autre', async () => {
    const { postes, ana, bo, projet, there } = await opened(6);
    await bo.app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre chose' });
    await bo.app.call('survey.remove', seen(there));
    echanger(postes);
    expect(ballots(ana)).toEqual([18, 1]);
  });

  it('clôture arrivée application fermée : les bulletins partent à l’ouverture de l’Espace de travail', async () => {
    const env = testEnv();
    try {
      const app = env.makeApp();
      const directory = join(env.workspacesDir, 'A');
      await app.call('workspace.create', { directory, name: 'A' });
      const projet = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
      const ids: string[] = [];
      for (let i = 0; i < 2; i++) {
        const draft = await app.call('survey.create', { projectId: projet.id, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
        await app.call('survey.open', seen(draft));
        await app.call('survey.castBallot', { id: draft.id, answers: { note: 4 } });
        ids.push(draft.id);
      }
      app.requireSession().db.run("UPDATE survey_defs SET state = 'closed' WHERE id = ?", ids[0]!);
      await app.call('workspace.close');
      await app.call('workspace.open', { directory });
      expect(app.requireSession().db.all('SELECT survey_id AS id FROM survey_ballot_counts')).toEqual([{ id: ids[1] }]);
      expect(app.requireSession().db.all('SELECT DISTINCT survey_id AS id FROM survey_ballot_answers')).toEqual([{ id: ids[1] }]);
    } finally {
      env.cleanup();
    }
  });

  it('copié depuis l’autre poste : le questionnaire seul, en brouillon', async () => {
    const { bo, there } = await opened(6);
    expect(await bo.app.call('survey.copy', { id: there.id })).toMatchObject({ state: 'draft', mode: 'anonymous', responses: 0, questions: there.questions });
  });

  it('projet qui ne se modifie plus, ou autre version à l’écran : refusé', async () => {
    const { bo, there } = await opened(1);
    await expect(bo.app.call('survey.close', { ...seen(there), definition: { ...surveyDefinition(there), threshold: 9 }, withoutResults: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(bo.app.call('survey.close', { ...seen(there), rev: there.rev + 1, withoutResults: true })).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
