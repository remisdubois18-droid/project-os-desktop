/**
 * IA-REF (UC-41) — lecture des traces des demandes de formule (`assistantFill.formulaRuns`, suite de D12 d'IA-ANON) :
 * une ligne par envoi fait depuis ce poste, sans aucun contenu (ni demande, ni réponse, ni empreinte du corps), de la
 * plus récente à la plus ancienne ; réservée au droit d'administration du groupe de l'IA.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAREF-0004';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const INSTRUCTION = 'Le reste à engager ZQF : prévu moins engagé.';
const EXPR = { op: 'sub', args: [{ field: 'montant_prevu' }, { field: 'montant_engage' }] };
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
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
});
afterEach(() => env.cleanup());

async function connect(base = server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`)) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['administration'] });
}
const input = (configId: string) => ({ configId, typeLabel: line.label, fields: line.fields.map((f) => ({ key: f.key, label: f.label, type: f.type })), targetKey: 'montant_realise', instruction: INSTRUCTION });
async function ask(configId: string) {
  const preview = await app.call('assistantFill.formulaPreview', input(configId));
  return { preview, proposal: await app.call('assistantFill.formula', { ...input(configId), fingerprint: preview.fingerprint }) };
}
const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

describe('traces des demandes de formule', () => {
  it('réussite, réponse illisible, échec : une ligne chacune, la plus récente d’abord, sans aucun contenu', async () => {
    const c = await connect();
    expect(await app.call('assistantFill.formulaRuns', {})).toEqual([]);
    const first = await ask(c.id);
    expect(first.proposal.expression).toEqual(EXPR);
    server.set({ mode: 'ok', delayMs: 0, reply: () => 'Je ne sais pas écrire cette formule ZQR.' });
    expect((await ask(c.id)).proposal.expression).toBeNull();
    server.set({ mode: 'server-error' });
    expect((await ask(c.id)).proposal.expression).toBeNull();

    const runs = await app.call('assistantFill.formulaRuns', {});
    expect(runs.map((r) => [r.outcome, r.errorKind])).toEqual([
      ['failed', expect.any(String)],
      ['unreadable', 'invalid_response'],
      ['proposed', null],
    ]);
    for (const r of runs) {
      expect(Object.keys(r).sort()).toEqual(['at', 'byName', 'configId', 'configLabel', 'destination', 'errorKind', 'id', 'model', 'outcome', 'sentChars']);
      expect(r).toMatchObject({ configId: c.id, configLabel: c.label, model: 'modele-simule-a', destination: c.destination, byName: expect.any(String), at: expect.any(String) });
    }
    expect(runs[2]!.sentChars).toBe(first.preview.request.body.length);
    // Sans contenu : ni la consigne, ni la structure envoyée, ni la réponse, ni le message du fournisseur, ni l'empreinte du corps.
    const shown = JSON.stringify(runs);
    const sha = app.requireSession().db.all<{ sent_sha256: string }>('SELECT sent_sha256 FROM provider_formula_runs').map((r) => r.sent_sha256);
    expect(sha).toHaveLength(3);
    for (const value of [INSTRUCTION, 'ZQF', 'ZQR', 'montant_prevu', 'Je ne sais pas', ...sha]) expect(shown, value).not.toContain(value);
    // Sans paramètre non plus.
    expect(await app.call('assistantFill.formulaRuns', undefined)).toEqual(runs);
  });

  it('filtre par connexion ; paramètre inconnu refusé (schéma strict) ; lecture seule : aucune ligne écrite', async () => {
    const a = await connect();
    const b = await connect(server.base.openai);
    await ask(a.id);
    await ask(b.id);
    await ask(b.id);
    expect((await app.call('assistantFill.formulaRuns', { configId: a.id })).map((r) => r.configId)).toEqual([a.id]);
    expect((await app.call('assistantFill.formulaRuns', { configId: b.id })).map((r) => r.configId)).toEqual([b.id, b.id]);
    expect((await rejected(app.call('assistantFill.formulaRuns', { projectId: 'x' } as never))).code).toBe('VALIDATION');
    const count = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_formula_runs')!.n;
    const before = count();
    await app.call('assistantFill.formulaRuns', {});
    expect(count()).toBe(before);
  });

  it('bornée à 200 lignes, les plus récentes', async () => {
    const c = await connect();
    const db = app.requireSession().db;
    for (let n = 0; n < 205; n += 1) {
      db.run(
        `INSERT INTO provider_formula_runs (id, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, at, account_id, by_name)
         VALUES (?, ?, 'C', 'd', 'm', ?, 'e', 'proposed', NULL, ?, 'acc', 'Camille')`,
        `run-${String(n).padStart(3, '0')}`, c.id, n, `2026-11-19T10:00:00.${String(n).padStart(3, '0')}Z`,
      );
    }
    const runs = await app.call('assistantFill.formulaRuns', {});
    expect(runs).toHaveLength(200);
    expect(runs[0]!.sentChars).toBe(204);
    expect(runs.at(-1)!.sentChars).toBe(5);
  });
});

describe('droit', () => {
  const WS = { kind: 'workspace' } as const;

  it('inscrite au catalogue comme un acte d’administration du groupe « Utilisation de l’IA », comme l’envoi', () => {
    const entry = CAPABILITY_PRECISIONS['assistantFill.formulaRuns'];
    const send = CAPABILITY_PRECISIONS['assistantFill.formula']!;
    expect(entry).toBeDefined();
    expect(entry!.label).toBe('Lister les demandes de formule (sans contenu)');
    expect({ ...entry, label: '' }).toEqual({ ...send, label: '' });
  });

  it('un compte sans le droit d’administration du groupe de l’IA est refusé ; le propriétaire lit', async () => {
    const c = await connect();
    await ask(c.id);
    const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lea = await app.call('access.createAccount', { name: 'Léa' });
    const permissions: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'capability', method: 'providers.askPreview' }, scope: WS }];
    const role = await app.call('access.createRole', { name: 'Lecture et usage de l’IA', permissions });
    await app.call('access.assign', { accountId: lea.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: lea.id });
    const refusal = await rejected(app.call('assistantFill.formulaRuns', {}));
    expect(refusal.code).toBe('FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('assistantFill.formulaRuns', {})).toHaveLength(1);
  });
});
