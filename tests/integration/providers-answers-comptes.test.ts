/**
 * Réponses gardées pour leur seul auteur (UC-41, tranche ap-T6 ; fiche `assistants-projet-admin` v14.2, §2.5, D4, D-AP-1) :
 * `providers.answers` et `providers.deleteAnswer` contre un serveur simulé local (aucun réseau extérieur, aucune clé
 * réelle), en mode individuel (D-313 : plus de comptes ni de droits) : réponse masquée quand son projet est absent du poste ;
 * une écriture qui échoue après un envoi réussi rend la réponse avec l'avertissement « non gardée » (relecture du plan, A8).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ANSWER_MASKED, ANSWER_NOT_KEPT } from '../../src/backend/modules/providers/answers';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-cle-factice-ANSW-QXZW-0061';
const REPLY = JSON.stringify({ answer: 'Réponse témoin 7788 : voir A-1.', sources: ['A-1'] });
const QUESTION = 'Question témoin 5521 sur les échéances ?';

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let configId: string;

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
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a', options: {} });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  configId = (await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Action visible alpha', fields: { echeance: '2026-11-05', responsable: 'Mia' } });
});
afterEach(() => env.cleanup());

const askInput = (question = QUESTION): AskInput & { assistant: 'project' } => ({ configId, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['action'] }, question });
async function askAll(question?: string) {
  const input = askInput(question);
  const preview = await app.call('providers.askPreview', input);
  return app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
}
const db = () => app.requireSession().db;

const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

describe('droits relus à chaque appel', () => {
  it('projet absent du poste : réponse masquée (aucune clé étrangère ne l’efface)', async () => {
    const result = await askAll();
    expect(result.error).toBeNull();
    // Projet qui n'est plus sur ce poste.
    db().run(`UPDATE provider_answers SET scope_project_id = 'projet-absent-du-poste'`);
    const rows = await app.call('providers.answers');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ masked: true, maskedReason: ANSWER_MASKED, answer: null, question: null });
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(1);
  });
});

describe('effacement, schéma et fuites', () => {
  it('effacement : contenu vidé, la ligne reste comme trace ; une seconde fois : NOT_FOUND', async () => {
    const result = await askAll();
    const [row] = await app.call('providers.answers', { projectId });
    expect(row).toMatchObject({ runId: result.run.id });
    await app.call('providers.deleteAnswer', { id: row!.id });
    expect(await app.call('providers.answers', { projectId })).toEqual([]);
    const kept = db().get<Record<string, unknown>>('SELECT * FROM provider_answers WHERE id = ?', row!.id)!;
    expect(kept).toMatchObject({ id: row!.id, run_id: result.run.id, scope_project_id: projectId, assistant: 'project', question: '', answer: '', sources: '[]', warnings: '[]', context_reads: '[]' });
    expect(kept.deleted_at).toEqual(expect.any(String));
    expect(await rejected(app.call('providers.deleteAnswer', { id: row!.id }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(JSON.stringify(db().all('SELECT * FROM provider_answers'))).not.toMatch(/Réponse témoin|Question témoin/);
    expect(await rejected(app.call('providers.deleteAnswer', { id: 'inconnu' }))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('schéma : aucune clé étrangère, aucune colonne project_id, portée nullable', () => {
    const cols = db().all<{ name: string; notnull: number }>(`SELECT name, "notnull" FROM pragma_table_info('provider_answers') ORDER BY cid`);
    expect(cols.map((c) => c.name)).toEqual(['id', 'run_id', 'scope_project_id', 'account_id', 'by_name', 'assistant', 'task', 'question', 'answer', 'sources', 'warnings', 'context_reads', 'at', 'deleted_at']);
    expect(cols.find((c) => c.name === 'scope_project_id')!.notnull).toBe(0);
    expect(db().all(`SELECT * FROM pragma_foreign_key_list('provider_answers')`)).toEqual([]);
    expect(cols.map((c) => c.name)).not.toContain('project_id');
  });

  it('recherche brute : la question et la réponse ne sont que dans provider_answers (ni traces, ni historique, ni clé)', async () => {
    await askAll();
    const found: string[] = [];
    for (const { name } of db().all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
      for (const row of db().all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`)) {
        for (const [column, value] of Object.entries(row)) {
          if (name === 'sync_ops' && column === 'params') continue;
          const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
          for (const f of ['Question témoin 5521', 'Réponse témoin 7788', KEY]) if (text.includes(f)) found.push(`${name}.${column}`);
        }
      }
    }
    expect([...new Set(found)].sort()).toEqual(['provider_answers.answer', 'provider_answers.question']);
    expect(JSON.stringify(await app.call('providers.askRuns', {}))).not.toMatch(/Question témoin|Réponse témoin/);
    expect(JSON.stringify(await app.call('providers.runs', {}))).not.toMatch(/Question témoin|Réponse témoin/);
  });

  it('mode individuel : réponse gardée sans compte', async () => {
    await askAll();
    expect(await app.call('providers.answers')).toHaveLength(1);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers WHERE account_id IS NULL')!.n).toBe(1);
  });

  it('catalogue : deux méthodes toujours permises, réservées au compte choisi', () => {
    for (const [method, nature] of [['providers.answers', 'read'], ['providers.deleteAnswer', 'write']] as const) {
      const p = CAPABILITY_PRECISIONS[method]!;
      expect(p, method).toBeDefined();
      expect([p.nature, p.group], method).toEqual([nature, 'providers']);
      expect(p.always, method).toMatch(/réservées au compte choisi.*jamais celle d’un autre compte/);
    }
  });
});

describe('réponse non gardée (A8)', () => {
  it('écriture de la réponse en échec après un envoi réussi : réponse rendue avec l’avertissement, trace d’envoi conservée', async () => {
    db().exec(`CREATE TRIGGER refuse_reponses BEFORE INSERT ON provider_answers BEGIN SELECT RAISE(ABORT, 'écriture refusée'); END`);
    const result = await askAll();
    expect(result.error).toBeNull();
    expect(result.answer!.text).toContain('Réponse témoin 7788');
    expect(result.warnings.some((w) => w.includes(ANSWER_NOT_KEPT))).toBe(true);
    expect(ANSWER_NOT_KEPT).toMatch(/non gardée/);
    expect(result.run.outcome).toBe('answered');
    expect(result.run.counts.warnings).toBeGreaterThanOrEqual(1);
    expect(db().all(`SELECT id FROM provider_runs WHERE id = ?`, result.run.id)).toHaveLength(1);
    expect(await app.call('providers.answers')).toEqual([]);
    // Le message du fournisseur de base de données n'est copié nulle part.
    expect(JSON.stringify(result)).not.toContain('écriture refusée');
    expect(JSON.stringify(db().all('SELECT * FROM provider_runs'))).not.toContain('écriture refusée');
  });
});

