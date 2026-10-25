/**
 * Essai court (session `claude/essai-seance-cr`) : que peut-on obtenir par simple configuration de méthode
 * (Studio, sans toucher à `src/`) pour la séance de réunion — type « Réserve » et contrôle de clôture ?
 * Noms génériques uniquement : aucune règle propre à une méthode d'organisation.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/** Méthode dérivée de la méthode simple : type « Réserve » + garde de clôture sur les champs PROPRES à la réunion. */
async function projectWithReserveType(): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.essai', name: 'Essai séance' });
  const def: MethodDefinition = structuredClone(draft.definition);
  def.objectTypes.push({
    key: 'reserve',
    label: 'Réserve',
    pluralLabel: 'Réserves',
    refPrefix: 'RS',
    traits: [],
    workflow: 'reserve',
    fields: [
      { key: 'reunion', label: 'Réunion', type: 'reference', refType: 'reunion' },
      { key: 'acteur', label: 'Acteur', type: 'enum', options: [{ key: 'demandeur', label: 'Demandeur' }, { key: 'sponsor', label: 'Sponsor' }, { key: 'exploitation', label: 'Exploitation' }] },
    ],
  });
  def.workflows.push({
    key: 'reserve',
    label: 'Cycle des réserves',
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'bloquante', label: 'Bloquante', category: 'active', blocked: true },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  });
  // Seul moyen configurable de « garder » la clôture : un champ de la réunion elle-même.
  const reunion = def.objectTypes.find((t) => t.key === 'reunion')!;
  reunion.fields.push({ key: 'reserves_bloquantes', label: 'Réserves bloquantes ouvertes', type: 'number', min: 0 });
  def.workflows.find((w) => w.key === 'reunion')!.transitions = [
    { from: ['planifiee'], to: 'tenue', conditions: [{ op: 'eq', field: 'reserves_bloquantes', value: 0, message: 'Des réserves bloquantes restent ouvertes.' }] },
    { from: '*', to: 'annulee' },
  ];
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: 'P', methodKey: 'org.essai' })).id;
}

describe('séance : réserve et clôture par configuration seule', () => {
  it('[config] une réserve est un type d’objet à trois états, avec acteur à liste de valeurs, reliée à la réunion', async () => {
    const projectId = await projectWithReserveType();
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const r = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Hébergement non validé', fields: { reunion: m.meeting.id, acteur: 'sponsor' } });
    expect(r).toMatchObject({ state: 'ouverte', fields: { reunion: m.meeting.id, acteur: 'sponsor' } });
    const b = await app.call('items.transition', { id: r.id, rev: r.rev, to: 'bloquante' });
    const l = await app.call('items.transition', { id: b.id, rev: b.rev, to: 'levee' });
    expect(l.state).toBe('levee');
    await expect(app.call('items.create', { projectId, typeKey: 'reserve', title: 'x', fields: { acteur: 'inconnu' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('[limite] la garde de clôture ne voit que les champs de la réunion : elle refuse puis accepte sur une saisie manuelle, pas sur les vraies réserves', async () => {
    const projectId = await projectWithReserveType();
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    // Saisie manuelle « 1 » : la garde refuse.
    const m1 = await app.call('items.update', { id: m.meeting.id, rev: m.meeting.rev, fields: { reserves_bloquantes: 1 } });
    await expect(app.call('items.transition', { id: m1.id, rev: m1.rev, to: 'tenue' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    // Une vraie réserve bloquante reliée à la réunion n’y change rien…
    const r = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Bloquante', fields: { reunion: m.meeting.id } });
    await app.call('items.transition', { id: r.id, rev: r.rev, to: 'bloquante' });
    // …la saisie manuelle « 0 » suffit à clôturer malgré la réserve bloquante ouverte : le noyau n’agrège pas les objets liés.
    const m0 = await app.call('items.update', { id: m1.id, rev: m1.rev, fields: { reserves_bloquantes: 0 } });
    await expect(app.call('items.transition', { id: m0.id, rev: m0.rev, to: 'tenue' })).resolves.toMatchObject({ state: 'tenue' });
  });

  it('[limite] aucune condition ne sait compter les objets liés : un opérateur d’agrégat est refusé par le contrat', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.essai2', name: 'Essai 2' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    def.workflows.find((w) => w.key === 'reunion')!.transitions = [
      { from: ['planifiee'], to: 'tenue', conditions: [{ op: 'none_linked', typeKey: 'reserve', state: 'bloquante' } as never] },
    ];
    await expect(app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def })).rejects.toBeTruthy();
  });
});
