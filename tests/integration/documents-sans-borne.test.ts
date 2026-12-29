/**
 * Tranche T2b de la fiche `sync-documents` (D-SD-5 du propriétaire, 18 octobre 2026 : « Aucune limite de taille d'un
 * document en usage individuel ») : la borne de 50 Mio n'est plus celle d'un document. Import, version et copie de
 * travail passent en flux, sans charger le fichier en mémoire ; la capacité d'un outil de lecture (lecteurs, paquets,
 * ODF à plat, RTF, publication, convertisseur) ne refuse jamais le document : son texte et son aperçu sont
 * indisponibles, avec le message « aperçu indisponible pour ce fichier (trop gros pour le lecteur) ». Un `.one` au-delà
 * de 16 Mio est accepté sans texte extrait (T2c, D-SD-14 A du 19 octobre 2026 ; essais complets dans
 * `documents-one-gros.test.ts`).
 *
 * Essais (numéros de la fiche) : (1) import, version et copie de travail d'un fichier de 129 Mio, mémoire bornée ;
 * (2) `pathToOpen` contrôle l'empreinte ; (3) sauvegarde et restauration ; (4) disque plein ; (5) capacité de chaque
 * outil ; (6) paquet qui se décompresse démesurément ; (7) `.one` de 16 et 17 Mio. (8) : suites existantes, dont
 * `documents-releve-projet.test.ts` (essais de refus à 50 Mo inversés).
 *
 * Mesure de la mémoire : le service est synchrone, une minuterie du fil principal ne s'exécute pas pendant un appel. Le
 * pic de `arrayBuffers + heapUsed` est donc relevé toutes les 10 ms (phases asynchrones) **et** à chaque bloc écrit
 * (`documentCopyIo`) ; un fil de travail relève en plus, toutes les 10 ms, la mémoire résidente du processus, qu'il
 * voit pendant que le fil principal est occupé (mesure indépendante du code mesuré). Un témoin prouve que la mesure
 * échoue sur une lecture entière du fichier.
 */
import { chmodSync, ftruncateSync, readdirSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import * as one from '../../src/backend/modules/documents/one';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import * as service from '../../src/backend/modules/documents/copy-io';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { sha256 } from '../../src/backend/util/hash';
import { ZipWriter } from '../../src/backend/util/zip';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { bigDocx, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { ecrireAuMilieu } from '../helpers/lire-fichier';
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from '../../src/backend/util/fs';
import { surDisque } from '../helpers/magasin';

const MIO = 1024 * 1024;
/** Au-delà des deux bornes actuelles : 50 Mio (ancienne borne d'un document) et 128 Mio (transport). */
const GRAND = 129 * MIO;
/** Seuil de la fiche (§3.1, T2b (1)) : pic de `arrayBuffers + heapUsed` sous la valeur de départ + 48 Mio. */
const SEUIL_TAS = 48 * MIO;
/** Garde indépendante (mémoire résidente) : jamais au-dessus de la moitié de la taille du fichier (fiche). */
const SEUIL_RESIDENT = GRAND / 2;
const APERCU = 'Aperçu indisponible pour ce fichier (trop gros pour le lecteur)';
const PW = 'phrase de passe de la sauvegarde 2026';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc') as () => void;

/** Copie en flux du service (bloc par bloc) ; `undefined` à la tête d'avant T2b. */
const copyIo = (service as unknown as { documentCopyIo?: { write: (fd: number, buffer: Buffer, length: number) => number } }).documentCopyIo;

function documents(): DocumentService {
  const session = (app as unknown as { session: WorkspaceSession }).session;
  return session.service('documents', (s) => new DocumentService(s));
}

/** Écrit un fichier de `size` octets par blocs de 1 Mio (motif propre à `seed`), sans le tenir en mémoire ; rend son empreinte. */
function writeLarge(path: string, size: number, seed: number): string {
  const hash = createHash('sha256');
  const chunk = Buffer.alloc(MIO);
  const fd = openSync(path, 'w');
  try {
    for (let done = 0, k = 0; done < size; k++) {
      const n = Math.min(MIO, size - done);
      chunk.fill((seed * 31 + k) & 0xff, 0, n);
      chunk.writeUInt32BE(k, 0);
      writeSync(fd, chunk, 0, n);
      hash.update(chunk.subarray(0, n));
      done += n;
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

/** Fichier creux (rien n'est écrit sous Linux) : sa taille seule compte pour les outils. */
function sparse(path: string, size: number, head = Buffer.alloc(0)): string {
  writeFileSync(path, head);
  const fd = openSync(path, 'r+');
  try {
    ftruncateSync(fd, size);
  } finally {
    closeSync(fd);
  }
  return fileSha(path);
}

/** Empreinte d'un fichier lue en flux. */
function fileSha(path: string): string {
  const hash = createHash('sha256');
  const chunk = Buffer.alloc(MIO);
  const fd = openSync(path, 'r');
  try {
    for (;;) {
      const n = readSync(fd, chunk, 0, chunk.length, null);
      if (n === 0) break;
      hash.update(chunk.subarray(0, n));
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

/** Fichiers temporaires restés dans l'espace (écriture interrompue). */
function leftovers(): string[] {
  const root = app.requireSession().info.directory;
  return (readdirSync(join(root, 'files'), { recursive: true }) as string[]).filter((p) => p.endsWith('.project-os-tmp'));
}

const versionCount = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n;

interface Pic {
  /** Croissance maximale de `arrayBuffers + heapUsed` (minuterie de 10 ms et chaque bloc écrit). */
  tas: number;
  /** Croissance maximale de la mémoire résidente, relevée par un fil de travail toutes les 10 ms. */
  resident: number;
}

/** Pic de mémoire pendant `fn` (voir l'en-tête) ; un `gc` fixe la valeur de départ. */
async function picPendant(fn: () => unknown): Promise<Pic> {
  gc();
  const tas = () => {
    const m = process.memoryUsage();
    return m.arrayBuffers + m.heapUsed;
  };
  const start = tas();
  let peak = start;
  const sample = () => {
    peak = Math.max(peak, tas());
  };
  const sampler = new Worker(
    `const { parentPort } = require('node:worker_threads');
     let peak = 0;
     const t = setInterval(() => { peak = Math.max(peak, process.memoryUsage.rss()); }, 10);
     parentPort.on('message', () => { clearInterval(t); peak = Math.max(peak, process.memoryUsage.rss()); parentPort.postMessage(peak); });`,
    { eval: true },
  );
  await new Promise((resolve) => sampler.once('online', resolve));
  await new Promise((resolve) => setTimeout(resolve, 30));
  const rssStart = process.memoryUsage.rss();
  const timer = setInterval(sample, 10);
  const realWrite = copyIo?.write;
  if (copyIo && realWrite) {
    copyIo.write = (fd, buffer, length) => {
      sample();
      return realWrite(fd, buffer, length);
    };
  }
  try {
    await fn();
  } finally {
    sample();
    clearInterval(timer);
    if (copyIo && realWrite) copyIo.write = realWrite;
  }
  const rssPeak = await new Promise<number>((resolve) => {
    sampler.once('message', resolve);
    sampler.postMessage('fin');
  });
  await sampler.terminate();
  return { tas: peak - start, resident: rssPeak - rssStart };
}

/** Disque plein simulé : l'écriture échoue (ENOSPC) une fois `allowed` octets écrits, toutes copies confondues. */
function diskFullAfter(allowed: number): () => void {
  if (!copyIo) throw new Error('Copie en flux du service absente (tête d’avant T2b).');
  const real = copyIo.write;
  let written = 0;
  copyIo.write = (fd, buffer, length) => {
    if (written + length > allowed) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', errno: -28, syscall: 'write' });
    written += length;
    return real(fd, buffer, length);
  };
  return () => void (copyIo.write = real);
}

async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}

const importFile = (sourcePath: string, title = basename(sourcePath)): Promise<DocumentDetail> => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Grands documents' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Archives du chantier', code: 'ARC', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  delete process.env[CONVERTER_ENV];
  resetConverterCache();
  app.dispose();
  env.cleanup();
});

describe('(1) fichier de 129 Mio : import, version et copie de travail en flux, mémoire bornée', () => {
  it('témoin : la mesure échoue sur une lecture entière du fichier', async () => {
    const source = join(env.root, 'temoin.bin');
    writeLarge(source, GRAND, 1);
    let kept = 0;
    const pic = await picPendant(() => {
      kept = readFileSync(source).length;
    });
    expect(kept).toBe(GRAND);
    console.info(`[T2b mémoire, témoin] tas +${Math.round(pic.tas / MIO)} Mio, résident +${Math.round(pic.resident / MIO)} Mio`);
    expect(pic.tas).toBeGreaterThan(SEUIL_TAS);
    expect(pic.resident).toBeGreaterThan(SEUIL_RESIDENT);
  }, 60_000);

  it('import, nouvelle version et copie de travail modifiée : acceptés, empreintes justes, pic sous le seuil', async () => {
    const a = join(env.root, 'Plans du site.pdf');
    const b = join(env.root, 'Plans du site v2.pdf');
    const shaA = writeLarge(a, GRAND, 2);
    const shaB = writeLarge(b, GRAND, 3);

    let doc!: DocumentDetail;
    const picImport = await picPendant(async () => {
      doc = await importFile(a, 'Plans du site');
    });
    expect(doc.versions.map((v) => [v.version, v.source, v.size, v.sha256, v.intact])).toEqual([[1, 'imported', GRAND, shaA, true]]);
    expect(fileSha(doc.versions[0]!.absolutePath)).toBe(shaA);
    expect(fileSha(doc.workingPath!)).toBe(shaA);
    expect(doc.workingCopy).toBe('unchanged');
    expect(fileSha(a)).toBe(shaA);

    const picVersion = await picPendant(async () => {
      doc = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: b });
    });
    expect(doc.versions.map((v) => [v.version, v.source, v.size, v.sha256])).toEqual([
      [1, 'imported', GRAND, shaA],
      [2, 'imported', GRAND, shaB],
    ]);
    expect(fileSha(doc.workingPath!)).toBe(shaB);

    // Copie de travail modifiée hors application (éditeur du poste) : relevée comme version 3, en flux.
    const shaC = writeLarge(doc.workingPath!, GRAND, 4);
    let relevé: unknown;
    const picCopie = await picPendant(async () => {
      relevé = await app.call('documents.syncExternal', { documentId: doc.item.id });
    });
    expect(relevé).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 3 }]);
    const after = await app.call('documents.get', { documentId: doc.item.id });
    expect(after.versions.map((v) => [v.version, v.source, v.size, v.sha256, v.intact])).toEqual([
      [1, 'imported', GRAND, shaA, true],
      [2, 'imported', GRAND, shaB, true],
      [3, 'external', GRAND, shaC, true],
    ]);
    expect(fileSha(after.versions[2]!.absolutePath)).toBe(shaC);
    expect(after.workingCopy).toBe('unchanged');

    // Relevé rapporté (seuil de la fiche à vérifier à la première exécution) : croissances en Mio.
    console.info(`[T2b mémoire] ${JSON.stringify({ import: picImport, version: picVersion, copie: picCopie }, (_k, v: unknown) => (typeof v === 'number' ? Math.round((v / MIO) * 10) / 10 : v))}`);
    for (const [label, pic] of [['import', picImport], ['version', picVersion], ['copie de travail', picCopie]] as const) {
      expect(pic.tas, `${label} : pic arrayBuffers + heapUsed`).toBeLessThan(SEUIL_TAS);
      expect(pic.resident, `${label} : pic de mémoire résidente`).toBeLessThan(SEUIL_RESIDENT);
    }
    expect(leftovers()).toEqual([]);
  }, 180_000);
});

describe('(2) pathToOpen contrôle l’empreinte d’un grand document', () => {
  it('version altérée sur place : ouverture et recréation de la copie refusées ; version intacte : copie recréée en flux', async () => {
    const source = join(env.root, 'Relevé topographique.pdf');
    const sha = writeLarge(source, GRAND, 5);
    const doc = await importFile(source);
    const v1 = doc.versions[0]!;
    expect(await app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1.id })).toMatchObject({ path: expect.stringContaining('project-os-copies-'), readOnly: true, protectedView: false });

    // Un octet changé à la fin, même taille : seule la relecture le voit.
    const kept = surDisque(app, v1.absolutePath);
    const { size } = statSync(kept);
    chmodSync(kept, 0o644);
    const fd = openSync(kept, 'r+');
    const last = Buffer.alloc(1);
    try {
      readSync(fd, last, 0, 1, size - 1);
      writeSync(fd, Buffer.from([last[0]! ^ 0xff]), 0, 1, size - 1);
    } finally {
      closeSync(fd);
    }
    expect(statSync(kept).size).toBe(size);
    await expect(app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });

    // Copie de travail supprimée : jamais recréée depuis des octets altérés.
    const working = doc.workingPath!;
    unlinkSync(working);
    await expect(app.call('documents.pathToOpen', { documentId: doc.item.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(working)).toBe(false);

    // Octet rétabli : la copie de travail est recréée, octet pour octet.
    ecrireAuMilieu(kept, last, size - 1);
    const pic = await picPendant(async () => {
      expect(await app.call('documents.pathToOpen', { documentId: doc.item.id })).toMatchObject({ path: working, readOnly: false, protectedView: false });
    });
    expect(fileSha(working)).toBe(sha);
    expect(pic.tas).toBeLessThan(SEUIL_TAS);
    expect(leftovers()).toEqual([]);
  }, 120_000);
});

describe('(3) sauvegarde et restauration d’un grand document', () => {
  it('l’archive restaurée rend le document intact, ouvrable et relevable', async () => {
    const source = join(env.root, 'Maquette.pdf');
    const sha = writeLarge(source, GRAND, 6);
    const doc = await importFile(source);
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const target = join(env.root, 'restauration', 'espace');
    await app.call('backup.restore', { path: archive, directory: target, password: PW });
    await app.call('workspace.open', { directory: target });
    const restored = await app.call('documents.get', { documentId: doc.item.id });
    expect(restored.versions.map((v) => [v.version, v.size, v.sha256, v.intact])).toEqual([[1, GRAND, sha, true]]);
    expect(restored.workingPath!.startsWith(target)).toBe(true);
    expect(fileSha(restored.versions[0]!.absolutePath)).toBe(sha);
    expect(fileSha(restored.workingPath!)).toBe(sha);
    expect(restored.workingCopy).toBe('unchanged');
    expect(await app.call('documents.pathToOpen', { documentId: doc.item.id })).toMatchObject({ path: restored.workingPath, readOnly: false, protectedView: false });
  }, 240_000);
});

describe('(4) disque plein : message clair, rien de remplacé', () => {
  it('import : refusé, aucun document, aucun fichier temporaire', async () => {
    const source = join(env.root, 'Photos du chantier.pdf');
    writeLarge(source, 60 * MIO, 7);
    const restore = diskFullAfter(10 * MIO);
    let e: PosError;
    try {
      e = await rejection(importFile(source));
    } finally {
      restore();
    }
    expect(e.message).toMatch(/^Place insuffisante sur le disque de l’Espace de travail/u);
    expect(e.message).toContain('rien n’a été remplacé');
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(versionCount()).toBe(0);
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it('nouvelle version : la copie de travail est intacte, aucune version ni fichier ajouté', async () => {
    const doc = await importFile(writeDocx(join(env.root, 'Note.docx')), 'Note');
    const before = fileSha(doc.workingPath!);
    const source = join(env.root, 'Note v2.docx');
    writeLarge(source, 60 * MIO, 8);
    // La version est écrite (60 Mio), la copie de travail échoue au dixième mébioctet.
    const restore = diskFullAfter(70 * MIO);
    let e: PosError;
    try {
      e = await rejection(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source }));
    } finally {
      restore();
    }
    expect(e.message).toMatch(/^Place insuffisante sur le disque de l’Espace de travail/u);
    const after = await app.call('documents.get', { documentId: doc.item.id });
    expect(after.versions.map((v) => v.version)).toEqual([1]);
    expect(fileSha(doc.workingPath!)).toBe(before);
    const kept = surDisque(app, doc.versions[0]!.absolutePath);
    expect(readdirSync(dirname(kept)).filter((n) => n.endsWith('.project-os'))).toEqual([basename(kept)]);
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it('copie de travail modifiée : relevé refusé, la modification reste sur le disque, aucune version', async () => {
    const doc = await importFile(writeDocx(join(env.root, 'Note.docx')), 'Note');
    const modified = writeLarge(doc.workingPath!, 60 * MIO, 9);
    const restore = diskFullAfter(10 * MIO);
    let e: PosError;
    try {
      e = await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }));
    } finally {
      restore();
    }
    expect(e.message).toMatch(/^Place insuffisante sur le disque de l’Espace de travail/u);
    expect(fileSha(doc.workingPath!)).toBe(modified);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions.map((v) => v.version)).toEqual([1]);
    expect(leftovers()).toEqual([]);
  }, 60_000);
});

describe('(5) fichier plus gros que la capacité de chaque outil : document accepté, aperçu et texte indisponibles', () => {
  const TROP = 51 * MIO;

  it.each([
    ['DOCX (paquet)', 'Rapport.docx'],
    ['XLSX (paquet)', 'Tableau.xlsx'],
    ['ODT (paquet ODF)', 'Compte rendu.odt'],
    ['RTF', 'Courrier.rtf'],
    ['ODF à plat', 'Notes.fodt'],
    ['message (lecteur en lecture seule)', 'Message.eml'],
    ['dessin ODF (lecteur en lecture seule)', 'Plan.odg'],
    ['Visio binaire (conversion)', 'Schéma.vsd'],
    ['publication (conversion)', 'Plaquette.pub'],
  ])('%s', async (_label, name) => {
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    const source = join(env.root, name);
    const sha = sparse(source, TROP, Buffer.from('motcleintrouvable '));
    const doc = await importFile(source);
    const v1 = doc.versions[0]!;
    expect([v1.size, v1.sha256, v1.intact]).toEqual([TROP, sha, true]);
    expect(v1.note ?? '').toContain(APERCU);
    expect(fileSha(doc.workingPath!)).toBe(sha);
    const e = await rejection(app.call('documents.previewFile', { documentId: doc.item.id, versionId: v1.id }));
    expect(e).toMatchObject({ code: 'UNSUPPORTED' });
    expect(e.message).toContain(APERCU);
    expect(await app.call('documents.search', { projectId, query: 'motcleintrouvable' })).toEqual([]);
    // Le document reste intact après l'aperçu refusé.
    expect(fileSha(v1.absolutePath)).toBe(sha);
    expect((await app.call('documents.get', { documentId: doc.item.id })).workingCopy).toBe('unchanged');
  }, 60_000);

  it('aperçu fidèle (convertisseur) : indisponible avec le même message, sans lancer le convertisseur', async () => {
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    const source = join(env.root, 'Rapport annuel.docx');
    sparse(source, TROP);
    const doc = await importFile(source);
    const e = await rejection(app.call('documents.previewPdf', { documentId: doc.item.id, versionId: doc.versions[0]!.id }));
    expect(e).toMatchObject({ code: 'UNSUPPORTED' });
    expect(e.message).toContain(APERCU);
  }, 60_000);

  it('relevé d’une copie de travail plus grosse que l’outil : version enregistrée, aperçu indisponible', async () => {
    const doc = await importFile(writeDocx(join(env.root, 'Note.docx')), 'Note');
    const big = bigDocx(TROP, 10);
    writeFileSync(doc.workingPath!, big);
    const sha = sha256(big);
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    const v2 = (await app.call('documents.get', { documentId: doc.item.id })).versions[1]!;
    expect([v2.source, v2.size, v2.sha256]).toEqual(['external', TROP, sha]);
    expect(v2.note ?? '').toContain(APERCU);
    const e = await rejection(app.call('documents.previewFile', { documentId: doc.item.id, versionId: v2.id }));
    expect(e.message).toContain(APERCU);
  }, 60_000);
});

describe('(6) paquet qui se décompresse démesurément', () => {
  /** DOCX de quelques centaines de Kio dont les parties décompressées dépassent 200 Mio. */
  function bomb(path: string): string {
    const w = new ZipWriter(path);
    const zeros = Buffer.alloc(41 * MIO);
    for (let k = 0; k < 5; k++) w.add(`word/media/partie${k}.bin`, zeros);
    w.finish();
    return path;
  }

  it('toujours refusé par l’outil : aperçu et modèle refusés ; un document de moins de 200 Mio décompressés reste lu', async () => {
    const path = bomb(join(env.root, 'Bombe.docx'));
    expect(statSync(path).size).toBeLessThan(MIO);
    const doc = await importFile(path, 'Bombe');
    const e = await rejection(app.call('documents.previewFile', { documentId: doc.item.id, versionId: doc.versions[0]!.id }));
    expect(e).toMatchObject({ code: 'VALIDATION', details: { detail: 'contenu décompressé trop volumineux' } });
    expect(e.message).not.toContain(APERCU);
    await expect(app.call('documents.importTemplate', { sourcePath: path, name: 'Bombe', methodKey: NOTE_METHOD_KEY, typeKey: 'note' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { detail: 'contenu décompressé trop volumineux' },
    });
    // Témoin : un document ordinaire reste lisible (aperçu rendu).
    const ok = await importFile(writeDocx(join(env.root, 'Ordinaire.docx')), 'Ordinaire');
    expect((await app.call('documents.previewFile', { documentId: ok.item.id, versionId: ok.versions[0]!.id })).paragraphs.length).toBeGreaterThan(0);
  }, 60_000);
});

describe('(7) OneNote : 16 Mio inchangé, au-delà accepté sans texte (T2c, D-SD-14 A), octets préparés de 17 Mio refusés', () => {
  function fakeReader() {
    return vi.spyOn(one, 'readOne').mockImplementation(async (source) => ({
      content: { ...source, text: 'Page 1\nCarnet de chantier', note: 'Lecteur doublé : stockage seulement.' },
      paragraphs: ['Carnet de chantier'],
      one: { fidelity: 'F1', pages: [{ index: 0, level: 0, paragraphStart: 0, paragraphCount: 1 }], losses: [] },
    }));
  }

  it('16 Mio : importé comme aujourd’hui, texte vérifié', async () => {
    const read = fakeReader();
    const source = join(env.root, 'Carnet.one');
    const sha = writeLarge(source, 16 * MIO, 11);
    const doc = await importFile(source, 'Carnet');
    expect(read).toHaveBeenCalledTimes(1);
    expect(doc.versions.map((v) => [v.size, v.sha256])).toEqual([[16 * MIO, sha]]);
    expect(await app.call('documents.search', { projectId, query: 'Carnet de chantier' })).toHaveLength(1);
  }, 60_000);

  it('17 Mio : accepté sans texte extrait, avec la mention de la décision, lecteur jamais lancé (cas inversé par T2c)', async () => {
    const read = fakeReader();
    const source = join(env.root, 'Gros carnet.one');
    const sha = writeLarge(source, 17 * MIO, 12);
    const doc = await importFile(source, 'Gros carnet');
    expect(read).not.toHaveBeenCalled();
    expect(doc.versions.map((v) => [v.size, v.sha256, v.note])).toEqual([[17 * MIO, sha, 'texte non extrait : fichier trop gros pour le lecteur']]);
    expect(await app.call('documents.search', { projectId, query: 'Carnet de chantier' })).toEqual([]);
    expect(versionCount()).toBe(1);
  }, 60_000);

  it('17 Mio d’octets préparés (appel direct du service) : refus qui dit la cause, aucun document créé', () => {
    const bytes = Buffer.alloc(17 * MIO, 7);
    const e = (() => {
      try {
        documents().importFile({ projectId, typeKey: 'note', title: 'Gros carnet', sourcePath: join(env.root, 'Gros carnet.one') }, { bytes, sha256: sha256(bytes), sourceName: 'Gros carnet.one', text: 'Page 1', note: '' });
      } catch (err) {
        return err as PosError;
      }
      throw new Error('L’appel devait être refusé.');
    })();
    expect(e).toMatchObject({ code: 'VALIDATION' });
    expect(e.message).toBe('Le fichier OneNote pèse 17 Mio, au-delà de la capacité du lecteur OneNote (16 Mio) : il ne peut pas être enregistré sans texte vérifié. Aucun document n’a été créé.');
    expect(versionCount()).toBe(0);
  });
});
