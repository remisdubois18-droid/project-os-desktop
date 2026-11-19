import { afterEach, describe, expect, it } from 'vitest';
import { fromTemplate } from '../../src/core/surveys';
import { dump, sync, world, type World } from '../fixtures/sondages/monde';

let w: World | undefined;
afterEach(async () => {
  await w?.close();
  w = undefined;
});

const BALLOT_TABLES = ['survey_ballot_answers', 'survey_ballot_counts'];

describe('SONDAGES — anonymat, espace d’équipe inscrit', () => {
  it('dix bulletins : rien ne change hors des deux tables de bulletins du poste', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
    expect(draft.station).toEqual(expect.any(String));
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    await sync(w.a);
    const before = dump(w.a, BALLOT_TABLES);
    for (let i = 0; i < 10; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 1 + (i % 5), duree: i % 2 === 0, commentaire: `Repère ${i}` } });
    const after = dump(w.a, BALLOT_TABLES);
    for (const t of Object.keys(after)) expect(after[t], t).toEqual(before[t]);
    expect((await w.a.call('survey.get', { id: open.id })).responses).toBe(10);
  });
});
