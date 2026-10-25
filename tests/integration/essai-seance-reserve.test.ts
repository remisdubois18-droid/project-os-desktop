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
  // Garde de clôture par configuration seule (condition générique `linked`, fiche SCR-A1) : aucune réserve à l'état
  // « bloquante » ne doit être reliée à la réunion (par le champ `reunion` de la réserve).
  def.workflows.find((w) => w.key === 'reunion')!.transitions = [
    {
      from: ['planifiee'],
      to: 'tenue',
      conditions: [{ op: 'linked', typeKey: 'reserve', via: { reference: 'reunion' }, states: ['bloquante'], require: 'none', message: '{n} réserve(s) bloquante(s) restent ouvertes.' }],
    },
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

  it('[essai 2 retourné] avec une vraie réserve bloquante reliée, la clôture est refusée, puis acceptée une fois la réserve levée', async () => {
    const projectId = await projectWithReserveType();
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    // Sans réserve : la clôture passerait ; on relie d'abord une vraie réserve, qui devient bloquante.
    const r = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Bloquante', fields: { reunion: m.meeting.id } });
    const b = await app.call('items.transition', { id: r.id, rev: r.rev, to: 'bloquante' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      message: '1 réserve(s) bloquante(s) restent ouvertes.',
    });
    // Aucune saisie manuelle sur la réunion ne change ce résultat : seul l'état réel de la réserve compte.
    const options = await app.call('items.availableTransitions', { id: m.meeting.id });
    expect(options.find((o) => o.to === 'tenue')).toMatchObject({ allowed: false });
    // Une fois la réserve levée, la clôture est acceptée.
    await app.call('items.transition', { id: b.id, rev: b.rev, to: 'levee' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).resolves.toMatchObject({ state: 'tenue' });
  });

  it('[contrat] un opérateur d’agrégat inconnu reste refusé par le contrat (seule `linked` existe)', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.essai2', name: 'Essai 2' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    def.workflows.find((w) => w.key === 'reunion')!.transitions = [
      { from: ['planifiee'], to: 'tenue', conditions: [{ op: 'none_linked', typeKey: 'reserve', state: 'bloquante' } as never] },
    ];
    await expect(app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def })).rejects.toBeTruthy();
  });
});
