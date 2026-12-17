/**
 * Assistant « Projet — questions et point » (UC-41, tranche ap-T1b) sur **chaque** fournisseur d'assistant du catalogue
 * « testé sur serveur simulé » : connexion, accord nommant l'assistant Projet, aperçu, envoi, corps reçu égal à
 * l'aperçu, réponse lue avec sa source vérifiée. Serveur simulé local de chaque protocole, clé factice. La compatibilité
 * avec le service réel n'est PAS vérifiée ici.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'cle-factice-ASKS-0042';
let env: TestEnv | undefined;
let server: SimulatedAssistantServer;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => JSON.stringify({ answer: 'Voici le point : voir A-1.', sources: ['A-1'] }) });
});
afterAll(async () => {
  await server.close();
  env?.cleanup();
});

// D-430 : connexions par compte (jetons du compte ChatGPT, Claude Code du poste), sans clé saisie : essayées de bout en
// bout, assistant compris, par leurs propres essais (champ `evidence` du catalogue).
const OWN_EVIDENCE = new Set(['tests/integration/d430-compte-chatgpt.test.ts', 'tests/integration/d430-claude-code.test.ts']);
const tested = PROVIDER_CATALOG.filter((p) => p.status === 'simulated' && p.capability === 'assistant' && !OWN_EVIDENCE.has(p.evidence ?? ''));

describe('chaque fournisseur d’assistant du catalogue répond à l’assistant Projet', () => {
  it('tous les fournisseurs d’assistant du catalogue sont couverts', () => {
    expect(tested.map((p) => p.id).sort()).toEqual(PROVIDER_CATALOG.filter((p) => p.capability === 'assistant' && !OWN_EVIDENCE.has(p.evidence ?? '')).map((p) => p.id).sort());
    expect(PROVIDER_CATALOG.filter((p) => OWN_EVIDENCE.has(p.evidence ?? '')).map((p) => p.id).sort()).toEqual(['chatgpt-account', 'claude-code']);
    expect(tested.length).toBeGreaterThan(0);
  });

  for (const d of tested) {
    it(`${d.label} (${d.protocol})`, async () => {
      env = testEnv();
      const app = env.makeApp();
      await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
      const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
      const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action du fournisseur', fields: { echeance: '2026-11-05' } });
      const base = d.protocol === 'openai' ? server.base.openai : d.protocol === 'anthropic' ? server.base.anthropic : d.protocol === 'gemini' ? server.base.gemini : server.base.azure;
      let c = await app.call('providers.create', { providerId: d.id, baseUrl: base, ...(d.requires.includes('apiVersion') ? { options: { apiVersion: '2099-01-01' } } : {}) });
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      await app.call('providers.test', { id: c.id });
      c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
      expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
      c = await app.call('providers.get', { id: c.id });
      c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
      const input = { configId: c.id, assistant: 'project' as const, task: 'project.status' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Fais le point.' };
      const preview = await app.call('providers.askPreview', input);
      expect(preview.sent).toEqual([{ label: 'Action', count: 1 }]);
      const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
      expect(result.run.outcome, result.error ?? '').toBe('answered');
      expect(result.answer!.sources).toEqual([{ ref: 'A-1', verified: true, itemId: item.id }]);
      const last = server.requests.at(-1)!;
      expect(last.protocol).toBe(d.protocol === 'azure-openai' ? 'azure' : d.protocol);
      expect(last.body).toBe(preview.request.body);
      expect(JSON.stringify([preview, result])).not.toContain(KEY);
      expect((await app.call('providers.askRuns', { projectId })).map((r) => r.id)).toEqual([result.run.id]);
      env.cleanup();
      env = undefined;
    });
  }
});
