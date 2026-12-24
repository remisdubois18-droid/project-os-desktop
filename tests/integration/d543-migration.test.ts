/**
 * D-543 — `portfolio.0009` refait quatre tables sans clé étrangère vers `projects`. Un espace d'avant, avec ses demandes, ses notes, ses décisions et ses
 * arbitrages, se rouvre à l'identique, dans le même ordre, avec les mêmes protections ; un projet absent de l'ordinateur peut ensuite y être cité.
 */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

const NOUVELLE = 'portfolio.0009_projets_absents';
const TABLES = ['portfolio_requests', 'portfolio_request_scores', 'portfolio_request_decisions', 'portfolio_arbitrations', 'portfolio_arbitration_projects', 'portfolio_programs', 'portfolio_selections'];
const contenu = (s: WorkspaceSession) => Object.fromEntries(TABLES.map((t) => [t, s.db.all(`SELECT * FROM ${t} ORDER BY rowid`)]));
/** Index et déclencheurs, et colonnes avec leurs valeurs par défaut. */
const structure = (s: WorkspaceSession) => ({
  objets: s.db.all<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type IN ('index', 'trigger') AND sql IS NOT NULL AND tbl_name IN (${TABLES.map((t) => `'${t}'`).join()}) ORDER BY name`).map((r) => r.sql.replace(/\s+/g, ' ')),
  colonnes: TABLES.map((t) => s.db.all(`SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info('${t}')`)),
  liens: TABLES.map((t) => s.db.all<{ table: string; from: string }>(`SELECT "table", "from" FROM pragma_foreign_key_list('${t}') ORDER BY 1, 2`).filter((r) => r.table !== 'projects')),
});

it('un espace d’avant garde ses lignes et ses protections, et peut citer un projet absent', async () => {
  env = testEnv();
  const avant = env.makeApp({ modules: BACKEND_MODULES.map((m) => (m.id === 'portfolio' ? { ...m, migrations: m.migrations.filter((x) => x.id !== NOUVELLE) } : m)) });
  const directory = join(env.workspacesDir, 'espace');
  await avant.call('workspace.create', { directory, name: 'Espace' });
  const { id: projectId } = await avant.call('projects.create', { name: 'Site public', methodKey: 'builtin.simple' });
  const critere = await avant.call('portfolio.saveCriterion', { name: 'Valeur', weight: 2, direction: 'higher_better', position: 0 });
  const programme = await avant.call('portfolio.saveProgram', { name: 'Services', envelope: 1_000 });
  for (const title of ['Toiture', 'Gymnase', 'Cantine']) {
    const d = await avant.call('portfolio.createRequest', { title, cost: 12.5, programId: programme.id });
    const notee = await avant.call('portfolio.setRequestScore', { id: d.id, criterionId: critere.id, score: 4 });
    const decidee = await avant.call('portfolio.decideRequest', { id: d.id, rev: notee.rev, outcome: title === 'Cantine' ? 'postponed' : 'accepted', note: 'Vu.' });
    if (title === 'Gymnase') await avant.call('portfolio.convertRequest', { id: d.id, rev: decidee.rev, projectId });
  }
  await avant.call('portfolio.recordArbitration', { title: 'Budget', decidedOn: '2026-11-02', decision: 'On garde.', projects: [{ projectId, note: 'prioritaire' }] });
  const lignes = contenu(avant.requireSession());
  const forme = structure(avant.requireSession());
  const [demandes, arbitrages] = [await avant.call('portfolio.requests'), await avant.call('portfolio.arbitrations', {})];
  expect(avant.requireSession().db.get(`SELECT 1 AS x FROM _migrations WHERE id = '${NOUVELLE}'`)).toBeUndefined();
  avant.dispose();

  const app = env.makeApp();
  await app.call('workspace.open', { directory });
  const s = app.requireSession();
  expect(s.db.get(`SELECT 1 AS x FROM _migrations WHERE id = '${NOUVELLE}'`)).toBeDefined();
  expect(contenu(s)).toEqual(lignes);
  expect(structure(s)).toEqual(forme);
  expect(s.db.all('PRAGMA foreign_key_check')).toEqual([]);
  expect(s.db.all("SELECT name FROM sqlite_master WHERE name LIKE 'portfolio%_new' OR sql LIKE '%portfolio%\\_new%' ESCAPE '\\'")).toEqual([]);
  expect([await app.call('portfolio.requests'), await app.call('portfolio.arbitrations', {})]).toEqual([demandes, arbitrages]);

  for (const sql of ["UPDATE portfolio_request_decisions SET note = 'Autre'", 'DELETE FROM portfolio_request_decisions', "UPDATE portfolio_arbitration_projects SET note = 'Autre'", 'DELETE FROM portfolio_arbitration_projects']) expect(() => s.db.run(sql), sql).toThrow(/IMMUTABLE/);
  const { id: arbitrage } = arbitrages[0]!;
  s.db.run("INSERT INTO portfolio_arbitration_projects (arbitration_id, project_id, position) VALUES (?, 'ailleurs', 1)", arbitrage);
  expect((await app.call('portfolio.arbitrations', {}))[0]!.projects.map((p) => p.here)).toEqual([true, false]);
  expect(() => s.db.run("INSERT INTO portfolio_arbitration_projects (arbitration_id, project_id, position) VALUES ('inconnu', 'ailleurs', 1)")).toThrow(/FOREIGN KEY/);
});
