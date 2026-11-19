/**
 * BAO-27 (D-259) — où vont les demandes d'absence hors de l'écran : jamais dans l'export JSON ni dans l'export anonymisé, jamais dans un fichier
 * de projet, jamais lues par un assistant ; la sauvegarde complète restaurée sur ce poste les rend.
 *
 * **L'essai « export » reste rouge tant que la table n'est pas ajoutée à `STATION_ONLY_TABLES` de `backup/export.ts` (zone SAV : demande écrite
 * dans la fiche du chantier). L'intégration est interdite tant qu'il n'est pas vert.**
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

const TABLE = 'workcal_leave_requests';
/** Dates que seules des demandes portent : l'une refusée, l'autre en attente. */
const REFUSED = '2031-08-18';
const PENDING = '2031-07-07';
const PASSWORD = 'mot-de-passe-d-essai-bao27';
const span = (d: string) => ({ from: d, to: d, part: 'day' as const });

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function teamWithRequests() {
  env = testEnv();
  const a = env.makeApp();
  const directory = join(env.workspacesDir, 'ws');
  await a.call('workspace.create', { directory, name: 'Équipe' });
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const marie = await a.call('access.createAccount', { name: 'Marie' });
  await a.call('access.selectAccount', { accountId: marie.id });
  await a.call('workcal.leaveRequest', span(PENDING));
  const refused = (await a.call('workcal.leaveRequest', span(REFUSED))).requests.find((r) => r.from === REFUSED)!;
  await a.call('access.selectAccount', { accountId: marc.id });
  await a.call('workcal.leaveDecide', { id: refused.id, rev: refused.rev, decision: 'refuse' });
  return { a, directory, marc, marie };
}
const rows = (a: BackendApp) => a.requireSession().db.all<{ from_day: string; status: string }>(`SELECT from_day, status FROM ${TABLE} ORDER BY from_day`);

describe('BAO-27 : export', () => {
  it('export JSON et export anonymisé : aucune demande (ni le nom de la table, ni une date de demande)', async () => {
    const w = await teamWithRequests();
    for (const [name, privacy] of [['complet', undefined], ['anonymise', { anonymizeOthers: true }]] as const) {
      const destination = join(env!.root, `export-${name}.json`);
      await w.a.call('backup.exportData', { destination, plain: true, ...(privacy ? { privacy } : {}) });
      const text = readFileSync(destination, 'utf8');
      expect(text.includes(TABLE), `${name} : nom de la table`).toBe(false);
      expect(text.includes(REFUSED), `${name} : date d’une demande refusée`).toBe(false);
      expect(text.includes(PENDING), `${name} : date d’une demande en attente`).toBe(false);
    }
  }, 120_000);

  it('la sauvegarde complète, restaurée sur ce poste, rend les demandes telles quelles', async () => {
    const w = await teamWithRequests();
    const before = rows(w.a);
    expect(before).toEqual([{ from_day: PENDING, status: 'pending' }, { from_day: REFUSED, status: 'refused' }]);
    const archive = join(env!.root, 'sauvegarde.posbackup');
    await w.a.call('backup.create', { destination: archive, password: PASSWORD });
    const copy = join(env!.root, 'restaure');
    await w.a.call('backup.restore', { path: archive, directory: copy, password: PASSWORD });
    w.a.dispose();
    const b = env!.makeApp({ settingsDir: join(env!.root, 'reglages-restaure') });
    await b.call('workspace.open', { directory: copy });
    expect(rows(b)).toEqual(before);
    await b.call('access.selectAccount', { accountId: w.marie.id });
    expect((await b.call('workcal.leaves')).requests.map((r) => [r.from, r.status, r.decidedByName]).sort()).toEqual([[PENDING, 'pending', null], [REFUSED, 'refused', 'Marc']]);
  }, 120_000);
});

describe('BAO-27 : fichier de projet et assistant', () => {
  it('la table est classée « propre au poste » : elle n’entre dans aucun fichier de projet ni prêt', () => {
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
      const { classes, unclassified } = classifyTables(BACKEND_MODULES, readSchema(db));
      expect(unclassified).toEqual([]);
      expect(classes.get(TABLE)?.kind).toBe('station');
    } finally {
      db.close();
    }
  });

  it('un seul service lit la table : aucun assistant, aucun fournisseur d’IA, aucun autre module ne la nomme ni n’appelle `workcal.leave*`', () => {
    const src = join(__dirname, '../../src');
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx|mts|js|mjs|sql|json)$/.test(name) && /workcal_leave|workcal\.leave|LEAVE_REQUESTS_TABLE|LeaveService/.test(readFileSync(path, 'utf8'))) hits.push(path.slice(src.length + 1).replace(/\\/g, '/'));
      }
    };
    walk(src);
    const allowed = [
      /^backend\/modules\/workcal\/(leave|leave-migration|index|migrations)\.ts$/,
      /^core\/contracts\/api\/workcal\.ts$/,
      /^core\/access\/catalog\.ts$/,
      /^backend\/modules\/sync\/recovery-fields\.ts$/,
      // Exclusion de l'export (zone SAV), quand elle sera versée.
      /^backend\/modules\/backup\/export\.ts$/,
      /^renderer\/features\/workdays\/leave\//,
    ];
    expect(hits.filter((h) => !allowed.some((a) => a.test(h)))).toEqual([]);
    // En particulier : rien dans l'assistant, les fournisseurs d'IA, la recherche ni le fichier du projet.
    expect(hits.filter((h) => /provider|assistant|search|projectfile|anonymi/i.test(h))).toEqual([]);
  });
});
