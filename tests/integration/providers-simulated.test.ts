/**
 * Chantier M — preuve de l'état « testé sur serveur simulé » de **chaque** fournisseur d'assistant du catalogue
 * (`src/core/providers/catalog.ts`, champ `evidence`) : sa description (protocole, authentification, liste des modèles)
 * est exercée par l'API réelle contre le serveur simulé local de son protocole, adresse remplacée, clé factice.
 * Aucun réseau extérieur, aucun identifiant réel. La compatibilité avec le service réel n'est PAS vérifiée ici.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: SimulatedAssistantServer;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: 'cle-factice' });
});
afterAll(async () => {
  await server.close();
  env?.cleanup();
});

// D-430 : le compte ChatGPT et Claude Code du poste ont leurs propres essais (service de connexion simulé, programme
// d'essai), cités par leur champ `evidence`.
const OWN_EVIDENCE = new Set(['tests/integration/d430-compte-chatgpt.test.ts', 'tests/integration/d430-claude-code.test.ts']);
const tested = PROVIDER_CATALOG.filter((p) => p.status === 'simulated' && p.capability === 'assistant' && !OWN_EVIDENCE.has(p.evidence ?? ''));

describe('chaque fournisseur « testé sur serveur simulé » passe le test de connexion et produit des propositions', () => {
  it('tous les fournisseurs d’assistant du catalogue sont couverts', () => {
    expect(tested.map((p) => p.id).sort()).toEqual(PROVIDER_CATALOG.filter((p) => p.capability === 'assistant' && !OWN_EVIDENCE.has(p.evidence ?? '')).map((p) => p.id).sort());
    expect(PROVIDER_CATALOG.filter((p) => OWN_EVIDENCE.has(p.evidence ?? '')).map((p) => p.id).sort()).toEqual(['chatgpt-account', 'claude-code']);
  });

  for (const d of tested) {
    it(`${d.label} (${d.protocol})`, async () => {
      env = testEnv();
      const app = env.makeApp();
      await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'WS' });
      const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
      const base = d.protocol === 'openai' ? server.base.openai : d.protocol === 'anthropic' ? server.base.anthropic : d.protocol === 'gemini' ? server.base.gemini : server.base.azure;
      let c = await app.call('providers.create', { providerId: d.id, baseUrl: base, ...(d.requires.includes('apiVersion') ? { options: { apiVersion: '2099-01-01' } } : {}) });
      c = await app.call('providers.setKey', { id: c.id, key: 'cle-factice' });
      // Liste des modèles lue quand le protocole la fournit ; sinon saisie explicite (déploiement Azure).
      const first = await app.call('providers.test', { id: c.id });
      if (d.models === 'listed') expect(first.models).toEqual(['modele-simule-a', 'modele-simule-b']);
      expect(first.ok).toBe(false); // aucun modèle choisi : jamais supposé
      c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
      const t = await app.call('providers.test', { id: c.id });
      expect(t.ok, t.error ?? '').toBe(true);
      c = await app.call('providers.get', { id: c.id });
      expect(c.activationBlockers).toEqual([]);
      c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
      const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion du lundi : Alice envoie le compte rendu.' };
      const preview = await app.call('providers.preview', input);
      const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
      expect(r.run.outcome, r.run.error ?? '').toBe('proposed');
      expect(r.proposals.map((p) => p.status)).toEqual(['pending', 'pending']);
      const last = server.requests.at(-1)!;
      expect(last.protocol).toBe(d.protocol === 'azure-openai' ? 'azure' : d.protocol);
      expect(last.body).toBe(preview.request.body);
      env.cleanup();
    });
  }
});
