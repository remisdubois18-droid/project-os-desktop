/** D-1487 (UC-41), poste d'essai relié à une IA simulée « en ligne » : demander par le prénom désigne la bonne personne, ou le doute est dit. */
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { unclearNotices, UNCLEAR_KEPT } from '../../src/core/providers/anonymize-question';
import { messageOf, startIaStation, type IaStation } from '../helpers/ia-en-ligne';

let st: IaStation;
let reply: (sent: string) => string;
beforeAll(async () => {
  st = await startIaStation((t) => reply(t));
});
afterEach(() => st.close());
afterAll(() => st.stop());

it('le comptage de la personne et la question portent la même étiquette ; un doute est dit avant et avec la réponse', async () => {
  const app = await st.open();
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const late = (title: string, responsable: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { responsable, echeance: '2020-01-10' } });
  await late('Relancer', 'Léopoldine Vauquelin');
  await late('Valider', 'Léopoldine Vauquelin');
  await late('Écrire', 'Oscar Lemaitre');
  const configId = await st.connect({ online: true, classes: ['project.people'] });
  const ask = async (question: string, history: { question: string; answer: string }[] = []) => {
    const q = { configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question, ...(history.length ? { history } : {}) };
    const preview = await app.call('providers.askPreview', q);
    const r = await app.call('providers.ask', { ...q, fingerprint: preview.fingerprint });
    return { preview, r, sent: messageOf(st.bodies().at(-1)!) };
  };

  // L'IA lit le comptage de l'étiquette citée dans la question.
  reply = (t) => {
    const who = /Question : Combien (Personne \d+) a-t-elle/.exec(t)?.[1];
    const line = t.split('\n').find((l) => l.startsWith('[TOTAL-') && l.includes(`en retard 2 pour : ${who} |`));
    return JSON.stringify({ answer: line ? `${who} a 2 actions en retard [A-1].` : 'Aucune.', sources: ['A-1'] });
  };
  const first = await ask('Combien Léopoldine a-t-elle d’actions en retard ?');
  expect(first.sent).not.toContain('Léopoldine');
  expect(first.r.answer!.text).toBe('Léopoldine Vauquelin a 2 actions en retard [A-1].');
  expect(first.r.warnings).toEqual([]);
  // La suite de la conversation garde la même personne.
  reply = () => JSON.stringify({ answer: 'Vu [A-1].', sources: ['A-1'] });
  const next = await ask('Et Vauquelin en janvier ?', [{ question: 'Combien Léopoldine a-t-elle d’actions en retard ?', answer: first.r.answer!.text }]);
  const label = /Responsable : (Personne \d+)/.exec(next.sent.split('\n').find((l) => l.startsWith('[A-1]'))!)![1]!;
  expect(next.sent).toContain(`Question : Et ${label} en janvier ?`);
  // La question rappelée la désigne par la même étiquette, sinon « Et en janvier ? » n'aurait plus de sens.
  expect(next.sent).toContain(`Combien ${label} a-t-elle`);
  for (const v of ['Léopoldine', 'Vauquelin']) expect(next.sent).not.toContain(v);

  // Un homonyme inconnu n'est pas pris pour elle.
  const other = await ask('Combien Paul Vauquelin a-t-il d’actions en retard ?');
  expect(other.sent).not.toContain(`Paul ${label}`);
  expect(other.r.warnings).toEqual(unclearNotices([{ written: 'Paul Vauquelin', why: 'other' }]));

  await app.call('people.add', { name: 'Léopoldine Marchand' });
  const said = unclearNotices([{ written: 'Léopoldine', why: 'several' }])[0]!;
  const doubt = await ask('Et Léopoldine ?');
  expect(doubt.preview.notices).toContain(said);
  expect(doubt.r.warnings).toContain(said);
  // La trace de l'envoi le dit sans le nom.
  const kept = app.requireSession().db.get<{ warnings: string }>('SELECT warnings FROM provider_runs WHERE id = ?', doubt.r.run.id)!.warnings;
  expect(JSON.parse(kept)).toEqual([UNCLEAR_KEPT]);
});
