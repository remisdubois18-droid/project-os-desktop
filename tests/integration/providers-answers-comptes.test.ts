/**
 * Réponses gardées pour leur seul auteur (UC-41, tranche ap-T6 ; fiche `assistants-projet-admin` v14.2, §2.5, D4, D-AP-1) :
 * `providers.answers` et `providers.deleteAnswer` contre un serveur simulé local (aucun réseau extérieur, aucune clé
 * réelle). Deux comptes sur un même poste ; la réponse d'un compte n'est jamais rendue à un autre ; l'acteur est le
 * compte choisi (`access.status().currentAccount`), jamais un paramètre (m12) ; les droits de lecture sont relus à chaque
 * appel (réponse masquée, refus inscrit au Journal une fois par minute) ; une écriture qui échoue après un envoi réussi
 * rend la réponse avec l'avertissement « non gardée » (relecture du plan, A8).
 * Le cas de l'assistant Administration (portée nulle) est essayé au niveau de `answers.ts` (au niveau du service : T2).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { AnswerStore, ANSWER_MASKED, ANSWER_NOT_KEPT } from '../../src/backend/modules/providers/answers';
import { ASK_PICK_ACCOUNT } from '../../src/backend/modules/providers/ask-service';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-cle-factice-ANSW-QXZW-0061';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const ASK_CAPS = ['providers.askPreview', 'providers.ask', 'providers.askRuns'].map(cap);
const READ_ALL: AccessPermission = { grant: READ, scope: WS };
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

async function team() {
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    const assignment = await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return { acc, role, assignment };
  };
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  return { owner, member, as };
}
const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};
const denials = () => db().all<{ entity_id: string }>(`SELECT entity_id FROM events WHERE action = 'access.denied'`).length;

describe('cloison entre comptes d’un même poste', () => {
  it('la réponse d’Alix n’est jamais rendue à Basile ; deleteAnswer par Basile : NOT_FOUND, rien d’effacé', async () => {
    const t = await team();
    const alix = await t.member('Alix', [READ_ALL, ...ASK_CAPS]);
    const basile = await t.member('Basile', [READ_ALL, ...ASK_CAPS]);
    await t.as(alix.acc.id);
    const result = await askAll();
    expect(result.error).toBeNull();
    const mine = await app.call('providers.answers', { projectId });
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ runId: result.run.id, projectId, assistant: 'project', task: 'project.question', masked: false, question: QUESTION });
    expect(mine[0]!.answer!.text).toContain('Réponse témoin 7788');
    expect(mine[0]!.answer!.sources).toEqual([{ ref: 'A-1', verified: true, itemId: expect.any(String) }]);

    await t.as(basile.acc.id);
    expect(await app.call('providers.answers', { projectId })).toEqual([]);
    expect(await app.call('providers.answers')).toEqual([]);
    expect(await rejected(app.call('providers.deleteAnswer', { id: mine[0]!.id }))).toMatchObject({ code: 'NOT_FOUND' });
    await t.as(t.owner.id);
    expect(await app.call('providers.answers')).toEqual([]);

    await t.as(alix.acc.id);
    expect(await app.call('providers.answers', { projectId })).toHaveLength(1);
    expect(db().get<{ answer: string }>('SELECT answer FROM provider_answers WHERE id = ?', mine[0]!.id)!.answer).toContain('Réponse témoin 7788');
  });

  it('l’acteur n’est jamais un paramètre : un compte ou un auteur passé à l’API est refusé', async () => {
    const t = await team();
    const alix = await t.member('Alix', [READ_ALL, ...ASK_CAPS]);
    await t.as(alix.acc.id);
    await askAll();
    await expect(app.call('providers.answers', { accountId: t.owner.id } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('providers.deleteAnswer', { id: 'x', accountId: alix.acc.id } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('équipe sans compte choisi : message exact, aucune lecture (service)', async () => {
    const fake = new AnswerStore({} as never, (async (method: string) => {
      if (method === 'access.status') return { team: true, currentAccount: null };
      throw new Error(`lecture inattendue : ${method}`);
    }) as never, (async () => {
      throw new Error('contrôle inattendu');
    }) as never);
    expect(await rejected(fake.list({}))).toMatchObject({ code: 'FORBIDDEN', message: 'Choisissez votre compte pour utiliser l’assistant.' });
    expect(await rejected(fake.erase('x'))).toMatchObject({ code: 'FORBIDDEN', message: ASK_PICK_ACCOUNT });
  });

  it('compte désactivé, et premier administrateur désactivé par un second : réponses invisibles et non effaçables', async () => {
    const t = await team();
    const alix = await t.member('Alix', [READ_ALL, ...ASK_CAPS]);
    const dora = await t.member('Dora', [{ grant: { kind: 'all' }, scope: WS }]);
    await t.as(alix.acc.id);
    await askAll();
    await t.as(t.owner.id);
    await askAll('Question de Camille 6633 ?');
    expect(await app.call('providers.answers')).toHaveLength(1);
    // Alix désactivée par Camille.
    await t.as(t.owner.id);
    await app.call('access.updateAccount', { id: alix.acc.id, rev: (await app.call('access.accounts')).find((a) => a.id === alix.acc.id)!.rev, active: false });
    const alixRow = db().get<{ id: string }>('SELECT id FROM provider_answers WHERE account_id = ?', alix.acc.id)!;
    expect(await app.call('providers.answers')).toHaveLength(1);
    await t.as(dora.acc.id);
    expect(await app.call('providers.answers')).toEqual([]);
    expect(await rejected(app.call('providers.deleteAnswer', { id: alixRow.id }))).toMatchObject({ code: 'NOT_FOUND' });
    // Premier administrateur (Camille) désactivé par Dora.
    await app.call('access.updateAccount', { id: t.owner.id, rev: (await app.call('access.accounts')).find((a) => a.id === t.owner.id)!.rev, active: false });
    const camilleRow = db().get<{ id: string }>('SELECT id FROM provider_answers WHERE account_id = ?', t.owner.id)!;
    expect(await app.call('providers.answers')).toEqual([]);
    expect(await rejected(app.call('providers.deleteAnswer', { id: camilleRow.id }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(db().all('SELECT id FROM provider_answers WHERE deleted_at IS NULL AND answer <> \'\'')).toHaveLength(2);
  });
});

describe('droits relus à chaque appel', () => {
  it('type ou projet plus lu : réponse masquée, refus au Journal une seule fois par minute ; droit rendu : lisible', async () => {
    const t = await team();
    const alix = await t.member('Alix', [READ_ALL, ...ASK_CAPS]);
    await t.as(alix.acc.id);
    await askAll();
    expect((await app.call('providers.answers', { projectId }))[0]).toMatchObject({ masked: false });

    // Perte de la lecture : le rôle ne garde que les capacités de l'assistant.
    await t.as(t.owner.id);
    await app.call('access.unassign', { id: alix.assignment.id });
    const only = await app.call('access.createRole', { name: 'Assistant seul', permissions: ASK_CAPS });
    const onlyAssignment = await app.call('access.assign', { accountId: alix.acc.id, roleId: only.id, scope: WS });
    await t.as(alix.acc.id);
    const before = denials();
    const masked = await app.call('providers.answers', { projectId });
    expect(masked).toHaveLength(1);
    expect(masked[0]).toMatchObject({ masked: true, maskedReason: ANSWER_MASKED, question: null, answer: null, projectId });
    expect(JSON.stringify(masked)).not.toMatch(/Réponse témoin|Question témoin|Action visible/);
    const afterFirst = denials();
    expect(afterFirst).toBeGreaterThan(before);
    await app.call('providers.answers', { projectId });
    await app.call('providers.answers');
    expect(denials()).toBe(afterFirst);

    // Droit rendu : lisible de nouveau, sans rien recréer.
    await t.as(t.owner.id);
    await app.call('access.unassign', { id: onlyAssignment.id });
    await app.call('access.assign', { accountId: alix.acc.id, roleId: alix.role.id, scope: WS });
    await t.as(alix.acc.id);
    const back = await app.call('providers.answers', { projectId });
    expect(back[0]).toMatchObject({ masked: false, question: QUESTION });
  });

  it('masquée, la réponse reste effaçable par son auteur', async () => {
    const t = await team();
    const alix = await t.member('Alix', [READ_ALL, ...ASK_CAPS]);
    await t.as(alix.acc.id);
    await askAll();
    await t.as(t.owner.id);
    await app.call('access.unassign', { id: alix.assignment.id });
    await t.as(alix.acc.id);
    const [row] = await app.call('providers.answers');
    expect(row!.masked).toBe(true);
    await app.call('providers.deleteAnswer', { id: row!.id });
    expect(await app.call('providers.answers')).toEqual([]);
  });

  it('projet absent du poste : réponse masquée (aucune clé étrangère ne l’efface)', async () => {
    const result = await askAll();
    expect(result.error).toBeNull();
    // Projet qui n'est plus sur ce poste (retiré par un réalignement : essai `providers-answers-realignement`).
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

  it('mode individuel : réponse gardée sans compte ; passage en équipe : celle d’avant n’est plus visible de personne', async () => {
    await askAll();
    expect(await app.call('providers.answers')).toHaveLength(1);
    const t = await team();
    await t.as(t.owner.id);
    expect(await app.call('providers.answers')).toEqual([]);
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

describe('assistant Administration (portée nulle), au niveau de answers.ts', () => {
  const store = (reads: (method: string) => void = () => undefined) =>
    new AnswerStore(
      app.requireSession(),
      (async (method: string) => {
        if (method === 'access.status') return (await app.call('access.status')) as never;
        throw new Error(`lecture inattendue : ${method}`);
      }) as never,
      (async (method: string, params: unknown) => {
        reads(method);
        await app.checkAccess(method as never, params as never);
      }) as never,
    );
  const keepAdmin = (s: AnswerStore, accountId: string | null, text = 'Réponse Administration 4410') =>
    s.keep({ runId: 'run-admin', scopeProjectId: null, accountId, byName: 'Alix', assistant: 'administration', task: 'admin.question', question: 'Quels états ?', answer: { text, sources: [{ ref: 'finance.cost', verified: true, itemId: null }], notices: [] }, warnings: [], reads: [{ method: 'providers.askRuns', params: {} }], at: '2026-10-27T10:00:00Z' });

  it('portée nulle : gardée, lisible de son seul auteur, absente d’un filtre par projet ; effaçable', async () => {
    const t = await team();
    const alix = await t.member('Alix', [cap('providers.askRuns')]);
    const basile = await t.member('Basile', [cap('providers.askRuns')]);
    const s = store();
    await t.as(alix.acc.id);
    keepAdmin(s, alix.acc.id);
    const mine = await s.list({});
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ projectId: null, assistant: 'administration', masked: false, answer: { text: 'Réponse Administration 4410' } });
    expect(await s.list({ projectId })).toEqual([]);
    await t.as(basile.acc.id);
    expect(await s.list({})).toEqual([]);
    expect(await rejected(s.erase(mine[0]!.id))).toMatchObject({ code: 'NOT_FOUND' });
    await t.as(alix.acc.id);
    await s.erase(mine[0]!.id);
    expect(await s.list({})).toEqual([]);
  });

  it('une lecture notée qui n’est plus permise masque la réponse ; permise de nouveau : lisible', async () => {
    const t = await team();
    const alix = await t.member('Alix', [cap('providers.askRuns')]);
    const s = store();
    await t.as(alix.acc.id);
    keepAdmin(s, alix.acc.id);
    expect((await s.list({}))[0]).toMatchObject({ masked: false });
    await t.as(t.owner.id);
    await app.call('access.unassign', { id: alix.assignment.id });
    await t.as(alix.acc.id);
    expect((await s.list({}))[0]).toMatchObject({ masked: true, maskedReason: ANSWER_MASKED, answer: null });
    await t.as(t.owner.id);
    await app.call('access.assign', { accountId: alix.acc.id, roleId: alix.role.id, scope: WS });
    await t.as(alix.acc.id);
    expect((await s.list({}))[0]).toMatchObject({ masked: false });
  });
});
