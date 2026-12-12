/**
 * Tranche S3 de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (chantier COLLAB-S3-REFERENCES ; UC-19) : référence de
 * base en mode individuel — comportement actuel (référence écrite, comparaison, aucune borne de partage). (Les essais de
 * la référence portée d'un poste à l'autre par le point ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const clock = { at: Date.now() };

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
}

/** Poste A seul (espace individuel) : projets Gamma et Alpha, `bulk` objets de plus dans Gamma (écriture directe). */
async function workspaceOf(bulk = 0) {
  env = testEnv();
  clock.at = Date.now() - 3_600_000;
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.phases' })).id;
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.phases' })).id;
  const livrable = await a.call('items.create', { projectId: gamma, typeKey: 'livrable', title: 'Étude', fields: { echeance: '2026-11-10' } });
  await a.call('items.create', { projectId: alpha, typeKey: 'livrable', title: 'Cahier des charges' });
  if (bulk) {
    const db = a.requireSession().db;
    const at = new Date(clock.at).toISOString();
    db.transaction(() => {
      for (let i = 0; i < bulk; i++) {
        db.run(
          `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'livrable', ?, ?, ?, NULL, '{}', ?, 'Camille', ?, 'Camille')`,
          `01900000-0000-7000-8000-${String(i).padStart(12, '0')}`,
          gamma,
          `BULK-${i}`,
          1000 + i,
          `Objet ${i}`,
          at,
          at,
        );
      }
    });
  }
  return { a, gamma, alpha, livrable, root };
}

const rows = (x: BackendApp, projectId: string) =>
  x.requireSession().db.all<{ id: string; number: number; label: string; change_id: string | null; captured_by: string; snapshot: string }>('SELECT id, number, label, change_id, captured_by, snapshot FROM project_baselines WHERE project_id = ? ORDER BY number', projectId);
const snapshotOf = (x: BackendApp, projectId: string, n = 1) => JSON.parse(rows(x, projectId).find((r) => r.number === n)!.snapshot) as { methodVersion: string; items: { title: string }[]; milestones: { phaseKey: string; plannedEnd: string | null }[]; budget: unknown };

describe('S3 — référence de base, mode individuel', () => {
  it('mode individuel : comportement actuel (référence écrite, comparaison, aucune borne de partage)', async () => {
    const s = await workspaceOf(3);
    const b = await s.a.call('baselines.capture', { projectId: s.gamma, label: 'Seul' });
    expect(b).toMatchObject({ number: 1, itemCount: 4, capturedBy: expect.any(String) });
    expect((await s.a.call('baselines.compare', { projectId: s.gamma, baselineId: b.id })).changed).toEqual([]);
    expect(snapshotOf(s.a, s.gamma).items).toHaveLength(4);
  });
});
