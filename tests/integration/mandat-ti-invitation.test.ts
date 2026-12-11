/**
 * Mandat D-288, tranche ti-invitation — par les appels publics (BackendApp réel, données fictives) :
 * - la réunion créée depuis une invitation Teams fictive (`readInvitation` puis `meetings.schedule`, comme le dialogue) garde titre,
 *   date, modalité « À distance », lien et heure (dans la description) ; ni le lien ni son code au Journal ;
 * - compte rendu d'une séance « À distance » sans texte parlé : mention « séance sans source orale » ; réunion en salle, hybride ou
 *   sans modalité : aucune ; modalité changée après la génération : brouillon signalé « données modifiées » (empreinte).
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { invitationTimeSentence, readInvitation } from '../../src/core/meetings/invitation';
import { NO_SPOKEN_SOURCE_KEY, NO_SPOKEN_SOURCE_MENTION } from '../../src/core/meetings/minutes';

const CODE = 'COPILFICTIF';
let root: string;
let app: BackendApp;
let projectId: string;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);
const eventsText = () => JSON.stringify(app.requireSession().db.all('SELECT * FROM events'));

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-ti-invitation-'));
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Claire',
    secrets: new MemorySecretStore(),
    codeRequirement: 'off',
  });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

const teams = () => {
  const r = readInvitation(readFileSync(join(__dirname, '..', 'fixtures', 'mandat-ti-invitation', 'teams.ics'), 'utf8'));
  if (!r.ok) throw new Error(r.refusal);
  return r.invitation;
};

describe('réunion créée depuis une invitation (TI-0, partie .ics)', () => {
  it('titre, date, « À distance », lien et heure gardés ; Journal sans le lien', async () => {
    const inv = teams();
    const d = await call('meetings.schedule', {
      projectId,
      title: inv.title,
      date: inv.date,
      modality: 'remote',
      accessLink: inv.accessLink,
      fields: { description: invitationTimeSentence(inv) },
    });
    expect(d.meeting.title).toBe('COPIL du partenaire, lot 2');
    expect(d.date).toBe('2027-01-12');
    expect(d.modality).toBe('remote');
    expect(d.accessLink).toBe(inv.accessLink);
    expect(d.meeting.fields.description).toBe('Heure de l’invitation : 14:00 (fuseau Romance Standard Time).');
    expect(eventsText()).not.toContain(CODE);
  });
});

describe('compte rendu : séance sans source orale (TI-5)', () => {
  const sectionsOf = (d: { minutesDraft?: { sections: unknown } }) => ((d.minutesDraft ?? d) as { sections: { key: string; body: string }[] }).sections;
  it('« À distance » sans texte parlé : mention ; en salle, hybride ou sans modalité : aucune', async () => {
    const remote = await call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2027-01-12', modality: 'remote', accessLink: teams().accessLink });
    const draft = await call('meetings.generateMinutes', { meetingId: remote.meeting.id });
    expect(sectionsOf(draft).find((s) => s.key === NO_SPOKEN_SOURCE_KEY)?.body).toBe(NO_SPOKEN_SOURCE_MENTION);
    for (const extra of [{ modality: 'room' }, { modality: 'hybrid' }, {}]) {
      const m = await call('meetings.schedule', { projectId, title: 'Point d’équipe', date: '2027-01-13', ...extra });
      const dr = await call('meetings.generateMinutes', { meetingId: m.meeting.id });
      expect(sectionsOf(dr).some((s) => s.key === NO_SPOKEN_SOURCE_KEY)).toBe(false);
    }
  });

  it('modalité changée après la génération : brouillon signalé (empreinte) ; sans changement : non signalé', async () => {
    const m = await call('meetings.schedule', { projectId, title: 'COPIL', date: '2027-01-12', modality: 'remote' });
    await call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const before = await call('meetings.get', { meetingId: m.meeting.id });
    expect(before.minutesDraft.sourceChanged ?? false).toBe(false);
    await call('meetings.setAccess', { meetingId: m.meeting.id, modality: 'room', accessLink: null });
    const after = await call('meetings.get', { meetingId: m.meeting.id });
    expect(after.minutesDraft.sourceChanged).toBe(true);
  });
});
