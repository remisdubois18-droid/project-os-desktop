/** F1B étape 2 — la migration projectfile.0002_project_signers : additive, contrainte, propre au poste. */
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { projectfileMigrations } from '../../src/backend/modules/projectfile/migrations';
import { projectfileModule } from '../../src/backend/modules/projectfile';

const m2 = projectfileMigrations.find((m) => m.id === 'projectfile.0002_project_signers')!;
const FP = 'ab'.repeat(32);
const KEY = 'A'.repeat(59) + '=';

describe('F1B — migration projectfile.0002_project_signers', () => {
  it('existe après la 0001, que la 0002 ne touche pas', () => {
    expect(projectfileMigrations.map((m) => m.id)).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    expect(m2.description.length).toBeGreaterThan(20);
  });
  it('est additive : ne crée que project_signers (et son unicité), aucune table existante n’est modifiée', () => {
    const db = new SqliteDb(':memory:');
    db.exec("CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT); INSERT INTO projects VALUES ('p', 'Projet');");
    projectfileMigrations[0]!.up(db);
    const before = db.all<{ name: string; sql: string }>('SELECT name, sql FROM sqlite_master ORDER BY name');
    m2.up(db);
    const after = db.all<{ name: string; sql: string }>('SELECT name, sql FROM sqlite_master ORDER BY name');
    const added = after.filter((a) => !before.some((b) => b.name === a.name)).map((a) => a.name);
    expect(added.sort()).toEqual(['project_signers', 'sqlite_autoindex_project_signers_1', 'sqlite_autoindex_project_signers_2'].sort());
    for (const b of before) expect(after.find((a) => a.name === b.name)!.sql).toBe(b.sql);
    expect(db.all('SELECT * FROM projects')).toEqual([{ id: 'p', name: 'Projet' }]);
  });
  const ready = (): SqliteDb => {
    const db = new SqliteDb(':memory:');
    m2.up(db);
    return db;
  };
  const insert = (db: SqliteDb, over: Record<string, unknown> = {}) => {
    const r = { id: 'i1', fingerprint: FP, public_key: KEY, label: 'Paul', recognized_at: '2026-11-01T00:00:00.000Z', retired_at: null, retired_reason: null, ...over };
    db.run(`INSERT INTO project_signers (${Object.keys(r).join(',')}) VALUES (${Object.keys(r).map(() => '?').join(',')})`, ...(Object.values(r) as never[]));
  };
  it('accepte une ligne juste et refuse chaque valeur forgée', () => {
    const db = ready();
    insert(db);
    for (const bad of [
      { id: 'i2', fingerprint: 'AB'.repeat(32) },
      { id: 'i2', fingerprint: 'ab'.repeat(31) },
      { id: 'i2', fingerprint: `${'ab'.repeat(31)}zz` },
      { id: 'i2', fingerprint: `${'ab'.repeat(31)}a'` },
      { id: 'i2', fingerprint: 'cd'.repeat(32), public_key: 'court' },
      { id: 'i2', fingerprint: 'cd'.repeat(32), label: '' },
      { id: 'i2', fingerprint: 'cd'.repeat(32), label: 'x'.repeat(321) },
      { id: 'i2', fingerprint: 'cd'.repeat(32), retired_reason: '' },
      { id: 'i2', fingerprint: 'cd'.repeat(32), recognized_at: null },
    ])
      expect(() => insert(db, bad), JSON.stringify(bad)).toThrow();
    // L'empreinte est unique : une seconde ligne pour la même personne est refusée.
    expect(() => insert(db, { id: 'i3' })).toThrow();
    expect(db.all('SELECT id FROM project_signers')).toHaveLength(1);
  });
  it('est une table du poste, jamais répliquée ; l’événement aussi', () => {
    expect(projectfileModule.replication?.stationTables).toContain('project_signers');
    expect(projectfileModule.replication?.stationEventKinds).toContain('project_signer_out');
  });
});
