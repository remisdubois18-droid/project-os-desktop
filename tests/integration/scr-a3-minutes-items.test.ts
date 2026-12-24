/** SCR-A3 (UC-32) : un type de réunion avec une section `items` génère un brouillon qui liste les objets liés et omet les autres. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MeetingsConfig } from '../../src/core/contracts/api/meetings';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const MEETINGS: MeetingsConfig = {
  meetingTypes: [
    {
      key: 'revue',
      label: 'Revue',
      sections: [
        { key: 'ouvertes', kind: 'items', title: 'Notes ouvertes', items: { typeKey: 'note', states: ['brouillon', 'a_valider'] } },
        { key: 'toutes', kind: 'items', title: 'Toutes les notes liées par un autre lien', items: { typeKey: 'note', linkKind: 'relates_to' } },
        { key: 'reunions', kind: 'items', title: 'Réunions à l’ordre du jour', items: { typeKey: 'reunion' } },
      ],
    },
  ],
};

let env: TestEnv;
let app: BackendApp;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => env.cleanup());

describe('brouillon avec section items', () => {
  it('liste les objets liés du bon type et des bons états, omet les autres', async () => {
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const def = noteMethod() as MethodDefinition & { modules?: Record<string, unknown> };
    def.modules = { ...(def.modules ?? {}), meetings: MEETINGS };
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
    const mk = (title: string) => app.call('items.create', { projectId, typeKey: 'note', title, fields: { redacteur: 'Zed' } });
    const lie = await mk('Note liée ouverte');
    const nonLie = await mk('Note non liée');
    const autreLien = await mk('Note liée autrement');
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action liée' });
    const m = await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10', meetingType: 'revue' });
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: lie.id });
    await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, itemId: action.id });
    await app.call('links.create', { projectId, fromId: m.meeting.id, toId: autreLien.id, kind: 'relates_to' });

    // Lien écrit dans l'autre sens (« issu de la réunion » part de l'élément) : listé aussi (G-studio-2).
    const issue = await mk('Note partie vers la réunion');
    await app.call('links.create', { projectId, fromId: issue.id, toId: m.meeting.id, kind: 'relates_to' });

    // L'ordre du jour, lui, part de la réunion : un lien reçu d'ailleurs n'y ajoute rien.
    const autre = await app.call('meetings.schedule', { projectId, title: 'Revue 2', date: '2026-10-11', meetingType: 'revue' });
    await app.call('meetings.addAgendaPoint', { meetingId: autre.meeting.id, itemId: m.meeting.id });
    const reunions = async (meetingId: string) => (await app.call('meetings.generateMinutes', { meetingId })).sections.find((s) => s.key === 'reunions')!.body;
    expect(await reunions(autre.meeting.id)).toContain('Revue 1');
    expect(await reunions(m.meeting.id)).not.toContain('Revue 2');

    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const ouvertes = draft.sections.find((s) => s.key === 'ouvertes')!.body;
    expect(ouvertes).toBe(`- ${lie.ref} Note liée ouverte (Rédacteur : Zed) — état : Brouillon`);
    expect(ouvertes).not.toContain(nonLie.ref);
    expect(ouvertes).not.toContain('Action liée');
    expect(draft.sections.find((s) => s.key === 'toutes')!.body).toContain('Note liée autrement');
    expect(draft.sections.find((s) => s.key === 'toutes')!.body).toContain('Note partie vers la réunion');
    expect(draft.sections.find((s) => s.key === 'toutes')!.body).not.toContain('Note liée ouverte');
  });
});
