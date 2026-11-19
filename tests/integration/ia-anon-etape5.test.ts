/**
 * IA-ANON, étape 5 (UC-41) — formule proposée par l'IA, prouvée contre un serveur simulé : le service ne reçoit que des
 * clés, des libellés et des types (aucune valeur du projet, aucun titre d'élément) ; la formule rendue est lue par le
 * schéma des expressions ; rien n'est écrit ni publié par l'appel. Même moyen d'essai « en ligne » que l'étape 1.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { applyFormulaToDraft, formulaSamples } from '../../src/core/providers/formula-request';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAANON-0046';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const TITLE = 'Serveurs confidentiels ZXQ';
const EXPR = { op: 'sub', args: [{ field: 'montant_prevu' }, { field: 'montant_engage' }] };
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
const realFetch = globalThis.fetch;
const line = hybride_1_0_0.objectTypes.find((t) => t.key === 'ligne_budgetaire')!;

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
  server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ formula: EXPR }) });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: TITLE, fields: { montant_prevu: 918273, montant_engage: 271828, categorie: 'materiel' } });
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
async function connect(assistants = ['administration']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`), model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}
const input = (configId: string) => ({ configId, typeLabel: line.label, fields: line.fields.map((f) => ({ key: f.key, label: f.label, type: f.type })), targetKey: 'montant_realise', instruction: 'Le reste à engager : prévu moins engagé.' });

describe('demande de formule', () => {
  it('le service ne reçoit que la structure : aucune valeur du projet, aucun titre d’élément, aucun nom de projet', async () => {
    const c = await connect();
    const preview = await app.call('assistantFill.formulaPreview', input(c.id));
    const proposal = await app.call('assistantFill.formula', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(proposal).toEqual({ expression: EXPR, error: null });
    const body = chats().at(-1)!.body;
    expect(body).toBe(preview.request.body);
    for (const secret of ['918273', '271828', TITLE, 'ZXQ', 'Refonte', 'materiel']) expect(body, secret).not.toContain(secret);
    for (const f of line.fields) expect(body).toContain(`${f.key} | ${f.label} | ${f.type}`);
    expect(preview.notices.join(' ')).toContain('Aucune valeur, aucun élément, aucun titre');
  });

  it('la formule rendue est validée par les règles de la méthode et calculée sur le poste, sans autre envoi', async () => {
    const c = await connect();
    const preview = await app.call('assistantFill.formulaPreview', input(c.id));
    const { expression } = await app.call('assistantFill.formula', { ...input(c.id), fingerprint: preview.fingerprint });
    const sent = chats().length;
    const applied = applyFormulaToDraft(hybride_1_0_0, 'ligne_budgetaire', 'montant_realise', expression!);
    expect(applied.issues).toEqual([]);
    const items = await app.call('items.list', { projectId, typeKeys: ['ligne_budgetaire'] });
    const samples = formulaSamples(applied.definition!.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields, 'montant_realise', items);
    expect(samples).toEqual([{ ref: items[0]!.ref, title: TITLE, result: 918273 - 271828 }]);
    expect(chats().length).toBe(sent);
  });

  it('rien n’est écrit ni publié : la méthode publiée et les éléments sont inchangés', async () => {
    const c = await connect();
    const before = JSON.stringify([await app.call('methods.list', undefined as never), await app.call('items.list', { projectId })]);
    const preview = await app.call('assistantFill.formulaPreview', input(c.id));
    await app.call('assistantFill.formula', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(JSON.stringify([await app.call('methods.list', undefined as never), await app.call('items.list', { projectId })])).toBe(before);
  });

  it('réponse qui n’est pas une expression (code, opération inconnue) : refusée, rien n’est rendu', async () => {
    const c = await connect();
    for (const reply of ['{"formula":{"op":"eval","args":[{"value":"1"}]}}', 'montant_prevu - montant_engage']) {
      server.set({ reply: () => reply });
      const preview = await app.call('assistantFill.formulaPreview', input(c.id));
      const proposal = await app.call('assistantFill.formula', { ...input(c.id), fingerprint: preview.fingerprint });
      expect(proposal.expression).toBeNull();
      expect(proposal.error).toContain('n’est pas une formule lisible');
    }
  });

  it('sans accord de la connexion pour l’assistant Administration, ou sans aperçu : refus avant tout envoi', async () => {
    const c = await connect(['project']);
    await expect(app.call('assistantFill.formulaPreview', input(c.id))).rejects.toMatchObject({ code: 'VALIDATION' });
    const ok = await connect();
    await expect(app.call('assistantFill.formula', { ...input(ok.id), fingerprint: 'f'.repeat(64) })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(chats()).toHaveLength(0);
  });

  it('le contrat n’a aucune place pour une valeur : un champ de plus est refusé', async () => {
    const c = await connect();
    const withValue = { ...input(c.id), fields: [{ key: 'a', label: 'A', type: 'number', value: 918273 }] };
    await expect(app.call('assistantFill.formulaPreview', withValue as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(chats()).toHaveLength(0);
  });

  it('relance 1 — le masquage ne touche ni clé ni libellé de la structure : seule la consigne de la personne est masquée', async () => {
    await app.call('people.add', { name: 'Mia Durand' });
    const c = await connect();
    const p = {
      configId: c.id,
      typeLabel: 'Suivi de Mia Durand',
      fields: [
        { key: 'mia_durand', label: 'Mia Durand', type: 'number' },
        { key: 'reste', label: 'Reste 12 500 €', type: 'number' },
      ],
      targetKey: 'reste',
      instruction: 'Le reste dû à Mia Durand (mia@structure.example), plafonné à 12 500 €.',
    };
    const preview = await app.call('assistantFill.formulaPreview', p);
    const body = JSON.parse(preview.request.body) as { messages: { role: string; content: string }[] };
    const text = body.messages.find((m) => m.role === 'user')!.content;
    expect(text).toContain('Type d’objet : Suivi de Mia Durand');
    expect(text).toContain('mia_durand | Mia Durand | number');
    expect(text).toContain('reste | Reste 12 500 € | number');
    expect(text).toContain('Ce que la personne veut calculer : Le reste dû à Personne 1 (Courriel 1), plafonné à Montant A.');
    expect(preview.notices.join(' ')).toContain('étiquettes');
  });

  it('relance 1 (D6) — trace de l’envoi : une ligne par demande, sans contenu ; échec tracé aussi', async () => {
    const c = await connect();
    const db = () => app.requireSession().db;
    const rows = () => db().all<Record<string, unknown>>('SELECT * FROM provider_formula_runs ORDER BY at, rowid');
    const preview = await app.call('assistantFill.formulaPreview', input(c.id));
    expect(rows()).toEqual([]);
    await app.call('assistantFill.formula', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ config_id: c.id, outcome: 'proposed', error_kind: null, sent_chars: preview.request.body.length, by_name: expect.any(String), destination: expect.any(String) });
    server.set({ reply: () => 'pas une formule' });
    const again = await app.call('assistantFill.formulaPreview', input(c.id));
    await app.call('assistantFill.formula', { ...input(c.id), fingerprint: again.fingerprint });
    server.set({ mode: 'server-error' });
    const third = await app.call('assistantFill.formulaPreview', input(c.id));
    await app.call('assistantFill.formula', { ...input(c.id), fingerprint: third.fingerprint });
    expect(rows().map((r) => r.outcome)).toEqual(['proposed', 'unreadable', 'failed']);
    const stored = JSON.stringify(rows());
    for (const content of ['reste à engager', 'montant_prevu', 'Montant prévu', 'pas une formule', '"op"']) expect(stored, content).not.toContain(content);
  });
});
