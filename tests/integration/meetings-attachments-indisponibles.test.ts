/**
 * REP-20261009-2130-C-PJ-INDISPONIBLE — une ligne `meeting_attachments` connue ne dit pas que le fichier est
 * sur ce poste : `Attachment.file` est relevé sur le disque à chaque lecture (jamais stocké ni synchronisé) et
 * `meetings.restoreAttachmentFile` repose le contenu du magasin de l'espace au chemin déclaré — réparation
 * propre au poste : aucune ligne modifiée, aucun événement, jamais captée, jamais d'écrasement.
 *
 * Couvert : `available` ; supprimé à la main (`missing` rétablissable) puis rétabli ; contenu ET fichier
 * absents (`missing` non rétablissable, refus exact) ; ligne rejouée sans contenu ; dossier au chemin déclaré
 * (`inaccessible`) ; lien symbolique (si la plateforme le permet) ; taille modifiée (`modified`, jamais
 * écrasée) ; plusieurs pièces aux états mélangés ; refus exacts ; aucune opération captée ; droit refusé en
 * mode équipe ; événement « Pièce jointe ajoutée » présent malgré le fichier absent ; document invité inchangé.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import type { CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import type { Attachment } from '../../src/core/contracts/api/meetings';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

const AT = '2026-10-09T10:00:00.000Z';

let env: TestEnv;
afterEach(() => env?.cleanup());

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

const contexts = new Map<string, ModuleContext>();

/** Modules réels dont on garde le contexte (port de capture de `sync`, magasin `files` de `meetings`). */
function withContexts() {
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

function app(name: string): BackendApp {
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

async function meeting(): Promise<{ a: BackendApp; wsDir: string; alpha: { id: string }; meetingId: string }> {
  const a = app('a');
  const wsDir = join(env.workspacesDir, 'ws-a');
  await a.call('workspace.create', { directory: wsDir, name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
  return { a, wsDir, alpha, meetingId: meeting.id };
}

/** Pièce jointe posée par `sourcePath` : contenu au magasin, fichier matérialisé au chemin déclaré. */
async function attach(a: BackendApp, meetingId: string, name: string, bytes: string): Promise<{ att: Attachment; sha: string }> {
  const src = join(env.root, name);
  writeFileSync(src, bytes);
  const sha = createHash('sha256').update(bytes).digest('hex');
  const att = await a.call('meetings.addAttachment', { meetingId, sourcePath: src });
  return { att, sha };
}

describe('REP-20261009-2130 — état du fichier d’une pièce jointe, relevé à chaque lecture', () => {
  it('fichier présent → available rétablissable ; supprimé à la main → missing rétablissable → rétabli → available', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att, sha } = await attach(a, meetingId, 'annexe.txt', 'PIECE-INDISPONIBLE');
    const path = join(wsDir, ...att.relativePath.split('/'));

    // À l'ajout : fichier ordinaire de la bonne taille → available, contenu au magasin → rétablissable.
    const lu1 = await a.call('meetings.get', { meetingId });
    expect(lu1.attachments[0]!.file).toEqual({ state: 'available', restorable: true, detail: null });

    // Fichier retiré du dossier de l'espace : ligne connue mais fichier absent → missing, toujours
    // rétablissable (le contenu reste au magasin de l'espace).
    unlinkSync(path);
    const lu2 = await a.call('meetings.get', { meetingId });
    expect(lu2.attachments[0]!.file).toEqual({ state: 'missing', restorable: true, detail: null });

    // Rétablissement : le contenu du magasin est reposé au chemin déclaré — octets identiques.
    const restored = await a.call('meetings.restoreAttachmentFile', { id: att.id });
    expect(restored.file).toEqual({ state: 'available', restorable: true, detail: null });
    expect(readFileSync(path, 'utf8')).toBe('PIECE-INDISPONIBLE');
    expect(readFileSync(path)).toEqual(readFileSync(join(wsDir, 'files', '.contents', sha)));
    const lu3 = await a.call('meetings.get', { meetingId });
    expect(lu3.attachments[0]!.file.state).toBe('available');
  });

  it('contenu retiré du magasin ET fichier absent → missing non rétablissable ; restore → refus exact', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att, sha } = await attach(a, meetingId, 'annexe.txt', 'PIECE-ABSENTE');
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));
    unlinkSync(join(wsDir, 'files', '.contents', sha));

    const lu = await a.call('meetings.get', { meetingId });
    expect(lu.attachments[0]!.file).toEqual({ state: 'missing', restorable: false, detail: null });
    const e = await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
    expect(e.message).toBe('Le contenu de cette pièce jointe n’est pas sur ce poste : il ne peut pas être rétabli ici.');
  });

  it('ligne rejouée sans contenu (jamais reçue sur ce poste) → missing non rétablissable, refus exact', async () => {
    env = testEnv();
    // Poste A : opérations captées (espace d'équipe pour que la capture soit rejouable sous un compte).
    const a = app('a');
    const wsA = join(env.workspacesDir, 'ws-a');
    await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
    const { att, sha } = await attach(a, meeting.id, 'annexe.txt', 'JAMAIS-RECUE');

    // Seule l'écriture de la pièce est rejouée sur B : projet et réunion déjà présents par les opérations
    // captées avant elle ; le contenu n'arrive jamais au magasin de B.
    const b = app('b');
    const wsB = join(env.workspacesDir, 'ws-b');
    await b.call('workspace.create', { directory: wsB, name: 'Équipe' });
    const rb = recorder();
    contexts.get('sync')!.capture.setHook(rb.hook);
    const ops = r.ends
      .filter((e) => e.uncaptured === null && e.ok && e.method !== 'meetings.addAttachment')
      .map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT }));
    // `access.enableTeam` n'est pas capturable : projet et réunion seuls sont rejoués (ils le sont).
    for (const op of ops.filter((e) => e.method === 'projects.create' || e.method === 'meetings.schedule')) {
      expect(await contexts.get('sync')!.capture.replay(op), op.method).toMatchObject({ ok: true });
    }
    const addOp = r.ends
      .filter((e) => e.uncaptured === null && e.ok && e.method === 'meetings.addAttachment')
      .map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT }));
    expect(addOp).toHaveLength(1);
    expect(await contexts.get('sync')!.capture.replay(addOp[0]!)).toMatchObject({ ok: true });

    // La ligne existe (même identifiant) mais le fichier n'est pas là : missing, contenu jamais reçu.
    const row = b.requireSession().db.get<{ relative_path: string; sha256: string }>('SELECT * FROM meeting_attachments WHERE id = ?', att.id)!;
    expect(row).toMatchObject({ sha256: sha, relative_path: att.relativePath });
    expect(existsSync(join(wsB, ...row.relative_path.split('/')))).toBe(false);
    const lu = await b.call('meetings.get', { meetingId: meeting.id });
    expect(lu.attachments[0]!.file).toEqual({ state: 'missing', restorable: false, detail: null });
    // `sync.fetchContent` n'est pas branchée : la tentative défensive rend `UNSUPPORTED`, refus exact.
    const e = await rejects(b.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
    expect(e.message).toBe('Le contenu de cette pièce jointe n’est pas sur ce poste : il ne peut pas être rétabli ici.');
  });

  it('un dossier occupe le chemin déclaré → inaccessible ; restore → refus exact, rien d’écrasé', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att } = await attach(a, meetingId, 'annexe.txt', 'PIECE-BLOQUEE');
    const path = join(wsDir, ...att.relativePath.split('/'));
    unlinkSync(path);
    mkdirSync(path);

    const lu = await a.call('meetings.get', { meetingId });
    expect(lu.attachments[0]!.file.state).toBe('inaccessible');
    expect(lu.attachments[0]!.file.restorable).toBe(true);
    expect(lu.attachments[0]!.file.detail).toBe('n’est pas un fichier ordinaire');
    const e = await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
    expect(e.message).toBe('Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
    // Le dossier est resté tel quel : jamais écrasé.
    expect(existsSync(path)).toBe(true);
    rmSync(path, { recursive: true });
    // Une fois le chemin libéré, le rétablissement fonctionne.
    const restored = await a.call('meetings.restoreAttachmentFile', { id: att.id });
    expect(restored.file.state).toBe('available');
  });

  it('lien symbolique au chemin déclaré → inaccessible « lien » (ignoré avec motif si la plateforme refuse)', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att } = await attach(a, meetingId, 'annexe.txt', 'PIECE-LIEN');
    const path = join(wsDir, ...att.relativePath.split('/'));
    const target = join(env.root, 'cible-lien.txt');
    writeFileSync(target, 'AUTRE-FICHIER');
    unlinkSync(path);
    try {
      symlinkSync(target, path, 'file');
    } catch (e) {
      console.info(`Lien symbolique non créé sur ce poste (${(e as NodeJS.ErrnoException).code}) : cas ignoré, la garde lstatSync reste en place.`);
      return;
    }
    const lu = await a.call('meetings.get', { meetingId });
    expect(lu.attachments[0]!.file).toMatchObject({ state: 'inaccessible', detail: 'lien : jamais ouvert par Project OS' });
    const e = await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
    expect(e.message).toBe('Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
  });

  it('taille modifiée sur le poste → modified ; restore → refus « présent », le fichier n’est jamais écrasé', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att } = await attach(a, meetingId, 'annexe.txt', 'PIECE-ORIGINALE');
    const path = join(wsDir, ...att.relativePath.split('/'));
    writeFileSync(path, 'MODIFIEE-SUR-CE-POSTE-PLUS-LONGUE');

    const lu = await a.call('meetings.get', { meetingId });
    expect(lu.attachments[0]!.file).toEqual({ state: 'modified', restorable: true, detail: null });
    const e = await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
    expect(e.message).toBe('Le fichier de cette pièce jointe est présent : rien à rétablir.');
    // Le fichier modifié est resté tel quel : le rétablissement n'écrase jamais.
    expect(readFileSync(path, 'utf8')).toBe('MODIFIEE-SUR-CE-POSTE-PLUS-LONGUE');
  });

  it('fichier présent → restore → refus exact « présent »', async () => {
    env = testEnv();
    const { a, meetingId } = await meeting();
    const { att } = await attach(a, meetingId, 'annexe.txt', 'PIECE-PRESENTE');
    const e = await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
    expect(e.message).toBe('Le fichier de cette pièce jointe est présent : rien à rétablir.');
  });

  it('plusieurs pièces : états mélangés relevés individuellement dans meetings.get', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const ok = await attach(a, meetingId, 'presente.txt', 'PRESENTE');
    const gone = await attach(a, meetingId, 'supprimee.txt', 'SUPPRIMEE');
    const blocked = await attach(a, meetingId, 'bloquee.txt', 'BLOQUEE');
    const edited = await attach(a, meetingId, 'modifiee.txt', 'MODIF');

    unlinkSync(join(wsDir, ...gone.att.relativePath.split('/')));
    const blockedPath = join(wsDir, ...blocked.att.relativePath.split('/'));
    unlinkSync(blockedPath);
    mkdirSync(blockedPath);
    writeFileSync(join(wsDir, ...edited.att.relativePath.split('/')), 'MODIFIEE-PLUS-LONGUE');

    const lu = await a.call('meetings.get', { meetingId });
    const by = new Map(lu.attachments.map((x) => [x.id, x.file]));
    expect(by.get(ok.att.id)).toMatchObject({ state: 'available', restorable: true });
    expect(by.get(gone.att.id)).toMatchObject({ state: 'missing', restorable: true });
    expect(by.get(blocked.att.id)).toMatchObject({ state: 'inaccessible', detail: 'n’est pas un fichier ordinaire' });
    expect(by.get(edited.att.id)).toMatchObject({ state: 'modified' });
  });

  it('rétablissement : aucune opération captée, aucun événement, ligne et droits inchangés', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const { att } = await attach(a, meetingId, 'annexe.txt', 'A-RETABLIR');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));

    const before = a.requireSession().db.get('SELECT * FROM meeting_attachments WHERE id = ?', att.id);
    const eventsBefore = (await a.call('history.list', { entityId: meetingId })).length;
    const restored = await a.call('meetings.restoreAttachmentFile', { id: att.id });
    expect(restored.file.state).toBe('available');

    // Aucune transaction ni fin d'appel signalée : la réparation n'est jamais une opération synchronisée.
    expect(r.txs.filter((t) => t.method === 'meetings.restoreAttachmentFile')).toHaveLength(0);
    expect(r.ends.filter((e) => e.method === 'meetings.restoreAttachmentFile')).toHaveLength(0);
    expect(a.requireSession().db.get('SELECT * FROM meeting_attachments WHERE id = ?', att.id)).toEqual(before);
    const hist = await a.call('history.list', { entityId: meetingId });
    expect(hist.length).toBe(eventsBefore);
    expect(hist.some((e) => e.action.includes('restor'))).toBe(false);
  });

  it('mode équipe : un compte sans le droit « Rétablir le fichier » est refusé', async () => {
    env = testEnv();
    const { a, wsDir, alpha, meetingId } = await meeting();
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await a.call('access.createAccount', { name: 'Bob' });
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
    const { att } = await attach(a, meetingId, 'annexe.txt', 'PIECE-DROITS');
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));

    await a.call('access.selectAccount', { accountId: bob.id });
    await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'FORBIDDEN');
    // Le compte autorisé rétablit quand même — la réparation reste une action contrôlée, pas un droit nouveau.
    await a.call('access.selectAccount', { accountId: camille.id });
    const restored = await a.call('meetings.restoreAttachmentFile', { id: att.id });
    expect(restored.file.state).toBe('available');
  });

  it('historique : « Pièce jointe ajoutée » reste tracée alors que le fichier manque', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att } = await attach(a, meetingId, 'annexe.txt', 'PIECE-HISTORIQUE');
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));

    const lu = await a.call('meetings.get', { meetingId });
    expect(lu.attachments[0]!.file.state).toBe('missing');
    const hist = await a.call('history.list', { entityId: meetingId });
    const added = hist.find((e) => e.action === 'meetings.attachment_added');
    expect(added).toBeTruthy();
    expect(added!.data).toMatchObject({ attachmentId: att.id, fileName: 'annexe.txt' });
  });

  it('document invité inchangé : métadonnées seules des pièces jointes (ni état ni chemin)', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att, sha } = await attach(a, meetingId, 'annexe.txt', 'PIECE-INVITEE');
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));

    const svc = a.requireSession().service('meetings', (s) => new MeetingService(s));
    const doc = svc.guestDocument(meetingId);
    expect(doc).not.toBeNull();
    expect(doc!.attachments).toEqual([{ id: att.id, fileName: 'annexe.txt', size: att.size, sha256: sha }]);
    // Contrat invité figé : ni état ni chemin ne sortent — `file` reste une donnée propre au poste.
    expect(Object.keys(doc!.attachments[0]!).sort()).toEqual(['fileName', 'id', 'sha256', 'size']);
    const json = JSON.stringify(doc);
    for (const forbidden of ['absolutePath', 'relativePath', 'restorable', 'files/meetings']) {
      expect(json, forbidden).not.toContain(forbidden);
    }
  });
});
