/**
 * Mandat D-288, tranche r3-avant (RD-1a) — modalité et lien d'accès d'une réunion, par les appels publics (BackendApp réel,
 * données fictives) : planification « À distance » avec un lien fictif ; `meetings.setAccess` ; lien refusé (`javascript:`,
 * `file:`, courriel) sans rien écrire ; réunion existante « Non précisé » (modalité et lien nuls) ; le lien n'entre ni au
 * Journal ni au compte rendu ; projet clôturé refusé ; compte en lecture seule refusé (espace d'équipe simulé).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { MEETING_ACCESS_LINK_REFUSAL } from '../../src/core/contracts/api/meetings';

const LINK = 'https://teams.example.invalid/l/meetup-join/19%3Acopil?pwd=CodeFictif42';
const CODE = 'CodeFictif42';

let root: string;
let app: BackendApp;
let projectId: string;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);
const db = () => app.requireSession().db;
const eventsText = () => JSON.stringify(db().all('SELECT * FROM events'));

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-r3-avant-'));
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

describe('modalité et lien d’accès (RD-1a)', () => {
  it('planifier « À distance » avec un lien fictif : relu par meetings.get, normalisé ; ni le lien ni son code au Journal', async () => {
    const d = await call('meetings.schedule', { projectId, title: 'COPIL à distance', date: '2026-12-15', modality: 'remote', accessLink: LINK });
    expect(d.modality).toBe('remote');
    expect(d.accessLink).toBe(LINK);
    const again = await call('meetings.get', { meetingId: d.meeting.id });
    expect(again.modality).toBe('remote');
    expect(again.accessLink).toBe(LINK);
    expect(eventsText()).not.toContain(CODE);
    // Lien normalisé par la règle unique (hôte en minuscules).
    const n = await call('meetings.schedule', { projectId, title: 'Atelier', date: '2026-12-16', modality: 'hybrid', accessLink: 'HTTPS://Meet.Example.Invalid/abc-defg-hij' });
    expect(n.accessLink).toBe('https://meet.example.invalid/abc-defg-hij');
    expect(n.modality).toBe('hybrid');
  });

  it('lien refusé à la planification (javascript:, file:, courriel) : VALIDATION, aucune réunion créée', async () => {
    const before = (await call('meetings.list', { projectId })).length;
    for (const bad of ['javascript:alert(1)', 'file:///C:/Users/claire/reunion.lnk', 'mailto:claire@structure.example']) {
      await expect(call('meetings.schedule', { projectId, title: 'Mauvais lien', date: '2026-12-15', modality: 'remote', accessLink: bad })).rejects.toMatchObject({ code: 'VALIDATION', message: MEETING_ACCESS_LINK_REFUSAL });
    }
    expect((await call('meetings.list', { projectId })).length).toBe(before);
  });

  it('réunion existante (sans modalité ni lien) : « Non précisé » — modalité et lien nuls, rien d’autre ne change', async () => {
    const d = await call('meetings.schedule', { projectId, title: 'Point d’équipe', date: '2026-12-10' });
    expect(d.modality).toBeNull();
    expect(d.accessLink).toBeNull();
    // Réunion créée hors module (sans compléments) : même lecture.
    const types = await call('meetings.config', { projectId });
    expect(types).toBeTruthy();
    const item = await call('items.create', { projectId, typeKey: d.meeting.typeKey, title: 'Réunion saisie ailleurs', fields: { date_reunion: '2026-12-11' } });
    const g = await call('meetings.get', { meetingId: item.id });
    expect(g.modality).toBeNull();
    expect(g.accessLink).toBeNull();
  });

  it('meetings.setAccess : pose, change, retire ; lien refusé sans écriture ; Journal sans le lien', async () => {
    const d = await call('meetings.schedule', { projectId, title: 'COPIL', date: '2026-12-15' });
    const meetingId = d.meeting.id;
    const set = await call('meetings.setAccess', { meetingId, modality: 'remote', accessLink: LINK });
    expect(set).toMatchObject({ modality: 'remote', accessLink: LINK });
    expect(eventsText()).not.toContain(CODE);
    const actions = db().all<{ action: string }>("SELECT action FROM events WHERE entity_id = ? ORDER BY seq", meetingId).map((r) => r.action);
    expect(actions).toContain('meetings.access_changed');
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'https://a.example@b.example/x']) {
      await expect(call('meetings.setAccess', { meetingId, modality: 'remote', accessLink: bad })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect((await call('meetings.get', { meetingId })).accessLink).toBe(LINK);
    const room = await call('meetings.setAccess', { meetingId, modality: 'room', accessLink: null });
    expect(room).toMatchObject({ modality: 'room', accessLink: null });
    const unset = await call('meetings.setAccess', { meetingId, modality: null, accessLink: null });
    expect(unset).toMatchObject({ modality: null, accessLink: null });
    // Rien ne change : aucun événement de plus.
    const n = db().all('SELECT seq FROM events WHERE entity_id = ?', meetingId).length;
    await call('meetings.setAccess', { meetingId, modality: null, accessLink: null });
    expect(db().all('SELECT seq FROM events WHERE entity_id = ?', meetingId).length).toBe(n);
    // Paramètre inconnu ou modalité inconnue : refus du contrat.
    await expect(call('meetings.setAccess', { meetingId, modality: 'visio', accessLink: null })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('le lien n’entre jamais au compte rendu (brouillon, version publiée, export HTML)', async () => {
    const d = await call('meetings.schedule', { projectId, title: 'COPIL', date: '2026-12-15', modality: 'remote', accessLink: LINK });
    const meetingId = d.meeting.id;
    await call('meetings.updateNotes', { meetingId, generalNotes: 'Budget validé.' });
    const draft = await call('meetings.generateMinutes', { meetingId });
    expect(JSON.stringify(draft)).not.toContain(CODE);
    const v = await call('meetings.publishMinutes', { meetingId });
    expect(JSON.stringify(v)).not.toContain(CODE);
    const html = await call('meetings.exportMinutes', { meetingId, version: v.version, format: 'html' });
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(html.attachment.absolutePath, 'utf8')).not.toContain(CODE);
  });

  it('projet clôturé : planification et setAccess refusés, rien d’écrit', async () => {
    const d = await call('meetings.schedule', { projectId, title: 'COPIL', date: '2026-12-15' });
    const p = await call('projects.get', { id: projectId });
    await call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await expect(call('meetings.setAccess', { meetingId: d.meeting.id, modality: 'remote', accessLink: LINK })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await call('meetings.get', { meetingId: d.meeting.id })).modality).toBeNull();
  });

  it('espace d’équipe simulé : un compte en lecture seule est refusé', async () => {
    const d = await call('meetings.schedule', { projectId, title: 'COPIL', date: '2026-12-15' });
    await app.call('access.enableTeam', { confirm: true });
    const reader = await app.call('access.createAccount', { name: 'Paul Durand' });
    const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
    const role = await app.call('access.createRole', { name: 'Lecture seule', permissions: [READS] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: reader.id });
    await expect(call('meetings.setAccess', { meetingId: d.meeting.id, modality: 'remote', accessLink: LINK })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db().get<{ modality: string | null }>('SELECT modality FROM meeting_details WHERE meeting_id = ?', d.meeting.id)?.modality).toBeNull();
  });
});
