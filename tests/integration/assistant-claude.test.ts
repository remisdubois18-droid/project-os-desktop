/**
 * Chantier ASSISTANT-IA-CLAUDE : connexion à Claude en une étape (`providers.connectKey`) et conversation avec
 * l'assistant Projet (échanges précédents joints à la demande). Serveur simulé local du protocole Anthropic, clé
 * factice : la compatibilité avec le service réel d'Anthropic n'est PAS vérifiée ici.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CONSENT_ASSISTANTS } from '../../src/core/providers/consent';
import { CLAUDE_MAX_TOKENS, CLAUDE_TEST_MAX_TOKENS } from '../../src/core/providers/claude';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-ant-cle-factice-CLAUDE-0042';
const MODELS = ['claude-haiku-simule', 'claude-opus-simule-2', 'claude-sonnet-simule', 'claude-opus-simule-1'];
let env: TestEnv | undefined;
let server: SimulatedAssistantServer;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({
    key: KEY,
    models: MODELS,
    reply: (text) => JSON.stringify({ answer: text.includes('Question précédente') ? 'Suite : voir A-1.' : 'Première réponse : voir A-1.', sources: ['A-1'] }),
  });
});
afterAll(async () => {
  await server.close();
});
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire' });
  return { app, projectId, item };
}

describe('connexion à Claude en une étape', () => {
  it('crée la connexion, garde la clé, lit les modèles, propose le premier « Opus » et teste', async () => {
    const { app } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
    expect(r.models).toEqual([...MODELS].sort());
    expect(r.config.providerId).toBe('anthropic');
    expect(r.config.label).toBe('Claude');
    expect(r.config.model).toBe('claude-opus-simule-2');
    expect(r.config.hasKey).toBe(true);
    expect(r.config.enabled).toBe(false);
    // Limite et délai par défaut du service, jamais recopiés dans les réglages.
    expect(r.config.options.maxTokens).toBeUndefined();
    expect(r.test.ok).toBe(true);
    // Le test de connexion d'une connexion Anthropic laisse la place à la réflexion du modèle.
    const testBody = JSON.parse(server.requests.filter((q) => q.method === 'POST').at(-1)!.body) as { max_tokens: number };
    expect(testBody.max_tokens).toBe(CLAUDE_TEST_MAX_TOKENS);
    expect(JSON.stringify(r)).not.toContain(KEY);
    // Une seule trace de test, réussie : la lecture des modèles n'enregistre pas de test échoué.
    expect(r.config.lastTest?.ok).toBe(true);
    // Le nom du modèle se lit en entier, même long : dans la réponse et dans ce qui est gardé.
    expect('claude-opus-simule-2').toHaveLength(20);
    for (const t of [r.test, r.config.lastTest!]) expect(t.steps.find((s) => s.label === 'Requête de test')?.detail).toContain('Réponse reçue du modèle « claude-opus-simule-2 »');
  });

  it('nom de modèle long : lisible dans une erreur du service, à côté d’une clé recopiée qui reste masquée', async () => {
    const { app } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
    // Le modèle choisi n'est plus offert : le service le nomme dans son refus.
    server.set({ models: ['claude-haiku-simule'] });
    try {
      const gone = await app.call('providers.test', { id: r.config.id });
      expect(gone.ok).toBe(false);
      expect(gone.error).toContain('Modèle inconnu : claude-opus-simule-2');
    } finally {
      server.set({ models: MODELS });
    }
    // Une clé enregistrée au nom du modèle ne rouvre rien : le secret connu est masqué d'abord.
    await app.call('providers.update', { id: r.config.id, rev: (await app.call('providers.get', { id: r.config.id })).rev, model: KEY });
    const pasted = await app.call('providers.test', { id: r.config.id });
    expect(pasted.ok).toBe(false);
    expect(JSON.stringify([pasted.steps, pasted.error])).not.toContain(KEY);
    expect(JSON.stringify([pasted.steps, pasted.error])).not.toContain('factice');
  });

  it('reprend la connexion existante et respecte un modèle demandé', async () => {
    const { app } = await workspace();
    const first = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
    const again = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, model: 'claude-sonnet-simule' });
    expect(again.config.id).toBe(first.config.id);
    expect(again.config.model).toBe('claude-sonnet-simule');
    expect((await app.call('providers.list', {})).filter((c) => c.providerId === 'anthropic')).toHaveLength(1);
  });

  it('changer de clé garde le modèle choisi s’il est toujours offert', async () => {
    const { app } = await workspace();
    await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic, model: 'claude-sonnet-simule' });
    const again = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY });
    expect(again.config.model).toBe('claude-sonnet-simule');
  });

  it('une clé refusée : erreur claire, sans la clé, rien d’activé', async () => {
    const { app } = await workspace();
    await expect(app.call('providers.connectKey', { providerId: 'anthropic', key: 'sk-ant-mauvaise-cle-0000', baseUrl: server.base.anthropic })).rejects.toThrow(/^Cette clé a été refusée\.$/);
    const c = (await app.call('providers.list', {})).find((x) => x.providerId === 'anthropic')!;
    expect(c.enabled).toBe(false);
  });
});

describe('conversation avec l’assistant Projet par Claude', () => {
  it('accord pour tous les assistants, puis une question de suite part avec l’échange précédent', async () => {
    const { app, projectId, item } = await workspace();
    const r = await app.call('providers.connectKey', { providerId: 'anthropic', key: KEY, baseUrl: server.base.anthropic });
    const c = await app.call('providers.enable', { id: r.config.id, rev: r.config.rev, consent: true, assistants: [...CONSENT_ASSISTANTS] });
    expect(c.consent?.assistants?.sort()).toEqual([...CONSENT_ASSISTANTS].sort());

    const base = { configId: c.id, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] } };
    const q1 = { ...base, question: 'Que faut-il faire ?' };
    const p1 = await app.call('providers.askPreview', q1);
    const a1 = await app.call('providers.ask', { ...q1, fingerprint: p1.fingerprint });
    expect(a1.answer?.text).toBe('Première réponse : voir A-1.');
    expect(p1.request.body).not.toContain('Question précédente');
    expect(JSON.parse(p1.request.body)).toMatchObject({ max_tokens: CLAUDE_MAX_TOKENS });

    const q2 = { ...base, question: 'Et ensuite ?', history: [{ question: q1.question, answer: a1.answer!.text }] };
    const p2 = await app.call('providers.askPreview', q2);
    const body = (JSON.parse(p2.request.body) as { messages: { content: string }[] }).messages[0]!.content;
    expect(body).toContain('Question précédente : Que faut-il faire ?');
    expect(body).toContain('Réponse précédente : Première réponse : voir A-1.');
    // Les échanges viennent après les données et avant la question posée.
    expect(body.indexOf('</donnees-')).toBeLessThan(body.indexOf('<echanges-'));
    expect(body.indexOf('</echanges-')).toBeLessThan(body.indexOf('Question : Et ensuite ?'));
    const a2 = await app.call('providers.ask', { ...q2, fingerprint: p2.fingerprint });
    expect(a2.answer?.text).toBe('Suite : voir A-1.');
    expect(a2.answer?.sources).toEqual([{ ref: 'A-1', verified: true, itemId: item.id }]);
    expect(server.requests.at(-1)!.body).toBe(p2.request.body);

    // Un historique changé depuis l'aperçu : refus, rien n'est envoyé.
    const sent = server.requests.length;
    await expect(app.call('providers.ask', { ...q2, history: [{ question: 'autre', answer: 'autre' }], fingerprint: p2.fingerprint })).rejects.toThrow(/ont changé depuis l’aperçu/);
    expect(server.requests.length).toBe(sent);
  });
});
