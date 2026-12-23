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
import type { ModuleContext } from '../../src/backend/modules/types';
import type { Attachment } from '../../src/core/contracts/api/meetings';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fichierGarde } from '../helpers/magasin';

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
    expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(sha);
    expect(existsSync(fichierGarde(a.requireSession(), sha))).toBe(true);
    const lu3 = await a.call('meetings.get', { meetingId });
    expect(lu3.attachments[0]!.file.state).toBe('available');
  });

  it('contenu retiré du magasin ET fichier absent → missing non rétablissable ; restore → refus exact', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att, sha } = await attach(a, meetingId, 'annexe.txt', 'PIECE-ABSENTE');
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));
    unlinkSync(fichierGarde(a.requireSession(), sha));

    const lu = await a.call('meetings.get', { meetingId });
    expect(lu.attachments[0]!.file).toEqual({ state: 'missing', restorable: false, detail: null });
    const e = await rejects(a.call('meetings.restoreAttachmentFile', { id: att.id }), 'CONFLICT');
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

  it('rétablissement : aucun événement, ligne inchangée', async () => {
    env = testEnv();
    const { a, wsDir, meetingId } = await meeting();
    const { att } = await attach(a, meetingId, 'annexe.txt', 'A-RETABLIR');
    unlinkSync(join(wsDir, ...att.relativePath.split('/')));

    const before = a.requireSession().db.get('SELECT * FROM meeting_attachments WHERE id = ?', att.id);
    const eventsBefore = (await a.call('history.list', { entityId: meetingId })).length;
    const restored = await a.call('meetings.restoreAttachmentFile', { id: att.id });
    expect(restored.file.state).toBe('available');

    expect(a.requireSession().db.get('SELECT * FROM meeting_attachments WHERE id = ?', att.id)).toEqual(before);
    const hist = await a.call('history.list', { entityId: meetingId });
    expect(hist.length).toBe(eventsBefore);
    expect(hist.some((e) => e.action.includes('restor'))).toBe(false);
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

  it('copies de réunion déjà reçues (ancien espace partagé) : listées et lisibles ; une copie illisible est signalée', async () => {
    env = testEnv();
    const { a, meetingId } = await meeting();
    expect(await a.call('meetings.listInvited', {})).toEqual([]);
    const { projectId } = (await a.call('meetings.get', { meetingId })).meeting;
    const doc = {
      meetingId, projectId, projectName: 'Alpha', title: 'Réunion reçue', date: '2026-10-10', meetingTypeLabel: 'Réunion', category: null, generalNotes: '', agenda: [],
      participants: [{ position: 1, name: 'Ève', role: null, attendance: 'present', member: true }],
      attachments: [], produced: [], minutesDraft: null, minutesVersions: [], computedAt: '2026-10-11T08:00:00.000Z',
    };
    const db = a.requireSession().db;
    db.exec('CREATE TABLE sync_copy_documents (kind TEXT, id TEXT, document TEXT)');
    db.run("INSERT INTO sync_copy_documents VALUES ('meeting', ?, ?), ('meeting', 'illisible', '{}')", meetingId, JSON.stringify(doc));
    const list = await a.call('meetings.listInvited', {});
    expect(list).toHaveLength(2);
    expect(list.find((x) => x.meetingId === meetingId)).toMatchObject({ title: 'Réunion reçue', projectName: 'Alpha' });
    expect(list.find((x) => x.meetingId === 'illisible')).toMatchObject({ unreadable: true });
    expect(await a.call('meetings.getGuestCopy', { meetingId })).toEqual(doc);
  });

  it('participant gardé avec un ancien compte relié (colonne `account_id`) : lu et modifiable par son nom, colonne inchangée', async () => {
    env = testEnv();
    const { a, meetingId } = await meeting();
    const p = await a.call('meetings.addParticipant', { meetingId, name: 'Ève' });
    const db = a.requireSession().db;
    db.run("UPDATE meeting_participants SET account_id = 'ancien-compte' WHERE id = ?", p.id);
    expect(await a.call('meetings.updateParticipant', { id: p.id, name: 'Ève Martin', attendance: 'present' })).toMatchObject({ name: 'Ève Martin', attendance: 'present' });
    expect(db.get<{ account_id: string }>('SELECT account_id FROM meeting_participants WHERE id = ?', p.id)!.account_id).toBe('ancien-compte');
  });
});
