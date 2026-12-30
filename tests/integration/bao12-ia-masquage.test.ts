/**
 * BAO-12, étape 1 — envois à l'IA : rien de nominatif ne part sans masquage **quand la personne est choisie** (champ `person`).
 * Prouvé de bout en bout contre un serveur simulé « en ligne » (même moyen d'essai que `ia-anon-etape1.test.ts` : le nom
 * `ia-en-ligne.localhost` est tenu pour hors du poste, et l'essai résout ce nom vers 127.0.0.1 ; le produit n'est pas modifié).
 * Lecture seule de `providers` : aucun fichier de ce module n'est touché.
 *
 * Limite prouvée ici et écrite au guide : une partie prenante nommée **seulement par son titre** (sans personne choisie, et dont
 * le nom n'est ni dans la liste des personnes ni un compte) part en clair. L'écran fait donc choisir la personne d'abord.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';

const KEY = 'sk-cle-factice-BAO12-0001';
const ONLINE_HOST = 'ia-en-ligne.localhost';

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
  server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ answer: 'Rien à signaler.', sources: [] }) });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeEssai() });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'test.parties' })).id;
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect() {
  const base = server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
  expect(c.sendsOutside).toBe(true);
  return c;
}

/** Texte exact reçu par le serveur pour une question sur le projet (parties prenantes et actions dans le périmètre). */
async function sentText(question: string): Promise<string> {
  const c = await connect();
  const input: AskInput & { assistant: 'project' } = { configId: c.id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['partie_prenante', 'action'] }, question };
  const preview = await app.call('providers.askPreview', input);
  await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
  const body = chats().at(-1)!.body;
  expect(body).toBe(preview.request.body);
  return (JSON.parse(body) as { messages: { content: string }[] }).messages.map((m) => m.content).join('\n');
}

describe('parties prenantes et envoi à une IA en ligne', () => {
  it('personne choisie : le titre, le champ et les autres textes qui la nomment partent masqués', async () => {
    await app.call('items.create', {
      projectId,
      typeKey: 'partie_prenante',
      title: NOMS.claire,
      fields: { personne: NOMS.claire, influence: 'forte', interet: 'faible', attentes: `${NOMS.claire} veut valider chaque jalon` },
    });
    await app.call('items.create', { projectId, typeKey: 'action', title: `Préparer le point avec ${NOMS.claire}`, fields: {} });
    const text = await sentText(`Que faut-il préparer pour ${NOMS.claire} ?`);
    expect(text).not.toContain(NOMS.claire);
    expect(text).not.toContain('Vasselin');
    // Le contenu utile part bien, sous étiquette : la preuve n'est pas un envoi vide.
    expect(text).toContain('Préparer le point avec Personne 1');
    expect(text).toContain('[PP-1] Partie prenante | Personne 1 |');
    expect(text).toContain('Question : Que faut-il préparer pour Personne 1 ?');
    for (const r of chats()) expect(r.body).not.toContain('Vasselin');
  });

  it('personne ajoutée depuis le champ (D-319 : sa fiche est inscrite à l’enregistrement) : masquée aussi', async () => {
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: NOMS.ines, fields: { personne: NOMS.ines, influence: 'moyenne' } });
    expect((await app.call('people.list')).people.map((p) => p.name)).toContain(NOMS.ines);
    const text = await sentText('Qui est concerné ?');
    expect(text).not.toContain(NOMS.ines);
    expect(text).not.toContain('Rochebrune');
  });

  it('ligne du plan de communication : son titre et son destinataire partent sous étiquette', async () => {
    const claire = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } });
    await app.call('items.create', {
      projectId,
      typeKey: 'communication_prevue',
      title: `Point mensuel avec ${NOMS.claire}`,
      fields: { destinataire: claire.id, communication: `Point pour ${NOMS.claire}`, echeance: '2026-12-01' },
    });
    const c = await connect();
    const input: AskInput & { assistant: 'project' } = { configId: c.id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['partie_prenante', 'communication_prevue'] }, question: 'Quelles communications sont prévues ?' };
    const preview = await app.call('providers.askPreview', input);
    await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    const body = chats().at(-1)!.body;
    expect(body).not.toContain(NOMS.claire);
    expect(body).not.toContain('Vasselin');
    expect(body).toContain('Point mensuel avec Personne 1');
  });

  it('sans personne choisie, un nom écrit seulement dans le titre est masqué aussi (D-1265)', async () => {
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: NOMS.octave, fields: { influence: 'forte', interet: 'fort' } });
    const text = await sentText('Qui est concerné ?');
    expect(text).toContain('Personne 1');
    expect(text).not.toContain(NOMS.octave);
  });

  it('le même nom, une fois inscrit dans la liste des personnes, est masqué même dans un titre seul', async () => {
    await app.call('people.add', { name: NOMS.octave });
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: NOMS.octave, fields: { influence: 'forte', interet: 'fort' } });
    const text = await sentText('Qui est concerné ?');
    expect(text).not.toContain(NOMS.octave);
  });
});
