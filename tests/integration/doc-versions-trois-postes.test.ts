/**
 * DOC-1b-réduit, point 3 — trois postes (A, B, C) qui ajoutent des versions hors ligne tour à tour sur des documents déjà
 * répliqués : mêmes numéros partout après convergence, aucune ligne perdue ni écrasée, ordre du point respecté (UC-42, UC-27,
 * UC-25). Postes simulés.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { bytesOf, dirOf, filesWithDigest, generated, identical, montage, nettoyer, rows, settle, sha, sync, variant, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

describe('DOC-1b — trois postes, versions hors ligne (point 3)', () => {
  it('trois documents déjà répliqués, une version hors ligne par poste sur un document différent : tout arrive partout, mêmes numéros', async () => {
    const { a, b, p, projectId, templateId, addPoste } = await montage();
    const c = await addPoste('C');
    const d1 = (await generated(a, projectId, templateId, 'Document 1')).documentId;
    const d2 = (await generated(a, projectId, templateId, 'Document 2')).documentId;
    const d3 = (await generated(a, projectId, templateId, 'Document 3')).documentId;
    await settle(a, b, c);
    const fa = variant('A.docx', 'de A');
    const fb = variant('B.docx', 'de B');
    const fc = variant('C.docx', 'de C');
    await a.call('documents.importVersion', { documentId: d1, sourcePath: fa });
    await b.call('documents.importVersion', { documentId: d2, sourcePath: fb });
    await c.call('documents.importVersion', { documentId: d3, sourcePath: fc });
    await sync(c);
    await sync(a);
    await sync(b);
    await settle(a, b, c);
    for (const [d, f] of [[d1, fa], [d2, fb], [d3, fc]] as const) {
      for (const x of [a, b, c, p]) {
        expect(versionsOf(x, d).map((v) => v.version), `numéros de ${d}`).toEqual([1, 2]);
        expect(x === p ? sha(readFileSync(f)) : sha(bytesOf(x, versionsOf(x, d)[1]!.relative_path))).toBe(sha(readFileSync(f)));
      }
    }
    identical(p, a, b, c);
  });

  it('le même document : A puis B puis C ajoutent chacun « la version suivante » hors ligne ; l’ordre du point est respecté, les versions cédées sont gardées', async () => {
    const { a, b, p, projectId, templateId, addPoste } = await montage();
    const c = await addPoste('C');
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b, c);
    const fa = variant('A.docx', 'de A');
    const fb = variant('B.docx', 'de B');
    const fc = variant('C.docx', 'de C');
    // Les trois postes sont hors ligne et partent de la version 1.
    await a.call('documents.importVersion', { documentId, sourcePath: fa, note: 'A' });
    await b.call('documents.importVersion', { documentId, sourcePath: fb, note: 'B' });
    await c.call('documents.importVersion', { documentId, sourcePath: fc, note: 'C' });
    // Le point reçoit tour à tour A, B, C : seule la première est retenue, les deux autres sont refusées avec leur fichier gardé.
    await sync(a);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    expect(await c.call('sync.syncNow')).toMatchObject({ ok: true, refused: 1 });
    await settle(a, b, c);
    const finalA = versionsOf(a, documentId);
    expect(finalA.map((v) => `${v.version}:${v.source}`)).toEqual(['1:generated', '2:imported']);
    expect(sha(bytesOf(a, finalA[1]!.relative_path))).toBe(sha(readFileSync(fa)));
    for (const x of [b, c, p]) expect(versionsOf(x, documentId)).toEqual(finalA);
    // Aucune ligne perdue : les fichiers de B et de C existent encore chez eux (copie de travail et dossier « recovered »).
    expect(filesWithDigest(dirOf(b), sha(readFileSync(fb))).length).toBeGreaterThan(0);
    expect(filesWithDigest(dirOf(c), sha(readFileSync(fc))).length).toBeGreaterThan(0);
    // B puis C enregistrent leur travail comme version suivante : numéros 3 et 4, identiques partout.
    expect(await b.call('documents.syncExternal', { documentId })).toEqual([expect.objectContaining({ version: 3 })]);
    await settle(a, b, c);
    expect(await c.call('documents.syncExternal', { documentId })).toEqual([expect.objectContaining({ version: 4 })]);
    await settle(a, b, c);
    const all = versionsOf(a, documentId);
    expect(all.map((v) => v.version)).toEqual([1, 2, 3, 4]);
    for (const x of [b, c, p]) expect(versionsOf(x, documentId)).toEqual(all);
    expect(sha(bytesOf(c, all[3]!.relative_path))).toBe(sha(readFileSync(fc)));
    expect(sha(bytesOf(a, all[2]!.relative_path))).toBe(sha(readFileSync(fb)));
    identical(p, a, b, c);
  });

  it('versions en chaîne tour à tour (chacun a tiré avant d’écrire) : v2 de A, v3 de B, v4 de C, v5 de A, sans refus', async () => {
    const { a, b, p, projectId, templateId, addPoste } = await montage();
    const c = await addPoste('C');
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b, c);
    let n = 1;
    for (const x of [a, b, c, a, b]) {
      await settle(a, b, c);
      n += 1;
      await x.call('documents.importVersion', { documentId, sourcePath: variant(`T${n}.docx`, `tour ${n}`) });
      expect(await x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    }
    await settle(a, b, c);
    expect(versionsOf(p, documentId).map((v) => v.version)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const x of [a, b, c]) expect(versionsOf(x, documentId)).toEqual(versionsOf(p, documentId));
    expect(rows(p, 'SELECT DISTINCT relative_path FROM document_versions WHERE document_id = ?', documentId)).toHaveLength(6);
    identical(p, a, b, c);
  });
});
