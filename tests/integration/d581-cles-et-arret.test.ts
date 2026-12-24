/**
 * D-581 et D-582 — par l'API réelle du backend, contre le serveur simulé (aucun compte réel, aucun réseau extérieur) :
 * connexion par clé en une étape pour chaque service, choix du modèle, arrêt d'une demande en cours, consommation du mois.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'cle-factice-D581-0042';
let env: TestEnv | undefined;
let server: SimulatedAssistantServer;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => JSON.stringify({ answer: 'Voir A-1.', sources: ['A-1'] }) });
});
afterAll(() => server.close());
afterEach(() => {
  server.set({ mode: 'ok', delayMs: 0, refuseMaxTokens: false, models: ['modele-simule-a', 'modele-simule-b'] });
  env?.cleanup();
  env = undefined;
});

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire' });
  return { app, projectId };
}

describe('clé API en une étape', () => {
  it.each([
    ['openai', 'OpenAI', () => server.base.openai, ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-image-2'], 'gpt-6.2-sol'],
    ['gemini', 'Gemini', () => server.base.gemini, ['gemini-3.8-flash', 'gemini-4-argon'], 'gemini-3.8-flash'],
    ['mistral', 'Mistral', () => server.base.openai, ['mistral-small-latest', 'mistral-large-latest'], 'mistral-large-latest'],
  ] as const)('%s : clé gardée, modèle proposé, essai réussi, rien d’activé', async (providerId, label, base, models, proposed) => {
    const { app } = await workspace();
    server.set({ models: [...models], refuseMaxTokens: providerId === 'openai' });
    const r = await app.call('providers.connectKey', { providerId, key: KEY, baseUrl: base() });
    expect(r.config.label).toBe(label);
    expect(r.config.model).toBe(proposed);
    expect(r.test.ok, r.test.error ?? '').toBe(true);
    expect(r.config.enabled).toBe(false);
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it('adresse étrangère gardée dans l’espace : la clé n’est ni gardée ni envoyée', async () => {
    const { app } = await workspace();
    const c = await app.call('providers.create', { providerId: 'openai', label: 'OpenAI', baseUrl: 'https://autre.example.test/v1' });
    await expect(app.call('providers.connectKey', { providerId: 'openai', key: KEY })).rejects.toThrow('n’est pas celle du service (OpenAI)');
    expect((await app.call('providers.get', { id: c.id })).hasKey).toBe(false);
  });

  it('nouvelle clé refusée : l’ancienne reste en place et sert encore', async () => {
    const { app } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'openai', key: KEY, baseUrl: server.base.openai });
    await expect(app.call('providers.connectKey', { providerId: 'openai', key: 'cle-factice-mauvaise' })).rejects.toThrow(/^Cette clé a été refusée\. L’ancienne clé reste en service\.$/);
    expect((await app.call('providers.test', { id: r.config.id })).ok).toBe(true);
  });

  it('première clé refusée deux fois : aucune « ancienne clé » n’est annoncée en service', async () => {
    const { app } = await workspace();
    for (const key of ['cle-factice-mauvaise', 'cle-factice-mauvaise-2']) {
      await expect(app.call('providers.connectKey', { providerId: 'openai', key, baseUrl: server.base.openai })).rejects.toThrow(/^Cette clé a été refusée\.$/);
    }
  });

  it('service en panne pendant le changement de clé : la cause est dite, l’ancienne clé reste en service', async () => {
    const { app } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'openai', key: KEY, baseUrl: server.base.openai });
    server.set({ mode: 'models-unavailable' });
    const failed = app.call('providers.connectKey', { providerId: 'openai', key: KEY });
    await expect(failed).rejects.toThrow(/introuvable \(404\)/);
    await expect(failed).rejects.toThrow(/L’ancienne clé reste en service\.$/);
    server.set({ mode: 'ok' });
    expect((await app.call('providers.test', { id: r.config.id })).ok).toBe(true);
    const traces = JSON.stringify(await app.call('history.list', {}));
    expect(traces).toContain('Nouvelle clé de « OpenAI » non vérifiée : l’ancienne est gardée');
    expect(traces).not.toContain('Nouvelle clé de « OpenAI » refusée');
  });

  it('changer de modèle : essai refait, accord à redonner', async () => {
    const { app } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'openai', key: KEY, baseUrl: server.base.openai });
    await app.call('providers.enable', { id: r.config.id, rev: r.config.rev, consent: true });
    const next = await app.call('providers.chooseModel', { id: r.config.id, model: 'modele-simule-b' });
    expect(next.config.model).toBe('modele-simule-b');
    expect(next.test.ok).toBe(true);
    expect(next.config.enabled).toBe(false);
  });
});

describe('demande en cours', () => {
  it('arrêtée : rien n’est répondu ni gardé, la connexion resert aussitôt, la consommation compte l’inconnue', async () => {
    const { app, projectId } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'openai', key: KEY, baseUrl: server.base.openai });
    const c = await app.call('providers.enable', { id: r.config.id, rev: r.config.rev, consent: true, assistants: ['project'] });
    expect(await app.call('providers.cancelAsk', { configId: c.id })).toEqual({ cancelled: false });
    const q = { configId: c.id, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Que faire ?' };

    server.set({ mode: 'delay', delayMs: 3000 });
    const p = await app.call('providers.askPreview', q);
    const sent = server.requests.length;
    const started = Date.now();
    const pending = app.call('providers.ask', { ...q, fingerprint: p.fingerprint });
    while (server.requests.length === sent) await new Promise((res) => setTimeout(res, 5));
    expect(await app.call('providers.cancelAsk', { configId: c.id })).toEqual({ cancelled: true });
    const stopped = await pending;
    expect(Date.now() - started).toBeLessThan(2500);
    expect(stopped.answer).toBeNull();
    expect(stopped.run.errorKind).toBe('cancelled');

    server.set({ mode: 'ok' });
    const p2 = await app.call('providers.askPreview', q);
    const again = await app.call('providers.ask', { ...q, fingerprint: p2.fingerprint });
    expect(again.answer?.text).toBe('Voir A-1.');

    const usage = (await app.call('providers.usage', undefined)).find((u) => u.configId === c.id)!;
    expect(usage).toMatchObject({ requests: 2, inputTokens: 12, outputTokens: 34, unknown: 1 });
  });
});
