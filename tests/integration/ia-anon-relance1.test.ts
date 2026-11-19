/**
 * IA-ANON, relance 1 (UC-41) — fuites relevées par la relecture adverse, prouvées contre un serveur simulé « en ligne »
 * (même moyen d'essai que `ia-anon-etape1` : nom `*.localhost` résolu par le transport de l'essai).
 *
 * B1 : une étiquette écrite dans le texte n'avale pas le téléphone, l'adresse ou le montant qui la suit.
 * I3 : la question libre de l'assistant « Administration » est masquée elle aussi.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { join } from 'node:path';

const KEY = 'sk-cle-factice-IAANON-R1';
const PERSON = 'Mia Durand-Vasseur';
const ONLINE_HOST = 'ia-en-ligne.localhost';

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let ref: string;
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
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: PERSON });
  const action = await app.call('items.create', {
    projectId,
    typeKey: 'action',
    title: 'Téléphone 06 12 34 56 78 ; Adresse 12 rue Victor Hugo 01234 Exempleville ; Personne 12 500 €',
    fields: {},
  });
  ref = action.ref;
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
const onlineBase = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);

async function connect(base: string) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project', 'administration'] });
}

describe('B1 — étiquette écrite suivie d’une donnée (assistant « Projet », en ligne)', () => {
  it('ni le téléphone, ni l’adresse, ni le montant du titre ne sont dans le corps reçu ; la réponse est retraduite', async () => {
    const online = await connect(onlineBase());
    const input: AskInput = { configId: online.id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action'] }, question: 'Que reste-t-il à faire ?' };
    server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ answer: `Appeler Téléphone 1, écrire à Adresse 1, payer Montant A. Voir [${ref}].`, sources: [ref] }) });
    const preview = await app.call('providers.askPreview', input);
    const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    const body = chats().at(-1)!.body;
    expect(body).toBe(preview.request.body);
    for (const secret of ['06 12', '34 56 78', 'Victor Hugo', '01234', 'Exempleville', '12 500', '500 €']) expect(body, secret).not.toContain(secret);
    expect(body).toContain('Téléphone Téléphone 1');
    expect(body).toContain('Adresse Adresse 1');
    expect(body).toContain('Personne Montant A');
    const answer = JSON.stringify(result);
    expect(answer).toContain('06 12 34 56 78');
    expect(answer).toContain('12 rue Victor Hugo 01234 Exempleville');
    expect(answer).toContain('12 500 €');
  });
});

describe('I3 — assistant « Administration » : la question libre est masquée en ligne', () => {
  const QUESTION = `Faut-il un champ pour ${PERSON} (mia@structure.example, 06 12 34 56 78, 12 rue Victor Hugo 01234 Exempleville) et son budget de 12.500,00 € ?`;
  const admin = (configId: string) => ({ configId, assistant: 'administration' as const, task: 'admin.question' as const, question: QUESTION });

  it('nom de la liste, courriel, téléphone, adresse et montant de la question ne partent pas ; l’aperçu le dit ; la question gardée est la vraie', async () => {
    const online = await connect(onlineBase());
    server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ answer: 'Oui : un champ « personne » suffit pour Personne 1.', sources: [] }) });
    const preview = await app.call('providers.askPreview', admin(online.id) as never);
    const result = await app.call('providers.ask', { ...admin(online.id), fingerprint: preview.fingerprint } as never);
    const body = chats().at(-1)!.body;
    expect(body).toBe(preview.request.body);
    for (const secret of [PERSON, 'Durand', 'mia@', '06 12', 'Victor Hugo', '01234', '12.500']) expect(body, secret).not.toContain(secret);
    expect(body).toContain('Personne 1');
    expect(preview.notices.join(' ')).toContain('étiquettes');
    expect(JSON.stringify(result)).toContain(PERSON);
  });

  it('connexion de ce poste : la question part telle quelle, rien n’est annoncé', async () => {
    const local = await connect(server.base.openai);
    const preview = await app.call('providers.askPreview', admin(local.id) as never);
    expect(preview.request.body).toContain(PERSON);
    expect(preview.notices.join(' ')).not.toContain('étiquettes');
  });
});
