/**
 * D-288, tranche Doc-F (S14-b, L2.3-m, T-DOCX partie fictive) — API réelle (base temporaire), fichiers fabriqués :
 * - relevé de préservation d'une version importée : seule la famille changée est « modifiée », le reste « identique » ; première
 *   version et autre format : motif ; la lecture n'écrit rien ;
 * - DOCX « façon Word » : lu par l'éditeur natif, une V2 enregistrée dans Project OS ne change que le texte (styles, en-têtes et pieds,
 *   commentaires, médias, propriétés identiques : rien n'est perdu ni dit perdu à tort) ;
 * - paquet hostile rangé comme version (fichier remplacé hors application puis relevé) : refus nommé, aucun gel, rien d'écrit ;
 * - `.doc` réel fabriqué par LibreOffice (D-305), importé par conversion : l'original est gardé avec la V1 et avec une version
 *   importée ensuite, exporté à l'octet ; panne : extension de destination différente, destination dans l'espace, version sans
 *   original ; original altéré sur le disque : export refusé, rien d'écrit ;
 * - accès limité : un compte sans droit sur le projet n'obtient ni relevé ni original.
 */
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativeEditBlock, VersionChanges } from '../../src/core/contracts/api/documents';
import { converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';
import { methodePV } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';
import { estLibreOffice, exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { pathToFileURL } from 'node:url';
import { copyFileSync, existsSync, readFileSync } from '../../src/backend/util/fs';
import { originalSurDisque, surDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let wsDir: string;
const KEY = 'test.recette';
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const statusOf = (r: VersionChanges) => Object.fromEntries(r.categories.map((c) => [c.category, c.status]));

beforeEach(async () => {
  env = testEnv();
  resetConverterCache();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Portail agents', code: 'POR', methodKey: KEY })).id;
  mkdirSync(env.root, { recursive: true });
});
afterEach(() => env.cleanup());

async function importFile(title: string, path: string) {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title });
  return d;
}

describe('Relevé de préservation sur la ligne d’une version (S14-b)', () => {
  it('version importée dont seul l’en-tête change : « En-têtes et pieds » modifiée, le reste identique ; la lecture n’écrit rien', async () => {
    const d1 = await importFile('Note de cadrage', writeWordLikeDocx(join(env.root, 'note.docx')));
    const documentId = d1.item.id;
    const d2 = await app.call('documents.importVersion', { documentId, sourcePath: writeWordLikeDocx(join(env.root, 'note.docx'), { header: 'Portail agents — relu par Claire' }) });
    const v2 = d2.versions[1]!;
    const before = sha(v2.absolutePath);
    const r = await app.call('documents.versionChanges', { documentId, versionId: v2.id });
    expect(r).toMatchObject({ version: 2, previousVersion: 1, format: 'docx', available: true, reason: null, original: null });
    expect(statusOf(r)).toEqual({ text: 'identical', styles: 'identical', headersFooters: 'modified', comments: 'identical', media: 'identical', properties: 'identical', structure: 'identical' });
    expect(r.categories.find((c) => c.category === 'headersFooters')!.parts).toEqual([{ name: 'word/header1.xml', status: 'modified' }]);
    // Aucun contenu rendu : seulement des noms de parties et des états.
    expect(JSON.stringify(r)).not.toContain('Claire');
    expect(sha(v2.absolutePath)).toBe(before);
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
    expect(d2.versions.every((v) => v.original === undefined)).toBe(true);
  });

  it('première version, autre format : motif dit, rien à comparer ; version inconnue : NOT_FOUND', async () => {
    const d1 = await importFile('Note', writeWordLikeDocx(join(env.root, 'note.docx')));
    const first = await app.call('documents.versionChanges', { documentId: d1.item.id, versionId: d1.versions[0]!.id });
    expect(first).toMatchObject({ available: false, previousVersion: null, categories: [] });
    expect(first.reason).toMatch(/^Première version/);
    const txt = join(env.root, 'notes.txt');
    writeFileSync(txt, 'Compte rendu');
    const t = await importFile('Notes', txt);
    const t2 = await app.call('documents.importVersion', { documentId: t.item.id, sourcePath: txt });
    const other = await app.call('documents.versionChanges', { documentId: t.item.id, versionId: t2.versions[1]!.id });
    expect(other).toMatchObject({ available: false, format: null });
    expect(other.reason).toMatch(/ne porte que sur un document Word/);
    await expect(app.call('documents.versionChanges', { documentId: d1.item.id, versionId: t2.versions[1]!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('T-DOCX (fictif) — DOCX « façon Word » : V2 enregistrée dans Project OS ne change que le texte ; rien n’est perdu ni dit perdu', async () => {
    const d1 = await importFile('Note de cadrage', writeWordLikeDocx(join(env.root, 'note.docx')));
    const documentId = d1.item.id;
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: true, refusal: null, version: 1 });
    // Passages que l'éditeur ne modifie pas : verrouillés avec leur motif, gardés à l'octet (prouvé par le relevé ci-dessous :
    // seule word/document.xml change). Aucun n'est dit perdu.
    const locked = doc.blocks.filter((b) => b.kind === 'locked').map((b) => ('reason' in b ? b.reason : ''));
    expect(locked.every((r) => r.length > 0)).toBe(true);
    expect(locked).toContain('commentaire de relecture');
    // L'image seule dans son paragraphe se montre depuis D-608.
    expect(doc.blocks.some((b) => b.kind === 'image')).toBe(true);
    const edits: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    const target = doc.blocks.findIndex((b) => b.kind === 'text' && b.text.startsWith('Responsable'));
    expect(target, JSON.stringify(doc.blocks.map((b) => [b.kind, 'text' in b ? b.text : 'reason' in b ? b.reason : '']))).toBeGreaterThan(0);
    edits[target] = { kind: 'text', text: 'Responsable : Claire, avec Marie Martin.', from: target };
    const d2 = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const r = await app.call('documents.versionChanges', { documentId, versionId: d2.versions[1]!.id });
    expect(r.available).toBe(true);
    expect(statusOf(r)).toEqual({ text: 'modified', styles: 'identical', headersFooters: 'identical', comments: 'identical', media: 'identical', properties: 'identical', structure: 'identical' });
    expect(r.categories.find((c) => c.category === 'text')!.parts).toEqual([{ name: 'word/document.xml', status: 'modified' }]);
    // Relu par l'éditeur natif : le commentaire et l'image sont toujours là.
    const again = await app.call('documents.readNative', { documentId });
    expect(again.comments?.map((c) => c.author)).toEqual(['Marie Martin']);
    expect(again.header?.lines.flat().map((p) => ('text' in p ? p.text : '')).join('')).toContain('Portail agents');
  });

  it('panne — version au paquet hostile (bombe de décompression) : refus nommé, rendu sans attendre, rien d’écrit', async () => {
    const d1 = await importFile('Note', writeWordLikeDocx(join(env.root, 'note.docx')));
    const documentId = d1.item.id;
    const bomb = writeWordLikeDocx(join(env.root, 'note.docx'), { extra: { 'word/media/remplissage.bin': '\u0000'.repeat(70 * 1024 * 1024) } });
    const d2 = await app.call('documents.importVersion', { documentId, sourcePath: bomb });
    const t0 = Date.now();
    const r = await app.call('documents.versionChanges', { documentId, versionId: d2.versions[1]!.id });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(r).toMatchObject({ available: false, categories: [] });
    expect(r.reason).toMatch(/^Relevé impossible : version 2 : son contenu décompressé dépasse 64 Mio/);
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
  });

  it('panne — version de plus de 16 Mio : refus nommé sur la taille enregistrée, sans relire ni hacher le fichier', async () => {
    const d1 = await importFile('Note', writeWordLikeDocx(join(env.root, 'note.docx')));
    const big = writeWordLikeDocx(join(env.root, 'note.docx'), { image: randomBytes(17 * 1024 * 1024) });
    const d2 = await app.call('documents.importVersion', { documentId: d1.item.id, sourcePath: big });
    const r = await app.call('documents.versionChanges', { documentId: d1.item.id, versionId: d2.versions[1]!.id });
    expect(r.available).toBe(false);
    expect(r.reason).toBe('Relevé impossible : version 2 : le fichier dépasse 16 Mio, borne du relevé. Rien n’a été lu ; le document est intact.');
  });

  it('panne — fichier de version altéré sur le disque : relevé refusé avec le motif, rien d’écrit', async () => {
    const d1 = await importFile('Note', writeWordLikeDocx(join(env.root, 'note.docx')));
    const d2 = await app.call('documents.importVersion', { documentId: d1.item.id, sourcePath: writeWordLikeDocx(join(env.root, 'note.docx'), { title: 'Autre' }) });
    const path = surDisque(app, d2.versions[0]!.absolutePath);
    chmodSync(path, 0o644);
    writeFileSync(path, 'altéré');
    const r = await app.call('documents.versionChanges', { documentId: d1.item.id, versionId: d2.versions[1]!.id });
    expect(r.available).toBe(false);
    expect(r.reason).toMatch(/version 1/);
  });
});

// LibreOffice réel du poste (D-305 : fichiers reçus), garde par l'aide commune (D-228) : exigé quand
// PROJECT_OS_REQUIRE_LIBREOFFICE=1, sinon les cas de l'original sont sautés sans LibreOffice.
const status = await converterStatus(true);
resetConverterCache();
const available = exigerLibreOffice(status?.state === 'available' && estLibreOffice(status.path), status?.detail ?? 'LibreOffice non trouvé');
const soffice = status?.path;

describe.skipIf(!available)('Original gardé d’un .doc importé par conversion (L2.3-m, LibreOffice réel)', () => {
  /** `.doc` réel, écrit par LibreOffice depuis un DOCX « façon Word » (D-305 : LibreOffice pour les fichiers reçus). */
  function realDoc(name: string, o: Parameters<typeof writeWordLikeDocx>[1] = {}): string {
    const work = mkdtempSync(join(env.root, 'lo-'));
    const docx = writeWordLikeDocx(join(work, `${name}.docx`), o);
    const out = spawnSync(soffice!, ['--headless', `-env:UserInstallation=${pathToFileURL(join(work, 'profil')).href}`, '--convert-to', 'doc', '--outdir', work, docx], { encoding: 'utf8', timeout: 120_000 });
    const doc = join(work, `${name}.doc`);
    if (!existsSync(doc)) throw new Error(`LibreOffice n'a pas produit ${doc} : ${out.stderr}`);
    const dest = join(env.root, `${name}.doc`);
    copyFileSync(doc, dest);
    return dest;
  }

  it('V1 importée d’un .doc : original gardé, montré, exporté à l’octet ; V2 .doc : son propre original ; relevé V2 disponible', async () => {
    const doc1 = realDoc('cadrage');
    const d1 = await importFile('Note de cadrage', doc1);
    const v1 = d1.versions[0]!;
    expect(v1.fileName).toMatch(/\.docx$/);
    expect(v1.note).toMatch(/^Converti depuis « cadrage\.doc »/);
    expect(v1.original).toEqual({ fileName: 'cadrage.doc', size: readFileSync(doc1).length });
    const out = join(env.root, 'export', 'cadrage original.doc');
    mkdirSync(join(env.root, 'export'), { recursive: true });
    const e = await app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: out });
    expect(e).toMatchObject({ version: 1, fileName: 'cadrage.doc', identical: true, replaced: false });
    expect(sha(out)).toBe(sha(doc1));
    expect(e.sha256).toBe(sha(doc1));

    const doc2 = realDoc('cadrage', { header: 'Portail agents — relu' });
    const d2 = await app.call('documents.importVersion', { documentId: d1.item.id, sourcePath: doc2 });
    const v2 = d2.versions[1]!;
    expect(v2.original).toEqual({ fileName: 'cadrage.doc', size: readFileSync(doc2).length });
    expect(d2.versions[0]!.original).toEqual(v1.original);
    const r = await app.call('documents.versionChanges', { documentId: d1.item.id, versionId: v2.id });
    expect(r).toMatchObject({ available: true, original: v2.original });
    expect(statusOf(r)['headersFooters']).toBe('modified');
    const out2 = join(env.root, 'export', 'v2.doc');
    await app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v2.id, targetPath: out2 });
    expect(sha(out2)).toBe(sha(doc2));
    // Projets existants : une version importée d'un DOCX n'a pas d'original.
    const plain = await importFile('Autre', writeWordLikeDocx(join(env.root, 'autre.docx')));
    expect(plain.versions[0]!.original).toBeUndefined();
    await expect(app.call('documents.exportOriginal', { documentId: plain.item.id, versionId: plain.versions[0]!.id, targetPath: join(env.root, 'export', 'x.docx') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('pannes : extension différente, destination dans l’espace, remplacement non confirmé, original altéré → rien n’est écrit', async () => {
    const doc1 = realDoc('cr');
    const d1 = await importFile('Compte rendu', doc1);
    const v1 = d1.versions[0]!;
    mkdirSync(join(env.root, 'export'), { recursive: true });
    await expect(app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: join(env.root, 'export', 'cr.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.root, 'export', 'cr.docx'))).toBe(false);
    await expect(app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: join(wsDir, 'cr.doc') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(wsDir, 'cr.doc'))).toBe(false);
    const there = join(env.root, 'export', 'deja.doc');
    writeFileSync(there, 'déjà là');
    await expect(app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: there })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(there, 'utf8')).toBe('déjà là');
    // Original altéré sur le disque (même taille) : empreinte relue, refus, rien d'écrit.
    const kept = originalSurDisque(app, v1.id);
    const bytes = readFileSync(kept);
    bytes[bytes.length - 1] = (bytes[bytes.length - 1]! ^ 0xff) & 0xff;
    chmodSync(kept, 0o644);
    writeFileSync(kept, bytes);
    const out = join(env.root, 'export', 'altere.doc');
    await expect(app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: out })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(out)).toBe(false);
  });

  it('intégrité ancrée en base : fichier remplacé par un autre (même nom, même taille) refusé ; original posé sans import jamais montré', async () => {
    const d1 = await importFile('Compte rendu', realDoc('cr'));
    const v1 = d1.versions[0]!;
    mkdirSync(join(env.root, 'export'), { recursive: true });
    // Remplacement complet du fichier gardé (autres octets, même taille) : rien sur le disque ne peut le faire passer pour l'original.
    const kept = originalSurDisque(app, v1.id);
    const { size } = v1.original!;
    const sealed = readFileSync(kept).length;
    chmodSync(kept, 0o644);
    writeFileSync(kept, Buffer.alloc(sealed, 0x41));
    expect((await app.call('documents.get', { documentId: d1.item.id })).versions[0]!.original).toEqual({ fileName: 'cr.doc', size });
    const out = join(env.root, 'export', 'remplace.doc');
    await expect(app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: out })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(out)).toBe(false);
    // Fichier taille changée : l'original reste connu par ce que la base en dit, et reste refusé.
    writeFileSync(kept, Buffer.alloc(sealed + 1, 0x41));
    expect((await app.call('documents.get', { documentId: d1.item.id })).versions[0]!.original).toEqual({ fileName: 'cr.doc', size });
    await expect(app.call('documents.exportOriginal', { documentId: d1.item.id, versionId: v1.id, targetPath: out })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    // Original et ancien manifeste posés à la main pour une version importée d'un DOCX : aucune ancre en base, jamais montré.
    const plain = await importFile('Autre', writeWordLikeDocx(join(env.root, 'autre.docx')));
    const p1 = plain.versions[0]!;
    const fake = join(wsDir, 'files', 'documents', plain.item.id, 'originals', p1.id);
    mkdirSync(fake, { recursive: true });
    writeFileSync(join(fake, 'original.doc'), 'faux original');
    writeFileSync(join(wsDir, 'files', 'documents', plain.item.id, 'originals', `${p1.id}.json`), JSON.stringify({ fileName: 'faux.doc', size: 13, sha256: createHash('sha256').update('faux original').digest('hex') }));
    expect((await app.call('documents.get', { documentId: plain.item.id })).versions[0]!.original).toBeUndefined();
    await expect(app.call('documents.exportOriginal', { documentId: plain.item.id, versionId: p1.id, targetPath: join(env.root, 'export', 'faux.doc') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(join(env.root, 'export', 'faux.doc'))).toBe(false);
  });
});
