/**
 * Tranche S1 de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (chantier COLLAB-S1-ROLES ; UC-09) : rôles de projet
 * (RV1 : colonne JSON des rôles). Mode individuel : aucune clé de compte, colonne canonique. (Les essais à plusieurs
 * postes et un point ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const clock = { at: Date.now() };

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(clock.at) });
}

const ROLES_METHOD = () => ({
  ...structuredClone(phasesMethod),
  key: 'exemple.phases_roles',
  version: '1.0.0',
  name: 'Méthode par phases à rôles (essai)',
  projectRoles: [
    { key: 'chef', label: 'Chef de projet' },
    { key: 'sponsor', label: 'Commanditaire' },
  ],
});

const rolesText = (x: BackendApp, projectId: string) => x.requireSession().db.get<{ r: string | null }>('SELECT role_assignments AS r FROM projects WHERE id = ?', projectId)?.r ?? null;

describe('S1 — rôles de projet : colonne JSON (RV1)', () => {
  it('mode individuel : aucune clé de compte, colonne écrite sous forme canonique (rôles triés, forme interne fixe)', async () => {
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'I'), name: 'Seul' });
    await a.call('methods.importDefinition', { definition: ROLES_METHOD() });
    const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.phases_roles', methodVersion: '1.0.0' })).id;
    await a.call('phases.assignRole', { projectId: gamma, roleKey: 'sponsor', person: 'Lou' });
    await a.call('phases.assignRole', { projectId: gamma, roleKey: 'chef', person: 'Claire' });
    expect(rolesText(a, gamma)).toBe('{"chef":{"person":"Claire","accountId":null,"label":"Chef de projet"},"sponsor":{"person":"Lou","accountId":null,"label":"Commanditaire"}}');
    const events = a.requireSession().db.all<{ changes: string | null }>(`SELECT changes FROM events WHERE action = 'role_assigned' ORDER BY rowid`);
    for (const e of events) expect(JSON.parse(e.changes ?? '[]').map((c: { field: string }) => c.field)).not.toContain('roles.chef.accountId');
  });
});
