/**
 * Relecture des réunions, par l'API réelle : ce que dit « Arrêter la série ? » est ce que fait le service, et la liste des réunions compte
 * aussi les propositions de l'assistant (G-reunions-10). Données fictives.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
const list = () => app.call('meetings.list', { projectId });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' })).meeting.id;
});
afterEach(() => env.cleanup());

it('chaque contenu cité par « Arrêter la série ? » garde sa réunion ; des points libres et des participants ne suffisent pas', async () => {
  const file = join(env.root, 'note.txt');
  writeFileSync(file, 'Pièce de l’essai.');
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
  const before = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Point reporté' });
  const point = async (id: string, change: object) => app.call('meetings.updateAgendaPoint', { id: (await app.call('meetings.addAgendaPoint', { meetingId: id, title: 'Budget' })).id, ...change });
  const contents: Record<string, (id: string) => Promise<unknown>> = {
    notes: (id) => app.call('meetings.updateNotes', { meetingId: id, generalNotes: 'Déjà noté.' }),
    'notes d’un point': (id) => point(id, { notes: 'Déjà noté.' }),
    'note privée': (id) => app.call('meetings.savePrivateNotes', { meetingId: id, agendaId: null, text: 'Pour moi.' }),
    'pièce jointe': (id) => app.call('meetings.addAttachment', { meetingId: id, sourcePath: file }),
    proposition: (id) => app.call('meetings.createProposal', { meetingId: id, targetTypeKey: 'action', title: 'Relancer', excerpt: 'Relancer le prestataire.' }),
    'compte rendu': (id) => app.call('meetings.generateMinutes', { meetingId: id }),
    traité: (id) => point(id, { outcome: 'done' }),
    reporté: (id) => point(id, { outcome: 'postponed' }),
    incertain: (id) => point(id, { uncertain: true }),
    'repris d’une autre réunion': (id) => app.call('meetings.carryOver', { meetingId: id, pointIds: [before.id] }),
    'lié à un élément': (id) => app.call('meetings.addAgendaPoint', { meetingId: id, itemId: action.id }),
  };
  await app.call('meetings.repeat', { meetingId, repeat: { unit: 'week', interval: 1, count: Object.keys(contents).length + 2 } });
  const following = (await list()).filter((m) => m.item.id !== meetingId).map((m) => m.item.id);
  const [bare, ...kept] = following;
  await app.call('meetings.addAgendaPoint', { meetingId: bare!, title: 'Point libre' });
  await app.call('meetings.addParticipant', { meetingId: bare!, name: 'Paul Durand' });
  for (const [i, write] of Object.values(contents).entries()) await write(kept[i]!);

  expect(await app.call('meetings.removeFollowing', { meetingId })).toEqual({ removed: 1, kept: kept.length });
  const left = new Set((await list()).map((m) => m.item.id));
  expect(left.has(bare!)).toBe(false);
  for (const [i, name] of Object.keys(contents).entries()) expect(left.has(kept[i]!), name).toBe(true);
});

it('la liste des réunions compte les propositions de la réunion et celles de l’assistant', async () => {
  await app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'Relancer', excerpt: 'Relancer le prestataire.' });
  const fromAssistant = await app.call('proposals.create', {
    projectId,
    targetTypeKey: 'action',
    sourceKind: 'ai',
    sourceId: meetingId,
    sourceExcerpt: 'Il faut former les agents.',
    payload: { title: 'Former les agents' },
  });
  expect((await list())[0]!.pendingProposals).toBe(2);
  await app.call('proposals.reject', { id: fromAssistant.id, note: 'Hors sujet' });
  expect((await list())[0]!.pendingProposals).toBe(1);
});
