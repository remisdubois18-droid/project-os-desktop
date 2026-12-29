/** D-1070 à D-1072 par l'API réelle : notes changées ailleurs, page à lire avant et son PDF, cases dans le compte rendu. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CHANGED_ELSEWHERE } from '../../src/core/contracts/api/meetings';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
const printed: string[] = [];

beforeEach(async () => {
  env = testEnv();
  printed.length = 0;
  app = env.makeApp({ printer: { htmlToPdf: async (html: string) => (printed.push(html), new TextEncoder().encode('%PDF-1.7 essai')) } } as never);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05', hours: { start: '10:00', end: '11:00', timeZone: 'Europe/Paris' }, accessLink: 'https://visio.example/code-1234' })).meeting.id;
});
afterEach(() => env.cleanup());
const get = () => app.call('meetings.get', { meetingId });

describe('D-1071, notes', () => {
  it('refuse d’écraser un texte changé ailleurs et rend le texte actuel ; sans `before`, comme avant', async () => {
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'A', before: '' });
    await expect(app.call('meetings.updateNotes', { meetingId, generalNotes: 'B', before: '' })).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: CHANGED_ELSEWHERE, current: 'A' } });
    expect((await get()).generalNotes).toBe('A');
    // Le même texte, déjà enregistré : rien à refuser.
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'A', before: '' });
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'B' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: '[ ] Relancer\n[x] Payer', notesBefore: '' });
    await expect(app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'X', notesBefore: '' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const facts = (await app.call('meetings.generateMinutes', { meetingId })).sections.find((s) => s.kind === 'facts')!.body;
    expect(facts).toContain('☐ Relancer\n   ☑ Payer');
  });
});

describe('D-1071, enregistré pendant la frappe', () => {
  it('l’espace et la puce qu’on vient de taper restent, et la suite n’est pas prise pour un changement d’ailleurs', async () => {
    const list = '- foo\n- ';
    await app.call('meetings.updateNotes', { meetingId, generalNotes: list, before: '' });
    expect((await get()).generalNotes).toBe(list);
    await app.call('meetings.updateNotes', { meetingId, generalNotes: `${list}bar`, before: list });
    await app.call('meetings.updateBriefing', { meetingId, briefing: 'Le budget ', before: '' });
    await app.call('meetings.updateBriefing', { meetingId, briefing: 'Le budget est', before: 'Le budget ' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: list, notesBefore: '' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: `${list}bar`, notesBefore: list });
    // Des blancs seuls ne sont pas une note.
    await app.call('meetings.updateNotes', { meetingId, generalNotes: ' \n', before: `${list}bar` });
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Reprise', before: ' \n' });
    expect((await get()).generalNotes).toBe('Reprise');
  });
});

describe('D-1072, page à lire avant', () => {
  it('garde le texte, l’inscrit au Journal, le fige une fois la réunion tenue', async () => {
    expect((await get()).briefing).toBe('');
    await app.call('meetings.updateBriefing', { meetingId, briefing: 'Relire le devis.', before: '' });
    expect((await get()).briefing).toBe('Relire le devis.');
    expect((await app.call('history.list', { entityId: meetingId }))[0]!.action).toBe('meetings.briefing_updated');
    await expect(app.call('meetings.updateBriefing', { meetingId, briefing: 'X', before: '' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('meetings.updateBriefing', { meetingId, briefing: 'x'.repeat(20_001) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('items.transition', { id: meetingId, rev: (await get()).meeting.rev, to: 'tenue' });
    await expect(app.call('meetings.updateBriefing', { meetingId, briefing: 'Trop tard' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });

  it('écrit le PDF avec l’ordre du jour, sans notes ni lien d’accès', async () => {
    await app.call('meetings.addParticipant', { meetingId, name: 'Camille Martin', role: 'Animation' });
    const p = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Choix du devis', durationMin: 20, purpose: 'decide' });
    await app.call('meetings.updateAgendaPoint', { id: p.id, notes: 'Note de travail' });
    await app.call('meetings.updateBriefing', { meetingId, briefing: '[ ] Relire <le> devis' });
    const targetPath = join(env.root, 'page.pdf');
    const r = await app.call('meetings.exportBriefing', { meetingId, targetPath });
    expect(r).toMatchObject({ path: targetPath, replaced: false });
    expect(existsSync(targetPath)).toBe(true);
    const html = printed[0]!;
    for (const seen of ['Camille Martin (Animation)', 'Choix du devis (10 h 00, 20 min, Décider)', 'Ce qu’il faudra décider', '☐ Relire &lt;le&gt; devis']) expect(html).toContain(seen);
    for (const hidden of ['Note de travail', 'code-1234', 'visio.example']) expect(html).not.toContain(hidden);
    await expect(app.call('meetings.exportBriefing', { meetingId, targetPath })).rejects.toBeTruthy();
    await expect(app.call('meetings.exportBriefing', { meetingId, targetPath: join(env.workspacesDir, 'ws', 'page.pdf') })).rejects.toBeTruthy();
  });
});
