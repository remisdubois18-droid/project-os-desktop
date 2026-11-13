/**
 * M1-MOTS-MOTEUR, étape 3b/3c — le résumé stocké d'un événement d'assistant, la ligne du Journal et la ligne du CSV exporté
 * disent « élément » ; seul le mot change (leçon 1 de D-60 (14)) : la phrase ne cite aucune donnée de plus (ni le texte envoyé,
 * ni un titre de proposition). Preuve : intégration (API réelle, serveur d'assistant simulé local, SQLite temporaire).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-simule-0123456789-SECRET';
const TEXTE = 'Réunion : Alice envoie le compte rendu avant le 5 octobre.';
let server: SimulatedAssistantServer;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());
beforeEach(async () => {
  server.set({ mode: 'ok', key: KEY, delayMs: 0 });
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('événement d’un assistant : le mot « élément » à la place d’« objet »', () => {
  it('résumé stocké, sujet du Journal : la même phrase qu’avant, au mot près, sans donnée de plus', async () => {
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await app.call('providers.get', { id: c.id });
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: TEXTE };
    const preview = await app.call('providers.preview', input);
    const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });

    const events = await app.call('history.list', { projectId, limit: 1000 });
    const run = events.find((e) => (e.data as { ref?: string } | null)?.ref === 'Assistant')!;
    const summary = String((run.data as { summary: string }).summary);
    const avant = `Assistant « ${preview.assistant.label} » (${c.label}, ${preview.config.destination}) : ${r.proposals.length} ${r.proposals.length > 1 ? 'propositions' : 'proposition'} à valider — aucun objet créé`;
    expect(summary).toBe(avant.replace('aucun objet créé', 'aucun élément créé'));
    expect(summary).not.toMatch(/\bobjets?\b/i);
    expect(summary).not.toContain('Alice');
    expect(summary).not.toContain(KEY);

    // Ligne du Journal : le sujet reprend le résumé ; le genre de l'événement d'élément dit « Élément ».
    const journal = await app.call('backup.auditQuery', { projectId });
    const ligne = journal.events.find((e) => e.entityId === run.entityId)!;
    expect(ligne.subject).toBe(summary);
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Une action' });
    const types = (await app.call('backup.auditFacets')).elementTypes;
    for (const t of types) expect(t.label, t.value).not.toMatch(/^Objet/);
    const items = types.filter((t) => t.value.startsWith('item:'));
    expect(items.length).toBeGreaterThan(0);
    for (const t of items) expect(t.label).toMatch(/^Élément — /);
  });
});
