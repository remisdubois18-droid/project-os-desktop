/**
 * SCR-A2 (UC-30, UC-31) : contrôles à la clôture d'une réunion.
 * - présences non qualifiées : contrôle du module réunions (refus avec la liste des noms, dérogation motivée) ;
 * - décisions non finalisées, actions sans responsable, réserves bloquantes : conditions `linked` de la méthode
 *   (SCR-A1), configurées ici sur une méthode d'essai aux types génériques — aucun code métier.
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

const linkedType = (key: string, label: string, prefix: string, states: [string, string][], extra: MethodDefinition['objectTypes'][number]['fields'] = []) => ({
  key,
  label,
  pluralLabel: `${label}s`,
  refPrefix: prefix,
  traits: [],
  workflow: key,
  fields: [{ key: 'reunion', label: 'Réunion', type: 'reference' as const, refType: 'reunion' }, ...extra],
  _states: states,
});

async function project(derogable: boolean): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.cloture', name: 'Essai clôture' });
  const def: MethodDefinition = structuredClone(draft.definition);
  const specs = [
    linkedType('reserve', 'Réserve', 'RS', [['ouverte', 'active'], ['bloquante', 'active'], ['levee', 'done']]),
    linkedType('point', 'Décision d’essai', 'DE', [['brouillon', 'active'], ['final', 'done']]),
    linkedType('tache', 'Tâche d’essai', 'TE', [['a_faire', 'active'], ['faite', 'done']], [{ key: 'responsable', label: 'Responsable', type: 'text' }]),
  ];
  for (const { _states, ...type } of specs) {
    def.objectTypes.push(type);
    def.workflows.push({
      key: type.key,
      label: type.label,
      initial: _states[0]![0],
      states: _states.map(([key, category]) => ({ key, label: key, category: category as 'active' | 'done' })),
    });
  }
  def.workflows.find((w) => w.key === 'reunion')!.transitions = [
    {
      from: ['planifiee'],
      to: 'tenue',
      derogable,
      conditions: [
        { op: 'linked', typeKey: 'reserve', via: { reference: 'reunion' }, states: ['bloquante'], require: 'none', message: '{n} réserve(s) bloquante(s) ouverte(s).' },
        { op: 'linked', typeKey: 'point', via: { reference: 'reunion' }, states: ['brouillon'], require: 'none', message: '{n} décision(s) non finalisée(s).' },
        { op: 'linked', typeKey: 'tache', via: { reference: 'reunion' }, require: 'filled', field: 'responsable', message: 'Une action n’a pas de responsable.' },
      ],
    },
    { from: '*', to: 'annulee' },
  ];
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: 'P', methodKey: 'org.cloture' })).id;
}

describe('SCR-A2 : contrôles à la clôture', () => {
  it('[présences] clôture refusée avec les noms non qualifiés, acceptée une fois qualifiés', async () => {
    const projectId = await project(false);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const a = await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Ana', attendance: 'unknown' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Bob', attendance: 'present' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      message: expect.stringContaining('Ana'),
    });
    await app.call('meetings.updateParticipant', { id: a.id, attendance: 'excused' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).resolves.toMatchObject({ state: 'tenue' });
  });

  it('[présences] sans dérogation déclarée, un motif ne suffit pas ; avec, il suffit', async () => {
    const strict = await project(false);
    const m = await app.call('meetings.schedule', { projectId: strict, title: 'Séance', date: '2026-10-10' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Ana', attendance: 'unknown' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue', derogation: { reason: 'Urgence' } })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
  });

  it('[présences] avec une transition dérogeable, la dérogation motivée passe', async () => {
    const projectId = await project(true);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Ana', attendance: 'unknown' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue', derogation: { reason: 'Liste de présence perdue' } })).resolves.toMatchObject({ state: 'tenue' });
  });

  it('[méthode] réserve bloquante, décision non finalisée et action sans responsable : refus puis acceptation', async () => {
    const projectId = await project(false);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const link = { reunion: m.meeting.id };
    const r = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'R', fields: link });
    const rb = await app.call('items.transition', { id: r.id, rev: r.rev, to: 'bloquante' });
    const d = await app.call('items.create', { projectId, typeKey: 'point', title: 'D', fields: link });
    const t = await app.call('items.create', { projectId, typeKey: 'tache', title: 'T', fields: link });
    const tryClose = () => app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' });

    const refused = await tryClose().then(() => null, (e) => e);
    expect(refused).toMatchObject({ code: 'TRANSITION_BLOCKED' });
    const reasons = (refused.details as { reasons: string[] }).reasons.join(' | ');
    expect(reasons).toContain('réserve(s) bloquante(s)');
    expect(reasons).toContain('décision(s) non finalisée(s)');
    expect(reasons).toContain('responsable');

    await app.call('items.transition', { id: rb.id, rev: rb.rev, to: 'levee' });
    await app.call('items.transition', { id: d.id, rev: d.rev, to: 'final' });
    await app.call('items.update', { id: t.id, rev: t.rev, fields: { responsable: 'Ana' } });
    await expect(tryClose()).resolves.toMatchObject({ state: 'tenue' });
  });
});
