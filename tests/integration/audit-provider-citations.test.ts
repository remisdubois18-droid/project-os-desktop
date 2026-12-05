import { afterEach, expect, it } from 'vitest';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { parseMeetingActions, splitForAssistant } from '../../src/core/providers/assistants';

let env: TestEnv | undefined;
let server: SimulatedAssistantServer | undefined;
afterEach(async () => { await server?.close(); env?.cleanup(); });

it('SEC-005 : une citation inventée est retirée, avertissement persistant et validation humaine conservée', async () => {
  env = testEnv();
  const app = env.makeApp();
  const directory = join(env.workspacesDir, 'citations');
  await app.call('workspace.create', { directory, name: 'Citations' });
  const projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' })).id;
  server = await startSimulatedAssistantServer();
  let config = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'modele-simule-a' });
  expect((await app.call('providers.test', { id: config.id })).ok).toBe(true);
  config = await app.call('providers.get', { id: config.id });
  await app.call('providers.enable', { id: config.id, rev: config.rev, consent: true });
  const text = 'Alice prépare le dossier. Aucune décision de financement.';
  server.set({ reply: () => JSON.stringify({ actions: [
    { title: 'Préparer le dossier', excerpt: 'Alice prépare le dossier.' },
    { title: 'Verser les fonds', excerpt: 'Le comité autorise le virement.' },
    { title: 'Autre suggestion' },
  ] }) });
  const input = { configId: config.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text };
  const preview = await app.call('providers.preview', input);
  const result = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
  expect(result.proposals).toHaveLength(3);
  expect(result.proposals.every(p => p.status === 'pending')).toBe(true);
  expect(await app.call('items.list', { projectId })).toHaveLength(0);
  expect(result.run.warnings.join(' ')).toMatch(/citation non retrouvée/);
  expect(result.run.warnings.join(' ')).toMatch(/citation absente/);
  expect(result.proposals[0]!.sourceExcerpt).toContain('Alice prépare le dossier.');
  expect(result.proposals[0]!.sourceExcerpt).toContain(createHash('sha256').update(text).digest('hex'));
  expect(result.proposals[1]!.sourceExcerpt).not.toContain('Le comité autorise');
  expect(result.proposals[1]!.sourceExcerpt).toContain('Aucune citation vérifiée');
  await app.call('workspace.close');
  await app.call('workspace.open', { directory });
  // Avertissement persistant, sous sa forme codée (AP-FIN-C, Q1 (a)) : rang et code, sans titre ni citation du modèle.
  const kept = (await app.call('providers.runs', { projectId }))[0]!.warnings;
  expect(kept).toEqual([
    'Élément 2 : citation non retrouvée mot pour mot dans la partie envoyée, retirée ; vérifiez la justification avant de valider ; titre et citation montrés à l’envoi seulement, non conservés.',
    'Élément 3 : citation absente ; vérifiez la justification avant de valider ; titre montré à l’envoi seulement, non conservé.',
  ]);
  for (const text of ['Verser les fonds', 'Le comité autorise', 'Autre suggestion']) expect(JSON.stringify(kept)).not.toContain(text);
  expect((await app.call('proposals.list', { projectId })).every(p => p.status === 'pending')).toBe(true);

  const type = (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.find(t => t.key === 'action')!;
  const parts = splitForAssistant('A'.repeat(20_000) + '\n\nCitation de la seconde partie.');
  expect(parts).toHaveLength(2);
  const reply = JSON.stringify({ actions: [{ title: 'Hors partie', excerpt: 'Citation de la seconde partie.' }] });
  expect(parseMeetingActions(reply, type, { text: parts[0]!, part: 1 })!.actions[0]!.excerpt).toBeNull();
  expect(parseMeetingActions(reply, type, { text: parts[1]!, part: 2 })!.actions[0]!.citation).toMatchObject({ part: 2, start: 0 });
});
