/**
 * Lot L4.7 — pièces jointes de réunion par le modèle « fichier par empreinte » (C5 ; arbitrage
 * REP-20261009-0920 point 1), sur la chaîne réelle « poste → point → poste » :
 * - `meetings.addAttachment` en forme `sourcePath` (premier niveau, jamais captée) dépose le contenu dans le
 *   magasin de l'espace (`files.stage`) puis demande l'écriture par un appel capturable de la même méthode en
 *   forme `fileRef` + `projectId` (`outsideOperation`) — la ligne `meeting_attachments` porte l'empreinte, la
 *   taille et le projet (clé du contenu au point), jamais le chemin de la source ni les octets ;
 * - rejeu : mêmes identifiants et mêmes lignes ; le fichier est matérialisé au chemin déclaré quand le contenu
 *   est au magasin, sinon la passe de réception de `sync` le pose ;
 * - transport : dépôt `PUT` avant l'envoi de l'opération, réception `GET` au rejeu et à la passe de réception —
 *   servi par le point au lecteur du projet **et** à l'invité actif de la réunion ; `404` à tout autre compte,
 *   `404` (jamais `410`) après le retrait de l'invitation ;
 * - création hors ligne puis reconnexion : les octets sont transférés.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { Readable } from 'node:stream';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ManagedFiles, type ContentCycle, type ManagedBody } from '../../src/backend/modules/sync/contents';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import { guestMeetingDocumentSchema } from '../../src/core/contracts/api/meetings';
import { PosError } from '../../src/core/contracts/errors';
import type { PullResponseV2 } from '../../src/core/sync';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const AT = '2026-10-09T10:00:00.000Z';

let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env?.cleanup();
});

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

/* ================================================================= Rejeu manuel (capture → rejeu) */

const contexts = new Map<string, ModuleContext>();

/** Modules réels dont on garde le contexte (port de rejeu du module `sync`, magasin `files`). */
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

function fixedApp(name: string): BackendApp {
  contexts.clear();
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: `Profil ${name}`,
    modules: withContexts(),
    clock: () => new Date(AT),
  });
}

function recorder(): { txs: CaptureTransaction[]; ends: CaptureCallEnd[]; hook: { onTransaction(t: CaptureTransaction): void; onCallEnd(e: CaptureCallEnd): void } } {
  const txs: CaptureTransaction[] = [];
  const ends: CaptureCallEnd[] = [];
  return { txs, ends, hook: { onTransaction: (t) => txs.push(t), onCallEnd: (e) => ends.push(e) } };
}

const rowsOf = (app: BackendApp, table: string) => app.requireSession().db.all(`SELECT * FROM ${table}`);

function blankCycle(): ContentCycle {
  return { notDeposited: new Set(), retryAfterPush: false, deposited: 0, depositRefused: new Set(), received: 0, removed: 0, tokenRefused: false, filesDeposited: 0, filesReceived: 0, filesMaterialized: 0, filesPending: new Set(), filesMissing: new Set() };
}

describe('forme sourcePath : dépôt au magasin, ligne FileRef, opération captée sans chemin local', () => {
  it('contenu déposé puis ligne écrite par un appel capturé ; rejeu : ligne identique, fichier posé quand le contenu est là', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const wsA = join(env.workspacesDir, 'ws-a');
    await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);

    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });

    const src = join(env.root, 'annexe.txt');
    writeFileSync(src, 'PIECE-JOINTE-L47');
    const sha = createHash('sha256').update('PIECE-JOINTE-L47').digest('hex');

    const att = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    expect(att).toMatchObject({ meetingId: meeting.id, fileName: 'annexe.txt', size: 16, sha256: sha });
    expect(att.relativePath).toBe(`files/meetings/${meeting.id}/${att.id}-annexe.txt`);
    // Fichier matérialisé au chemin déclaré et contenu rangé au magasin de l'espace.
    expect(readFileSync(att.absolutePath, 'utf8')).toBe('PIECE-JOINTE-L47');
    expect(existsSync(join(wsA, 'files', '.contents', sha))).toBe(true);
    // La ligne porte la référence stricte : empreinte, taille et projet — jamais le chemin de la source.
    const row = a.requireSession().db.get<{ project_id: string; sha256: string; size: number; relative_path: string }>('SELECT * FROM meeting_attachments WHERE id = ?', att.id)!;
    expect(row).toMatchObject({ project_id: alpha.id, sha256: sha, size: 16, relative_path: att.relativePath });
    expect(readFileSync(att.absolutePath)).toEqual(readFileSync(join(wsA, 'files', '.contents', sha)));

    // Une seule fin d'appel signalée : l'appel « chemin local » n'a aucune transaction à lui (le dépôt n'est pas
    // une opération) ; l'écriture vient de l'appel capturé qui porte la référence.
    const ends = r.ends.filter((e) => e.method === 'meetings.addAttachment');
    expect(ends).toHaveLength(1);
    const inner = ends[0]!;
    expect(inner.uncaptured).toBeNull();
    expect(inner.ok).toBe(true);
    expect(inner.params).toEqual({ meetingId: meeting.id, fileRef: { sha256: sha, size: 16, fileName: 'annexe.txt' }, projectId: alpha.id });
    // Jamais de chemin local ni d'octets dans l'opération captée.
    expect(JSON.stringify(inner.params)).not.toContain(env.root.split('\\')[0]!);
    // Windows : `split('\\')[0]` n'y laisse que « C: » ; le chemin entier, brut et tel qu'il paraît en JSON (antislash doublés), est vérifié aussi.
    expect(JSON.stringify(inner.params)).not.toContain(env.root);
    expect(JSON.stringify(inner.params)).not.toContain(JSON.stringify(env.root).slice(1, -1));
    expect(JSON.stringify(inner.params)).not.toContain('PIECE-JOINTE-L47');
    expect(inner.createdIds).toEqual([att.id]);

    // Forme transportée refusée quand le contenu n'est pas au magasin (appel direct, pas un rejeu).
    await rejects(
      a.call('meetings.addAttachment', { meetingId: meeting.id, fileRef: { sha256: 'b'.repeat(64), size: 1, fileName: 'x.bin' }, projectId: alpha.id }),
      'NOT_FOUND',
    );
    await rejects(
      a.call('meetings.addAttachment', { meetingId: meeting.id, fileRef: { sha256: sha, size: 16, fileName: 'annexe.txt' }, projectId: 'autre' }),
      'VALIDATION',
    );

    // Rejeu sur un espace vierge, sous le compte auteur, à la même heure : ligne identique, fichier absent tant
    // que le contenu n'est pas au magasin du poste cible.
    const ops = r.ends
      .filter((e) => e.uncaptured === null && e.ok)
      .map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT }));
    const b = fixedApp('b');
    const wsB = join(env.workspacesDir, 'ws-b');
    await b.call('workspace.create', { directory: wsB, name: 'Équipe' });
    const rb = recorder();
    const syncB = contexts.get('sync')!;
    syncB.capture.setHook(rb.hook);
    for (const op of ops) expect(await syncB.capture.replay(op), op.method).toMatchObject({ ok: true });
    expect(rowsOf(b, 'meeting_attachments')).toEqual(rowsOf(a, 'meeting_attachments'));
    const fileB = join(wsB, 'files', 'meetings', meeting.id, `${att.id}-annexe.txt`);
    expect(existsSync(fileB)).toBe(false);

    // Le contenu arrive au magasin (ici : déposé directement) puis la passe de réception pose le fichier.
    const filesB = contexts.get('meetings')!.files;
    await filesB.stage(src);
    const managed = new ManagedFiles(b.requireSession(), BACKEND_MODULES, () => Promise.resolve({ status: 404, headers: new Headers(), body: new Uint8Array() }), filesB);
    const cycle = blankCycle();
    await managed.receive(null, null, cycle);
    expect(cycle.filesMaterialized).toBe(1);
    expect(readFileSync(fileB, 'utf8')).toBe('PIECE-JOINTE-L47');
  });

  it('ligne héritée (avant L4.7) : fichier encore au chemin déclaré déposé au magasin puis au point, jamais écrasé', async () => {
    env = testEnv();
    const a = fixedApp('a');
    const wsA = join(env.workspacesDir, 'ws-a');
    await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Ancienne réunion', date: '2026-09-30' });

    // Ligne d'avant C5 : écrite directement (l'opération d'alors n'était jamais captée), fichier posé au chemin
    // déclaré par l'ancienne copie locale, rien au magasin — `project_id` rempli comme le ferait meetings.0003.
    const legacyPath = `files/meetings/${meeting.id}/legacy-ancienne-note.txt`;
    const abs = join(wsA, ...legacyPath.split('/'));
    mkdirSync(join(wsA, 'files', 'meetings', meeting.id), { recursive: true });
    writeFileSync(abs, 'ANCIENNE-PIECE');
    const sha = createHash('sha256').update('ANCIENNE-PIECE').digest('hex');
    a.requireSession().db.run(
      'INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'att-legacy', meeting.id, alpha.id, 'ancienne-note.txt', legacyPath, 14, sha, AT, 'Camille',
    );
    const files = contexts.get('meetings')!.files;
    expect(files.has({ sha256: sha, size: 14, fileName: 'ancienne-note.txt' })).toBe(false);

    // Dépôt : HEAD 404 → le contenu n'est pas au magasin — le fichier au chemin déclaré est déposé au magasin
    // (empreinte confirmée par la ligne), puis PUT au point sous (empreinte, projet).
    const calls: { method: string; sha256: string; projectId: string | null; body?: ManagedBody }[] = [];
    const managed = new ManagedFiles(
      a.requireSession(),
      BACKEND_MODULES,
      (method, sha256, projectId, body) => {
        calls.push({ method, sha256, projectId, body });
        return Promise.resolve({ status: method === 'PUT' ? 200 : 404, headers: new Headers(), body: new Uint8Array() });
      },
      files,
    );
    const cycle = blankCycle();
    await managed.deposit(cycle, { holder: 'camille-id' });
    expect(calls.map((c) => c.method)).toEqual(['HEAD', 'PUT']);
    expect(calls[1]).toMatchObject({ sha256: sha, projectId: alpha.id });
    // Lot transport-flux : le corps part en flux de fichier (jamais accumulé) — octets lus identiques.
    const putBody = calls[1]!.body;
    expect(putBody).not.toBeInstanceOf(Uint8Array);
    const parts: Buffer[] = [];
    for await (const chunk of Readable.fromWeb((putBody as { stream: ReadableStream<Uint8Array> }).stream)) parts.push(chunk as Buffer);
    expect(Buffer.concat(parts).toString('utf8')).toBe('ANCIENNE-PIECE');
    expect(cycle.filesDeposited).toBe(1);
    expect(cycle.filesPending.size).toBe(0);
    // Le contenu est désormais au magasin de l'espace (la ligne reste telle quelle, jamais réécrite).
    expect(files.has({ sha256: sha, size: 14, fileName: 'ancienne-note.txt' })).toBe(true);
    const row = a.requireSession().db.get<{ relative_path: string; sha256: string }>('SELECT * FROM meeting_attachments WHERE id = ?', 'att-legacy')!;
    expect(row).toMatchObject({ relative_path: legacyPath, sha256: sha });
  });
});

/* ================================================================= Chaîne réelle : poste A → point → poste B */

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
  });
}

async function listen(authority: PointAuthority): Promise<number> {
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server!.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return (server!.address() as AddressInfo).port;
}

describe('chaîne poste → point → poste : octets servis au lecteur et à l’invité actif, 404 aux autres', () => {
  it('octets transmis hors ligne → reconnexion ; invité actif servi ; retiré → 404 jamais 410 ; lecteur servi', async () => {
    env = testEnv();
    const root = env.root;
    // Poste A : espace d'équipe ; Camille administratrice, Lou invitée sans droit projet, Bob lecteur d'Alpha,
    // Eve compte sans accès ni invitation.
    const a = app('Camille');
    const wsA = join(root, 'espaces', 'A');
    await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const bob = await a.call('access.createAccount', { name: 'Bob' });
    const eve = await a.call('access.createAccount', { name: 'Eve' });
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });

    // Point : état initial = archive de l'espace de A.
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir);
    const url = `http://127.0.0.1:${await listen(authority)}`;

    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const tokLou = await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
    const tokBob = await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT });

    // B (Bob, lecteur du projet) rejoint avant la pièce jointe : elle arrivera par le tirage (contenu requis avant rejeu).
    const b = app('Bob-poste');
    const wsB = join(root, 'espaces', 'B');
    await b.call('sync.join', { url, profile: 'poste', token: tokBob.token, directory: wsB });
    await b.call('access.selectAccount', { accountId: bob.id });

    // Réunion sur A, Lou invitée active (pas lectrice du projet) ; pièce jointe créée « hors ligne » (avant sync).
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil d’octobre', date: '2026-10-12' });
    const louP = await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: lou.id });
    const src = join(root, 'annexe.txt');
    writeFileSync(src, 'CONTENU-L47');
    const sha = createHash('sha256').update('CONTENU-L47').digest('hex');
    const att = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });

    // Reconnexion : l'opération attend tant que le contenu n'est pas au point — déposé puis envoyée au même cycle.
    const syncA = await a.call('sync.syncNow');
    expect(syncA).toMatchObject({ ok: true });
    // La ligne est au point, avec sa référence (empreinte, taille, projet).
    const prow = p.requireSession().db.get<{ project_id: string; sha256: string; size: number }>('SELECT * FROM meeting_attachments WHERE id = ?', att.id)!;
    expect(prow).toMatchObject({ project_id: alpha.id, sha256: sha, size: 11 });

    // Lecture au point : le déposant/lecteur du projet est servi ; l'invitée active est servie sans lire le projet ;
    // un compte sans accès ni invitation reçoit 404 (existence non révélée) ; une empreinte inconnue : 404.
    const camilleAuth = { accountId: camille.id, accountName: 'Camille', active: true };
    const louAuth = { accountId: lou.id, accountName: 'Lou', active: true };
    const eveAuth = { accountId: eve.id, accountName: 'Eve', active: true };
    const bobAuth = { accountId: bob.id, accountName: 'Bob', active: true };
    const get = (acc: typeof louAuth, projectId: string | null = alpha.id) => authority.content(acc, 'GET', sha, projectId, null);
    const head = (acc: typeof louAuth, projectId: string | null = alpha.id) => authority.content(acc, 'HEAD', sha, projectId, null);
    expect((await get(camilleAuth)).status).toBe(200);
    // Magasin du point v2 (lot transport-flux) : la réponse porte le fichier des octets, lu tel quel.
    expect(readFileSync((await get(camilleAuth)).file!, 'utf8')).toBe('CONTENU-L47');
    expect((await get(louAuth)).status).toBe(200); // invitée active : servie sans lecture du projet
    expect((await head(louAuth)).status).toBe(200);
    expect((await get(bobAuth)).status).toBe(200); // lecteur du projet, pas invité
    expect((await get(eveAuth)).status).toBe(404);
    expect((await head(eveAuth)).status).toBe(404);
    expect((await authority.content(eveAuth, 'GET', 'f'.repeat(64), alpha.id, null)).status).toBe(404);

    // La copie invitée porte les métadonnées de la pièce jointe (contrat invité, sans chemin ni octets).
    const nodeLou = (await authority.register(louAuth, {})).node;
    const pullLou = (await authority.pull(louAuth, 0, { v2: true, node: nodeLou })) as PullResponseV2;
    const copy = pullLou.copies.find((c) => c.kind === 'meeting' && c.id === meeting.id);
    const doc = guestMeetingDocumentSchema.parse(copy && 'document' in copy ? copy.document : undefined);
    expect(doc.attachments).toEqual([{ id: att.id, fileName: 'annexe.txt', size: 11, sha256: sha }]);

    // Poste B : tirage — l'opération portant la référence est rejouée après réception du contenu ; ligne identique
    // et fichier matérialisé au chemin déclaré.
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const brow = b.requireSession().db.get<{ project_id: string; sha256: string; relative_path: string }>('SELECT * FROM meeting_attachments WHERE id = ?', att.id)!;
    expect(brow).toMatchObject({ project_id: alpha.id, sha256: sha });
    const fileB = join(wsB, ...brow.relative_path.split('/'));
    expect(readFileSync(fileB, 'utf8')).toBe('CONTENU-L47');
    const detail = await b.call('meetings.get', { meetingId: meeting.id });
    expect(detail.attachments).toHaveLength(1);
    expect(detail.attachments[0]).toMatchObject({ id: att.id, sha256: sha, fileName: 'annexe.txt' });
    expect(existsSync(detail.attachments[0]!.absolutePath)).toBe(true);

    // Retrait de l'invitation : Lou n'est plus servie — `404`, jamais `410` (le contenu est toujours référencé).
    await a.call('meetings.removeParticipant', { id: louP.id });
    await a.call('sync.syncNow');
    expect((await get(louAuth)).status).toBe(404);
    expect((await head(louAuth)).status).toBe(404);
    // Le lecteur reste servi.
    expect((await get(bobAuth)).status).toBe(200);
    // Compte invité puis désactivé : pareil — réactivation de Lou retirée ailleurs, Lou sans ligne : rien.
    const noAccount = { accountId: 'compte-inconnu', accountName: 'X', active: true };
    expect((await get(noAccount)).status).toBe(404);
  });
});
