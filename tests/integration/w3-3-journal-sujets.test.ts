/**
 * W3-3 (réunion assistée, vague 3 de l'audit avant diffusion) — le Journal d'une réunion se lit en français : le sujet des
 * événements de réunion, de communication, de capture, d'accord d'enregistrement et de transcription n'est jamais un
 * identifiant technique, et un lien entre deux éléments n'affiche pas sa clé technique (`produced_by`, `decided_in`).
 * Constat joué par l'écran : « Réunion · 01a1d41f-… », « Lien · D-2 → R-1 (decided_in) ».
 */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

it('réunion, communication, lien d’un élément produit : le sujet du Journal est lisible', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const projet = await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
  const { meeting } = await app.call('meetings.schedule', { projectId: projet.id, title: 'Comité de suivi', date: '2026-10-01' });
  const point = await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Hébergement' });
  await app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Alex', attendance: 'present' });
  const proposition = await app.call('meetings.createProposal', { meetingId: meeting.id, agendaId: (point as { id: string }).id, targetTypeKey: 'decision', title: 'Héberger en interne' });
  await app.call('meetings.acceptProposal', { id: proposition.proposal.id });
  await app.call('communications.copyStandard', { projectId: projet.id, standardKey: 'escalade' });

  const page = await app.call('backup.auditQuery', { projectId: projet.id, limit: 200 });
  const sujets = (genre: string) => page.events.filter((e) => e.entityKind === genre).map((e) => e.subject);
  expect(sujets('meeting').length).toBeGreaterThan(0);
  for (const genre of ['meeting', 'communication']) {
    for (const s of sujets(genre)) expect(s, `genre ${genre}`).not.toMatch(UUID);
  }
  expect(sujets('meeting')).toContain('R-1 « Comité de suivi »');
  const liens = sujets('link');
  expect(liens.length).toBeGreaterThan(0);
  for (const s of liens) expect(s).not.toMatch(/[a-z]+_[a-z]+/);
  expect(liens).toEqual(expect.arrayContaining(['D-1 → R-1 (issu de la réunion)', 'D-1 → R-1 (décision prise en réunion)']));
});
