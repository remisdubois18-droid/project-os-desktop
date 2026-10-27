/**
 * DOC-1b-réduit, points 5 à 7 — la version cédée (refusée avec reprise) apparaît au dossier de récupération de K : une
 * entrée de sorte `document` produite par le module `documents`, sans copie du contenu côté K (source unique : le fichier
 * gardé par `documents` sous `files/documents/<document>/recovered/`), avec ses trois actions : « Enregistrer comme version
 * N+1 », « Exporter le fichier », « Abandonner » (UC-42, UC-27, UC-25). Postes simulés.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { banc, bytesOf, dirOf, generated, identical, montage, nettoyer, rows, settle, sha, sync, variant, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

/** A et B ajoutent « v2 » hors ligne ; A part le premier ; B converge : sa version est cédée. */
async function cession() {
  const m = await montage();
  const { a, b, projectId, templateId } = m;
  const { documentId } = await generated(a, projectId, templateId, 'Rapport A');
  await settle(a, b);
  await a.call('documents.importVersion', { documentId, sourcePath: variant('V2A.docx', 'Version de A'), note: 'de A' });
  const mineB = variant('V2B.docx', 'Version de B');
  await b.call('documents.importVersion', { documentId, sourcePath: mineB, note: 'de B' });
  await sync(a);
  await settle(a, b);
  return { ...m, documentId, mineB };
}

const entriesOf = async (x: BackendApp) => (await x.call('sync.recoveryList')).items;

describe('DOC-1b — la version cédée au dossier de récupération (point 5)', () => {
  it('une entrée de sorte « document » est produite pour la version cédée : fichier gardé par documents, aucune copie côté K', async () => {
    const { b, documentId, mineB } = await cession();
    const items = await entriesOf(b);
    expect(items).toHaveLength(1);
    const it0 = items[0]!;
    expect(it0).toMatchObject({ kind: 'document', entityKind: 'item', entityId: documentId, hasFile: true, size: readFileSync(mineB).length, sha256: sha(readFileSync(mineB)) });
    expect(it0.kindLabel).not.toBe('document');
    expect(it0.objectTitle).toBe('Rapport A');
    // Source unique : la ligne de K désigne le fichier de documents ; K n'en recopie rien sous `files/recovery/`.
    const recovered = join(dirOf(b), 'files', 'documents', documentId, 'recovered');
    expect(readdirSync(recovered)).toHaveLength(1);
    expect(existsSync(join(dirOf(b), 'files', 'recovery', it0.id))).toBe(false);
    const opened = await b.call('sync.recoveryOpen', { id: it0.id });
    expect(opened.absolutePath).toBe(join(recovered, readdirSync(recovered)[0]!));
    expect(sha(readFileSync(opened.absolutePath!))).toBe(sha(readFileSync(mineB)));
    expect(opened.text).toContain('version 2');
    expect(opened.text).toContain('Camille');
  });

  it('l’entrée est unique (le rejeu ne la double pas) et propre au compte et au poste : ni sur A ni sur le point', async () => {
    const { a, b, p, documentId } = await cession();
    await settle(a, b);
    await settle(a, b);
    expect(await entriesOf(b)).toHaveLength(1);
    expect(await entriesOf(a)).toEqual([]);
    expect(rows(p, `SELECT id FROM sync_recovery_items`)).toEqual([]);
    expect(rows(b, `SELECT kind FROM sync_recovery_items WHERE entity_id = ?`, documentId)).toEqual([{ kind: 'document' }]);
  });

  it('« Enregistrer comme version N+1 » : la copie de travail est enregistrée (v3), l’entrée est soldée et le fichier cédé retiré', async () => {
    const { a, b, p, documentId, mineB } = await cession();
    const entry = (await entriesOf(b))[0]!;
    expect((await b.call('documents.get', { documentId })).workingCopy).toBe('modified');
    expect(await b.call('documents.syncExternal', { documentId })).toEqual([expect.objectContaining({ version: 3 })]);
    await b.call('sync.recoveryErase', { ids: [entry.id], confirm: true });
    expect(await entriesOf(b)).toEqual([]);
    expect(existsSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'))).toBe(true);
    expect(readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'))).toEqual([]);
    await settle(a, b);
    const va = versionsOf(a, documentId);
    expect(va.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(sha(bytesOf(a, va[2]!.relative_path))).toBe(sha(readFileSync(mineB)));
    identical(p, a, b);
  });

  it('« Exporter le fichier » : le fichier cédé est copié tel quel dans le dossier choisi, l’entrée reste', async () => {
    const { b, documentId, mineB } = await cession();
    const entry = (await entriesOf(b))[0]!;
    const out = join(banc.env.root, 'export-recup');
    mkdirSync(out);
    const r = await b.call('sync.recoveryExport', { ids: [entry.id], destination: out });
    const docx = r.files.filter((f) => f.endsWith('.docx'));
    expect(docx).toHaveLength(1);
    expect(sha(readFileSync(docx[0]!))).toBe(sha(readFileSync(mineB)));
    expect(await entriesOf(b)).toHaveLength(1);
    expect(readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'))).toHaveLength(1);
  });

  it('« Abandonner » : la ligne est vidée et le fichier cédé retiré ; la copie de travail et les versions du document ne bougent pas', async () => {
    const { a, b, p, documentId } = await cession();
    const entry = (await entriesOf(b))[0]!;
    const before = versionsOf(b, documentId);
    const detail = await b.call('documents.get', { documentId });
    await b.call('sync.recoveryErase', { ids: [entry.id], confirm: true });
    expect(await entriesOf(b)).toEqual([]);
    expect(readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'))).toEqual([]);
    expect(versionsOf(b, documentId)).toEqual(before);
    expect(existsSync(detail.workingPath!)).toBe(true);
    await settle(a, b);
    identical(p, a, b);
  });

  it('plusieurs versions cédées d’un coup (deux versions locales de B) : une entrée par version, chacune avec son fichier', async () => {
    const m = await montage();
    const { a, b, projectId, templateId } = m;
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2A.docx', 'A') });
    await b.call('documents.importVersion', { documentId, sourcePath: variant('V2B.docx', 'B2') });
    await b.call('documents.importVersion', { documentId, sourcePath: variant('V3B.docx', 'B3') });
    await sync(a);
    await settle(a, b);
    const items = await entriesOf(b);
    expect(items.map((i) => i.kind)).toEqual(['document', 'document']);
    expect(new Set(items.map((i) => i.sha256)).size).toBe(2);
    expect(readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered'))).toHaveLength(2);
  });

  it('la même version cédée deux fois sous le même nom (octets différents) ne remplace jamais le premier fichier gardé', async () => {
    const m = await montage();
    const { a, b, projectId, templateId } = m;
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    // Premier conflit sur v2.
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2A.docx', 'A2') });
    const first = variant('B2-1.docx', 'B premier');
    await b.call('documents.importVersion', { documentId, sourcePath: first });
    await sync(a);
    await settle(a, b);
    // B efface l'entrée mais pas le fichier… puis un second conflit sur la version suivante (v3 de B cédée) : noms distincts par numéro.
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V3A.docx', 'A3') });
    const second = variant('B3-1.docx', 'B second');
    await b.call('documents.importVersion', { documentId, sourcePath: second });
    await sync(a);
    await settle(a, b);
    const kept = readdirSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered')).map((f) => sha(readFileSync(join(dirOf(b), 'files', 'documents', documentId, 'recovered', f))));
    // v2 (premier) cédée, puis la copie de travail relevée (v3 « premier » de nouveau) et v4 (second) cédées : trois fichiers
    // gardés, deux contenus distincts, aucun remplacé.
    expect([...new Set(kept)].sort()).toEqual([sha(readFileSync(first)), sha(readFileSync(second))].sort());
    expect(kept).toHaveLength((await entriesOf(b)).length);
  });

  it('réalignement du poste : l’entrée et le fichier gardé par documents survivent à l’échange des copies', async () => {
    const { a, b, p, documentId, mineB } = await cession();
    const entry = (await entriesOf(b))[0]!;
    b.requireSession().db.run(`INSERT INTO sync_state (key, value) VALUES ('realign_requested', '1')`);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    await settle(a, b);
    const after = await entriesOf(b);
    expect(after.map((i) => i.id)).toContain(entry.id);
    expect(after.find((i) => i.id === entry.id)).toMatchObject({ kind: 'document', hasFile: true, sha256: sha(readFileSync(mineB)) });
    const recovered = join(dirOf(b), 'files', 'documents', documentId, 'recovered');
    expect(readdirSync(recovered)).toHaveLength(1);
    expect(sha(readFileSync(join(recovered, readdirSync(recovered)[0]!)))).toBe(sha(readFileSync(mineB)));
    identical(p, a, b);
  });
});

describe('DOC-1b — « votre copie part de la version N ; la version M est arrivée » (point 6)', () => {
  it('copie modifiée de B, version 2 arrivée de A : le détail dit d’où part la copie ; copie intacte ou à jour : rien', async () => {
    const m = await montage();
    const { a, b, projectId, templateId } = m;
    const { documentId, workingPath } = await generated(a, projectId, templateId);
    await settle(a, b);
    expect(await b.call('documents.get', { documentId })).not.toHaveProperty('workingCopyBase');
    const pathB = (await b.call('documents.pathToOpen', { documentId })).path;
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V2A.docx', 'Version de A') });
    await sync(a);
    // Copie intacte (rafraîchie à l'ouverture) : aucun message.
    await sync(b);
    expect(await b.call('documents.get', { documentId })).not.toHaveProperty('workingCopyBase');
    // Copie modifiée par B (hors application) avant l'arrivée d'une nouvelle version.
    const { editDocx, setControlText } = await import('../fixtures/documents/docx-builder');
    editDocx(pathB, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Modifié par B') : x));
    await a.call('documents.importVersion', { documentId, sourcePath: variant('V3A.docx', 'Version 3 de A') });
    await sync(a);
    await sync(b);
    const detail = await b.call('documents.get', { documentId });
    expect(detail.workingCopy).toBe('modified');
    expect(detail.workingCopyBase).toEqual({ version: 1, latestVersion: 3 });
    // Une fois la copie enregistrée comme version suivante, elle part de la dernière version : plus de message.
    await b.call('documents.syncExternal', { documentId });
    expect(await b.call('documents.get', { documentId })).not.toHaveProperty('workingCopyBase');
    void workingPath;
  });
});

