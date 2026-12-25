/**
 * Connecteurs d'un projet supprimé (A5, UC-37, UC-39) : ses liaisons quittent les listes et n'envoient plus rien ; elles reviennent
 * avec lui. Le fichier ou l'agenda qu'elles tiennent ne se relie pas en double, et le refus nomme ce projet.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { Project } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startAgendaCaldav, type AgendaCaldav } from '../helpers/simulated/agenda-caldav';
import { startSimulatedChannels, type SimulatedChannels } from '../helpers/simulated/channel-server';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

let env: TestEnv;
let app: BackendApp;
let project: Project;
let other: Project;
let channels: SimulatedChannels;
let mail: SimulatedMail;
let dav: AgendaCaldav;

beforeAll(async () => {
  [channels, mail, dav] = await Promise.all([startSimulatedChannels(), startSimulatedMail(), startAgendaCaldav()]);
});
afterAll(() => Promise.all([channels.close(), mail.close(), dav.close()]));
beforeEach(async () => {
  channels.received.length = 0;
  mail.received.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  project = await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
  other = await app.call('projects.create', { name: 'Accueil du public', methodKey: 'builtin.simple' });
});
afterEach(() => env.cleanup());

const now = async (p: Project) => (await app.call('projects.get', { id: p.id })).project;
const trash = async () => app.call('projects.delete', { id: project.id, rev: (await now(project)).rev });
const restore = async () => app.call('projects.restore', { id: project.id, rev: (await now(project)).rev });
const close = async () => app.call('projects.close', { id: project.id, rev: (await now(project)).rev, kind: 'approved', comment: 'Fini' });

const EXPORT = { calendarName: 'Projet', include: { actions: true, milestones: true, meetings: true } };
const exportTo = (filePath: string, projectId = project.id) => app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda exporté', filePath, calendar: EXPORT });
const channelOf = () => app.call('connectors.channelCreate', { projectId: project.id, label: 'Équipe', tool: 'slack', address: channels.address('slack') });
const settings = { include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90 };
const agendaOf = (projectId = project.id) =>
  app.call('connectors.agendaCreate', { projectId, provider: 'caldav', server: { url: dav.url, auth: 'basic', username: dav.username }, secret: dav.password, calendarId: dav.calendar, label: 'Agenda commun', ...settings });
const davExport = (projectId = project.id) =>
  app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda envoyé', remote: { kind: 'caldav', url: `${dav.origin}${dav.calendar}`, auth: 'basic', username: dav.username }, calendar: { direction: 'outgoing', ...EXPORT } });
async function mailboxOf() {
  const a = await app.call('connectors.mailCreate', {
    projectId: project.id,
    label: 'Boîte du projet',
    imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
    smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'alice@exemple.test' },
  });
  return app.call('connectors.mailSetSecret', { id: a.id, secret: mail.password });
}

describe('connecteurs d’un projet supprimé', () => {
  it('ses liaisons quittent les quatre listes, et reviennent quand il est restauré', async () => {
    await exportTo(join(env.root, 'agenda.ics'));
    await channelOf();
    await agendaOf();
    await mailboxOf();
    const lists = async (p: { projectId?: string } = {}) => [
      (await app.call('connectors.list', p)).length,
      (await app.call('connectors.channels', p)).length,
      (await app.call('connectors.agendaConnections', p)).length,
      (await app.call('connectors.mailAccounts', p)).length,
    ];
    expect(await lists()).toEqual([1, 1, 1, 1]);
    await trash();
    expect(await lists()).toEqual([0, 0, 0, 0]);
    expect(await lists({ projectId: project.id })).toEqual([0, 0, 0, 0]);
    await restore();
    expect(await lists()).toEqual([1, 1, 1, 1]);
  });

  it('canal et messagerie : aperçu et envoi refusés, même avec un aperçu déjà montré ; restauré, l’envoi part', async () => {
    const [c, a] = [await channelOf(), await mailboxOf()];
    const content = { kind: 'text' as const, text: 'Point de midi.' };
    const message = { id: a.id, to: ['bob@exemple.test'], subject: 'Point', body: 'Bonjour' };
    const [toChannel, byMail] = [await app.call('connectors.channelPreview', { id: c.id, content }), await app.call('connectors.mailPreviewSend', message)];
    const sendChannel = () => app.call('connectors.channelSend', { id: c.id, content, fingerprint: toChannel.fingerprint, consent: true });
    const sendMail = () => app.call('connectors.mailSend', { ...message, fingerprint: byMail.fingerprint, consent: true });
    await trash();
    const refused = { code: 'FORBIDDEN', message: 'Ce projet est supprimé : restaurez-le avant d’envoyer. Rien n’a été envoyé.' };
    await expect(sendChannel()).rejects.toMatchObject(refused);
    await expect(sendMail()).rejects.toMatchObject(refused);
    await expect(app.call('connectors.channelPreview', { id: c.id, content })).rejects.toMatchObject(refused);
    await expect(app.call('connectors.mailPreviewSend', message)).rejects.toMatchObject(refused);
    expect([channels.received.length, mail.received.length]).toEqual([0, 0]);
    await restore();
    expect([(await sendChannel()).outcome, (await sendMail()).outcome]).toEqual(['sent', 'sent']);
  });

  it('un projet clôturé peut encore envoyer', async () => {
    const [c, a] = [await channelOf(), await mailboxOf()];
    await close();
    const content = { kind: 'text' as const, text: 'Bilan du projet.' };
    const message = { id: a.id, to: ['bob@exemple.test'], subject: 'Bilan', body: 'Bonjour' };
    const [p, m] = [await app.call('connectors.channelPreview', { id: c.id, content }), await app.call('connectors.mailPreviewSend', message)];
    expect((await app.call('connectors.channelSend', { id: c.id, content, fingerprint: p.fingerprint, consent: true })).outcome).toBe('sent');
    expect((await app.call('connectors.mailSend', { ...message, fingerprint: m.fingerprint, consent: true })).outcome).toBe('sent');
  });

  it('agenda exporté : rien n’est écrit pour un projet supprimé', async () => {
    const file = join(env.root, 'agenda.ics');
    const c = await exportTo(file);
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Livrer', fields: { echeance: '2026-10-15' } });
    await trash();
    const a = await app.call('connectors.analyse', { id: c.id });
    expect(a.problems).toEqual(['Ce projet est supprimé : restaurez-le avant de le modifier.']);
    await expect(app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(file)).toBe(false);
  });

  it('fichier ou agenda qu’il tient encore : non relié en double, et le refus dit quel projet restaurer', async () => {
    mkdirSync(join(env.root, 'echange'));
    const file = join(env.root, 'echange', 'agenda.ics');
    writeFileSync(file, '');
    await exportTo(file);
    await agendaOf();
    await trash();
    const held = 'du projet supprimé « Refonte intranet »';
    await expect(exportTo(file, other.id)).rejects.toMatchObject({ details: [{ message: expect.stringContaining(held) }] });
    await expect(davExport(other.id)).rejects.toMatchObject({ details: [{ message: expect.stringContaining(held) }] });
    // Effacé définitivement, il ne tient plus rien.
    await restore();
    const [agenda] = await app.call('connectors.agendaConnections', { projectId: project.id });
    await app.call('connectors.agendaArchive', { id: agenda!.id, rev: agenda!.rev });
    await davExport();
    await trash();
    await expect(agendaOf(other.id)).rejects.toThrow(held);
  });
});
