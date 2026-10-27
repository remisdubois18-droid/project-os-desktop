/**
 * Moteur de l'assistant « Projet — questions et point » (UC-41, tranche ap-T1b ; fiche `assistants-projet-admin` v14.2,
 * T1, plan AP §3.3 et amendements A1, A5, A8, A12) : `providers.askPreview`, `providers.ask` et `providers.askRuns` de
 * l'assistant Projet contre un serveur simulé local (aucun réseau extérieur, aucune clé réelle).
 * L'assistant Administration reste un bouchon (`UNSUPPORTED`, tranche T2).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ASK_UNAVAILABLE, AskService } from '../../src/backend/modules/providers/ask-service';
import type { RunLedger } from '../../src/backend/modules/providers/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { startEchoAssistantServer, type EchoAssistantServer } from '../helpers/simulated/assistant-echo';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-ASKP-QXZW-0042';
const WHOLE_PROJECT = 'L’assistant Projet demande la lecture du projet entier.';
const PICK_ACCOUNT = 'Choisissez votre compte pour utiliser l’assistant.';
const IN_FLIGHT = 'Une demande est déjà en cours.';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const ASK_CAPS = ['providers.askPreview', 'providers.ask', 'providers.askRuns'].map(cap);
const READ_ALL: AccessPermission = { grant: READ, scope: WS };
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };

const REPLY = JSON.stringify({ answer: 'Réponse de test : voir A-1.', sources: ['A-1', 'A-12', 'Z-99'], proposals: [{ title: 'Proposition à ignorer 9911' }] });

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let echo: EchoAssistantServer;
let projectId: string;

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
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

/** Requêtes de clavardage reçues (hors liste des modèles et test de connexion). */
const chatsOf = (s: { requests: { method: string; path: string; body: string; headers: Record<string, string | string[] | undefined> }[] }) => s.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect(base: string, assistants: string[] = ['project'], options: { costNote?: string } = {}) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}

async function seed() {
  const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action visible alpha', fields: { echeance: '2026-11-05', responsable: 'Mia' } });
  const a2 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action de Zoé', fields: { echeance: '2026-11-06', responsable: 'Zoé' } });
  const d1 = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Décision confidentielle X' });
  return { a1, a2, d1 };
}

const askInput = (configId: string, question = 'Quelles actions arrivent à échéance ?', typeKeys: string[] = ['action']): AskInput & { assistant: 'project' } => ({
  configId,
  assistant: 'project',
  task: 'project.question',
  projectId,
  perimeter: { typeKeys },
  question,
});

async function askAll(input: ReturnType<typeof askInput>) {
  const preview = await app.call('providers.askPreview', input);
  const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
  return { preview, result };
}

/** Toutes les valeurs de toutes les tables de l'espace qui contiennent un des fragments (sauf les paramètres rejoués). */
function leaksInWorkspace(fragments: readonly string[]): string[] {
  const db = app.requireSession().db;
  const out: string[] = [];
  for (const { name } of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
    for (const row of db.all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`)) {
      for (const [column, value] of Object.entries(row)) {
        if (name === 'sync_ops' && column === 'params') continue;
        // T6 (D4) : la question et la réponse sont voulues dans `provider_answers`, pour leur seul auteur ; la fuite par ses
        // autres colonnes, et par toutes les autres tables, reste cherchée (`providers-answers-comptes.test.ts` fait la recherche complète).
        if (name === 'provider_answers' && (column === 'question' || column === 'answer')) continue;
        const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
        for (const f of fragments) if (text.includes(f)) out.push(`${name}.${column} : ${f}`);
      }
    }
  }
  return [...new Set(out)];
}

/** Compte d'équipe avec ces permissions sur tout l'espace (le propriétaire reste le compte choisi à la sortie). */
async function team() {
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    const assignment = await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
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

describe('accord et aperçu', () => {
  it('accord qui ne nomme pas l’assistant Projet : aperçu et envoi refusés avant tout réseau', async () => {
    const c = await connect(server.base.openai, ['meeting-actions']);
    await seed();
    const before = server.requests.length;
    expect((await rejected(app.call('providers.askPreview', askInput(c.id)))).code).toBe('VALIDATION');
    expect((await rejected(app.call('providers.ask', { ...askInput(c.id), fingerprint: 'f'.repeat(64) }))).code).toBe('VALIDATION');
    expect(server.requests.length).toBe(before);
  });

  it('aperçu exact : éléments, requête, mention fixe, classes autorisées, coûts ; corps reçu = aperçu', async () => {
    const c = await connect(server.base.openai, ['project']);
    const { a1 } = await seed();
    const { preview, result } = await askAll(askInput(c.id));
    expect(preview.assistant.kind).toBe('project');
    expect(preview.projectId).toBe(projectId);
    expect(preview.dataKinds.map((k) => k.key)).toEqual(['instructions.fixed', 'project.summary', 'project.items']);
    expect(preview.sent).toEqual([{ label: 'Action', count: 2 }]);
    expect(preview.notSent).toEqual([]);
    expect(preview.notices).toContain('Seuls les éléments que votre compte peut lister en entier sont envoyés.');
    expect(preview.request.body).toContain('Action visible alpha');
    expect(preview.request.body).toContain(a1.ref);
    expect(preview.request.headers.authorization ?? '').not.toContain(KEY);
    expect(JSON.stringify(preview)).not.toContain(KEY);
    expect(preview.size).toBeGreaterThan(0);
    const received = chatsOf(server).at(-1)!;
    expect(received.body).toBe(preview.request.body);
    expect(result.run.outcome).toBe('answered');
  });

  it('coûts : le texte saisi, sinon la mention fixe de la connexion (aucun nombre calculé)', async () => {
    const withNote = await connect(server.base.openai, ['project', 'meeting-actions'], { costNote: 'Tarif saisi : 3 € le million de jetons.' });
    await seed();
    expect((await app.call('providers.askPreview', askInput(withNote.id))).costs).toBe('Tarif saisi : 3 € le million de jetons.');
    const without = await connect(server.base.openai, ['project', 'meeting-actions']);
    const meeting = await app.call('providers.preview', { configId: without.id, projectId, assistant: 'meeting-actions', targetTypeKey: 'action', text: 'Compte rendu.' });
    expect((await app.call('providers.askPreview', askInput(without.id))).costs).toBe(meeting.costs);
  });

  it('l’assistant Administration reste un bouchon : UNSUPPORTED, aucune requête', async () => {
    const c = await connect(server.base.openai, ['project']);
    const admin = { configId: c.id, assistant: 'administration' as const, task: 'admin.question' as const, question: 'Quels états ?' };
    expect(await rejected(app.call('providers.askPreview', admin))).toMatchObject({ code: 'UNSUPPORTED', message: ASK_UNAVAILABLE });
    expect(await rejected(app.call('providers.ask', { ...admin, fingerprint: 'f'.repeat(64) }))).toMatchObject({ code: 'UNSUPPORTED' });
    expect(chatsOf(server)).toEqual([]);
  });
});

describe('envoi, réponse et traces', () => {
  it('réponse lue : sources vérifiées par référence exacte, clé proposals ignorée, trace sans contenu', async () => {
    const c = await connect(server.base.openai);
    const { a1 } = await seed();
    const question = 'Question témoin 4455 sur les échéances ?';
    const { result } = await askAll(askInput(c.id, question));
    expect(result.error).toBeNull();
    expect(result.answer!.text).toContain('Réponse de test');
    expect(result.answer!.sources).toEqual([
      { ref: 'A-1', verified: true, itemId: a1.id },
      { ref: 'A-12', verified: false, itemId: null },
      { ref: 'Z-99', verified: false, itemId: null },
    ]);
    expect(result.answer!.notices).toContain('Une source citée montre d’où vient l’information, pas qu’elle est exacte.');
    expect(result.run).toMatchObject({ assistant: 'project', task: 'project.question', projectId, configId: c.id, outcome: 'answered', errorKind: null, counts: { warnings: 0, proposals: 0 } });
    expect(await app.call('proposals.list', { projectId })).toEqual([]);
    expect(await app.call('providers.runs', { projectId })).toEqual([]);
    const runs = await app.call('providers.askRuns', { projectId });
    expect(runs.map((r) => r.id)).toEqual([result.run.id]);
    // Ni la question, ni la réponse, ni les titres, ni la proposition ignorée, ni la clé : nulle part.
    expect(JSON.stringify(runs)).not.toMatch(/Question témoin|Réponse de test|Action visible|A-1/);
    expect(leaksInWorkspace([question, 'Réponse de test', 'Proposition à ignorer 9911', KEY])).toEqual([]);
    const row = app.requireSession().db.get<Record<string, unknown>>('SELECT * FROM provider_runs WHERE id = ?', result.run.id)!;
    expect(row).toMatchObject({ task: 'project.question', assistant: 'project', outcome: 'answered', error: null, proposal_ids: '[]' });
  });

  it('objet modifié entre l’aperçu et l’envoi : CONFLICT, rien n’est envoyé', async () => {
    const c = await connect(server.base.openai);
    const { a1 } = await seed();
    const input = askInput(c.id);
    const preview = await app.call('providers.askPreview', input);
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Action retitrée après l’aperçu' });
    const err = await rejected(app.call('providers.ask', { ...input, fingerprint: preview.fingerprint }));
    expect(err.code).toBe('CONFLICT');
    expect(chatsOf(server)).toEqual([]);
    // Empreinte inconnue (aperçu jamais fait) : même refus.
    expect((await rejected(app.call('providers.ask', { ...input, fingerprint: 'f'.repeat(64) }))).code).toBe('CONFLICT');
    expect(chatsOf(server)).toEqual([]);
  });

  it('A12 : deux envois simultanés de la même demande — un seul part, l’autre est refusé', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const input = askInput(c.id);
    const preview = await app.call('providers.askPreview', input);
    server.set({ mode: 'delay', delayMs: 400 });
    const [one, two] = await Promise.allSettled([app.call('providers.ask', { ...input, fingerprint: preview.fingerprint }), app.call('providers.ask', { ...input, fingerprint: preview.fingerprint })]);
    const outcomes = [one, two];
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    const refused = outcomes.find((o) => o.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason.message).toBe(IN_FLIGHT);
    expect(chatsOf(server)).toHaveLength(1);
    expect(app.requireSession().db.all('SELECT id FROM provider_runs WHERE task IS NOT NULL')).toHaveLength(1);
  });

  it('une demande terminée libère la suivante (nouvel aperçu, nouvel envoi)', async () => {
    const c = await connect(server.base.openai);
    await seed();
    await askAll(askInput(c.id));
    await askAll(askInput(c.id));
    expect(chatsOf(server)).toHaveLength(2);
  });

  it('connexion désactivée pendant l’envoi : trace seule, réponse non gardée', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const input = askInput(c.id);
    const preview = await app.call('providers.askPreview', input);
    server.set({ mode: 'delay', delayMs: 400 });
    const pending = app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    await waitFor(() => chatsOf(server).length === 1);
    await app.call('providers.disable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev });
    const result = await pending;
    expect(result.answer).toBeNull();
    expect(result.run.outcome).toBe('failed');
    expect(result.error).toBeTruthy();
    expect(leaksInWorkspace(['Réponse de test'])).toEqual([]);
    expect(JSON.stringify(await app.call('providers.askRuns', {}))).not.toContain('Réponse de test');
  });

  it('accord retiré pendant l’envoi : trace seule, réponse non gardée', async () => {
    const c = await connect(server.base.openai, ['project', 'meeting-actions']);
    await seed();
    const input = askInput(c.id);
    const preview = await app.call('providers.askPreview', input);
    server.set({ mode: 'delay', delayMs: 400 });
    const pending = app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
    await waitFor(() => chatsOf(server).length === 1);
    await app.call('providers.disable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev });
    const current = await app.call('providers.get', { id: c.id });
    await app.call('providers.enable', { id: c.id, rev: current.rev, consent: true, assistants: ['meeting-actions'] });
    const result = await pending;
    expect(result.answer).toBeNull();
    expect(result.run.outcome).toBe('failed');
    expect(leaksInWorkspace(['Réponse de test'])).toEqual([]);
  });

  it('serveur qui répond 400 en recopiant le texte : présent dans la réponse de l’appel, absent de toute trace', async () => {
    echo.set({ mode: 'echo-text-ok' });
    const c = await connect(echo.base.openai);
    echo.set({ mode: 'echo-text' });
    await seed();
    const question = 'Question recopiée témoin 7731 ?';
    const { result } = await askAll(askInput(c.id, question));
    expect(result.run.outcome).toBe('failed');
    // Le fournisseur recopie le début du texte envoyé (le message est borné) : rendu à l'appelant seul, jamais gardé.
    const echoed = 'texte reçu : Réponds à la question à partir des seules données';
    expect(result.error).toContain(echoed);
    expect(result.answer).toBeNull();
    const witnesses = ['Réponds à la question à partir des seules données', 'Question recopiée témoin 7731', 'Action visible alpha', 'Action de Zoé', KEY];
    // Les titres vivent légitimement dans `items` et ses événements : ils sont cherchés dans les traces de demande seulement.
    expect(leaksInWorkspace(witnesses.filter((w) => !w.startsWith('Action')))).toEqual([]);
    expect(JSON.stringify(app.requireSession().db.all('SELECT * FROM provider_runs'))).not.toMatch(/Action visible alpha|Action de Zoé/);
    const history = (await app.call('history.list', { limit: 1000 })).filter((e) => e.entityKind === 'provider_run');
    expect(history).toHaveLength(1);
    const runs = JSON.stringify(await app.call('providers.askRuns', { projectId }));
    for (const w of witnesses) {
      expect(JSON.stringify(history), w).not.toContain(w);
      expect(runs, w).not.toContain(w);
    }
    // Second compte (équipe) : même absence dans les traces qu'il lit.
    const { member, as } = await team();
    const lia = (await member('Lia', [cap('projects.get'), READ_ALL, ...ASK_CAPS])).acc;
    await as(lia.id);
    const seen = JSON.stringify(await app.call('providers.askRuns', { projectId }));
    expect(JSON.parse(seen)).toHaveLength(1);
    for (const w of witnesses) expect(seen, w).not.toContain(w);
  });

  it('serveur qui recopie la clé entière : jamais dans le résultat, les traces ni les tables ; en-tête reçu par ce seul serveur', async () => {
    echo.set({ mode: 'echo-text-ok' });
    const c = await connect(echo.base.openai);
    await seed();
    echo.set({ mode: 'echo-key' });
    const { preview, result } = await askAll(askInput(c.id));
    const fragments = [KEY, Buffer.from(KEY).toString('base64'), Buffer.from(KEY).toString('hex')];
    for (const f of fragments) {
      expect(JSON.stringify(preview)).not.toContain(f);
      expect(JSON.stringify(result)).not.toContain(f);
    }
    expect(leaksInWorkspace(fragments)).toEqual([]);
    expect(String(chatsOf(echo).at(-1)!.headers.authorization)).toBe(`Bearer ${KEY}`);
    expect(chatsOf(server)).toEqual([]);
    // Réussite : même absence.
    const ok = await connect(server.base.openai);
    const { preview: p2, result: r2 } = await askAll(askInput(ok.id));
    expect(JSON.stringify([p2, r2])).not.toContain(KEY);
    expect(leaksInWorkspace([KEY])).toEqual([]);
  });
});

describe('étendue des lectures et droits (mode équipe)', () => {
  it('équipe sans compte choisi : message exact, ni lecture ni requête (service) ; refus du répartiteur (API)', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const fake = new AskService({} as never, new Proxy({}, { get: () => { throw new Error('registre appelé'); } }) as unknown as RunLedger, (async (method: string) => {
      if (method === 'access.status') return { team: true, currentAccount: null };
      throw new Error(`lecture inattendue : ${method}`);
    }) as never);
    expect(await rejected(fake.askPreview(askInput(c.id)))).toMatchObject({ message: PICK_ACCOUNT });
    expect(await rejected(fake.ask({ ...askInput(c.id), fingerprint: 'f'.repeat(64) }))).toMatchObject({ message: PICK_ACCOUNT });
    const { owner } = await team();
    await app.call('access.leaveAccount');
    expect((await rejected(app.call('providers.askPreview', askInput(c.id)))).code).toBe('FORBIDDEN');
    expect(owner.id).toBeTruthy();
    expect(chatsOf(server)).toEqual([]);
  });

  it('compte sans projects.get : message exact au service, aucune requête', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const { member, as } = await team();
    const noe = (await member('Noé', [...ASK_CAPS, { grant: READ, scope: { kind: 'type', typeKey: 'decision' } }])).acc;
    await as(noe.id);
    expect(await rejected(app.call('providers.askPreview', askInput(c.id)))).toMatchObject({ message: WHOLE_PROJECT });
    expect(await rejected(app.call('providers.ask', { ...askInput(c.id), fingerprint: 'f'.repeat(64) }))).toMatchObject({ message: WHOLE_PROJECT });
    expect(chatsOf(server)).toEqual([]);
  });

  it('compte de portée partielle (lecture d’un type, d’un objet) : message exact, aucune requête ; par le répartiteur, refus sans requête', async () => {
    const c = await connect(server.base.openai);
    const { a1 } = await seed();
    const { member, as } = await team();
    const object = (await member('Léa', [...ASK_CAPS, { grant: READ, scope: { kind: 'object', objectId: a1.id } }])).acc;
    await as(object.id);
    expect(await rejected(app.call('providers.askPreview', askInput(c.id)))).toMatchObject({ message: WHOLE_PROJECT });
    expect(chatsOf(server)).toEqual([]);
    // Droits d'IA limités à un type : refus du répartiteur, sans requête.
    const rui = (await member('Rui', [{ grant: { kind: 'capability', method: 'providers.askPreview' }, scope: { kind: 'type', typeKey: 'action' } }, { grant: READ, scope: { kind: 'type', typeKey: 'action' } }])).acc;
    await as(rui.id);
    expect((await rejected(app.call('providers.askPreview', askInput(c.id)))).code).toBe('FORBIDDEN');
    expect(chatsOf(server)).toEqual([]);
  });

  it('compte qui lit « action » mais pas « décision » : interroge, « décision » nommée sans référence ni nombre', async () => {
    const c = await connect(server.base.openai);
    const { d1 } = await seed();
    const { member, as } = await team();
    const pia = (await member('Pia', [cap('projects.get'), ...ASK_CAPS, { grant: READ, scope: { kind: 'type', typeKey: 'action' } }])).acc;
    await as(pia.id);
    const { preview } = await askAll(askInput(c.id, 'Que reste-t-il ?', ['action', 'decision']));
    expect(preview.sent).toEqual([{ label: 'Action', count: 2 }]);
    expect(preview.notSent).toEqual([{ label: 'Décision', reason: 'unreadable', count: null }]);
    const body = chatsOf(server).at(-1)!.body;
    expect(body).toBe(preview.request.body);
    expect(body).toContain('Action visible alpha');
    expect(body).not.toContain('Décision confidentielle X');
    expect(body).not.toContain(d1.ref);
    expect(JSON.stringify(preview.notSent)).not.toMatch(/\d/);
  });

  it('compte sous « @moi » : types « non lisibles en entier », rien envoyé ; recherche brute des titres', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const { member, as, owner } = await team();
    const mia = (await member('Mia', [cap('projects.get'), ...ASK_CAPS, { grant: READ, scope: WS, rule: MINE }])).acc;
    await as(mia.id);
    const input = askInput(c.id, 'Que reste-t-il ?', ['action', 'decision']);
    const { preview, result } = await askAll(input);
    expect(preview.sent).toEqual([]);
    expect(preview.notSent).toEqual([
      { label: 'Action', reason: 'unreadable', count: null },
      { label: 'Décision', reason: 'unreadable', count: null },
    ]);
    expect(result.answer!.text).toContain('contexte partiel');
    const body = chatsOf(server).at(-1)!.body;
    for (const title of ['Action visible alpha', 'Action de Zoé', 'Décision confidentielle X']) expect(body, title).not.toContain(title);
    // Contrôle positif : un compte qui lit tout reçoit ces titres.
    await as(owner.id);
    await askAll(input);
    const full = chatsOf(server).at(-1)!.body;
    for (const title of ['Action visible alpha', 'Action de Zoé', 'Décision confidentielle X']) expect(full, title).toContain(title);
  });

  it('projet en copie partielle : refus avec le message exact, aucune requête', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const real = app.requireSession();
    const call = (async (method: string, params: unknown) => {
      if (method === 'projects.get') return { project: { id: projectId, name: 'Copie', currentPhase: null, copy: true }, method: { definition: { objectTypes: [], workflows: [], phases: [] } } };
      return (app.call as (m: string, p: unknown) => Promise<unknown>)(method, params);
    }) as never;
    const ledger = real.service<{ runLedger(): RunLedger }>('providers', () => { throw new Error('service absent'); }).runLedger();
    const copy = new AskService(real, ledger, call);
    expect(await rejected(copy.askPreview(askInput(c.id)))).toMatchObject({ message: WHOLE_PROJECT });
    expect(await rejected(copy.ask({ ...askInput(c.id), fingerprint: 'f'.repeat(64) }))).toMatchObject({ message: WHOLE_PROJECT });
    expect(chatsOf(server)).toEqual([]);
  });

  it('A5 : au-delà des bornes, la plus grande liste est exclue en entier (type et nombre), jamais coupée', async () => {
    const c = await connect(server.base.openai);
    const long = 'x'.repeat(480);
    for (let i = 0; i < 130; i++) await app.call('items.create', { projectId, typeKey: 'action', title: `${long} ${i}` });
    await app.call('items.create', { projectId, typeKey: 'decision', title: 'Décision gardée petite' });
    const { preview, result } = await askAll(askInput(c.id, 'Point ?', ['action', 'decision']));
    expect(preview.sent).toEqual([{ label: 'Décision', count: 1 }]);
    expect(preview.notSent).toEqual([{ label: 'Action', reason: 'limit', count: 130 }]);
    expect(preview.request.body).not.toContain(long);
    expect(result.answer!.text).toContain('Réponse fondée sur un contexte partiel');
  }, 120_000);
});

describe('portée d’askRuns', () => {
  it('sans projet : projets lus en entier, relu à chaque appel (retrait puis retour du droit) ; second compte sans contenu', async () => {
    const c = await connect(server.base.openai);
    await seed();
    const beta = (await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' })).id;
    await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Action bêta secrète' });
    const { member, as, owner } = await team();
    const bob = await member('Bob', [cap('providers.askRuns')]);
    const reader = await app.call('access.createRole', { name: 'Lecture de projet', permissions: [cap('projects.get'), READ_ALL] });
    await app.call('access.assign', { accountId: bob.acc.id, roleId: reader.id, scope: { kind: 'project', projectId } });
    const bobBeta = await app.call('access.assign', { accountId: bob.acc.id, roleId: reader.id, scope: { kind: 'project', projectId: beta } });
    await as(owner.id);
    const first = await app.call('providers.ask', { ...askInput(c.id, 'Question alpha 5521'), fingerprint: (await app.call('providers.askPreview', askInput(c.id, 'Question alpha 5521'))).fingerprint });
    const betaInput = { ...askInput(c.id, 'Question bêta 5522'), projectId: beta };
    const second = await app.call('providers.ask', { ...betaInput, fingerprint: (await app.call('providers.askPreview', betaInput)).fingerprint });
    await as(bob.acc.id);
    expect((await app.call('providers.askRuns', {})).map((r) => r.id).sort()).toEqual([first.run.id, second.run.id].sort());
    expect((await app.call('providers.askRuns', { projectId: beta })).map((r) => r.id)).toEqual([second.run.id]);
    expect(JSON.stringify(await app.call('providers.askRuns', {}))).not.toMatch(/Question alpha|Question bêta|Action bêta secrète|Réponse de test/);
    await as(owner.id);
    await app.call('access.unassign', { id: bobBeta.id });
    await as(bob.acc.id);
    expect((await app.call('providers.askRuns', {})).map((r) => r.id)).toEqual([first.run.id]);
    expect((await rejected(app.call('providers.askRuns', { projectId: beta }))).code).toBe('FORBIDDEN');
    await as(owner.id);
    await app.call('access.assign', { accountId: bob.acc.id, roleId: reader.id, scope: { kind: 'project', projectId: beta } });
    await as(bob.acc.id);
    expect((await app.call('providers.askRuns', {})).map((r) => r.id).sort()).toEqual([first.run.id, second.run.id].sort());
  });
});


async function waitFor(condition: () => boolean, ms = 5000) {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error('Condition non atteinte à temps.');
    await new Promise((r) => setTimeout(r, 10));
  }
}
