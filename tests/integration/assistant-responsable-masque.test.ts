/**
 * D-332 : l'assistant IA propose un responsable choisi parmi les fiches de personnes (D-319), toujours validé par une personne.
 * Ici, connexion « hors du poste » (IA-ANON) : la liste des personnes part masquée (« Personne N »), le modèle répond avec
 * une étiquette, la proposition porte le vrai nom de la fiche. Serveur simulé local (transport détourné, comme
 * `ia-anon-etape1`) : la compatibilité avec un service réel n'est PAS vérifiée ici.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-RESPONSABLE-0042';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const PEOPLE = ['Mia Durand-Vasseur', 'Octave Lemaitre'];

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire' });
  for (const name of PEOPLE) await app.call('items.create', { projectId, typeKey: 'action', title: 'Suivi', fields: { responsable: name } });
});
afterEach(() => env.cleanup());

async function connect() {
  const base = server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
  await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
  await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
  return c;
}

describe('responsable proposé, connexion hors du poste (masquage)', () => {
  it('la liste part masquée ; l’étiquette rendue par le modèle devient le vrai nom de la fiche', async () => {
    const c = await connect();
    expect(c.sendsOutside).toBe(true);
    let line = '';
    server.set({
      mode: 'ok',
      delayMs: 0,
      reply: (text) => {
        line = text.split('\n').find((l) => l.startsWith('Personnes que tu peux désigner comme responsable')) ?? '';
        const labels = line.slice(line.indexOf(' : ') + 3).replace(/\.$/, '').split(', ');
        return JSON.stringify({ answer: 'Voir [A-1].', sources: ['A-1'], changements: [{ nature: 'responsable', reference: 'A-1', responsable: labels[1], pourquoi: 'Disponible' }] });
      },
    });
    const q = { configId: c.id, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Qui relance ?' };
    const preview = await app.call('providers.askPreview', q);
    const result = await app.call('providers.ask', { ...q, fingerprint: preview.fingerprint });

    expect(line).toBe('Personnes que tu peux désigner comme responsable (écris le nom exactement ainsi) : Personne 1, Personne 2.');
    for (const r of server.requests) for (const name of PEOPLE) expect(r.body).not.toContain(name);
    expect(result.error).toBeNull();
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0]!.payload.fields).toEqual({ responsable: 'Octave Lemaitre' });
    expect(result.proposals[0]!.status).toBe('pending');
  });
});
