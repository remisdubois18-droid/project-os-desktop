/**
 * Réponses gardées et réalignement (UC-41, tranche ap-T6 ; fiche `assistants-projet-admin` v14.2, §2.5 et règle R-REC,
 * D-AP-1 = C) : `provider_answers` est une table **propre au poste**, sans colonne `project_id` ni clé étrangère. Au
 * réalignement la ligne est reportée entière quel que soit le compte ; elle est masquée tant que le projet est absent du
 * poste et de nouveau lisible pour son auteur quand le projet revient. Avec un point réel (serveur de synchronisation
 * local) et un second poste :
 * - cas 1, le titulaire du poste perd l'accès : sa réponse reste (ainsi que celle d'un autre compte du poste), masquée ;
 *   l'accès revient, avec le projet : lisible ;
 * - cas 2, un autre compte perd l'accès (le poste ne se réaligne pas) : masquée pour lui seul, lisible au retour ;
 * - cas 3, changement de titulaire du poste : les réponses de l'ancien titulaire restent à lui seul ;
 * - un poste qui rejoint a une table vide ; la réponse survit à la réouverture de l'espace.
 */
import { mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ANSWER_MASKED } from '../../src/backend/modules/providers/answers';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KEY = 'sk-cle-factice-REAL-QXZW-0062';
const WS = { kind: 'workspace' } as const;
const REPLY = JSON.stringify({ answer: 'Réponse témoin 9034.', sources: [] });

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
let sim: SimulatedAssistantServer;
beforeAll(async () => {
  sim = await startSimulatedAssistantServer({ key: KEY, reply: () => REPLY });
});
afterAll(async () => {
  await sim.close();
});
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});
const makeApp = (name: string): BackendApp => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

/**
 * Camille (poste A, administratrice), Bob et Cara au rôle « collab » (lecture, écriture, groupe « Utilisation de l'IA »)
 * attribué sur Alpha et Beta ; le poste B est celui de Bob. `loseBeta` retire Beta à Bob (le poste se réaligne) ;
 * `giveBeta` la lui rend.
 */
async function setup() {
  env = testEnv();
  const root = env.root;
  const a = makeApp('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: 'builtin.simple' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action d’Alpha', fields: {} });
  await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Action de Beta', fields: {} });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const cara = await a.call('access.createAccount', { name: 'Cara' });
  const permissions: AccessPermission[] = [
    { grant: { kind: 'nature', nature: 'read' }, scope: WS },
    { grant: { kind: 'nature', nature: 'write' }, scope: WS },
    { grant: { kind: 'group', group: 'providers' }, scope: WS },
  ];
  const collab = await a.call('access.createRole', { name: 'Collaboration', permissions });
  const onProject = (accountId: string, projectId: string) => a.call('access.assign', { accountId, roleId: collab.id, scope: { kind: 'project', projectId } });
  await onProject(bob.id, alpha);
  let bobBeta = await onProject(bob.id, beta);
  await onProject(cara.id, alpha);
  let caraBeta = await onProject(cara.id, beta);
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = makeApp('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenOf = async (accountId: string) => (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: await tokenOf(camille.id) });
  await a.call('sync.register');
  const b = makeApp('PosteB');
  await b.call('sync.join', { url, profile: 'poste', token: await tokenOf(bob.id), directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: bob.id });
  mkdirSync(join(root, 'echange'), { recursive: true });

  const cycle = async (expectRealign: boolean) => {
    await a.call('sync.syncNow');
    const res = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean };
    expect(res.ok).toBe(true);
    if (expectRealign) expect(res.realigned).toBe(true);
  };
  // Connexion d'assistant de ce poste (table propre au poste), accord pour l'assistant Projet : réglage d'administration,
  // fait sous le compte de Camille, puis retour à Bob.
  await b.call('access.selectAccount', { accountId: camille.id });
  let c = await b.call('providers.create', { providerId: 'openai', baseUrl: sim.base.openai, model: 'modele-simule-a', options: {} });
  c = await b.call('providers.setKey', { id: c.id, key: KEY });
  expect((await b.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await b.call('providers.get', { id: c.id });
  const configId = (await b.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] })).id;
  await b.call('access.selectAccount', { accountId: bob.id });
  const askOn = async (projectId: string, question: string) => {
    const input = { configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question };
    const preview = await b.call('providers.askPreview', input);
    const result = await b.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    expect(result.error).toBeNull();
    return result;
  };
  const rowsB = (w: BackendApp = b) => w.requireSession().db.all<{ id: string; account_id: string | null; scope_project_id: string | null; answer: string }>('SELECT id, account_id, scope_project_id, answer FROM provider_answers ORDER BY at, rowid');
  return {
    a, b, p, url, alpha, beta, camille, bob, cara, tokenOf, cycle, askOn, rowsB,
    loseBeta: async () => {
      await a.call('access.unassign', { id: bobBeta.id });
      await cycle(true);
    },
    giveBeta: async () => {
      bobBeta = await onProject(bob.id, beta);
      await cycle(true);
    },
    loseCaraBeta: async () => {
      await a.call('access.unassign', { id: caraBeta.id });
      await cycle(false);
    },
    giveCaraBeta: async () => {
      caraBeta = await onProject(cara.id, beta);
      await cycle(false);
    },
  };
}

describe('réalignement : réponses gardées (R-REC)', () => {
  it('cas 1 — le titulaire perd l’accès : sa réponse et celle d’un autre compte du poste restent, masquées ; l’accès revient : lisibles', async () => {
    const t = await setup();
    const mine = await t.askOn(t.beta, 'Question de Bob sur Beta ?');
    await t.b.call('access.selectAccount', { accountId: t.cara.id });
    await t.askOn(t.beta, 'Question de Cara sur Beta ?');
    await t.b.call('access.selectAccount', { accountId: t.bob.id });
    expect(await t.b.call('providers.answers', { projectId: t.beta })).toHaveLength(1);

    await t.loseBeta();
    // Le projet n'est plus sur le poste : les traces du projet sont retirées par le retrait générique, les réponses non.
    expect(t.b.requireSession().db.get('SELECT id FROM projects WHERE id = ?', t.beta)).toBeUndefined();
    expect(t.b.requireSession().db.all('SELECT id FROM provider_runs WHERE project_id = ?', t.beta)).toEqual([]);
    expect(t.rowsB().map((r) => [r.account_id, r.scope_project_id, r.answer.includes('Réponse témoin 9034')])).toEqual([
      [t.bob.id, t.beta, true],
      [t.cara.id, t.beta, true],
    ]);
    const masked = await t.b.call('providers.answers');
    expect(masked).toHaveLength(1);
    expect(masked[0]).toMatchObject({ id: expect.any(String), runId: mine.run.id, masked: true, maskedReason: ANSWER_MASKED, question: null, answer: null });
    expect(JSON.stringify(masked)).not.toMatch(/Réponse témoin|Question de Bob/);
    await t.b.call('access.selectAccount', { accountId: t.cara.id });
    expect((await t.b.call('providers.answers'))[0]).toMatchObject({ masked: true, question: null });
    await t.b.call('access.selectAccount', { accountId: t.bob.id });

    await t.giveBeta();
    const back = await t.b.call('providers.answers', { projectId: t.beta });
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ masked: false, question: 'Question de Bob sur Beta ?', answer: { text: expect.stringContaining('Réponse témoin 9034') } });
    await t.b.call('access.selectAccount', { accountId: t.cara.id });
    expect((await t.b.call('providers.answers', { projectId: t.beta }))[0]).toMatchObject({ masked: false, question: 'Question de Cara sur Beta ?' });
  });

  it('cas 2 — un autre compte perd l’accès (le poste garde le projet) : masquée pour lui seul, lisible à son retour', async () => {
    const t = await setup();
    await t.askOn(t.beta, 'Question de Bob ?');
    await t.b.call('access.selectAccount', { accountId: t.cara.id });
    await t.askOn(t.beta, 'Question de Cara ?');
    await t.loseCaraBeta();
    expect(t.b.requireSession().db.get('SELECT id FROM projects WHERE id = ?', t.beta)).toBeDefined();
    expect((await t.b.call('providers.answers'))[0]).toMatchObject({ masked: true, question: null });
    await t.b.call('access.selectAccount', { accountId: t.bob.id });
    expect((await t.b.call('providers.answers'))[0]).toMatchObject({ masked: false, question: 'Question de Bob ?' });
    await t.giveCaraBeta();
    await t.b.call('access.selectAccount', { accountId: t.cara.id });
    expect((await t.b.call('providers.answers'))[0]).toMatchObject({ masked: false, question: 'Question de Cara ?' });
  });

  it('cas 3 — changement de titulaire du poste (Bob perd Beta, le poste passe au jeton de Cara) : les réponses de Bob restent à lui seul', async () => {
    const t = await setup();
    await t.askOn(t.alpha, 'Question de Bob sur Alpha ?');
    await t.askOn(t.beta, 'Question de Bob sur Beta ?');
    const before = t.rowsB();
    expect(before).toHaveLength(2);
    await t.loseBeta();
    await t.b.call('sync.setToken', { token: await t.tokenOf(t.cara.id) });
    await t.cycle(false);
    expect(t.rowsB().map((r) => r.id).sort()).toEqual(before.map((r) => r.id).sort());
    await t.b.call('access.selectAccount', { accountId: t.cara.id });
    expect(await t.b.call('providers.answers')).toEqual([]);
    expect(await t.b.call('providers.answers', { projectId: t.alpha })).toEqual([]);
    await t.b.call('access.selectAccount', { accountId: t.bob.id });
    const bobs = await t.b.call('providers.answers');
    expect(bobs.map((x) => [x.projectId, x.masked]).sort()).toEqual([[t.alpha, false], [t.beta, true]].sort());
  });

  it('un poste qui rejoint a une table vide ; la réponse survit à la réouverture de l’espace', async () => {
    const t = await setup();
    await t.askOn(t.alpha, 'Question de Bob ?');
    expect(t.rowsB()).toHaveLength(1);
    expect(t.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(0);
    expect(t.p.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(0);
    const c = makeApp('PosteC');
    await c.call('sync.join', { url: t.url, profile: 'poste', token: await t.tokenOf(t.bob.id), directory: join(env.root, 'espaces', 'C') });
    expect(c.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(0);

    const dir = t.b.requireSession().info.directory;
    await t.b.call('workspace.close');
    await t.b.call('workspace.open', { directory: dir });
    await t.b.call('access.selectAccount', { accountId: t.bob.id });
    expect(t.rowsB()).toHaveLength(1);
    expect((await t.b.call('providers.answers', { projectId: t.alpha }))[0]).toMatchObject({ masked: false, question: 'Question de Bob ?' });
  });
});
