/**
 * Moteur de l'assistant « Administration — configuration » (UC-41, tranche ap-T2 ; fiche `assistants-projet-admin`
 * v14.2, §2.3 et T2 ; Q-AP-ADM) : `providers.askPreview`, `providers.ask`, `providers.askRuns` et `providers.answers`
 * contre un serveur simulé local (aucun réseau extérieur, aucune clé réelle). La compatibilité avec le service réel
 * n'est PAS vérifiée ici.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ADMIN_RAW_TEXT_NOTICE } from '../../src/backend/modules/providers/admin-context';
import { AskService } from '../../src/backend/modules/providers/ask-service';
import type { RunLedger } from '../../src/backend/modules/providers/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { startEchoAssistantServer, type EchoAssistantServer } from '../helpers/simulated/assistant-echo';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-ADMN-QXZW-0042';
const WHOLE_PROJECT = 'L’assistant Projet demande la lecture du projet entier.';
const IN_FLIGHT = 'Une demande est déjà en cours.';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

const REPLY = JSON.stringify({ answer: 'Réponse Administration : voir builtin.simple.', sources: ['builtin.simple', 'cle.inexistante'], proposals: [{ title: 'Proposition à ignorer 7711' }] });

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let echo: EchoAssistantServer;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => REPLY });
  echo = await startEchoAssistantServer();
});
afterAll(async () => {
  await server.close();
  await echo.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  server.set({ mode: 'ok', delayMs: 0, reply: () => REPLY });
  echo.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const chatsOf = (s: { requests: { method: string; path: string; body: string; headers: Record<string, string | string[] | undefined> }[] }) => s.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect(base: string, assistants: string[] = ['administration']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}

const adminInput = (configId: string, question = 'Quels états a le type « action » ?'): AskInput & { assistant: 'administration' } => ({ configId, assistant: 'administration', task: 'admin.question', question });
const projectInput = (configId: string, projectId: string): AskInput & { assistant: 'project' } => ({ configId, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['reunion'] }, question: 'Que reste-t-il ?' });

async function askAll(input: AskInput & { assistant: 'administration' }) {
  const preview = await app.call('providers.askPreview', input);
  const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
  return { preview, result };
}

/** Valeurs des tables de l'espace (limitées à `only` si donné) qui contiennent un des fragments (paramètres rejoués exclus). */
function leaksInWorkspace(fragments: readonly string[], options: { only?: readonly string[]; skip?: (table: string, column: string) => boolean } = {}): string[] {
  const db = app.requireSession().db;
  const out: string[] = [];
  for (const { name } of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
    if (options.only && !options.only.includes(name)) continue;
    for (const row of db.all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`)) {
      for (const [column, value] of Object.entries(row)) {
        if (name === 'sync_ops' && column === 'params') continue;
        if (options.skip?.(name, column)) continue;
        const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
        for (const f of fragments) if (text.includes(f)) out.push(`${name}.${column} : ${f}`);
      }
    }
  }
  return [...new Set(out)];
}
/** Lignes de trace des demandes (traces, événements d'historique de ces traces, réponses gardées sans leur question ni leur réponse). */
function traceRows(): unknown {
  const db = app.requireSession().db;
  return [
    db.all('SELECT * FROM provider_runs'),
    db.all(`SELECT * FROM events WHERE entity_kind = 'provider_run'`),
    db.all('SELECT id, run_id, scope_project_id, account_id, by_name, assistant, task, sources, warnings, context_reads, at, deleted_at FROM provider_answers'),
  ];
}
/** La question et la réponse sont voulues dans `provider_answers`, pour leur seul auteur (D4). */
const keepsAnswers = (table: string, column: string) => table === 'provider_answers' && (column === 'question' || column === 'answer');

const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

/** Équipe : propriétaire (« Admin ») puis comptes créés avec des rôles, chacun assigné à une portée. */
async function team() {
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  const member = async (name: string, grants: { permissions: AccessPermission[]; scope?: { kind: 'workspace' } | { kind: 'project'; projectId: string } }[]) => {
    await as(owner.id);
    const acc = await app.call('access.createAccount', { name });
    for (const [i, g] of grants.entries()) {
      const role = await app.call('access.createRole', { name: `Rôle ${i} de ${name}`, permissions: g.permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: g.scope ?? WS });
    }
    return acc;
  };
  return { owner, member, as };
}

describe('accord, aperçu et contenu envoyé', () => {
  it('accord qui ne nomme pas l’Administration : aperçu et envoi refusés avant tout réseau', async () => {
    const c = await connect(server.base.openai, ['project']);
    const before = server.requests.length;
    expect((await rejected(app.call('providers.askPreview', adminInput(c.id)))).code).toBe('VALIDATION');
    expect((await rejected(app.call('providers.ask', { ...adminInput(c.id), fingerprint: 'f'.repeat(64) }))).code).toBe('VALIDATION');
    expect(server.requests.length).toBe(before);
    expect(await app.call('providers.askRuns', {})).toEqual([]);
  });

  it('aperçu exact : versions publiées, requête, genres, mention fixe, coûts, aucun projet ; corps reçu = aperçu', async () => {
    const c = await connect(server.base.openai);
    const { preview, result } = await askAll(adminInput(c.id));
    expect(preview.assistant).toEqual({ kind: 'administration', label: 'Administration — configuration' });
    expect(preview.projectId).toBeNull();
    expect(preview.dataKinds.map((k) => k.key)).toEqual(['instructions.fixed', 'methods.published']);
    expect(preview.sent.length).toBeGreaterThan(0);
    expect(preview.sent.every((s) => s.count === 1)).toBe(true);
    // Audit FUN-01 (D-312) : avec les méthodes fournies du jour, les plus longues versions dépassent les bornes et sont dites
    // « non envoyées » (coupure par version entière, la plus longue d'abord) ; aucune n'est tronquée.
    expect(preview.notSent.every((n) => n.reason === 'limit' && n.count === 1)).toBe(true);
    expect(preview.notices).toContain(ADMIN_RAW_TEXT_NOTICE);
    expect(preview.request.body).toContain('builtin.simple');
    expect(preview.request.headers.authorization ?? '').not.toContain(KEY);
    expect(JSON.stringify(preview)).not.toContain(KEY);
    expect(chatsOf(server).at(-1)!.body).toBe(preview.request.body);
    expect(result.run.outcome).toBe('answered');
    expect(result.run.projectId).toBeNull();
  });

  it('liste blanche au service : aucun champ hors liste, aucun objet de projet, aucune donnée de compte ni d’historique', async () => {
    const c = await connect(server.base.openai);
    const project = await app.call('projects.create', { name: 'Projet-TEMOIN-PRIVE', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action-TEMOIN-PRIVEE' });
    await app.call('methods.deprecate', { key: 'builtin.simple', version: '1.0.0', reason: 'MOTIF-TEMOIN-DEPRECIATION' });
    const { preview } = await askAll(adminInput(c.id));
    const body = chatsOf(server).at(-1)!.body;
    for (const w of ['Projet-TEMOIN-PRIVE', 'Action-TEMOIN-PRIVEE', project.id, 'MOTIF-TEMOIN-DEPRECIATION', 'projectCount', 'deprecation', 'checksum', 'createdAt', 'publishedAt']) {
      expect(body, w).not.toContain(w);
      expect(JSON.stringify(preview), w).not.toContain(w);
    }
  });

  it('seuls access.status (compte), methods.list et methods.get sont appelés ; rejoués après la réponse ; aucun access.*, history.list, projects.* ni items.*', async () => {
    const c = await connect(server.base.openai);
    const real = app.requireSession();
    const calls: string[] = [];
    const call = (async (method: string, params: unknown) => {
      calls.push(method);
      return (app.call as (m: string, p: unknown) => Promise<unknown>)(method, params);
    }) as never;
    const ledger = real.service<{ runLedger(): RunLedger }>('providers', () => { throw new Error('service absent'); }).runLedger();
    const svc = new AskService(real, ledger, call);
    const preview = await svc.askPreview(adminInput(c.id));
    expect(calls.length).toBeGreaterThan(1);
    await svc.ask({ ...adminInput(c.id), fingerprint: preview.fingerprint });
    expect([...new Set(calls)].sort()).toEqual(['access.status', 'methods.get', 'methods.list']);
    // Aperçu, assemblage de l'envoi, relecture après la réponse.
    expect(calls.filter((m) => m === 'methods.list').length).toBe(3);
  });

  it('brouillon et version dépréciée : absents du corps ; version publiée : présente', async () => {
    const c = await connect(server.base.openai);
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.brouillon', name: 'NOM-BROUILLON-TEMOIN' });
    expect(draft.status).toBe('draft');
    const toPublish = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.publiee', name: 'NOM-PUBLIE-TEMOIN' });
    await app.call('methods.publish', { key: toPublish.key, version: toPublish.version });
    const toDeprecate = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.depreciee', name: 'NOM-DEPRECIE-TEMOIN' });
    await app.call('methods.publish', { key: toDeprecate.key, version: toDeprecate.version });
    await app.call('methods.deprecate', { key: toDeprecate.key, version: toDeprecate.version, reason: 'Retirée' });
    await askAll(adminInput(c.id));
    const body = chatsOf(server).at(-1)!.body;
    expect(body).toContain('NOM-PUBLIE-TEMOIN');
    expect(body).not.toContain('NOM-BROUILLON-TEMOIN');
    expect(body).not.toContain('NOM-DEPRECIE-TEMOIN');
  });

  it('bloc de module inconnu d’une version publiée : absent du corps, mention fixe à l’aperçu et dans la réponse', async () => {
    const c = await connect(server.base.openai);
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.blocs', name: 'Méthode à bloc inconnu' });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), zzz_inconnu: { secret: 'BLOC-INCONNU-TEMOIN' } } } });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const { preview, result } = await askAll(adminInput(c.id));
    expect(chatsOf(server).at(-1)!.body).not.toContain('BLOC-INCONNU-TEMOIN');
    expect(preview.notices).toContain('Blocs de configuration de modules non reconnus par cette version : non envoyés.');
    expect(result.answer!.text).toContain('Blocs de configuration de modules non reconnus par cette version : non envoyés.');
  });
});

describe('envoi, réponse, traces et réponse gardée', () => {
  it('réponse lue : source vérifiée par clé de méthode, clé proposals ignorée, trace sans projet ni contenu', async () => {
    const c = await connect(server.base.openai);
    const question = 'Question témoin Administration 8821 ?';
    const { result } = await askAll(adminInput(c.id, question));
    expect(result.error).toBeNull();
    expect(result.answer!.sources).toEqual([
      { ref: 'builtin.simple', verified: true, itemId: null },
      { ref: 'cle.inexistante', verified: false, itemId: null },
    ]);
    expect(result.run).toMatchObject({ assistant: 'administration', task: 'admin.question', projectId: null, configId: c.id, outcome: 'answered', errorKind: null, counts: { proposals: 0 } });
    const row = app.requireSession().db.get<Record<string, unknown>>('SELECT * FROM provider_runs WHERE id = ?', result.run.id)!;
    expect(row).toMatchObject({ task: 'admin.question', assistant: 'administration', project_id: null, outcome: 'answered', error: null, proposal_ids: '[]' });
    const runs = await app.call('providers.askRuns', { assistant: 'administration' });
    expect(runs.map((r) => r.id)).toEqual([result.run.id]);
    expect(JSON.stringify(runs)).not.toMatch(/Question témoin|Réponse Administration|builtin\.simple/);
    expect(leaksInWorkspace([question, 'Réponse Administration', 'Proposition à ignorer 7711', KEY], { skip: keepsAnswers })).toEqual([]);
  });

  it('réponse sans source vérifiée : la mention parle des méthodes, pas du projet', async () => {
    const c = await connect(server.base.openai);
    server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ answer: 'Sans source.', sources: [] }) });
    const { result } = await askAll(adminInput(c.id));
    expect(result.answer!.notices).toContain('Aucune source vérifiée : cette réponse ne s’appuie sur aucune méthode publiée envoyée.');
    expect(result.answer!.notices.join(' ')).not.toContain('du projet');
  });

  it('réponse gardée à portée nulle, pour son seul auteur : l’autre compte ne la voit pas et ne peut pas l’effacer', async () => {
    const c = await connect(server.base.openai);
    const { owner, member, as } = await team();
    const lia = await member('Lia', [{ permissions: [cap('providers.askPreview'), cap('providers.ask')] }]);
    await as(owner.id);
    const { result } = await askAll(adminInput(c.id, 'Question de l’administrateur ?'));
    const mine = await app.call('providers.answers', {});
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ runId: result.run.id, projectId: null, assistant: 'administration', masked: false, question: 'Question de l’administrateur ?' });
    expect(mine[0]!.answer!.text).toContain('Réponse Administration');
    await as(lia.id);
    expect(await app.call('providers.answers', {})).toEqual([]);
    expect((await rejected(app.call('providers.deleteAnswer', { id: mine[0]!.id }))).code).toBe('NOT_FOUND');
    // Lia pose sa propre question : elle ne voit que la sienne.
    await askAll(adminInput(c.id, 'Question de Lia ?'));
    const hers = await app.call('providers.answers', {});
    expect(hers.map((a) => a.question)).toEqual(['Question de Lia ?']);
    await as(owner.id);
    expect((await app.call('providers.answers', {})).map((a) => a.question)).toEqual(['Question de l’administrateur ?']);
  });

  it('A12 : deux envois simultanés — un seul part, l’autre est refusé', async () => {
    const c = await connect(server.base.openai);
    const input = adminInput(c.id);
    const preview = await app.call('providers.askPreview', input);
    server.set({ mode: 'delay', delayMs: 400 });
    const [one, two] = await Promise.allSettled([app.call('providers.ask', { ...input, fingerprint: preview.fingerprint }), app.call('providers.ask', { ...input, fingerprint: preview.fingerprint })]);
    expect([one, two].filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    const refused = [one, two].find((o) => o.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason.message).toBe(IN_FLIGHT);
    expect(chatsOf(server)).toHaveLength(1);
    expect(app.requireSession().db.all('SELECT id FROM provider_runs WHERE task IS NOT NULL')).toHaveLength(1);
  });

  it('connexion désactivée pendant l’envoi : trace seule, réponse non gardée', async () => {
    const c = await connect(server.base.openai);
    const input = adminInput(c.id);
    const preview = await app.call('providers.askPreview', input);
    server.set({ mode: 'delay', delayMs: 400 });
    const pending = app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    const end = Date.now() + 5000;
    while (chatsOf(server).length < 1 && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
    await app.call('providers.disable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev });
    const result = await pending;
    expect(result.answer).toBeNull();
    expect(result.run.outcome).toBe('failed');
    expect(await app.call('providers.answers', {})).toEqual([]);
    expect(leaksInWorkspace(['Réponse Administration'])).toEqual([]);
  });

  it('serveur qui recopie le texte envoyé : rendu à l’appelant seul ; absent de toute trace, de l’historique et des tables de traces', async () => {
    echo.set({ mode: 'echo-text-ok' });
    const c = await connect(echo.base.openai);
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.recopie', name: 'Méthode recopiée' });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...draft.definition, description: 'Texte de configuration TEMOIN-RECOPIE-5532 qui nomme le projet Voirie.' } });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    echo.set({ mode: 'echo-text' });
    const question = 'Question recopiée témoin 6614 ?';
    const { result } = await askAll(adminInput(c.id, question));
    expect(result.run.outcome).toBe('failed');
    expect(result.error).toContain('texte reçu : Réponds à la question à partir des seules données');
    expect(result.answer).toBeNull();
    const witnesses = ['Réponds à la question à partir des seules données', question, 'TEMOIN-RECOPIE-5532', KEY];
    // Le texte de configuration vit légitimement dans les tables des méthodes : il est cherché dans les traces seulement.
    expect(leaksInWorkspace(witnesses, { only: ['provider_runs', 'events', 'provider_answers'] })).toEqual([]);
    expect(leaksInWorkspace([question, KEY])).toEqual([]);
    const history = (await app.call('history.list', { limit: 1000 })).filter((e) => e.entityKind === 'provider_run');
    expect(history).toHaveLength(1);
    expect(history[0]!.projectId ?? null).toBeNull();
    const runs = JSON.stringify(await app.call('providers.askRuns', { assistant: 'administration' }));
    for (const w of witnesses) {
      expect(JSON.stringify(history), w).not.toContain(w);
      expect(runs, w).not.toContain(w);
    }
    expect(await app.call('providers.answers', {})).toEqual([]);
  });

  it('serveur qui recopie la clé entière : jamais dans le résultat, les traces ni les tables', async () => {
    echo.set({ mode: 'echo-text-ok' });
    const c = await connect(echo.base.openai);
    echo.set({ mode: 'echo-key' });
    const { preview, result } = await askAll(adminInput(c.id));
    const fragments = [KEY, Buffer.from(KEY).toString('base64'), Buffer.from(KEY).toString('hex')];
    for (const f of fragments) {
      expect(JSON.stringify(preview)).not.toContain(f);
      expect(JSON.stringify(result)).not.toContain(f);
    }
    expect(leaksInWorkspace(fragments)).toEqual([]);
    expect(String(chatsOf(echo).at(-1)!.headers.authorization)).toBe(`Bearer ${KEY}`);
    expect(chatsOf(server)).toEqual([]);
    const ok = await connect(server.base.openai);
    const { preview: p2, result: r2 } = await askAll(adminInput(ok.id));
    expect(JSON.stringify([p2, r2])).not.toContain(KEY);
    expect(leaksInWorkspace([KEY])).toEqual([]);
  });
});

describe('compte de portée partielle (Q-AP-ADM) : deux faces', () => {
  it('Camille (lit le seul type « réunion » de Voirie) interroge l’Administration : la requête part, rien de Voirie ne sort ; sur le Projet : refus exact', async () => {
    const c = await connect(server.base.openai, ['project', 'administration']);
    const voirie = await app.call('projects.create', { name: 'Voirie', methodKey: 'builtin.simple' });
    const meeting = await app.call('items.create', { projectId: voirie.id, typeKey: 'reunion', title: 'Réunion TEMOIN-REUNION-VOIRIE', fields: { date_reunion: '2026-11-12' } });
    const action = await app.call('items.create', { projectId: voirie.id, typeKey: 'action', title: 'Action TEMOIN-ACTION-VOIRIE' });
    await app.call('methods.deprecate', { key: 'builtin.simple', version: '1.0.0', reason: 'MOTIF-TEMOIN-CAMILLE' });
    const { owner, member, as } = await team();
    const camille = await member('Camille', [
      { permissions: [cap('providers.askPreview'), cap('providers.ask'), cap('providers.askRuns')] },
      { permissions: [{ grant: READ, scope: { kind: 'type', typeKey: 'reunion' } }], scope: { kind: 'project', projectId: voirie.id } },
    ]);
    await as(camille.id);
    const { preview, result } = await askAll(adminInput(c.id, 'Quels types d’objets la méthode simple définit-elle ?'));
    expect(chatsOf(server)).toHaveLength(1);
    const body = chatsOf(server).at(-1)!.body;
    expect(body).toBe(preview.request.body);
    expect(result.run.outcome, result.error ?? '').toBe('answered');
    const parts = {
      preview,
      body,
      result,
      runs: await app.call('providers.askRuns', {}),
      answers: await app.call('providers.answers', {}),
      traces: traceRows(),
    };
    const everything = JSON.stringify(parts);
    for (const w of ['Voirie', voirie.id, meeting.ref, action.ref, 'TEMOIN-REUNION-VOIRIE', 'TEMOIN-ACTION-VOIRIE', 'projectCount', 'MOTIF-TEMOIN-CAMILLE']) {
      expect(everything, w).not.toContain(w);
    }
    // Même compte sur l'assistant Projet : refus avec le message exact, aucune requête de plus.
    const before = chatsOf(server).length;
    expect(await rejected(app.call('providers.askPreview', projectInput(c.id, voirie.id)))).toMatchObject({ message: WHOLE_PROJECT });
    expect(await rejected(app.call('providers.ask', { ...projectInput(c.id, voirie.id), fingerprint: 'f'.repeat(64) }))).toMatchObject({ message: WHOLE_PROJECT });
    expect(chatsOf(server)).toHaveLength(before);
    // Contrôle positif : le propriétaire, qui lit tout, reçoit les titres sur le Projet (les témoins sont donc cherchables).
    await as(owner.id);
    const full = await app.call('providers.askPreview', projectInput(c.id, voirie.id));
    expect(full.request.body).toContain('TEMOIN-REUNION-VOIRIE');
  });

  it('même rôle sans providers.ask : aperçu admis, envoi refusé, aucune requête', async () => {
    const c = await connect(server.base.openai);
    const { member, as } = await team();
    const dan = await member('Dan', [{ permissions: [cap('providers.askPreview')] }]);
    await as(dan.id);
    const preview = await app.call('providers.askPreview', adminInput(c.id));
    expect(preview.assistant.kind).toBe('administration');
    expect((await rejected(app.call('providers.ask', { ...adminInput(c.id), fingerprint: preview.fingerprint }))).code).toBe('FORBIDDEN');
    expect(chatsOf(server)).toEqual([]);
    expect(await app.call('providers.askRuns', { assistant: 'administration' }).catch(() => [])).toEqual([]);
  });

  it('équipe sans compte choisi : refus, rien n’est lu ni envoyé', async () => {
    const c = await connect(server.base.openai);
    await team();
    await app.call('access.leaveAccount');
    expect((await rejected(app.call('providers.askPreview', adminInput(c.id)))).code).toBe('FORBIDDEN');
    expect(chatsOf(server)).toEqual([]);
  });
});

describe('chaque fournisseur d’assistant du catalogue répond à l’assistant Administration', () => {
  const tested = PROVIDER_CATALOG.filter((p) => p.status === 'simulated' && p.capability === 'assistant');
  it('tous les fournisseurs d’assistant du catalogue sont couverts', () => {
    expect(tested.map((p) => p.id).sort()).toEqual(PROVIDER_CATALOG.filter((p) => p.capability === 'assistant').map((p) => p.id).sort());
    expect(tested.length).toBeGreaterThan(0);
  });

  for (const d of tested) {
    it(`${d.label} (${d.protocol})`, async () => {
      const base = d.protocol === 'openai' ? server.base.openai : d.protocol === 'anthropic' ? server.base.anthropic : d.protocol === 'gemini' ? server.base.gemini : server.base.azure;
      let c = await app.call('providers.create', { providerId: d.id, baseUrl: base, ...(d.requires.includes('apiVersion') ? { options: { apiVersion: '2099-01-01' } } : {}) });
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      await app.call('providers.test', { id: c.id });
      c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
      expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
      c = await app.call('providers.get', { id: c.id });
      c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['administration'] });
      const { preview, result } = await askAll(adminInput(c.id));
      expect(result.run.outcome, result.error ?? '').toBe('answered');
      expect(result.answer!.sources[0]).toEqual({ ref: 'builtin.simple', verified: true, itemId: null });
      const last = server.requests.at(-1)!;
      expect(last.protocol).toBe(d.protocol === 'azure-openai' ? 'azure' : d.protocol);
      expect(last.body).toBe(preview.request.body);
      expect(JSON.stringify([preview, result])).not.toContain(KEY);
    });
  }
});
