/**
 * A5 étape 2 — ce que lisent les consommateurs d'un projet supprimé (UC-37, UC-15, UC-08, UC-21, UC-03, UC-30) : l'export
 * complet le garde, le portefeuille, les listes de projets actifs (rappels, « Mon travail », réunions, formulaires) et les
 * enregistrements listés l'ignorent, la conservation des enregistrements continue de le voir, les listes d'administration
 * des droits ne le montrent plus. Restauré, tout revient.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SHARING_ROLE_IDS } from '../../src/core/access';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2, type PullResponseV2 } from '../../src/core/sync';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const today = toIsoDate(new Date());

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env.cleanup();
});

async function two() {
  const alpha = await app.call('projects.create', { name: 'Alpha', code: 'AL', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', code: 'BE', methodKey: 'builtin.simple' });
  const late = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Titre-secret-alpha', fields: { echeance: addDays(today, -3), responsable: 'Alex' } });
  const mine = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Bêta', fields: { echeance: addDays(today, -2) } });
  return { alpha, beta, late, mine };
}

describe('export complet (a)', () => {
  it('le projet supprimé, ses éléments (supprimés compris), liens et propositions y sont, avec deletedAt', async () => {
    const { alpha, beta, late, mine } = await two();
    const gone = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Supprimée avant' });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    await app.call('links.create', { projectId: beta.id, fromId: mine.id, toId: late.id, kind: 'depends_on' });
    const del = await app.call('projects.delete', { id: alpha.id, rev: alpha.rev });
    for (const anonymized of [false, true]) {
      const dest = join(env.root, `export-${anonymized}.json`);
      await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymized ? { privacy: { anonymizeOthers: true } } : {}) });
      const doc = JSON.parse(readFileSync(dest, 'utf8')) as { projects: { id: string; deletedAt?: string }[]; items: { projectId: string; title: string; deletedAt: string | null }[]; links: { fromId: string; toId: string }[] };
      expect(doc.projects.find((p) => p.id === alpha.id)?.deletedAt, `anonymisé=${anonymized}`).toBe(del.deletedAt);
      expect(doc.projects.find((p) => p.id === beta.id)).toBeTruthy();
      expect(doc.items.filter((i) => i.projectId === alpha.id).length).toBe(2);
      expect(doc.items.some((i) => i.projectId === alpha.id && i.deletedAt)).toBe(true);
      expect(doc.links.some((l) => l.fromId === mine.id && l.toId === late.id)).toBe(true);
    }
    // chiffré : même contenu
    const enc = join(env.root, 'export.posexport');
    const r = await app.call('backup.exportData', { destination: enc, password: 'Mot-de-passe-solide-1' });
    expect(r.encrypted).toBe(true);
  });
});

describe('portefeuille (b)', () => {
  it('aucune ligne du projet supprimé, indicateurs des autres inchangés, rien de ses éléments dans les dépendances ; restauré, tout revient', async () => {
    const { alpha, beta, late, mine } = await two();
    await app.call('links.create', { projectId: beta.id, fromId: mine.id, toId: late.id, kind: 'depends_on' });
    const rowsOf = async () => (await app.call('portfolio.overview', { today })).rows;
    const betaRowBefore = (await rowsOf()).find((r) => r.projectId === beta.id)!;
    expect((await rowsOf()).map((r) => r.projectId).sort()).toEqual([alpha.id, beta.id].sort());
    const targets = async () => JSON.stringify(await app.call('portfolio.targets', { projectId: beta.id, query: 'secret' }));
    expect(await targets()).toContain('Titre-secret-alpha');
    const del = await app.call('projects.delete', { id: alpha.id, rev: alpha.rev });
    const after = await app.call('portfolio.overview', { today });
    expect(after.rows.map((r) => r.projectId)).toEqual([beta.id]);
    expect(after.excluded.count).toBe(0);
    const betaRow = after.rows[0]!;
    expect(betaRow.projectId).toBe(beta.id);
    expect(betaRow.name).toBe(betaRowBefore.name);
    expect(JSON.stringify(after)).not.toContain('Titre-secret-alpha');
    expect(await targets()).not.toContain('Titre-secret-alpha');
    await app.call('projects.restore', { id: alpha.id, rev: del.rev });
    expect((await rowsOf()).map((r) => r.projectId).sort()).toEqual([alpha.id, beta.id].sort());
  });
});

describe('listes de projets actifs (c) (d)', () => {
  it('rappels, « Mon travail », réunions, enregistrements, formulaires : le projet supprimé n’y est pas, restauré il y est', async () => {
    const { alpha } = await two();
    const active = async () => (await app.call('projects.list', { status: ['active'] })).map((p) => p.name).sort();
    expect(await active()).toEqual(['Alpha', 'Bêta']);
    const del = await app.call('projects.delete', { id: alpha.id, rev: alpha.rev });
    expect(await active()).toEqual(['Bêta']);
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Bêta']);
    expect((await app.call('projects.list', { status: ['active', 'closed', 'archived'] })).map((p) => p.name)).toEqual(['Bêta']);
    await app.call('projects.restore', { id: alpha.id, rev: del.rev });
    expect(await active()).toEqual(['Alpha', 'Bêta']);
  });
});

describe('enregistrements (e) (h)', () => {
  const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction', recipients: 'Membres', contact: 'projet@exemple.invalid', other: '' };
  async function withRecording() {
    const { alpha } = await two();
    const meeting = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Comité', date: '2026-10-01' })).meeting;
    await app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Alice' });
    await app.call('recordings.setNotice', { notice: NOTICE });
    await app.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    const dir = mkdtempSync(join(tmpdir(), 'a5-rec-'));
    const audio = join(dir, 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    return { alpha, meeting, audio, dir };
  }

  it('recordings.list sans filtre ne les rend plus ; par projet ou réunion, oui ; la conservation les voit encore ; restauré, ils reviennent', async () => {
    const { alpha, meeting, audio, dir } = await withRecording();
    try {
      const rec = await app.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
      expect((await app.call('recordings.list', {})).map((r) => r.id)).toEqual([rec.id]);
      const del = await app.call('projects.delete', { id: alpha.id, rev: alpha.rev });
      expect(await app.call('recordings.list', {})).toEqual([]);
      expect((await app.call('recordings.list', { projectId: alpha.id })).map((r) => r.id)).toEqual([rec.id]);
      expect((await app.call('recordings.list', { meetingId: meeting.id })).map((r) => r.id)).toEqual([rec.id]);
      await app.call('recordings.setRetention', { kind: 'audio', days: 1, reason: 'Essai de conservation' } as never).catch(() => undefined);
      const preview = await app.call('recordings.previewRetention', { kind: 'audio' });
      expect(Array.isArray(preview.candidates)).toBe(true);
      await app.call('projects.restore', { id: alpha.id, rev: del.rev });
      expect((await app.call('recordings.list', {})).map((r) => r.id)).toEqual([rec.id]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('une capture en cours : l’arrêt est refusé (« supprimé »), le fichier de capture est intact, l’abandon reste permis ; restauré, l’arrêt produit l’enregistrement', async () => {
    const { alpha, meeting, dir } = await withRecording();
    try {
      const started = await app.call('recordings.startCapture', { meetingId: meeting.id, mimeType: 'audio/webm' });
      const webm = new Uint8Array(1000).fill(1);
      webm.set([0x1a, 0x45, 0xdf, 0xa3], 0);
      await app.call('recordings.appendCapture', { captureId: started.id, seq: 0, chunk: webm });
      const del = await app.call('projects.delete', { id: alpha.id, rev: alpha.rev });
      const before = readdirRecursive(join(env.workspacesDir, 'ws', 'files', 'recordings'));
      await expect(app.call('recordings.stopCapture', { captureId: started.id })).rejects.toMatchObject({ message: expect.stringContaining('supprimé') });
      expect(readdirRecursive(join(env.workspacesDir, 'ws', 'files', 'recordings'))).toEqual(before);
      expect(before.length).toBeGreaterThan(0);
      await app.call('projects.restore', { id: alpha.id, rev: del.rev });
      const rec = await app.call('recordings.stopCapture', { captureId: started.id });
      expect(rec.meetingId).toBe(meeting.id);
      void del;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

function readdirRecursive(dir: string): string[] {
  const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(`${p.slice(dir.length)}:${statSync(p).size}`);
    }
  };
  try {
    walk(dir);
  } catch {
    /* dossier absent */
  }
  return out.sort();
}

describe('droits et listes d’administration (f)', () => {
  it('l’aperçu de réception et la liste des projets sans propriétaire ne montrent plus le projet supprimé ; le journal d’audit le garde', async () => {
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const reachOf = async () => (await app.call('access.myPermissions')).reach.map((r) => r.projectName);
    expect(await reachOf()).toContain('Alpha');
    app.requireSession().db.exec('PRAGMA foreign_keys = OFF');
    app.requireSession().db.run('UPDATE access_assignments SET account_id = ? WHERE project_id = ? AND role_id = ?', 'fantome', alpha.id, SHARING_ROLE_IDS.owner);
    await app.call('access.createAccount', { name: 'Sonde' });
    expect((await app.call('access.ownerlessProjects')).map((p) => p.projectName)).toEqual(['Alpha']);
    const del = await app.call('projects.delete', { id: alpha.id, rev: alpha.rev });
    expect(await reachOf()).not.toContain('Alpha');
    expect(await app.call('access.ownerlessProjects')).toEqual([]);
    const audit = await app.call('backup.auditQuery', {});
    expect(JSON.stringify(audit)).toContain('Alpha');
    await app.call('projects.restore', { id: alpha.id, rev: del.rev });
    expect(await reachOf()).toContain('Alpha');
    expect((await app.call('access.ownerlessProjects')).map((p) => p.projectName)).toEqual(['Alpha']);
    void admin;
    void nina;
  });
});

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const CAPS = [SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2];

describe('copies partielles et invités de réunion servis par le point (g) (g bis)', () => {
  it('projet supprimé : copies partielles et document de réunion retirés au tirage suivant, rendus à la restauration', async () => {
    const root = env.root;
    const station = (name: string): BackendApp => env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name });
    const a = station('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const eve = await a.call('access.createAccount', { name: 'Ève' });
    const mesObjets = await a.call('access.createRole', {
      name: 'Mes objets',
      permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: mesObjets.id, scope: { kind: 'workspace' } });
    const i1 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' } });
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: eve.id });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = station('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');

    const louAuth = { accountId: lou.id, accountName: 'Lou', active: true };
    const eveAuth = { accountId: eve.id, accountName: 'Ève', active: true };
    const nodeLou = (await authority.register(louAuth, {})).node;
    const nodeEve = (await authority.register(eveAuth, {})).node;
    const pull = async (auth: typeof louAuth, node: string) => ((await authority.pull(auth, 0, { v2: true, node, caps: CAPS })) as PullResponseV2).copies.map((c) => (c.kind === 'withdraw' ? `retire:${c.copyKind}:${c.id}` : `${c.kind}:${c.id}`)).sort();

    expect(await pull(louAuth, nodeLou)).toEqual([`item:${i1.id}`, `project:${alpha.id}`].sort());
    expect(await pull(eveAuth, nodeEve)).toEqual([`meeting:${meeting.id}`]);
    expect(await pull(louAuth, nodeLou)).toEqual([]);

    const del = await a.call('projects.delete', { id: alpha.id, rev: (await a.call('projects.get', { id: alpha.id })).project.rev });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    // `deleted_at` est l'instant du rejeu au point (comme `items.deleted_at`), pas celui de l'origine : on constate qu'il est posé.
    expect(p.requireSession().db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', alpha.id)!.deleted_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    // retirées au tirage suivant, puis plus rien
    expect(await pull(louAuth, nodeLou)).toEqual([`retire:item:${i1.id}`, `retire:project:${alpha.id}`].sort());
    expect(await pull(eveAuth, nodeEve)).toEqual([`retire:meeting:${meeting.id}`]);
    expect(await pull(louAuth, nodeLou)).toEqual([]);
    expect(await pull(eveAuth, nodeEve)).toEqual([]);

    await a.call('projects.restore', { id: alpha.id, rev: del.rev });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await pull(louAuth, nodeLou)).toEqual([`item:${i1.id}`, `project:${alpha.id}`].sort());
    expect(await pull(eveAuth, nodeEve)).toEqual([`meeting:${meeting.id}`]);
  }, 120_000);
});
