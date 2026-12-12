/**
 * T7a, étape 2 (UC-42) : versions mêlées. Un fichier du projet fabriqué avant la migration `checklists.0002_lists` est
 * refusé avec la phrase attendue, et un fichier fabriqué après l'est par un poste qui ne l'a pas.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { forge, hostileKit, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

describe('T7a : fichier du projet avant ou après la migration des listes', () => {
  let kit: Kit;
  let env: TestEnv;
  let good: Buffer;
  beforeAll(async () => {
    kit = await hostileKit();
    env = kit.env;
    await call(kit.a, 'checklist.addList', { itemId: kit.seed.items.a2, title: 'Une liste' });
    const path = `${kit.env.root}/recus/t7-versions.posprojet`;
    await call(kit.a, 'projectfile.build', { projectId: kit.seed.projectId, filePath: path, plain: true });
    good = readFileSync(path);
  }, 240_000);
  afterAll(() => env?.cleanup());

  it('un fichier fabriqué avant la migration : refusé, phrase « version plus ancienne », rien d’écrit', async () => {
    const without = (m: string[]) => m.filter((id) => id !== 'checklists.0002_lists');
    const bytes = forge(good, (body, h) => {
      h.schema.migrations = without(h.schema.migrations);
      body.meta.migrations = without(body.meta.migrations);
    });
    const e = await kit.refused(kit.put(bytes), 'schema_differs');
    expect(e.message).toMatch(/version plus ancienne/);
  });

  it('un fichier fabriqué après (migration de plus) : refusé, phrase « version plus récente »', async () => {
    const bytes = forge(good, (body, h) => {
      h.schema.migrations = [...h.schema.migrations, 'checklists.9999_plus_tard'];
      body.meta.migrations = [...body.meta.migrations, 'checklists.9999_plus_tard'];
    });
    const e = await kit.refused(kit.put(bytes), 'schema_differs');
    expect(e.message).toMatch(/version plus récente/);
  });
});
