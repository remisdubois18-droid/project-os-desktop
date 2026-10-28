/**
 * B1-VISIONNEUSE-DOCUMENTS, étape 2 : `documents.viewVersion` (API réelle, base temporaire, méthode de test documentaire).
 * Premier essai du dépôt qui importe un PDF et des images comme documents. LibreOffice réel quand il est présent (les
 * essais « réels » ne se sautent pas en silence : sans LibreOffice, ils échouent).
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { decideViewable, imageDimensions, readVerifiedBytes } from '../../src/backend/modules/documents/view';
import { LIBREOFFICE_MISSING, libreOfficeModuleMissing } from '../../src/core/documents/view-formats';
import { PosError } from '../../src/core/contracts/errors';
import { READ_TOOL_MAX_BYTES } from '../../src/backend/modules/documents/package';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { writePptx } from '../fixtures/formats/pptx-builder';
import { makeGif, makeJpeg, makePng, makeWebp } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let n = 0;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Visionneuse' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Archives', code: 'ARC', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  delete process.env[CONVERTER_ENV];
  delete process.env.FAKE_CONVERTER_MODE;
  resetConverterCache();
  env.cleanup();
});

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as Error).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function withConverter<T>(value: string | undefined, fn: () => Promise<T>, mode?: string): Promise<T> {
  const saved = process.env[CONVERTER_ENV];
  if (value === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = value;
  if (mode) process.env.FAKE_CONVERTER_MODE = mode;
  resetConverterCache();
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env[CONVERTER_ENV];
    else process.env[CONVERTER_ENV] = saved;
    delete process.env.FAKE_CONVERTER_MODE;
    resetConverterCache();
  }
}

/** Écrit `data` sous `name` hors de l'espace puis l'importe comme document. */
async function importBytes(name: string, data: Buffer | string) {
  const src = join(env.root, `src-${n++}-${name}`);
  const dir = join(env.root, `d${n}`);
  (await import('node:fs')).mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  writeFileSync(file, data);
  void src;
  return importPath(file, name);
}
async function importPath(file: string, title: string) {
  return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: file, title });
}
const decode = (b64: string) => Buffer.from(b64, 'base64');
const pageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;

describe('PDF et images : octets rendus tels quels, sans LibreOffice', () => {
  it('(a) PDF de six pages importé comme document : genre « pdf », sans conversion, LibreOffice coupé', async () => {
    const pdf = makePdf(6);
    const doc = await importBytes('rapport.pdf', pdf);
    const r = await withConverter('none', () => app.call('documents.viewVersion', { documentId: doc.item.id }));
    expect(r).toMatchObject({ kind: 'pdf', converted: false, version: 1 });
    expect(r.fileName).toMatch(/rapport\.pdf\.pdf$/);
    expect(r.converter).toBeUndefined();
    expect(r.notes).toBeUndefined();
    expect(decode(r.dataBase64).equals(pdf)).toBe(true);
  });

  it('(b) PNG, JPEG, GIF, WebP : genre « image », type juste, octets identiques', async () => {
    const cases: Array<[string, Buffer, string]> = [
      ['a.png', makePng(), 'image/png'],
      ['b.jpg', makeJpeg(), 'image/jpeg'],
      ['c.JPEG', makeJpeg(), 'image/jpeg'],
      ['d.gif', makeGif(), 'image/gif'],
      ['e.webp', makeWebp(), 'image/webp'],
    ];
    for (const [name, bytes, type] of cases) {
      const doc = await importBytes(name, bytes);
      const r = await withConverter('none', () => app.call('documents.viewVersion', { documentId: doc.item.id }));
      expect(r.kind, name).toBe('image');
      expect(r.imageType, name).toBe(type);
      expect(r.converted).toBe(false);
      expect(decode(r.dataBase64).equals(bytes), name).toBe(true);
    }
  });

  it('(b) un PDF nommé .png, un texte nommé .pdf, un PNG nommé .jpg : VALIDATION en français, rien d’envoyé', async () => {
    for (const [name, bytes] of [['faux.png', makePdf(1)], ['faux.pdf', Buffer.from('juste du texte')], ['faux.jpg', makePng()], ['vide.pdf', Buffer.alloc(0)]] as Array<[string, Buffer]>) {
      const doc = await importBytes(name, bytes);
      const e = await rejects(withConverter('none', () => app.call('documents.viewVersion', { documentId: doc.item.id })), 'VALIDATION');
      expect(e.message, name).toMatch(/pas du format|abîmé/);
    }
  });

  it('(e) format non pris en charge : UNSUPPORTED qui renvoie à l’aperçu du texte ou à l’éditeur du poste', async () => {
    for (const name of ['note.txt', 'mail.eml', 'archive.zip', 'sansextension', 'dessin.svg']) {
      const doc = await importBytes(name, Buffer.from('contenu'));
      const e = await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'UNSUPPORTED');
      expect(e.message, name).toMatch(/Aperçu du texte/);
      expect(e.message, name).toMatch(/éditeur du poste/);
    }
  });

  it('.one : refusé par la décision (texte seul), sans composant OneNote', () => {
    expect(() => decideViewable('carnet.one', 10)).toThrow(/Aperçu du texte/);
  });

  it('versions : la version demandée est celle montrée ; version inconnue : NOT_FOUND', async () => {
    const doc = await importBytes('v.pdf', makePdf(2));
    const second = join(env.root, 'v2.pdf');
    writeFileSync(second, makePdf(3));
    const d2 = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: second });
    const v1 = d2.versions.find((v) => v.version === 1)!;
    const r1 = await app.call('documents.viewVersion', { documentId: doc.item.id, versionId: v1.id });
    expect(r1.version).toBe(1);
    expect(pageCount(decode(r1.dataBase64))).toBe(2);
    const last = await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(last.version).toBe(2);
    expect(pageCount(decode(last.dataBase64))).toBe(3);
    await rejects(app.call('documents.viewVersion', { documentId: doc.item.id, versionId: 'inconnue' }), 'NOT_FOUND');
  });
});

describe('(c) intégrité : jamais d’octets d’une version altérée', () => {
  it('version altérée sur le disque : WORKSPACE_INVALID, aucun octet', async () => {
    const doc = await importBytes('alt.pdf', makePdf(2));
    const v = doc.versions[0]!;
    const abs = join(app.requireSession().info.directory, ...v.relativePath.split('/'));
    expect(existsSync(abs)).toBe(true);
    const { chmodSync } = await import('node:fs');
    chmodSync(abs, 0o644);
    writeFileSync(abs, makePdf(5));
    await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'WORKSPACE_INVALID');
  });

  it('la fonction de lecture envoie les octets dont l’empreinte vient d’être contrôlée : un fichier remplacé en route est refusé', () => {
    const file = join(env.root, 'lu.pdf');
    const good = makePdf(2);
    writeFileSync(file, good);
    const sha = createHash('sha256').update(good).digest('hex');
    expect(readVerifiedBytes(file, sha, 'lu.pdf').equals(good)).toBe(true);
    writeFileSync(file, makePdf(3)); // remplacé entre le contrôle et la lecture
    const e = (() => {
      try {
        readVerifiedBytes(file, sha, 'lu.pdf');
      } catch (x) {
        return x as PosError;
      }
      return null;
    })();
    expect(e).toBeInstanceOf(PosError);
    expect(e!.code).toBe('WORKSPACE_INVALID');
  });
});

describe('(d) capacité de l’outil de lecture', () => {
  it('décision sur la taille : au-delà de READ_TOOL_MAX_BYTES, « aperçu indisponible », le document reste intact', async () => {
    expect(() => decideViewable('gros.pdf', READ_TOOL_MAX_BYTES)).not.toThrow();
    let e: PosError | null = null;
    try {
      decideViewable('gros.pdf', READ_TOOL_MAX_BYTES + 1);
    } catch (x) {
      e = x as PosError;
    }
    expect(e?.code).toBe('UNSUPPORTED');
    expect(e?.message).toMatch(/Aperçu indisponible pour ce fichier \(trop gros pour le lecteur\)/);
    expect(e?.details).toMatchObject({ toolCapacity: true });
  });

  it('fichier creux de 50 Mio + 1 octet : refus avant toute lecture, document intact', async () => {
    const big = join(env.root, 'creux.pdf');
    const { openSync, ftruncateSync, closeSync } = await import('node:fs');
    writeFileSync(big, '%PDF-1.4\n');
    const fd = openSync(big, 'r+');
    ftruncateSync(fd, READ_TOOL_MAX_BYTES + 1);
    closeSync(fd);
    const doc = await importPath(big, 'creux.pdf');
    const e = await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'UNSUPPORTED');
    expect(e.message).toMatch(/trop gros pour le lecteur/);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toHaveLength(1);
  }, 60_000);
});

describe('(g) sans LibreOffice ou avec un LibreOffice incomplet', () => {
  it('absent : UNSUPPORTED avec la phrase unique, details.converter = absent et la famille', async () => {
    for (const [name, family] of [['t.docx', 'text'], ['c.xlsx', 'spreadsheet'], ['p.pptx', 'presentation']] as const) {
      const doc = await importPath(resolve(`tests/fixtures/formats/${family === 'text' ? 'texte' : family === 'spreadsheet' ? 'tableur' : 'presentation'}/note.${name.split('.')[1]}`), name);
      const e = await withConverter('none', () => rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'UNSUPPORTED'));
      expect(e.message, name).toContain(LIBREOFFICE_MISSING);
      expect(e.details, name).toMatchObject({ converter: 'absent', family });
    }
  });

  it('incomplet (faux convertisseur sans les classeurs) : phrase du module Calc ; texte toujours converti ; PDF et image visibles', async () => {
    const fake = writeFakeConverter();
    const sheet = await importPath(resolve('tests/fixtures/formats/tableur/note.xlsx'), 'c.xlsx');
    const e = await withConverter(fake, () => rejects(app.call('documents.viewVersion', { documentId: sheet.item.id }), 'UNSUPPORTED'), 'text-only');
    expect(e.message).toBe(libreOfficeModuleMissing('spreadsheet'));
    expect(e.details).toMatchObject({ converter: 'incomplete', family: 'spreadsheet' });
    const pdf = await importBytes('ok.pdf', makePdf(1));
    const img = await importBytes('ok.png', makePng());
    await withConverter(fake, async () => {
      expect((await app.call('documents.viewVersion', { documentId: pdf.item.id })).kind).toBe('pdf');
      expect((await app.call('documents.viewVersion', { documentId: img.item.id })).kind).toBe('image');
    }, 'text-only');
  });

  it('convertisseur qui ne rend pas un PDF : refusé, jamais cru sur parole', async () => {
    const fake = writeFakeConverter();
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'n.docx');
    // Détection faite avec le faux convertisseur sain (état mémorisé), puis conversion avec un convertisseur qui ment.
    const e = await withConverter(fake, async () => {
      expect((await converterStatus(true)).state).toBe('available');
      process.env.FAKE_CONVERTER_MODE = 'not-pdf';
      return rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'VALIDATION');
    }, 'ok');
    expect(e.message).toMatch(/LibreOffice n’a pas produit un PDF lisible/);
    expect(e.message).not.toMatch(/convertisseur/i);
  });

  it('conversion en échec : phrase sans mot interne, code d’origine gardé', async () => {
    const fake = writeFakeConverter();
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'n.docx');
    const e = await withConverter(fake, async () => {
      expect((await converterStatus(true)).state).toBe('available');
      process.env.FAKE_CONVERTER_MODE = 'fail';
      return rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'VALIDATION');
    }, 'ok');
    expect(e.message).toMatch(/LibreOffice n’a pas réussi à convertir ce fichier/);
    expect(e.message).toMatch(/éditeur du poste/);
    expect(e.message).not.toMatch(/convertisseur/i);
  });
});

describe('image aux dimensions démesurées', () => {
  /** PNG dont l'en-tête annonce `w` × `h` pixels (corps réduit : seul l'en-tête est lu). */
  const forged = (w: number, h: number) => {
    const b = makePng(8, 8);
    b.writeUInt32BE(w, 16);
    b.writeUInt32BE(h, 20);
    return b;
  };
  it('dimensions lues dans l’en-tête de chaque format', () => {
    expect(imageDimensions(makePng(64, 32))).toEqual({ width: 64, height: 32 });
    expect(imageDimensions(makeJpeg())).toEqual({ width: 16, height: 16 });
    expect(imageDimensions(makeGif())).toEqual({ width: 16, height: 16 });
    expect(imageDimensions(makeWebp())).toEqual({ width: 16, height: 16 });
    expect(imageDimensions(Buffer.from('pas une image'))).toBeNull();
  });
  it('au-delà de 100 millions de pixels : refusé avant l’envoi, document intact ; juste en dessous : accepté', async () => {
    const big = await importBytes('enorme.png', forged(20000, 20000));
    const e = await rejects(app.call('documents.viewVersion', { documentId: big.item.id }), 'UNSUPPORTED');
    expect(e.message).toMatch(/trop grande/);
    expect(e.message).toMatch(/100 millions de pixels/);
    expect(e.message).toMatch(/éditeur du poste/);
    expect((await app.call('documents.get', { documentId: big.item.id })).versions).toHaveLength(1);
    const ok = await importBytes('limite.png', forged(10000, 10000));
    expect((await app.call('documents.viewVersion', { documentId: ok.item.id })).kind).toBe('image');
  });
});

describe('(h) droits et journal', () => {
  it('compte sans lecture du document refusé, lecteur autorisé ; aucune opération journalisée', async () => {
    const doc = await importBytes('d.pdf', makePdf(1));
    const journal = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')?.n ?? 0;
    const before = journal();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lise' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } }] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId } });
    const none = await app.call('access.createAccount', { name: 'Noé' });
    const mark = journal();
    await app.call('access.selectAccount', { accountId: reader.id });
    expect((await app.call('documents.viewVersion', { documentId: doc.item.id })).kind).toBe('pdf');
    await app.call('access.selectAccount', { accountId: none.id });
    await rejects(app.call('documents.viewVersion', { documentId: doc.item.id }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(journal()).toBe(mark);
    expect(before).toBeLessThanOrEqual(mark);
  });

  it('mode individuel : aucune opération journalisée par la lecture', async () => {
    const doc = await importBytes('i.pdf', makePdf(1));
    const journal = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')?.n ?? 0;
    const before = journal();
    await app.call('documents.viewVersion', { documentId: doc.item.id });
    expect(journal()).toBe(before);
  });
});

describe('(f) LibreOffice réel : une conversion par extension présente dans les fixtures', () => {
  const FILES: Array<[string, string]> = [];
  for (const e of ['docx', 'dotx', 'docm', 'dotm', 'odt', 'ott', 'fodt', 'rtf']) FILES.push([`texte/note.${e}`, e]);
  for (const e of ['xlsx', 'xltx', 'xlsm', 'xltm', 'ods', 'ots', 'fods']) FILES.push([`tableur/note.${e}`, e]);
  for (const e of ['pptx', 'potx', 'ppsx', 'pptm', 'potm', 'odp', 'otp', 'fodp']) FILES.push([`presentation/note.${e}`, e]);
  FILES.push(['pieces/organisation.odg', 'odg'], ['pieces/processus.vsdx', 'vsdx']);

  it('LibreOffice est présent sur ce poste (sinon cet essai échoue, il ne se saute pas)', async () => {
    const s = await withConverter(undefined, () => converterStatus(true));
    expect(s.state, s.detail).toBe('available');
  });

  for (const [rel, ext] of FILES) {
    it(`.${ext} : PDF « %PDF- », au moins une page, converti, nom de LibreOffice`, async () => {
      const doc = await importPath(resolve('tests/fixtures/formats', rel), `note.${ext}`);
      const r = await withConverter(undefined, () => app.call('documents.viewVersion', { documentId: doc.item.id }));
      const pdf = decode(r.dataBase64);
      expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(pageCount(pdf)).toBeGreaterThanOrEqual(1);
      expect(r).toMatchObject({ kind: 'pdf', converted: true });
      expect(r.converter).toMatch(/LibreOffice/);
    }, 90_000);
  }

  it('notes de l’orateur d’un .pptx à notes ; absentes ailleurs', async () => {
    const src = join(env.root, 'notes.pptx');
    writePptx(src, {});
    const doc = await importPath(src, 'notes.pptx');
    const r = await withConverter(undefined, () => app.call('documents.viewVersion', { documentId: doc.item.id }));
    expect(r.notes).toEqual(['Référence {{reference}}', null]);
    const odp = await importPath(resolve('tests/fixtures/formats/presentation/note.odp'), 'note.odp');
    expect((await withConverter(undefined, () => app.call('documents.viewVersion', { documentId: odp.item.id }))).notes).toBeUndefined();
    const docx = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'note.docx');
    expect((await withConverter(undefined, () => app.call('documents.viewVersion', { documentId: docx.item.id }))).notes).toBeUndefined();
  }, 120_000);

  it('durée de la première conversion (relevée au journal)', async () => {
    const doc = await importPath(resolve('tests/fixtures/formats/texte/note.docx'), 'duree.docx');
    const t0 = Date.now();
    await withConverter(undefined, () => app.call('documents.viewVersion', { documentId: doc.item.id }));
    console.info(`[B1 durée] docx converti en ${Date.now() - t0} ms`);
  }, 90_000);
});

void copyFileSync; void readFileSync;
