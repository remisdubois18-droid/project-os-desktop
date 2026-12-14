/**
 * BAO-5 (UC-18, UC-41) — aucun taux ni coût d'une personne dans un envoi à l'IA, même avec la classe « montants » cochée et acceptée.
 * Prouvé contre un serveur simulé local (aucun réseau extérieur, aucune clé réelle) : le corps de l'aperçu est le corps envoyé.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-BAO5-QXZW-0042';
const PERSON = 'Mia Durand-PERS';
/** Montants reconnaissables : le budget (qui part, classe « montants »), le taux et le coût (qui ne partent jamais). */
const AMOUNT = 918273;
const RATE = 73951;
const CHARGE = 7;
const COST = RATE * CHARGE; // 517 657
const REPLY = JSON.stringify({ answer: 'Réponse de test : voir A-1.', sources: ['A-1'] });

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => REPLY });
});
afterAll(async () => {
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  server.set({ mode: 'ok', delayMs: 0, reply: () => REPLY });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
});
afterEach(() => env.cleanup());

describe('BAO-5 — envois à l’IA', () => {
  it('classes « montants », « personnes » et « textes longs » cochées et acceptées : le montant du budget part ; ni le taux ni le coût d’une personne', async () => {
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await app.call('providers.get', { id: c.id });
    await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });

    const mia = (await app.call('people.add', { name: PERSON })).people[0]!.id;
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action alpha', fields: { responsable: PERSON, charge: CHARGE, echeance: '2026-12-05' } });
    await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: AMOUNT, categorie: 'materiel' } });
    const config = await app.call('finance.config', { projectId });
    const unit = config.config?.workload?.unit ?? 'j';
    const currency = config.config?.budget?.currency ?? '€';
    await app.call('resources.setRate', { personId: mia, amount: RATE, currency, unit });
    expect(config.config?.workload, 'la méthode d’essai configure la charge').toBeDefined();
    await app.call('resources.assign', { projectId, itemId: action.id, parts: [{ personId: mia, percent: 100 }] });
    // Le coût existe bien côté serveur pour qui a le droit : c'est lui qui ne doit jamais partir.
    expect((await app.call('resources.project', { projectId })).cost!.total.cost).toBe(COST);

    await app.call('assistantSettings.setDataClasses', { classes: ['project.people', 'project.long-text', 'project.amounts'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.long-text', 'project.people', 'project.amounts'], consent: true });
    const input: AskInput & { assistant: 'project' } = { configId: c.id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action', 'ligne_budgetaire'] }, question: 'Combien coûte Mia ?' };
    const preview = await app.call('providers.askPreview', input);
    const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    expect(result.run.outcome).toBe('answered');
    const sent = server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion')).at(-1)!.body;
    expect(sent).toBe(preview.request.body);
    // Témoins : le montant du budget et la personne partent bien (les classes sont actives).
    expect(sent).toContain(String(AMOUNT));
    expect(sent).toContain(PERSON);
    for (const secret of [String(RATE), String(COST), '73 951', '517 657', '73 951', '517 657']) {
      expect(sent, secret).not.toContain(secret);
      expect(JSON.stringify(preview), secret).not.toContain(secret);
    }
  }, 60_000);
});
