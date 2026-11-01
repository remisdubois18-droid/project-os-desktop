import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { projectfileMigrations } from '../../src/backend/modules/projectfile/migrations';

describe('F3 : la migration projectfile.0001_project_relays', () => {
  it('est la première des deux migrations du module (F1B ajoute projectfile.0002_project_signers), avec un identifiant du module', () => {
    expect(projectfileMigrations.map((m) => m.id)).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    expect(projectfileMigrations[0]!.description.length).toBeGreaterThan(20);
  });
  it('ne crée que project_relays et ses index, et ne touche aucune table existante (additive)', () => {
    const db = new SqliteDb(':memory:');
    db.exec("CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT); INSERT INTO projects VALUES ('p', 'Projet');");
    const before = db.all<{ name: string }>('SELECT name FROM sqlite_master ORDER BY name');
    projectfileMigrations[0]!.up(db);
    const after = db.all<{ name: string }>('SELECT name FROM sqlite_master ORDER BY name');
    const added = after.filter((a) => !before.some((b) => b.name === a.name)).map((a) => a.name);
    expect(added.sort()).toEqual(['project_relays', 'project_relays_offer', 'project_relays_one_open', 'project_relays_project', 'sqlite_autoindex_project_relays_1'].sort());
    expect(db.all('SELECT * FROM projects')).toEqual([{ id: 'p', name: 'Projet' }]);
  });
});
