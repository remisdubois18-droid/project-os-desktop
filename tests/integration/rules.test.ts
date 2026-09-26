import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('calculs (UC-11)', () => {
  it('calcule la durée à la création et la recalcule à chaque modification', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'x', fields: { debut: '2026-10-01', echeance: '2026-10-10' } });
    expect(a.fields.duree).toBe(10);
    const b = await app.call('items.update', { id: a.id, rev: a.rev, fields: { echeance: '2026-10-03' } });
    expect(b.fields.duree).toBe(3);
    const c = await app.call('items.update', { id: a.id, rev: b.rev, fields: { debut: null } });
    expect(c.fields.duree).toBeUndefined();
    const hist = await app.call('history.list', { entityId: a.id, limit: 1 });
    expect(hist[0]!.changes).toEqual([
      { field: 'fields.debut', before: '2026-10-01', after: null },
      { field: 'fields.duree', before: 3, after: null },
    ]);
  });

  it('refuse la saisie directe d’un champ calculé', async () => {
    await expect(app.call('items.create', { projectId, typeKey: 'action', title: 'x', fields: { duree: 99 } })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [{ path: 'fields.duree', message: 'Le champ « Durée (jours calendaires) » est calculé automatiquement et ne se saisit pas.' }],
    });
  });
});

describe('contrôles (UC-11)', () => {
  it('un contrôle bloquant empêche l’enregistrement, une alerte non', async () => {
    const err = await app
      .call('items.create', { projectId, typeKey: 'action', title: 'x', fields: { debut: '2026-10-10', echeance: '2026-10-01' } })
      .catch((e) => e);
    expect(err).toMatchObject({ code: 'VALIDATION', details: [{ path: 'rules.echeance_apres_debut' }] });
    expect(await app.call('items.list', { projectId })).toHaveLength(0);
    // L'alerte (action en cours sans responsable) ne bloque pas la transition.
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'y' });
    await expect(app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' })).resolves.toMatchObject({ state: 'en_cours' });
  });
});

describe('dérogations (UC-11)', () => {
  async function methodWithDerogation(): Promise<string> {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.derog', name: 'Avec dérogation' });
    const def: MethodDefinition = structuredClone(draft.definition);
    const wf = def.workflows.find((w) => w.key === 'decision')!;
    wf.transitions![0]!.derogable = true; // a_instruire → prise (décideur et date requis)
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    return (await app.call('projects.create', { name: 'Q', methodKey: 'org.derog' })).id;
  }

  it('permet une transition bloquée avec justification, et la trace', async () => {
    const pid = await methodWithDerogation();
    const d = await app.call('items.create', { projectId: pid, typeKey: 'decision', title: 'Décision urgente' });
    const opts = await app.call('items.availableTransitions', { id: d.id });
    expect(opts.find((o) => o.to === 'prise')).toMatchObject({ allowed: false, derogable: true });
    await expect(app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      details: { derogable: true },
    });
    const done = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise', derogation: { reason: 'Urgence sanitaire, décideur à confirmer' } });
    expect(done.state).toBe('prise');
    const [ev] = await app.call('history.list', { entityId: d.id, limit: 1 });
    expect(ev!.data).toMatchObject({
      derogation: {
        reason: 'Urgence sanitaire, décideur à confirmer',
        unmetConditions: ['Le champ « Décideur » doit être renseigné.', 'Le champ « Date de décision » doit être renseigné.'],
      },
    });
  });

  it('refuse toute dérogation sur une transition non dérogeable', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Non dérogeable' });
    await expect(
      app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise', derogation: { reason: 'Je force' } }),
    ).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED', details: { derogable: false } });
  });
});
