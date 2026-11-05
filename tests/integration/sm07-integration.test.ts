/**
 * Intégration de SM-07 (D-160) — constat confirmé par la relecture adverse (deux sceptiques) : depuis que `phases.sync` part de la date de
 * création du projet (lecture identique avant et après, SM-07), une **migration** d'un projet d'une méthode sans étapes vers une méthode à
 * étapes datait l'entrée dans la première étape du jour de création du projet, et non du jour de la migration (avant SM-07 : `now`) ; les
 * dates suggérées des jalons partaient alors du passé.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

describe('intégration de SM-07 : migration vers une méthode à étapes', () => {
  it('la première étape d’un projet migré depuis une méthode sans étapes entre le jour de la migration', async () => {
    const clock = { t: Date.parse('2026-01-10T09:00:00.000Z') };
    env = testEnv();
    const app = env.makeApp({ clock: () => new Date(clock.t) });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    clock.t = Date.parse('2026-06-15T09:00:00.000Z');
    const versions = (await app.call('methods.list', {})).filter((m) => m.key === 'builtin.simple').map((m) => m.version);
    const from = { key: 'builtin.simple', version: versions.sort().at(-1)! };
    const draft = await app.call('methods.createDraft', { from, key: 'user.etapes', name: 'Avec étapes' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    expect(def.phases).toEqual([]);
    def.phases = [
      { key: 'etude', label: 'Étude', suggestedDurationDays: 15 },
      { key: 'realisation', label: 'Réalisation' },
    ] as never;
    await app.call('methods.updateDraft', { key: 'user.etapes', version: draft.version, definition: def });
    const copy = await app.call('methods.publish', { key: 'user.etapes', version: draft.version });
    const p0 = (await app.call('projects.get', { id: project.id })).project;
    await app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: copy.version, toKey: 'user.etapes', acceptDataLoss: true } as never);
    const rows = app.requireSession().db.all<{ phase_key: string; status: string; entered_at: string | null }>('SELECT phase_key, status, entered_at FROM project_phases WHERE project_id = ? ORDER BY position', project.id);
    expect(rows[0]).toMatchObject({ phase_key: 'etude', status: 'active' });
    expect(rows[0]!.entered_at?.slice(0, 10)).toBe('2026-06-15');
  }, 60_000);
});
