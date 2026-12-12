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
import { SqliteDb } from '../../src/backend/db/sqlite';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { type TestEnv } from '../helpers/backend';

const TABLE = 'workcal_leave_requests';
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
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
