/**
 * Tranche T2c de la fiche `sync-documents` (v13) : gros `.one`. Décision D-SD-14 A du propriétaire (19 octobre 2026) :
 * « un fichier .one de plus de 16 Mio est accepté comme document, sans texte extrait, avec la mention « texte non
 * extrait : fichier trop gros pour le lecteur ». »
 *
 * La taille est relevée d'abord, sans suivre les liens ni lire le fichier : au plus 16 Mio, le chemin du lecteur
 * confiné reste inchangé (texte vérifié) ; au-delà, chemin « trop gros pour le lecteur » : octets copiés en flux,
 * empreinte au passage, version sans texte avec la note de la décision, lecteur jamais lancé.
 *
 * Essais (numéros de la fiche) : (1) import de 17 puis de 129 Mio, mémoire bornée ; (2) nouvelle version de 17 Mio ;
 * (3) copie de travail modifiée au-delà de 16 Mio ; (4) aperçu ; (5) recherche ; (6) 16 Mio : texte vérifié ;
 * (7) appels directs du service ; (8) `pathToOpen` ; (9) sauvegarde et restauration ; (10) espace d'équipe avant T3
 * (non-régression, non compté parmi les essais capables d'échouer). Deux groupes suivent la fiche sans numéro propre :
 * la taille relevée « sans suivre les liens » (lien à l'import, copie de travail remplacée par un lien) et le « contrôle
 * sur les octets copiés » (gardes de course : fichier ou copie de travail qui rétrécit entre le relevé de sa taille et
 * sa copie ; copie de travail qui grossit au-delà de 16 Mio entre ce relevé et sa lecture par le chemin du lecteur ;
 * fichier ou copie de travail remplacé par un lien entre ce relevé et sa copie, gardes (c1) et (c2) de la tranche T3a-f ;
 * simulé en doublant `oneBeyondReader` autour de la vraie mesure).
 *
 * Les trois essais de liens (dont « Windows simulé ») et les deux gardes de course par lien (c1), (c2) tournent aussi sous
 * Windows (D229-LIEN-BORNE) : Node n'y définit pas `O_NOFOLLOW`, et l'ouverture « sans suivre les liens »
 * (`readBoundedFile`, copie en flux du service) y relève désormais le chemin d'abord (`openNoFollowSync`) : un lien est
 * refusé par le même ELOOP que sous Linux. Ils ne s'ignorent que sur un poste qui refuse de créer un lien (EPERM, sonde
 * `linkRefusal`). Le troisième essai de liens garde la défense de `readOneCopy` si une lecture suivait le lien (ce que
 * faisait Windows avant D229-LIEN-BORNE) : le refus dit alors « n'est pas un fichier ordinaire », jamais la taille de la
 * cible.
 *
 * Le lecteur est doublé (`readOne`) : son compteur d'appels prouve qu'il n'est jamais lancé au-delà de 16 Mio. La mesure
 * de la mémoire est celle de T2b (`documents-sans-borne.test.ts`, en-tête) : pic de `arrayBuffers + heapUsed` relevé
 * toutes les 10 ms et à chaque bloc écrit, mémoire résidente relevée par un fil de travail ; mêmes seuils.
 */
import { chmodSync, closeSync, existsSync, mkdtempSync, openSync, readdirSync, readSync, rmSync, symlinkSync, truncateSync, writeFileSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { PosError } from '../../src/core/contracts/errors';
import * as one from '../../src/backend/modules/documents/one';
import * as bounded from '../../src/backend/util/bounded-file';
import * as service from '../../src/backend/modules/documents/service';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const MIO = 1024 * 1024;
const GROS = 17 * MIO;
const GRAND = 129 * MIO;
const SEUIL_TAS = 48 * MIO;
const SEUIL_RESIDENT = GRAND / 2;
/** Texte exact de la décision D-SD-14 A. */
const NOTE = 'texte non extrait : fichier trop gros pour le lecteur';
const APERCU = 'Aperçu indisponible pour ce fichier (trop gros pour le lecteur)';
/** Texte que le lecteur doublé « lit » : jamais indexé pour un `.one` de plus de 16 Mio. */
const TEXTE_LU = 'Carnet de chantier';
const PW = 'phrase de passe de la sauvegarde 2026';

/**
 * Sonde : sous Windows, créer un lien symbolique demande un droit (mode développeur ou compte administrateur élevé) ; sans
 * lui, EPERM. Les essais qui posent un lien s'ignorent alors avec ce motif (même sonde que `a2-ajout-document`). Ils ne
 * sont plus sautés sous Windows pour l'absence d'`O_NOFOLLOW` (D229-LIEN-BORNE : `openNoFollowSync` refuse le lien par le
 * même ELOOP).
 */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
const LIEN_IMPOSSIBLE = `ce poste refuse de créer un lien symbolique (${linkRefusal ?? 'sans objet'} : droit absent sous Windows, ni mode développeur ni administrateur)`;

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let reader: ReturnType<typeof fakeReader>;

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc') as () => void;

/** Vraie mesure, gardée avant tout doublage (gardes de course). */
const realBeyond = one.oneBeyondReader;

/** Fichier qui rétrécit à `size` octets juste après la mesure de sa taille (au-delà de 16 Mio), avant sa copie. */
function shrinkAfterMeasure(path: string, size: number) {
  return vi.spyOn(one, 'oneBeyondReader').mockImplementation((p) => {
    const beyond = realBeyond(p);
    if (p === path && beyond) truncateSync(p, size);
    return beyond;
  });
}

/**
 * Fichier remplacé par un lien vers `target` juste après la mesure de sa taille (au-delà de 16 Mio), avant sa copie
 * (gardes (c1), (c2) de T3a-f : la copie en flux ouvre sans suivre les liens, `noFollow`).
 */
function linkAfterMeasure(path: string, target: string) {
  return vi.spyOn(one, 'oneBeyondReader').mockImplementation((p) => {
    const beyond = realBeyond(p);
    if (p === path && beyond) {
      rmSync(p);
      symlinkSync(target, p);
    }
    return beyond;
  });
}

const copyIo = (service as unknown as { documentCopyIo?: { write: (fd: number, buffer: Buffer, length: number) => number } }).documentCopyIo;

/** Lecteur ONE doublé : compte ses appels ; refuse ce qu'il ne pourrait pas recevoir (plus de 16 Mio). */
function fakeReader() {
  return vi.spyOn(one, 'readOne').mockImplementation(async (source) => {
    if (source.bytes.length > 16 * MIO) throw new Error('Le lecteur ne reçoit jamais plus de 16 Mio.');
    return {
      content: { ...source, text: `Page 1\n${TEXTE_LU}`, note: 'Lecteur doublé : stockage seulement.' },
      paragraphs: [TEXTE_LU],
      one: { fidelity: 'F1', pages: [{ index: 0, level: 0, paragraphStart: 0, paragraphCount: 1 }], losses: [] },
    };
  });
}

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

function leftovers(): string[] {
  const root = app.requireSession().info.directory;
  return (readdirSync(join(root, 'files'), { recursive: true }) as string[]).filter((p) => p.endsWith('.project-os-tmp'));
}

const versionCount = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n;
const indexedText = (versionId: string) => app.requireSession().db.get<{ content_text: string }>('SELECT content_text FROM document_versions WHERE id = ?', versionId)?.content_text;

interface Pic { tas: number; resident: number }

/** Pic de mémoire pendant `fn` (mesure de T2b, voir l'en-tête). */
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

async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}

function syncRejection(fn: () => unknown): PosError {
  try {
    fn();
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}

const importFile = (sourcePath: string, title = basename(sourcePath)): Promise<DocumentDetail> => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title });

/** Petit `.one` importé par le lecteur doublé : document existant, texte vérifié. */
async function smallOne(title = 'Carnet'): Promise<DocumentDetail> {
  const source = join(env.root, `${title}.one`);
  writeLarge(source, MIO, 9);
  return importFile(source, title);
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Gros carnets' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Archives du chantier', code: 'ARC', methodKey: NOTE_METHOD_KEY })).id;
  reader = fakeReader();
});
afterEach(() => {
  vi.restoreAllMocks();
  app.dispose();
  env.cleanup();
});

describe('(1) import d’un .one de plus de 16 Mio : accepté sans texte, lecteur jamais lancé', () => {
  it('17 Mio : document créé, empreinte juste, note de la décision, texte vide', async () => {
    const source = join(env.root, 'Gros carnet.one');
    const sha = writeLarge(source, GROS, 1);
    const doc = await importFile(source, 'Gros carnet');
    expect(reader).not.toHaveBeenCalled();
    expect(doc.versions.map((v) => [v.version, v.source, v.size, v.sha256, v.note, v.intact])).toEqual([[1, 'imported', GROS, sha, NOTE, true]]);
    expect(indexedText(doc.versions[0]!.id)).toBe('');
    expect(fileSha(doc.versions[0]!.absolutePath)).toBe(sha);
    expect(fileSha(doc.workingPath!)).toBe(sha);
    expect(doc.workingCopy).toBe('unchanged');
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it('129 Mio : accepté en flux, pic de mémoire sous le seuil de T2b', async () => {
    const source = join(env.root, 'Très gros carnet.one');
    const sha = writeLarge(source, GRAND, 2);
    let doc!: DocumentDetail;
    const pic = await picPendant(async () => {
      doc = await importFile(source, 'Très gros carnet');
    });
    console.info(`[T2c mémoire, import 129 Mio] tas +${Math.round(pic.tas / MIO)} Mio, résident +${Math.round(pic.resident / MIO)} Mio`);
    expect(reader).not.toHaveBeenCalled();
    expect(doc.versions.map((v) => [v.size, v.sha256, v.note])).toEqual([[GRAND, sha, NOTE]]);
    expect(fileSha(doc.versions[0]!.absolutePath)).toBe(sha);
    expect(pic.tas).toBeLessThan(SEUIL_TAS);
    expect(pic.resident).toBeLessThan(SEUIL_RESIDENT);
    expect(leftovers()).toEqual([]);
  }, 180_000);
});

describe('(2) nouvelle version d’un .one de 17 Mio sur un document existant', () => {
  it('acceptée, même note ; la copie de travail devient la nouvelle version', async () => {
    const doc = await smallOne();
    expect(reader).toHaveBeenCalledTimes(1);
    const source = join(env.root, 'Carnet v2.one');
    const sha = writeLarge(source, GROS, 3);
    const after = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source, note: 'Reprise du carnet' });
    expect(reader).toHaveBeenCalledTimes(1);
    expect(after.versions.map((v) => [v.version, v.source, v.size, v.note])).toEqual([
      [1, 'imported', MIO, 'Lecteur doublé : stockage seulement.'],
      [2, 'imported', GROS, `Reprise du carnet\n${NOTE}`],
    ]);
    expect(after.versions[1]!.sha256).toBe(sha);
    expect(indexedText(after.versions[1]!.id)).toBe('');
    expect(fileSha(after.workingPath!)).toBe(sha);
    expect(leftovers()).toEqual([]);
  }, 60_000);
});

describe('(3) copie de travail .one modifiée au-delà de 16 Mio', () => {
  it('« Relire » : version enregistrée avec la note, au lieu du refus', async () => {
    const doc = await smallOne();
    const sha = writeLarge(doc.workingPath!, GROS, 4);
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    expect(reader).toHaveBeenCalledTimes(1);
    const v2 = (await app.call('documents.get', { documentId: doc.item.id })).versions[1]!;
    expect([v2.source, v2.size, v2.sha256, v2.note]).toEqual(['external', GROS, sha, NOTE]);
    expect(indexedText(v2.id)).toBe('');
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it('relevé du projet : la copie trop grosse est relevée, la copie lisible passe par le lecteur', async () => {
    const big = await smallOne('Carnet A');
    const small = await smallOne('Carnet B');
    expect(reader).toHaveBeenCalledTimes(2);
    const shaBig = writeLarge(big.workingPath!, GROS, 5);
    writeLarge(small.workingPath!, 2 * MIO, 6);
    const recorded = await app.call('documents.syncExternal', { projectId });
    expect(new Set(recorded.map((r) => r.documentId))).toEqual(new Set([big.item.id, small.item.id]));
    expect(reader).toHaveBeenCalledTimes(3);
    const vBig = (await app.call('documents.get', { documentId: big.item.id })).versions[1]!;
    expect([vBig.size, vBig.sha256, vBig.note]).toEqual([GROS, shaBig, NOTE]);
    const vSmall = (await app.call('documents.get', { documentId: small.item.id })).versions[1]!;
    expect([vSmall.size, vSmall.note]).toEqual([2 * MIO, 'Lecteur doublé : stockage seulement.']);
  }, 60_000);

  it('nouvelle version importée par-dessus une copie modifiée de 17 Mio : la modification est d’abord conservée', async () => {
    const doc = await smallOne();
    const shaCopie = writeLarge(doc.workingPath!, GROS, 7);
    const source = join(env.root, 'Carnet v3.one');
    writeLarge(source, MIO, 8);
    const after = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source });
    expect(after.versions.map((v) => [v.version, v.source, v.size])).toEqual([
      [1, 'imported', MIO],
      [2, 'external', GROS],
      [3, 'imported', MIO],
    ]);
    expect(after.versions[1]!.sha256).toBe(shaCopie);
    expect(after.versions[1]!.note).toBe(NOTE);
  }, 60_000);

  it('nouvelle version de 17 Mio importée par-dessus une copie modifiée de 2 Mio : la copie passe d’abord par le lecteur', async () => {
    const doc = await smallOne();
    const shaCopie = writeLarge(doc.workingPath!, 2 * MIO, 20);
    const source = join(env.root, 'Carnet v4.one');
    const sha = writeLarge(source, GROS, 21);
    const after = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source, note: 'Reprise' });
    expect(reader).toHaveBeenCalledTimes(2);
    expect(after.versions.map((v) => [v.version, v.source, v.size, v.note])).toEqual([
      [1, 'imported', MIO, 'Lecteur doublé : stockage seulement.'],
      [2, 'external', 2 * MIO, 'Lecteur doublé : stockage seulement.'],
      [3, 'imported', GROS, `Reprise\n${NOTE}`],
    ]);
    expect(after.versions[1]!.sha256).toBe(shaCopie);
    expect(indexedText(after.versions[1]!.id)).toBe(`Page 1\n${TEXTE_LU}`);
    expect(after.versions[2]!.sha256).toBe(sha);
    expect(indexedText(after.versions[2]!.id)).toBe('');
    expect(fileSha(after.workingPath!)).toBe(sha);
    expect(leftovers()).toEqual([]);
  }, 60_000);
});

describe('(4) aperçu d’une version .one de plus de 16 Mio', () => {
  it('« aperçu indisponible… », aucun lecteur lancé', async () => {
    const source = join(env.root, 'Gros carnet.one');
    writeLarge(source, GROS, 10);
    const doc = await importFile(source, 'Gros carnet');
    const e = await rejection(app.call('documents.previewFile', { documentId: doc.item.id, versionId: doc.versions[0]!.id }));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toContain(APERCU);
    expect(reader).not.toHaveBeenCalled();
  }, 60_000);

  it('version relevée en (3) depuis une copie de travail de 17 Mio : même aperçu indisponible, lecteur non relancé', async () => {
    const doc = await smallOne();
    writeLarge(doc.workingPath!, GROS, 28);
    await app.call('documents.syncExternal', { documentId: doc.item.id });
    const v2 = (await app.call('documents.get', { documentId: doc.item.id })).versions[1]!;
    expect([v2.source, v2.size, v2.note]).toEqual(['external', GROS, NOTE]);
    const e = await rejection(app.call('documents.previewFile', { documentId: doc.item.id, versionId: v2.id }));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toContain(APERCU);
    expect(reader).toHaveBeenCalledTimes(1);
  }, 60_000);
});

describe('(5) recherche', () => {
  it('par le titre : trouvé ; par un mot du contenu : non trouvé (aucun texte indexé)', async () => {
    const source = join(env.root, 'Journal de pose.one');
    writeLarge(source, GROS, 11);
    const doc = await importFile(source, 'Journal de pose');
    const byTitle = await app.call('documents.search', { projectId, query: 'journal de pose' });
    expect(byTitle.map((h) => [h.document.item.id, h.matchedIn])).toEqual([[doc.item.id, ['title']]]);
    expect(await app.call('documents.search', { projectId, query: TEXTE_LU })).toEqual([]);
  }, 60_000);
});

describe('(6) .one de 16 Mio : texte vérifié comme avant', () => {
  it('le lecteur lit le fichier, son texte est indexé, aucune note de la décision', async () => {
    const source = join(env.root, 'Carnet limite.one');
    const sha = writeLarge(source, 16 * MIO, 12);
    const doc = await importFile(source, 'Carnet limite');
    expect(reader).toHaveBeenCalledTimes(1);
    expect(doc.versions.map((v) => [v.size, v.sha256, v.note])).toEqual([[16 * MIO, sha, 'Lecteur doublé : stockage seulement.']]);
    expect(indexedText(doc.versions[0]!.id)).toBe(`Page 1\n${TEXTE_LU}`);
    expect(await app.call('documents.search', { projectId, query: TEXTE_LU })).toHaveLength(1);
  }, 60_000);

  it('copie de travail modifiée de 16 Mio : relevée par le lecteur, texte vérifié', async () => {
    const doc = await smallOne();
    writeLarge(doc.workingPath!, 16 * MIO, 13);
    await app.call('documents.syncExternal', { documentId: doc.item.id });
    expect(reader).toHaveBeenCalledTimes(2);
    const v2 = (await app.call('documents.get', { documentId: doc.item.id })).versions[1]!;
    expect(v2.note).toBe('Lecteur doublé : stockage seulement.');
    expect(indexedText(v2.id)).toBe(`Page 1\n${TEXTE_LU}`);
  }, 60_000);
});

describe('(7) appels directs du service', () => {
  it('sans octets préparés : un .one de 15 Mio reste refusé, un .one de 17 Mio prend le chemin « trop gros pour le lecteur »', () => {
    const petit = join(env.root, 'Moyen carnet.one');
    writeLarge(petit, 15 * MIO, 14);
    const e = syncRejection(() => documents().importFile({ projectId, typeKey: 'note', title: 'Moyen carnet', sourcePath: petit }));
    expect(e).toMatchObject({ code: 'UNSUPPORTED', message: 'L’import OneNote nécessite le lecteur asynchrone. Aucun document n’a été créé.' });
    expect(versionCount()).toBe(0);

    const gros = join(env.root, 'Gros carnet.one');
    const sha = writeLarge(gros, GROS, 15);
    const doc = documents().importFile({ projectId, typeKey: 'note', title: 'Gros carnet', sourcePath: gros });
    expect(doc.versions.map((v) => [v.size, v.sha256, v.note])).toEqual([[GROS, sha, NOTE]]);
    expect(reader).not.toHaveBeenCalled();
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it('nouvelle version sans octets préparés : 15 Mio refusée, la copie de travail reste intacte', async () => {
    const doc = await smallOne();
    const before = fileSha(doc.workingPath!);
    const petit = join(env.root, 'Moyen carnet.one');
    writeLarge(petit, 15 * MIO, 16);
    const e = syncRejection(() => documents().importVersion({ documentId: doc.item.id, sourcePath: petit }));
    expect(e).toMatchObject({ code: 'UNSUPPORTED' });
    expect(versionCount()).toBe(1);
    expect(fileSha(doc.workingPath!)).toBe(before);
    expect(leftovers()).toEqual([]);
  }, 60_000);
});

describe('taille relevée sans suivre les liens', () => {
  it.skipIf(linkRefusal !== null)(`import d’un lien vers un .one de 17 Mio : refusé comme un fichier qui n’est pas ordinaire, aucun document${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const cible = join(env.root, 'Cible.one');
    const sha = writeLarge(cible, GROS, 22);
    const lien = join(env.root, 'Lien.one');
    symlinkSync(cible, lien);
    const e = await rejection(importFile(lien, 'Lien'));
    expect(e).toMatchObject({ code: 'VALIDATION', message: 'Le fichier OneNote est absent, illisible ou n’est pas un fichier ordinaire. Aucun document n’a été créé.' });
    expect(reader).not.toHaveBeenCalled();
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(versionCount()).toBe(0);
    expect(fileSha(cible)).toBe(sha);
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it.skipIf(linkRefusal !== null)(`copie de travail remplacée par un lien vers un .one de 17 Mio : refus CONFLICT (ELOOP), aucune version${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const doc = await smallOne();
    const cible = join(env.root, 'Cible.one');
    const sha = writeLarge(cible, GROS, 23);
    rmSync(doc.workingPath!);
    symlinkSync(cible, doc.workingPath!);
    const e = await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }));
    expect(e.code).toBe('CONFLICT');
    expect(e.message).toContain('ELOOP');
    expect(reader).toHaveBeenCalledTimes(1);
    expect(versionCount()).toBe(1);
    expect(fileSha(cible)).toBe(sha);
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it.skipIf(linkRefusal !== null)(`copie de travail remplacée par un lien, ouverture qui suit le lien (Windows simulé) : refus « pas un fichier ordinaire », jamais la taille de la cible${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const doc = await smallOne();
    const cible = join(env.root, 'Cible.one');
    const sha = writeLarge(cible, GROS, 28);
    rmSync(doc.workingPath!);
    symlinkSync(cible, doc.workingPath!);
    // Lecture qui suit le lien : le cas de Windows avant D229-LIEN-BORNE (`O_NOFOLLOW` absent, `noFollow` sans effet).
    const realRead = bounded.readBoundedFile;
    const spy = vi.spyOn(bounded, 'readBoundedFile').mockImplementation((path, max, subject, options = {}) => realRead(path, max, subject, { ...options, noFollow: false }));
    const e = await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }));
    expect(spy).toHaveBeenCalledWith(doc.workingPath, 16 * MIO, 'La copie OneNote', { noFollow: true, checkMtime: true });
    expect(e).toMatchObject({ code: 'UNSUPPORTED', message: 'La copie OneNote dépasse la limite autorisée ou n’est pas un fichier ordinaire.' });
    expect(e.message).not.toContain('17 Mio');
    expect(reader).toHaveBeenCalledTimes(1);
    expect(versionCount()).toBe(1);
    expect(fileSha(cible)).toBe(sha);
    expect(leftovers()).toEqual([]);
  }, 60_000);
});

describe('contrôle sur les octets copiés (gardes de course)', () => {
  it('fichier qui rétrécit à 15 Mio entre le relevé de sa taille et sa copie (appel direct) : refusé, aucun document ni temporaire', async () => {
    const source = join(env.root, 'Carnet fuyant.one');
    writeLarge(source, GROS, 24);
    const spy = shrinkAfterMeasure(source, 15 * MIO);
    const e = syncRejection(() => documents().importFile({ projectId, typeKey: 'note', title: 'Carnet fuyant', sourcePath: source }));
    expect(spy).toHaveBeenCalledWith(source);
    expect(e).toMatchObject({ code: 'UNSUPPORTED', message: 'L’import OneNote nécessite le lecteur asynchrone. Aucun document n’a été créé.' });
    expect(reader).not.toHaveBeenCalled();
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(versionCount()).toBe(0);
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it('copie de travail qui rétrécit à 2 Mio entre le relevé de sa taille et sa copie : refusée sans version, relevée ensuite par le lecteur', async () => {
    const doc = await smallOne();
    const working = doc.workingPath!;
    writeLarge(working, GROS, 25);
    const spy = shrinkAfterMeasure(working, 2 * MIO);
    const e = syncRejection(() => documents().syncExternal({ documentId: doc.item.id }));
    expect(spy).toHaveBeenCalledWith(working);
    expect(e).toMatchObject({ code: 'UNSUPPORTED', message: 'Cette copie OneNote a changé. Actualisez les documents pour la relire avant de créer une version ; la copie modifiée est conservée.' });
    expect(versionCount()).toBe(1);
    expect(leftovers()).toEqual([]);
    spy.mockRestore();
    // La modification est restée sur le disque : le relevé suivant la prend par le lecteur, avec son texte vérifié.
    const sha = fileSha(working);
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    expect(reader).toHaveBeenCalledTimes(2);
    const v2 = (await app.call('documents.get', { documentId: doc.item.id })).versions[1]!;
    expect([v2.size, v2.sha256, v2.note]).toEqual([2 * MIO, sha, 'Lecteur doublé : stockage seulement.']);
  }, 60_000);

  it('copie de travail qui grossit au-delà de 16 Mio après le relevé de sa taille : refus CONFLICT qui le dit, aucune version, relevée ensuite sans lecteur', async () => {
    const doc = await smallOne();
    const working = doc.workingPath!;
    writeLarge(working, 2 * MIO, 26);
    let grown = false;
    vi.spyOn(one, 'oneBeyondReader').mockImplementation((p) => {
      const beyond = realBeyond(p);
      if (p === working && !grown) {
        grown = true;
        writeLarge(p, GROS, 27);
      }
      return beyond;
    });
    const e = await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }));
    expect(grown).toBe(true);
    expect(e.code).toBe('CONFLICT');
    expect(e.message).toContain('La copie OneNote a changé pendant sa lecture : elle pèse maintenant 17 Mio');
    expect(reader).toHaveBeenCalledTimes(1);
    expect(versionCount()).toBe(1);
    // Relevé suivant : la copie, désormais de 17 Mio, prend le chemin « trop gros pour le lecteur ».
    const sha = fileSha(working);
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    expect(reader).toHaveBeenCalledTimes(1);
    const v2 = (await app.call('documents.get', { documentId: doc.item.id })).versions[1]!;
    expect([v2.size, v2.sha256, v2.note]).toEqual([GROS, sha, NOTE]);
    expect(leftovers()).toEqual([]);
  }, 60_000);

  it.skipIf(linkRefusal !== null)(`(c1) T3a-f : fichier remplacé par un lien vers un .one de 18 Mio entre le relevé de sa taille et sa copie (appel direct) : refus NOT_FOUND, aucun document, cible jamais importée${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const source = join(env.root, 'Carnet lie.one');
    writeLarge(source, GROS, 40);
    const cible = join(env.root, 'Cible18.one');
    const sha = writeLarge(cible, 18 * MIO, 41);
    const spy = linkAfterMeasure(source, cible);
    // D-229 (revue de D229-LIEN-BORNE) : la copie en flux ouvre par l'ouverture sans lien de bounded-file, qui tient aussi
    // là où O_NOFOLLOW manque (Windows) ; une ligne ramenée au seul drapeau passerait sous Linux sans cet espion.
    const ouvre = vi.spyOn(bounded, 'openNoFollowSync');
    const e = syncRejection(() => documents().importFile({ projectId, typeKey: 'note', title: 'Carnet lie', sourcePath: source }));
    console.info(`(c1) refus : ${e.code} « ${e.message} »`);
    expect(spy).toHaveBeenCalledWith(source);
    expect(ouvre).toHaveBeenCalledWith(source, bounded.READ_NONBLOCK);
    expect(e).toMatchObject({ code: 'NOT_FOUND', message: 'Fichier introuvable ou illisible.' });
    expect(reader).not.toHaveBeenCalled();
    expect(await app.call('documents.list', { projectId })).toEqual([]);
    expect(versionCount()).toBe(0);
    expect(leftovers()).toEqual([]);
    expect(fileSha(cible)).toBe(sha);
  }, 60_000);

  it.skipIf(linkRefusal !== null)(`(c2) T3a-f : copie de travail remplacée par un lien vers un .one de 18 Mio entre le relevé de sa taille et sa copie : passée sans refus, relevé [], aucune version, cible jamais relevée${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const doc = await smallOne();
    const working = doc.workingPath!;
    writeLarge(working, GROS, 42);
    const cible = join(env.root, 'Cible18b.one');
    const sha = writeLarge(cible, 18 * MIO, 43);
    const spy = linkAfterMeasure(working, cible);
    // Mode `explicit` : la copie illisible sans suivre les liens (ELOOP) est passée en silence, comme une copie
    // verrouillée, et relevée une fois lisible ; seul le mode `refuse` lève une erreur.
    const ouvre = vi.spyOn(bounded, 'openNoFollowSync');
    const out = documents().syncExternal({ documentId: doc.item.id });
    console.info(`(c2) rendu : ${JSON.stringify(out)}`);
    expect(spy).toHaveBeenCalledWith(working);
    expect(ouvre).toHaveBeenCalledWith(working, bounded.READ_NONBLOCK);
    expect(out).toEqual([]);
    expect(versionCount()).toBe(1);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions.map((v) => v.version)).toEqual([1]);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(leftovers()).toEqual([]);
    expect(fileSha(cible)).toBe(sha);
  }, 60_000);
});

describe('(8) pathToOpen d’un gros .one', () => {
  it('version intacte : ouverte ; un octet changé : ouverture et aperçu refusés (empreinte)', async () => {
    const source = join(env.root, 'Gros carnet.one');
    writeLarge(source, GROS, 17);
    const doc = await importFile(source, 'Gros carnet');
    const v1 = doc.versions[0]!;
    expect(await app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1.id })).toEqual({ path: v1.absolutePath, readOnly: true });
    chmodSync(v1.absolutePath, 0o644);
    const fd = openSync(v1.absolutePath, 'r+');
    const last = Buffer.alloc(1);
    try {
      readSync(fd, last, 0, 1, GROS - 1);
      writeSync(fd, Buffer.from([last[0]! ^ 0xff]), 0, 1, GROS - 1);
    } finally {
      closeSync(fd);
    }
    await expect(app.call('documents.pathToOpen', { documentId: doc.item.id, versionId: v1.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    const e = await rejection(app.call('documents.previewFile', { documentId: doc.item.id, versionId: v1.id }));
    expect(e.code).toBe('WORKSPACE_INVALID');
    expect(reader).not.toHaveBeenCalled();
  }, 60_000);
});

describe('(9) sauvegarde et restauration sur place', () => {
  it('le document restauré est intact, avec sa note, et s’ouvre', async () => {
    const source = join(env.root, 'Gros carnet.one');
    const sha = writeLarge(source, GROS, 18);
    const doc = await importFile(source, 'Gros carnet');
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const target = join(env.root, 'restauration', 'espace');
    await app.call('backup.restore', { path: archive, directory: target, password: PW });
    await app.call('workspace.open', { directory: target });
    const restored = await app.call('documents.get', { documentId: doc.item.id });
    expect(restored.versions.map((v) => [v.version, v.size, v.sha256, v.note, v.intact])).toEqual([[1, GROS, sha, NOTE, true]]);
    expect(fileSha(restored.workingPath!)).toBe(sha);
    expect(restored.workingCopy).toBe('unchanged');
    expect(await app.call('documents.pathToOpen', { documentId: doc.item.id })).toEqual({ path: restored.workingPath, readOnly: false });
  }, 120_000);
});

describe('(10) espace d’équipe (DOC-1a : un .one de plus de 16 Mio voyage comme les autres documents)', () => {
  const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
  let server: Server | null = null;
  let authority: PointAuthority | null = null;
  afterEach(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server!.close(() => r()));
    }
    server = null;
    authority?.close();
    authority = null;
  });

  it('import d’un .one de 17 Mio accepté sur le poste, journalisé sous documents.recordCreation (plus « local / local-path »), envoyé au point', async () => {
    const root = env.root;
    const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: noteMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = env.makeApp({ settingsDir: join(root, 'reglages-point'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');

    const source = join(root, 'Gros carnet.one');
    const sha = writeLarge(source, GROS, 19);
    const doc = await a.call('documents.importFile', { projectId: alpha, typeKey: 'note', sourcePath: source, title: 'Gros carnet' });
    expect(doc.versions.map((v) => [v.size, v.sha256, v.note])).toEqual([[GROS, sha, NOTE]]);
    expect(reader).not.toHaveBeenCalled();
    await a.call('sync.syncNow');
    // Le journal ne liste que les opérations non acceptées : celle-ci l'est (« applied »), et aucune n'est « locale ».
    const entries = (await a.call('sync.journal', { limit: 50 })).entries;
    expect(entries.filter((e) => e.state === 'local')).toEqual([]);
    expect(a.requireSession().db.all<{ method: string; state: string }>(`SELECT method, state FROM sync_ops WHERE method LIKE 'documents.%'`)).toEqual([{ method: 'documents.recordCreation', state: 'applied' }]);
    // Ni chemin ni octets dans l'opération : le contenu est désigné par empreinte.
    const sent = a.requireSession().db.get<{ params: string }>(`SELECT params FROM sync_ops WHERE method = 'documents.recordCreation'`)!.params;
    expect(sent).not.toContain(source);
    expect(JSON.parse(sent).fileRefs).toEqual([expect.objectContaining({ sha256: sha, size: GROS })]);
    expect(p.requireSession().db.get('SELECT id FROM items WHERE id = ?', doc.item.id)).toBeDefined();
    expect(p.requireSession().db.get('SELECT document_id FROM document_details WHERE document_id = ?', doc.item.id)).toBeDefined();
  }, 120_000);
});
