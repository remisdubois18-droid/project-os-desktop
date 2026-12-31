/** D-1489 (UC-41), poste d'essai relié à une IA simulée : une réponse coupée ou mal écrite reste lisible, avec ses sources et les vraies valeurs. */
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { WARNING_CUT, WARNING_OFF_FORMAT } from '../../src/backend/modules/providers/answer';
import { startIaStation, type IaStation } from '../helpers/ia-en-ligne';

let st: IaStation;
let reply: (sent: string) => string;
beforeAll(async () => {
  st = await startIaStation((t) => reply(t));
});
afterEach(() => {
  st.server.set({ cut: false });
  st.close();
});
afterAll(() => st.stop());

it('coupée, ou sources mal écrites : le texte, ses sources et le vrai nom restent ; la réflexion ne se montre pas', async () => {
  const app = await st.open();
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  // Un nom qui porte un guillemet casserait un JSON repris après coup.
  const name = 'Léopoldine "Léo" Vauquelin';
  await app.call('people.add', { name });
  const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer', fields: { responsable: name } });
  const configId = await st.connect({ online: true, classes: ['project.people'] });
  const ask = async (question: string) => {
    const q = { configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question };
    const preview = await app.call('providers.askPreview', q);
    return app.call('providers.ask', { ...q, fingerprint: preview.fingerprint });
  };
  const who = (t: string) => /Responsable : (Personne \d+)/.exec(t)![1]!;

  st.server.set({ cut: true });
  reply = (t) => `<think>Je cherche {"answer":"Brouillon"}.</think>{"answer":"${who(t)} doit relancer [A-1].\\n- Puis ${who(t)}`;
  const cut = await ask('Qui relance ?');
  expect(cut.answer).toMatchObject({ text: `${name} doit relancer [A-1].\n- Puis`, sources: [{ ref: 'A-1', verified: true, itemId: item.id }] });
  expect(cut.warnings).toEqual([WARNING_CUT]);

  st.server.set({ cut: false });
  reply = (t) => `{"answer":"${who(t)} s'en charge.","sources":[A-1]}`;
  const bare = await ask('Qui s’en charge ?');
  expect(bare.answer).toMatchObject({ text: `${name} s'en charge.`, sources: [{ ref: 'A-1', verified: true }] });
  expect(bare.warnings).toEqual([WARNING_OFF_FORMAT]);
});
