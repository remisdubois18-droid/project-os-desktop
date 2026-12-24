/**
 * AP-FIN-B2 (UC-41 ; D10 d'AP-T15, D-255) — la trace d'un envoi réussi de l'assistant Projet nomme les **classes** de
 * données parties (`AskRun.classes`, colonne `provider_runs.classes` ajoutée par `providers.0008_runs_classes`) : des clés
 * de classe seulement, jamais une valeur. `[]` : envoi du minimum seul ; `null` : sans objet (Administration, échec, trace
 * d'avant la migration). Prouvé contre un serveur simulé local (aucun réseau extérieur, aucune clé réelle).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { migrate } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-APFINB2-QXZW-0042';
/** Montant témoin : une valeur que rien d'autre dans l'espace ne porte. */
const AMOUNT = 736251;
const REPLY = JSON.stringify({ answer: 'Réponse de test : voir A-1.', sources: ['A-1'] });
const ADMIN_REPLY = JSON.stringify({ answer: 'Réponse Administration : voir builtin.simple.', sources: ['builtin.simple'] });
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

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
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
const db = () => app.requireSession().db;

async function connect(assistants: string[]) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}

async function seed() {
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Action alpha', fields: { echeance: '2026-12-05' } });
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: AMOUNT, categorie: 'materiel' } });
}

const projectInput = (configId: string): AskInput & { assistant: 'project' } => ({
  configId,
  assistant: 'project',
  task: 'project.question',
  projectId,
  perimeter: { typeKeys: ['action', 'ligne_budgetaire'] },
  question: 'Où en est le projet ?',
});
const adminInput = (configId: string): AskInput & { assistant: 'administration' } => ({ configId, assistant: 'administration', task: 'admin.question', question: 'Quels états a le type « action » ?' });

async function askAll(input: AskInput) {
  const preview = await app.call('providers.askPreview', input);
  return app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
}

/** « Montants » cochée par l'administrateur et acceptée pour la connexion. */
async function allowAmounts(configId: string) {
  await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
  await app.call('assistantSettings.acceptDataClasses', { configId, classes: ['project.amounts'], consent: true });
}

/** Valeur brute de la colonne `classes` d'une trace. */
const storedClasses = (id: string) => db().get<{ classes: string | null }>('SELECT classes FROM provider_runs WHERE id = ?', id)!.classes;

/**
 * Cellules (table, ligne, colonne) de toute la base qui contiennent `fragment`, recherche brute sur le texte de chaque
 * valeur **après retrait des UUID** (un identifiant aléatoire qui contiendrait les chiffres du témoin ne compte pas).
 */
function cellsWith(fragment: string): string[] {
  const out: string[] = [];
  for (const { name } of db().all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
    for (const [i, row] of db().all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`).entries()) {
      const key = typeof row.id === 'string' ? row.id : `#${i}`;
      for (const [column, value] of Object.entries(row)) {
        const text = (typeof value === 'string' ? value : JSON.stringify(value ?? null)).replace(UUID, '');
        if (text.includes(fragment)) out.push(`${name}.${column} [${key}]`);
      }
    }
  }
  return out.sort();
}

describe('aperçu : classes du réglage jointes à la demande', () => {
  const portfolioInput = (configId: string): AskInput => ({ configId, assistant: 'portfolio', task: 'portfolio.question', question: 'Où en sont les projets ?' });
  it('l’aperçu nomme les classes de cet assistant, et suit le réglage d’une question à la suivante', async () => {
    const c = await connect(['project', 'portfolio', 'administration']);
    await seed();
    const classesOf = async (input: AskInput) => (await app.call('providers.askPreview', input)).classes;
    expect(await classesOf(projectInput(c.id))).toEqual([]);
    const all = ['project.long-text', 'project.people', 'project.amounts'] as const;
    await app.call('assistantSettings.setDataClasses', { classes: [...all] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: [...all], consent: true });
    expect(await classesOf(projectInput(c.id))).toEqual(all);
    // Aucun champ « personne » ne part de « Tous les projets » ; l'Administration ne suit pas ce réglage.
    expect(await classesOf(portfolioInput(c.id))).toEqual(['project.long-text', 'project.amounts']);
    expect(await classesOf(adminInput(c.id))).toEqual([]);
  });
});

describe('AP-FIN-B2 : classes nommées dans la trace d’un envoi réussi', () => {
  it('« Montants » cochée : la trace rend ["project.amounts"] (réponse de l’appel, providers.askRuns, colonne gardée)', async () => {
    const c = await connect(['project']);
    await seed();
    await allowAmounts(c.id);
    const result = await askAll(projectInput(c.id));
    expect(result.run.outcome).toBe('answered');
    expect(chats().at(-1)!.body).toContain(String(AMOUNT));
    expect(result.run.classes).toEqual(['project.amounts']);
    const runs = await app.call('providers.askRuns', { projectId });
    expect(runs.find((r) => r.id === result.run.id)!.classes).toEqual(['project.amounts']);
    expect(storedClasses(result.run.id)).toBe('["project.amounts"]');
  });

  it('sans classe cochée : la trace rend [] (minimum seul)', async () => {
    const c = await connect(['project']);
    await seed();
    const result = await askAll(projectInput(c.id));
    expect(result.run.outcome).toBe('answered');
    expect(result.run.classes).toEqual([]);
    expect((await app.call('providers.askRuns', { projectId }))[0]!.classes).toEqual([]);
    expect(storedClasses(result.run.id)).toBe('[]');
  });

  it('Administration : classes null (aucune classe de projet), même si « Montants » est cochée', async () => {
    server.set({ reply: () => ADMIN_REPLY });
    const c = await connect(['administration', 'project']);
    await allowAmounts(c.id);
    const result = await askAll(adminInput(c.id));
    expect(result.run.outcome).toBe('answered');
    expect(result.run.classes).toBeNull();
    expect((await app.call('providers.askRuns', { assistant: 'administration' }))[0]!.classes).toBeNull();
    expect(storedClasses(result.run.id)).toBeNull();
  });

  it('échec d’un envoi de l’assistant Projet : classes null (seule la trace d’un envoi réussi les nomme)', async () => {
    const c = await connect(['project']);
    await seed();
    await allowAmounts(c.id);
    server.set({ mode: 'server-error' });
    const result = await askAll(projectInput(c.id));
    expect(result.run.outcome).toBe('failed');
    expect(result.run.classes).toBeNull();
    expect(storedClasses(result.run.id)).toBeNull();
  });

  it('montant témoin envoyé : aucune nouvelle cellule de la base ne le contient (recherche brute, UUID retirés)', async () => {
    const c = await connect(['project']);
    await seed();
    await allowAmounts(c.id);
    const before = cellsWith(String(AMOUNT));
    // Le témoin est bien dans la donnée du projet (sinon la recherche ne prouverait rien).
    expect(before.some((cell) => cell.startsWith('items.'))).toBe(true);
    const result = await askAll(projectInput(c.id));
    expect(result.run.outcome).toBe('answered');
    expect(chats().at(-1)!.body).toContain(String(AMOUNT));
    expect(result.run.classes).toEqual(['project.amounts']);
    expect(cellsWith(String(AMOUNT))).toEqual(before);
    const row = db().get<Record<string, unknown>>('SELECT * FROM provider_runs WHERE id = ?', result.run.id)!;
    expect(JSON.stringify(row).replace(UUID, '')).not.toContain(String(AMOUNT));
    expect(JSON.stringify(result.run)).not.toContain(String(AMOUNT));
  });

  it('valeur inattendue dans la colonne (écrite hors de Project OS) : null (« on ne sait pas »), jamais la valeur ni une liste réduite', async () => {
    const c = await connect(['project']);
    await seed();
    const result = await askAll(projectInput(c.id));
    const classesOf = async () => (await app.call('providers.askRuns', { projectId }))[0]!.classes;
    db().run('UPDATE provider_runs SET classes = ? WHERE id = ?', JSON.stringify(['project.amounts', 'project.people', 'project.amounts']), result.run.id);
    expect(await classesOf()).toEqual(['project.people', 'project.amounts']);
    for (const odd of [JSON.stringify(['project.amounts', 'valeur 736251']), JSON.stringify(['project.amounts', 42]), JSON.stringify({ k: 'project.amounts' }), '{pas du json']) {
      db().run('UPDATE provider_runs SET classes = ? WHERE id = ?', odd, result.run.id);
      const runs = await app.call('providers.askRuns', { projectId });
      expect(runs[0]!.classes, odd).toBeNull();
      expect(JSON.stringify(runs), odd).not.toContain('736251');
    }
  });
});

describe('migration providers.0008_runs_classes : une base d’avant reste lisible', () => {
  const AT = '2026-10-01T00:00:00Z';
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const modules = (upTo?: number) =>
    BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.id === 'providers' && upTo !== undefined ? (m.migrations ?? []).slice(0, upTo) : (m.migrations ?? []) }));

  it('0008 suit 0007, ajoute une colonne vide ; les traces existantes restent identiques, classes null', () => {
    const ids = BACKEND_MODULES.find((m) => m.id === 'providers')!.migrations!.map((m) => m.id);
    expect(ids.indexOf('providers.0008_runs_classes')).toBe(ids.indexOf('providers.0007_formula_runs') + 1);
    const dir = mkdtempSync(join(tmpdir(), 'pos-providers-0008-'));
    dirs.push(dir);
    const legacy = new SqliteDb(join(dir, 'workspace.sqlite'));
    try {
      migrate(legacy, modules(7), '0.0.0-test', AT);
      legacy.run(`INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by) VALUES ('m', '1', 'published', 'builtin', 'M', '', '{}', 'x', ?, 'u')`, AT);
      legacy.run(`INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES ('pa', 'A', 'm', '1', 'active', ?, 'u', ?, 'u')`, AT, AT);
      legacy.run(
        `INSERT INTO provider_configs (id, provider_id, label, base_url, model, options, enabled, consent, rev, created_at, created_by, updated_at, updated_by) VALUES ('c1', 'openai', 'Ma connexion', 'https://api.exemple', 'm', '{}', 1, NULL, 1, ?, 'u', ?, 'u')`,
        AT,
        AT,
      );
      legacy.run(
        `INSERT INTO provider_runs (id, config_id, project_id, assistant, task, account_id, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage)
         VALUES ('r1', 'c1', 'pa', 'project', 'project.question', NULL, ?, 'Alix', 'hors du poste', 'm', 10, ?, 'answered', NULL, NULL, '[]', '[]', NULL)`,
        AT,
        'd'.repeat(64),
      );
      const before = legacy.all<Record<string, unknown>>('SELECT * FROM provider_runs ORDER BY id');
      // Jusqu'à 0009 : 0010 (D-460) retire ensuite `account_id`, éprouvé dans `d460-colonnes-compte.test.ts`.
      expect(migrate(legacy, modules(9), '0.0.0-test', AT)).toEqual(['providers.0008_runs_classes', 'providers.0009_verifications']);
      const after = legacy.all<Record<string, unknown>>('SELECT * FROM provider_runs AS apres ORDER BY id');
      expect(after).toHaveLength(1);
      const { classes, ...rest } = after[0]!;
      expect(rest).toEqual(before[0]);
      expect(classes).toBeNull();
      const col = legacy.all<{ name: string; notnull: number; dflt_value: unknown }>(`SELECT name, "notnull", dflt_value FROM pragma_table_info('provider_runs') WHERE name = 'classes'`);
      expect(col).toEqual([{ name: 'classes', notnull: 0, dflt_value: null }]);
    } finally {
      legacy.close();
    }
  });

  it('trace sans classes (écrite avant la migration) : providers.askRuns la rend avec classes null', async () => {
    const c = await connect(['project']);
    await seed();
    const result = await askAll(projectInput(c.id));
    db().run('UPDATE provider_runs SET classes = NULL WHERE id = ?', result.run.id);
    const runs = await app.call('providers.askRuns', { projectId });
    expect(runs.map((r) => [r.id, r.classes])).toEqual([[result.run.id, null]]);
  });
});
