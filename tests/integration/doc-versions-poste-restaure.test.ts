/**
 * DOC-1b-réduit, point 4 — poste restauré d'une sauvegarde antérieure à l'envoi puis postérieure ; poste réinscrit ; point
 * ancien (opération inconnue : `UNSUPPORTED`) ; poste ancien (message R-ANCIEN) (UC-42, UC-27, UC-25). Postes simulés.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { app, banc, bytesOf, dirOf, filesWithDigest, generated, identical, montage, nettoyer, rows, settle, sha, sync, variant, versionsOf, type Montage } from './doc-versions-montage';

afterEach(nettoyer);

const PASS = 'mot-de-passe-d-essai-0123456789';

/** Ferme le poste, restaure la sauvegarde dans un dossier neuf, l'ouvre et le réinscrit au point (jeton neuf, nœud neuf). */
async function restaurer(m: Montage, x: BackendApp, archive: string, name: string): Promise<BackendApp> {
  await x.call('workspace.close');
  const dir = join(banc.env.root, 'espaces', name);
  await x.call('backup.restore', { path: archive, directory: dir, password: PASS });
  await x.call('workspace.open', { directory: dir });
  await x.call('access.selectAccount', { accountId: m.camilleId });
  const token = m.token;
  await x.call('sync.configure', { url: m.url, profile: 'poste' });
  await x.call('sync.setToken', { token });
  await x.call('sync.register', { confirm: true });
  return x;
}

describe('DOC-1b — poste restauré (point 4)', () => {
  it('sauvegarde ANTÉRIEURE au geste, restaurée après l’envoi : la version arrive comme une version reçue, une seule fois, avec son fichier', async () => {
    const m = await montage();
    const { a, b, p, projectId, templateId } = m;
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const archive = join(banc.env.root, 'b-avant.posbackup');
    await b.call('backup.create', { destination: archive, password: PASS });
    const mine = variant('V2B.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    await sync(b);
    expect(versionsOf(p, documentId)).toHaveLength(2);
    await restaurer(m, b, archive, 'B-restaure-1');
    await settle(a, b);
    const vb = versionsOf(b, documentId);
    expect(vb.map((v) => v.version)).toEqual([1, 2]);
    expect(vb).toEqual(versionsOf(p, documentId));
    expect(sha(bytesOf(b, vb[1]!.relative_path))).toBe(sha(readFileSync(mine)));
    expect((await b.call('sync.journal')).received.failed).toEqual([]);
    identical(p, a, b);
  });

  it('sauvegarde POSTÉRIEURE au geste mais antérieure à l’envoi, restaurée après l’envoi : l’opération « ancien nœud » est renvoyée, le point ne la double pas', async () => {
    const m = await montage();
    const { a, b, p, projectId, templateId } = m;
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const mine = variant('V2B.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    const archive = join(banc.env.root, 'b-apres-geste.posbackup');
    await b.call('backup.create', { destination: archive, password: PASS });
    await sync(b);
    expect(versionsOf(p, documentId)).toHaveLength(2);
    await restaurer(m, b, archive, 'B-restaure-2');
    const journal = await b.call('sync.journal');
    const op = journal.entries.find((e) => e.method === 'documents.recordVersion');
    expect(op, JSON.stringify(journal.entries)).toBeTruthy();
    await settle(a, b);
    // Renvoi explicite (« Renvoyer ») si l'écriture est marquée renvoyable ; le point ne double jamais la version.
    const after = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.recordVersion')!;
    if (after.resendable) await b.call('sync.syncNow', { resend: [after.id] });
    await settle(a, b);
    expect(versionsOf(p, documentId).map((v) => v.version)).toEqual([1, 2]);
    expect(versionsOf(b, documentId)).toEqual(versionsOf(p, documentId));
    expect(versionsOf(a, documentId)).toEqual(versionsOf(p, documentId));
    expect(filesWithDigest(dirOf(b), sha(readFileSync(mine))).length).toBeGreaterThan(0);
    expect((await b.call('sync.journal')).received.failed).toEqual([]);
    identical(p, a, b);
  });

  it('poste réinscrit (oublié puis inscrit de nouveau) : une version non envoyée n’est ni perdue ni doublée', async () => {
    const m = await montage();
    const { a, b, p, projectId, templateId } = m;
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const mine = variant('V2B.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    await b.call('sync.forget');
    await b.call('sync.configure', { url: m.url, profile: 'poste' });
    await b.call('sync.setToken', { token: m.token });
    await b.call('sync.register', { confirm: true });
    await settle(a, b);
    const entry = (await b.call('sync.journal')).entries.find((e) => e.method === 'documents.recordVersion')!;
    if (entry.resendable) await b.call('sync.syncNow', { resend: [entry.id] });
    await settle(a, b);
    expect(versionsOf(p, documentId).map((v) => v.version)).toEqual([1, 2]);
    expect(versionsOf(b, documentId)).toEqual(versionsOf(p, documentId));
    expect(filesWithDigest(dirOf(b), sha(readFileSync(mine))).length).toBeGreaterThan(0);
    identical(p, a, b);
  });
});

const without = (modules: readonly BackendModule[], ...methods: string[]): BackendModule[] =>
  modules.map((m) =>
    m.id === 'documents'
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            const handlers = { ...m.createHandlers!(ctx) } as Record<string, unknown>;
            for (const x of methods) delete handlers[x];
            return handlers as ReturnType<NonNullable<BackendModule['createHandlers']>>;
          },
        }
      : m,
  );

describe('DOC-1b — point ancien et poste ancien (point 4)', () => {
  it('point ancien (il ne connaît pas documents.record*) : opération refusée UNSUPPORTED, le document et son fichier restent chez l’auteur, rien d’inventé au point', async () => {
    const { a, p, projectId, templateId } = await montage({ modulesPoint: without(BACKEND_MODULES, 'documents.recordCreation', 'documents.recordVersion') });
    const { documentId } = await generated(a, projectId, templateId);
    const r = await a.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, refused: 1 });
    const refused = (await a.call('sync.journal')).entries.find((e) => e.method === 'documents.recordCreation');
    expect(refused).toMatchObject({ state: 'refused', error: { code: 'UNSUPPORTED' } });
    expect(rows(p, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(0);
    expect(versionsOf(a, documentId)).toHaveLength(1);
    expect((await a.call('documents.get', { documentId })).versions).toHaveLength(1);
    // Ce refus n'est pas lisible tel quel par une personne : le cycle doit le dire en clair.
    expect((r as { message: string }).message).toMatch(/mis à jour|point/);
  });

  it('poste ancien (il ne connaît pas documents.record*) : une version ajoutée par A est sautée avec le message R-ANCIEN, dit une seule fois ; rien n’est écrit sur le poste ancien', async () => {
    const { a, b, projectId, templateId } = await montage({ modulesB: without(BACKEND_MODULES, 'documents.recordCreation', 'documents.recordVersion') });
    const { documentId } = await generated(a, projectId, templateId);
    await sync(a);
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, receivedFailed: 1 });
    expect((r as { message: string }).message).toContain('Ce poste doit être mis à jour');
    expect(rows(b, 'SELECT id FROM document_versions')).toEqual([]);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toEqual([]);
    expect(((await b.call('sync.syncNow')) as { message: string }).message).not.toContain('doit être mis à jour');
  });
});
