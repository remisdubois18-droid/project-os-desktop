/**
 * BAO-4 étape 1 — aucun temps saisi dans un envoi à l'IA : l'aperçu exact d'une demande à l'assistant « Projet » et le corps réellement
 * reçu par le serveur simulé ne portent ni quantité de temps, ni jour de saisie, ni reste à faire réestimé. Le module `timesheets`
 * n'ajoute rien au contexte de l'assistant, et rien de `src/backend/modules/providers/**` ne lit ses tables.
 * Relance D-264, R-b : la note facultative d'un temps n'est dans aucun envoi non plus.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-BAO4-0007';
/** Valeurs choisies pour ne figurer nulle part ailleurs dans l'espace. */
const QUANTITY = 7.31;
const REMAINING = 4.47;
const DAY = '2026-11-17';
/** R-b (D-264, note facultative) : le texte d'une note, choisi pour ne figurer nulle part ailleurs. */
const NOTE = 'Relu le lot Zéphyrin';
const SECRETS = ['7.31', '7,31', '4.47', '4,47', DAY, '17/11/2026', 'timesheet', NOTE, 'Zéphyrin'];

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(async () => {
  await server.close();
});

beforeEach(async () => {
  server.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  const people = (await app.call('people.add', { name: 'Claire' })).people;
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer la recette', fields: { responsable: 'Claire', charge: 10 } });
  await app.call('timesheets.setFor', { projectId, personId: people[0]!.id, entries: [{ itemId: action.id, day: DAY, quantity: QUANTITY, note: NOTE }] });
  await app.call('timesheets.setRemaining', { projectId, itemId: action.id, remaining: REMAINING });
  server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ answer: `Voir [${action.ref}].`, sources: [action.ref] }) });
});
afterEach(() => env.cleanup());

describe('BAO-4 : aucun temps saisi dans un envoi à l’IA', () => {
  it('aperçu exact et corps reçu par le serveur : ni quantité, ni jour, ni reste à faire réestimé', async () => {
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a', options: { allowInsecure: true } });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await app.call('providers.get', { id: c.id });
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project', 'administration'] });
    const input: AskInput & { assistant: 'project' } = { configId: c.id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action'] }, question: 'Combien de temps reste-t-il sur la recette ?' };
    // Les temps existent bien (sinon l'essai ne prouverait rien).
    expect((await app.call('timesheets.summary', { projectId })).rows[0]).toMatchObject({ actual: QUANTITY, remaining: REMAINING });
    expect((await app.call('timesheets.week', { projectId, weekOf: DAY, personId: (await app.call('people.list')).people[0]!.id })).rows.flatMap((r) => r.cells)).toEqual([{ day: DAY, quantity: QUANTITY, note: NOTE }]);
    const preview = await app.call('providers.askPreview', input);
    const shown = JSON.stringify(preview);
    expect(shown).toContain('Préparer la recette');
    for (const secret of SECRETS) expect(shown, secret).not.toContain(secret);
    await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    const sent = server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
    expect(sent.length).toBeGreaterThan(0);
    for (const r of sent) {
      expect(r.body).toContain('Préparer la recette');
      for (const secret of SECRETS) expect(r.body, secret).not.toContain(secret);
    }
  }, 120_000);

  it('balayage statique : aucun fichier du module des fournisseurs ne nomme les temps passés', () => {
    const files = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && /\.tsx?$/.test(e.name)).map((e) => join(e.parentPath, e.name));
    const hits = [...files('src/backend/modules/providers'), ...files('src/core/providers')].filter((f) => /timesheets?/i.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
