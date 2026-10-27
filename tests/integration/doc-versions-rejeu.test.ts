/**
 * DOC-1b-réduit, point 2 — rejeu interrompu : arrêt entre la transaction du gestionnaire et la marque d'envoi ou de
 * réception ; un seul effet, pas de doublon de ligne ni de fichier orphelin (UC-42, UC-27, UC-25). Postes simulés.
 *
 * Un arrêt est simulé en remettant la marque d'avancement ou d'envoi du poste en arrière après le cycle : le poste
 * retrouve l'état qu'il aurait eu s'il s'était arrêté juste après la transaction du gestionnaire.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bytesOf, dirOf, generated, identical, montage, nettoyer, rows, settle, sha, sync, variant, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

const listFiles = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).sort() : []);

describe('DOC-1b — rejeu interrompu (point 2)', () => {
  it('réception : l’avancement du poste est remis en arrière après le rejeu (arrêt avant la marque) — la version n’est écrite qu’une fois, sans fichier orphelin', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2.docx', 'Deuxième') });
    await sync(a);
    const before = rows<{ value: string }>(b, `SELECT value FROM sync_state WHERE key = 'last_seq'`)[0]!.value;
    await sync(b);
    const after = rows<{ value: string }>(b, `SELECT value FROM sync_state WHERE key = 'last_seq'`)[0]!.value;
    expect(Number(after)).toBeGreaterThan(Number(before));
    // Arrêt simulé : la version est écrite et la réception notée, mais l'avancement du tirage n'a pas été enregistré.
    b.requireSession().db.run(`UPDATE sync_state SET value = ? WHERE key = 'last_seq'`, before);
    const dir = join(dirOf(b), 'files', 'documents', documentId, 'versions');
    const files = listFiles(dir);
    await settle(a, b);
    expect(versionsOf(b, documentId).map((v) => v.version)).toEqual([1, 2]);
    expect(listFiles(dir)).toEqual(files);
    expect((await b.call('sync.journal')).received.failed).toEqual([]);
    identical(p, a, b);
  });

  it('envoi : l’opération reste marquée « à envoyer » alors que le point l’a déjà acceptée (arrêt avant la marque) — le renvoi n’ajoute ni ligne ni fichier', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    const mine = variant('V2B.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mine });
    await sync(b);
    expect(versionsOf(p, documentId).map((v) => v.version)).toEqual([1, 2]);
    // Arrêt simulé : le point a accepté, mais le poste n'a pas noté l'envoi.
    const op = rows<{ id: string }>(b, `SELECT id FROM sync_ops WHERE method = 'documents.recordVersion'`)[0]!;
    b.requireSession().db.run(`UPDATE sync_ops SET state = 'pending' WHERE id = ?`, op.id);
    const r = await b.call('sync.syncNow');
    expect(r).toMatchObject({ ok: true, refused: 0 });
    await settle(a, b);
    expect(versionsOf(p, documentId).map((v) => `${v.version}:${v.sha256}`)).toEqual(versionsOf(a, documentId).map((v) => `${v.version}:${v.sha256}`));
    expect(versionsOf(p, documentId)).toHaveLength(2);
    expect(versionsOf(b, documentId)).toEqual(versionsOf(p, documentId));
    expect(listFiles(join(dirOf(p), 'files', 'documents', documentId, 'versions'))).toEqual([]);
    expect(sha(bytesOf(a, versionsOf(a, documentId)[1]!.relative_path))).toBe(sha(readFileSync(mine)));
    identical(p, a, b);
  });

  it('création : la même opération « création » rejouée deux fois (arrêt avant la marque) ne crée qu’un document', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await sync(a);
    const before = rows<{ value: string }>(b, `SELECT value FROM sync_state WHERE key = 'last_seq'`)[0]!.value;
    await sync(b);
    b.requireSession().db.run(`UPDATE sync_state SET value = ? WHERE key = 'last_seq'`, before);
    await settle(a, b);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', documentId)).toHaveLength(1);
    expect(versionsOf(b, documentId)).toHaveLength(1);
    expect((await b.call('sync.journal')).received.failed).toEqual([]);
    identical(p, a, b);
  });

  it('limite connue : un fichier cédé resté au chemin de la version du point (arrêt entre la validation et son retrait) est dit « altéré », rien n’est perdu', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2A.docx', 'Version de A') });
    const mineB = variant('V2B.docx', 'Version de B');
    await b.call('documents.importVersion', { documentId, sourcePath: mineB });
    await sync(a);
    await settle(a, b);
    const v2 = versionsOf(b, documentId)[1]!;
    // Arrêt simulé entre la transaction du rejeu et le retrait du fichier cédé : ses octets sont restés au chemin de la version 2.
    const path = join(dirOf(b), ...v2.relative_path.split('/'));
    writeFileSync(path, readFileSync(mineB));
    // Le produit ne l'ouvre pas et le dit en clair (jamais une version d'équipe servie avec les octets d'un autre) ; le travail
    // cédé est, lui, déjà gardé sous « recovered » : le reliquat peut être retiré sans perte (voir « Limites » de la fiche).
    await expect(b.call('documents.pathToOpen', { documentId, versionId: v2.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringContaining('altéré') });
    const kept = readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'));
    expect(kept).toHaveLength(1);
    expect(sha(readFileSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered', kept[0]!)))).toBe(sha(readFileSync(mineB)));
  });
});
