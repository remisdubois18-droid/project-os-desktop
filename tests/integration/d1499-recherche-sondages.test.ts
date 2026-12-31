/** D-1499 : la recherche générale trouve un sondage par son titre et ses questions, avec et sans son index ; jamais par une réponse. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SearchService } from '../../src/backend/modules/search/service';
import { surveyDefinition } from '../../src/core/contracts/api/surveys';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Essai' });
  projet = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const cherche = (query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const questionnaire = (title: string) => ({ title, intro: 'Avant de choisir les locaux', info: '', questions: [{ field: { key: 'midi', label: 'Où mangez-vous ?', type: 'text' as const } }] });

it('trouvé par son titre, son introduction ou une question ; l’index suit chaque écriture', async () => {
  let s = await app.call('survey.create', { projectId: projet, mode: 'named', questionnaire: questionnaire('Votre avis sur la cantine') });
  for (const q of ['cantine', 'choisir locaux', 'mangez', 'sondage cantine']) {
    expect((await cherche(q)).hits, q).toMatchObject([{ kind: 'survey', id: s.id, title: 'Votre avis sur la cantine', projectId: projet, projectName: 'Messagerie', typeLabel: 'Brouillon' }]);
    const asked = { query: q, includeArchived: false, includeTrash: false };
    expect((await new SearchService(app.requireSession(), { index: false }).run(asked)).rows.map((r) => r.id), q).toEqual([s.id]);
  }
  expect((await cherche('cantine', { kinds: ['form'] })).hits).toEqual([]);
  s = await app.call('survey.update', { id: s.id, rev: s.rev, questionnaire: questionnaire('Votre avis sur le télétravail') });
  expect((await cherche('cantine')).hits).toEqual([]);
  s = await app.call('survey.open', { id: s.id, rev: s.rev, definition: surveyDefinition(s) });
  await app.call('survey.answer', { surveyId: s.id, respondentName: 'Alix Martin', answers: { midi: 'Au restaurant du coin' } } as never);
  expect((await cherche('télétravail')).hits).toMatchObject([{ id: s.id, typeLabel: 'Ouvert' }]);
  for (const answer of ['restaurant', 'Alix']) expect((await cherche(answer)).hits, answer).toEqual([]);
  s = await app.call('survey.get', { id: s.id });
  await app.call('survey.remove', { id: s.id, rev: s.rev } as never);
  expect((await cherche('télétravail')).hits).toEqual([]);
});
