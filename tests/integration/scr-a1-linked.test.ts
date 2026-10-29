/**
 * SCR-A1 : condition de transition `linked` par genre de lien (table des liens), dérogation motivée, résultat identique
 * pour la synchronisation (`passageCheck`) et le tableur (`planSheetSync` n'est pas rejoué ici : voir la fiche).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { passageCheck } from '../../src/backend/modules/sync/service';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const KIND = 'meetings.agenda_item';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

async function projectWith(derogable: boolean): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.lk', name: 'Liens' });
  const def: MethodDefinition = structuredClone(draft.definition);
  def.workflows.find((w) => w.key === 'reunion')!.transitions = [
    {
      from: ['planifiee'],
      to: 'tenue',
      derogable,
      conditions: [
        { op: 'linked', typeKey: 'action', via: { link: KIND }, states: ['a_faire'], require: 'none', message: '{n} action(s) à faire restent liées.' },
        { op: 'linked', typeKey: 'action', via: { link: KIND }, require: 'filled', field: 'responsable' },
      ],
    },
    { from: '*', to: 'annulee' },
  ];
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: 'P', methodKey: 'org.lk' })).id;
}

describe('SCR-A1 : objets liés par la table des liens', () => {
  it('refuse tant qu’une action à faire est liée, ignore les actions non liées, accepte une fois terminée', async () => {
    const projectId = await projectWith(false);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const liee = await app.call('items.create', { projectId, typeKey: 'action', title: 'Liée', fields: { responsable: 'Ana' } });
    const autre = await app.call('items.create', { projectId, typeKey: 'action', title: 'Non liée' });
    await app.call('links.create', { projectId, fromId: m.meeting.id, toId: liee.id, kind: KIND });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      message: '1 action(s) à faire restent liées.',
    });
    // Le même résultat vaut pour la synchronisation (« Garder la mienne »).
    const session = app.currentSession!;
    expect(passageCheck(session, m.meeting.id, 'planifiee', 'tenue')).toMatchObject({ allowed: false, reasons: ['1 action(s) à faire restent liées.'] });
    await app.call('items.transition', { id: liee.id, rev: liee.rev, to: 'terminee' });
    expect(passageCheck(session, m.meeting.id, 'planifiee', 'tenue')).toMatchObject({ allowed: true });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).resolves.toMatchObject({ state: 'tenue' });
    expect(autre.state).toBe('a_faire');
  });

  it('« tous ont le champ rempli » refuse une action liée sans responsable', async () => {
    const projectId = await projectWith(false);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Sans responsable' });
    await app.call('links.create', { projectId, fromId: m.meeting.id, toId: a.id, kind: KIND });
    const done = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).rejects.toMatchObject({
      message: 'Le champ « Responsable » est à renseigner sur 1 élément « Action » : « Sans responsable ».',
    });
    await app.call('items.update', { id: done.id, rev: done.rev, fields: { responsable: 'Ana' } });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).resolves.toMatchObject({ state: 'tenue' });
  });

  it('dérogation motivée inchangée : passe avec justification et trace les conditions non remplies', async () => {
    const projectId = await projectWith(true);
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Liée' });
    await app.call('links.create', { projectId, fromId: m.meeting.id, toId: a.id, kind: KIND });
    await expect(app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue' })).rejects.toMatchObject({ details: { derogable: true } });
    await expect(
      app.call('items.transition', { id: m.meeting.id, rev: m.meeting.rev, to: 'tenue', derogation: { reason: 'Séance close, action reprise ailleurs.' } }),
    ).resolves.toMatchObject({ state: 'tenue' });
  });
});
