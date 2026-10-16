/**
 * Relevé des copies de travail modifiées hors application à l'échelle d'un projet (UC-26). Constats confirmés de la
 * relecture croisée du 2026-10-16 (dimension documents), reproduits ici :
 * 1. le relevé d'un projet s'arrêtait au premier document OneNote que le lecteur refuse : les documents suivants
 *    n'étaient jamais relevés, et la version créée pour un document précédent n'était pas annoncée (seule l'erreur) ;
 * 2. avec un document OneNote dans le projet, le relevé automatique au retour dans l'application relevait chaque autre
 *    document comme un « Relire » : toutes les copies étaient relues en entier à chaque retour ; une copie tout juste
 *    enregistrée était en outre contrôlée trois fois (deux énumérations du projet, puis le relevé) ;
 * 3. le bouton « Vérifier les fichiers modifiés », demande explicite de la personne, passait par le même relevé que le
 *    retour dans l'application et décidait sur l'empreinte mémorisée (essai de l'empreinte périmée :
 *    `documents-empreintes.test.ts`). Désormais seul le relevé automatique (`automatic: true`) admet l'identité
 *    réutilisable ; une demande explicite relit les octets ;
 * 4. copie de travail sans borne de taille : au-delà de 50 Mo, version « hors application » enregistrée au-delà de la
 *    borne de l'import (`MAX_DOCUMENT_BYTES`) ; au-delà de 2 Gio, lecture impossible prise pour un verrou (motif faux
 *    « verrouillé » pour la génération, l'import et l'archivage) et « Relire » muet.
 *
 * Le lecteur OneNote est doublé (`readOne` espionné) : ces essais portent sur le relevé, pas sur le format. Le coût est
 * compté en boîte blanche : `checkFile` enrobé, appels sur un chemin donné ; un appel sans mémoire relit la copie en
 * entier quand elle a la taille de la dernière version.
 */
import { closeSync, ftruncateSync, openSync, readFileSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import * as one from '../../src/backend/modules/documents/one';
import { DIGEST_REUSE, DocumentService } from '../../src/backend/modules/documents/service';
import { sha256 } from '../../src/backend/util/hash';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const MIO = 1024 * 1024;
/** Date ancienne : une copie dont les deux dates la précèdent peut être mémorisée (avec `recentChangeMs = 0`). */
const OLD = new Date('2026-03-04T05:06:07.890Z');
const READER_ABSENT = 'Le lecteur OneNote facultatif est absent. Préparez le composant avec l’application ; aucun téléchargement n’est effectué à l’import.';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

function service(): DocumentService {
  const session = (app as unknown as { session: WorkspaceSession }).session;
  return session.service('documents', (s) => new DocumentService(s));
}

const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

async function importDocx(title: string): Promise<DocumentDetail> {
  return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`)), title });
}

/** Document OneNote importé par le service avec des octets préparés (aucun lecteur) : stockage seulement. */
function importOne(title: string, value = 'premiers octets'): DocumentDetail {
  const path = join(env.root, `${title}.one`);
  const bytes = Buffer.from(value);
  return service().importFile({ projectId, typeKey: 'note', title, sourcePath: path }, { bytes, sha256: sha256(bytes), sourceName: basename(path), text: `Page 1\n${value}`, note: 'Octets fictifs : stockage seulement.' });
}

/** Copie DOCX modifiée dans l'éditeur (autre en-tête) : octets de la modification. */
function editDocx(d: DocumentDetail, header: string): Buffer {
  const edited = readFileSync(writeDocx(join(env.root, `edit-${d.item.id}.docx`), undefined, header));
  writeFileSync(d.workingPath!, edited);
  return edited;
}

/** Lecteur OneNote doublé : refus (lecteur absent, ou section non prise en charge, ou plate-forme non activée). */
function refuseOne(message = READER_ABSENT) {
  return vi.spyOn(one, 'readOne').mockRejectedValue(new PosError('UNSUPPORTED', message));
}

const versionsOf = (documentId: string) =>
  app.requireSession().db.all<{ version: number; source: string }>('SELECT version, source FROM document_versions WHERE document_id = ? ORDER BY version', documentId).map((v) => [v.version, v.source]);

async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}

/** Compte les contrôles d'une copie par le service, sans mémoire (`noReuse`, relecture complète) ou avec. */
function countChecks(path: string) {
  const proto = DocumentService.prototype as unknown as { checkFile: (p: string, e: unknown, r: boolean) => unknown };
  const real = proto.checkFile;
  const count = { noReuse: 0, reuse: 0 };
  proto.checkFile = function (this: unknown, p: string, e: unknown, r: boolean) {
    if (p === path) count[r ? 'reuse' : 'noReuse']++;
    return real.call(this, p, e, r);
  };
  return { count, restore: () => void (proto.checkFile = real) };
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  DIGEST_REUSE.recentChangeMs = 10_000;
  env.cleanup();
});

describe('constat 1 : document OneNote que le lecteur refuse, dans le relevé d’un projet', () => {
  it('OneNote listé en premier : le document suivant est relevé, puis le refus est signalé avec le document en cause', async () => {
    const a = await importDocx('A');
    await settle();
    const carnet = importOne('Carnet');
    editDocx(a, 'En-tête modifié');
    writeFileSync(carnet.workingPath!, 'autres octets ONE');
    refuseOne();
    // Préalable : ordre de `documents.list` (le plus récent d'abord), suivi par le relevé.
    expect((await app.call('documents.list', { projectId })).map((d) => d.item.title)).toEqual(['Carnet', 'A']);

    const first = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(first).toMatchObject({ code: 'UNSUPPORTED' });
    expect(first.message).toBe(`Un document n’a pas été relevé — ${carnet.item.ref} « Carnet » : ${READER_ABSENT} Modifications enregistrées pour les autres documents : ${a.item.ref} (version 2).`);
    expect(versionsOf(a.item.id)).toEqual([[1, 'imported'], [2, 'external']]);
    expect(versionsOf(carnet.item.id)).toEqual([[1, 'imported']]);
    expect(readFileSync(carnet.workingPath!, 'utf8')).toBe('autres octets ONE');

    // Retour suivant (relevé automatique) : rien de plus à enregistrer, la copie OneNote modifiée reste signalée.
    const again = await rejection(app.call('documents.syncExternal', { projectId, automatic: true }));
    expect(again).toMatchObject({ code: 'UNSUPPORTED', message: `Un document n’a pas été relevé — ${carnet.item.ref} « Carnet » : ${READER_ABSENT}` });
    expect(versionsOf(a.item.id)).toHaveLength(2);
  });

  it('OneNote listé après : la version créée pour le document précédent est annoncée avec le refus', async () => {
    const carnet = importOne('Carnet');
    await settle();
    const a = await importDocx('A');
    editDocx(a, 'En-tête modifié');
    writeFileSync(carnet.workingPath!, 'autres octets ONE');
    refuseOne();
    expect((await app.call('documents.list', { projectId })).map((d) => d.item.title)).toEqual(['A', 'Carnet']);
    const e = await rejection(app.call('documents.syncExternal', { projectId, automatic: true }));
    expect(e).toMatchObject({ code: 'UNSUPPORTED' });
    expect(e.message).toContain(`${a.item.ref} (version 2)`);
    expect(versionsOf(a.item.id)).toEqual([[1, 'imported'], [2, 'external']]);
  });

  it('deux documents OneNote refusés : chacun est nommé avec son motif, les autres documents sont relevés', async () => {
    const a = await importDocx('A');
    await settle();
    const c1 = importOne('Carnet 1');
    const c2 = importOne('Carnet 2');
    editDocx(a, 'En-tête modifié');
    writeFileSync(c1.workingPath!, 'autres octets 1');
    writeFileSync(c2.workingPath!, 'autres octets 2');
    vi.spyOn(one, 'readOne').mockImplementation(async (source) => {
      throw new PosError('UNSUPPORTED', source.bytes.toString().endsWith('1') ? 'Section non prise en charge.' : 'Encre non prise en charge.');
    });
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e.message).toMatch(/^2 documents n’ont pas été relevés — /);
    expect(e.message).toContain(`${c1.item.ref} « Carnet 1 » : Section non prise en charge.`);
    expect(e.message).toContain(`${c2.item.ref} « Carnet 2 » : Encre non prise en charge.`);
    expect(e.message).toContain(`${a.item.ref} (version 2)`);
    expect(versionsOf(a.item.id)).toHaveLength(2);
  });

  it.skipIf(process.platform === 'win32')('copie OneNote illisible à l’ouverture (lien symbolique, ELOOP) : refus propre au document, le suivant est relevé', async () => {
    // Relecture du correctif (2026-10-16) : une erreur système de `readBoundedFile` (EBUSY, ENOENT, ELOOP) n'était pas une
    // `PosError` et arrêtait tout le relevé (« Erreur interne inattendue »), le DOCX suivant n'était pas relevé.
    const a = await importDocx('A');
    await settle();
    const carnet = importOne('Carnet');
    editDocx(a, 'En-tête modifié');
    const elsewhere = join(env.root, 'ailleurs.one');
    writeFileSync(elsewhere, 'autres octets ONE');
    unlinkSync(carnet.workingPath!);
    symlinkSync(elsewhere, carnet.workingPath!);
    const read = vi.spyOn(one, 'readOne');
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e).toMatchObject({ code: 'CONFLICT', details: { refused: [{ code: 'CONFLICT', documentId: carnet.item.id }], recorded: [{ ref: a.item.ref, version: 2 }] } });
    expect(e.message).toBe(
      `Un document n’a pas été relevé — ${carnet.item.ref} « Carnet » : La copie OneNote n’a pas pu être lue (ELOOP) : vérifiez qu’elle est fermée dans l’éditeur du poste et toujours à sa place, puis relancez la vérification. Aucune version n’a été créée. Modifications enregistrées pour les autres documents : ${a.item.ref} (version 2).`,
    );
    expect(read).not.toHaveBeenCalled();
    expect(versionsOf(a.item.id)).toEqual([[1, 'imported'], [2, 'external']]);
    expect(versionsOf(carnet.item.id)).toEqual([[1, 'imported']]);
  });

  it('« Relire » le document OneNote : refus d’origine, tel quel', async () => {
    const carnet = importOne('Carnet');
    writeFileSync(carnet.workingPath!, 'autres octets ONE');
    refuseOne();
    await expect(app.call('documents.syncExternal', { documentId: carnet.item.id })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: READER_ABSENT });
  });

  it('compte changé pendant la lecture OneNote : le relevé s’arrête aussitôt (CONFLICT), sans motif dérivé de la source', async () => {
    const a = await importDocx('A');
    await settle();
    const carnet = importOne('Carnet');
    editDocx(a, 'En-tête modifié');
    writeFileSync(carnet.workingPath!, 'autres octets ONE');
    vi.spyOn(one, 'readOne').mockImplementation(async () => {
      app.requireSession().actor = { id: 'autre-compte-test', name: 'Autre personne' };
      throw new PosError('UNSUPPORTED', 'Détail dérivé de la section devenue interdite.');
    });
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('compte actif') });
    expect(e.message).not.toContain('Détail dérivé');
    expect(versionsOf(a.item.id)).toEqual([[1, 'imported']]);
  });
});

describe('constat 2 : coût du relevé automatique au retour dans l’application', () => {
  it('copies anciennes déjà en mémoire : aucune relecture complète, avec un document OneNote dans le projet ; une demande explicite relit', async () => {
    DIGEST_REUSE.recentChangeMs = 0;
    const a = await importDocx('A');
    const carnet = importOne('Carnet');
    utimesSync(a.workingPath!, OLD, OLD);
    utimesSync(carnet.workingPath!, OLD, OLD);
    await settle();
    await app.call('documents.list', { projectId }); // affichage : empreintes mémorisées sous l'identité des copies
    const docx = countChecks(a.workingPath!);
    const onenote = countChecks(carnet.workingPath!);
    try {
      expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
      expect([docx.count.noReuse, onenote.count.noReuse]).toEqual([0, 0]);
      // « Vérifier les fichiers modifiés » : demande de la personne, chaque copie relue une fois.
      expect(await app.call('documents.syncExternal', { projectId })).toEqual([]);
      expect([docx.count.noReuse, onenote.count.noReuse]).toEqual([1, 1]);
    } finally {
      onenote.restore();
      docx.restore();
    }
  });

  it('copie enregistrée juste avant le retour (pas encore mémorisable) : contrôlée une seule fois par le relevé', async () => {
    for (const withOne of [false, true]) {
      if (withOne) importOne('Carnet');
      const a = await importDocx(withOne ? 'B' : 'A');
      const edited = editDocx(a, 'En-tête modifié');
      const docx = countChecks(a.workingPath!);
      try {
        expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([{ documentId: a.item.id, ref: a.item.ref, version: 2 }]);
      } finally {
        docx.restore();
      }
      expect(docx.count.noReuse + docx.count.reuse).toBe(1);
      expect((await app.call('documents.get', { documentId: a.item.id })).versions[1]!.sha256).toBe(sha256(edited));
    }
  });
});

describe('constat 4 : copie de travail au-delà de la taille maximale d’une version (50 Mo)', () => {
  const relevé = (mo: number) =>
    `La copie de travail modifiée pèse ${mo} Mo, au-delà de la taille maximale d’une version (50 Mo) : elle n’a pas été enregistrée comme version et reste sur le disque. Réduisez sa taille, puis relancez la vérification.`;
  const refusé = (mo: number) =>
    `La copie de travail modifiée pèse ${mo} Mo, au-delà de la taille maximale d’une version (50 Mo) : elle ne peut pas être conservée comme version, donc rien n’a été remplacé ni figé ; elle reste sur le disque. Réduisez sa taille, puis réessayez.`;

  async function publishedTemplate() {
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  }

  /** La copie porte toujours la modification, aucune version n'a été créée, le document n'est pas figé. */
  async function untouched(d: DocumentDetail, sha: string, size: number): Promise<void> {
    const after = await app.call('documents.get', { documentId: d.item.id });
    expect(after.versions.map((v) => v.version)).toEqual([1]);
    expect(after.archived).toBe(false);
    expect(after.workingCopy).toBe('modified');
    const bytes = readFileSync(d.workingPath!);
    expect([bytes.length, sha256(bytes)]).toEqual([size, sha]);
  }

  it('60 Mo : « Relire » et « Vérifier les fichiers modifiés » le signalent avec le motif exact ; le retour la passe ; aucune version', async () => {
    const d = await importDocx('Compte rendu');
    const big = Buffer.alloc(60 * MIO, 1);
    writeFileSync(d.workingPath!, big);
    await expect(app.call('documents.syncExternal', { documentId: d.item.id })).rejects.toMatchObject({ code: 'VALIDATION', message: relevé(60) });
    const e = await rejection(app.call('documents.syncExternal', { projectId }));
    expect(e).toMatchObject({ code: 'VALIDATION', message: `Un document n’a pas été relevé — ${d.item.ref} « Compte rendu » : ${relevé(60)}` });
    // Relevé automatique : passée sans erreur à chaque retour (la liste la montre « modifiée ») ; signalée sur demande.
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    await untouched(d, sha256(big), big.length);
  });

  it('60 Mo : génération, import d’une version et archivage refusés avec le motif exact ; rien n’est remplacé ni figé', async () => {
    const t = await publishedTemplate();
    const d = await importDocx('Compte rendu');
    const big = Buffer.alloc(60 * MIO, 2);
    writeFileSync(d.workingPath!, big);
    const refusal = { code: 'VALIDATION', message: refusé(60) };
    await expect(app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id })).rejects.toMatchObject(refusal);
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: writeDocx(join(env.root, 'v2.docx')) })).rejects.toMatchObject(refusal);
    await expect(app.call('documents.setArchived', { documentId: d.item.id, archived: true })).rejects.toMatchObject(refusal);
    await untouched(d, sha256(big), big.length);
  });

  it('50 Mo tout juste (borne incluse) : enregistrée comme version, comme à l’import', async () => {
    const d = await importDocx('Compte rendu');
    const limit = Buffer.alloc(50 * MIO, 3);
    writeFileSync(d.workingPath!, limit);
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
    const v2 = (await app.call('documents.get', { documentId: d.item.id })).versions[1]!;
    expect([v2.source, v2.size, v2.sha256]).toEqual(['external', limit.length, sha256(limit)]);
  });

  // Fichier creux (rien n'est écrit sur le disque sous Linux) ; sous NTFS, l'allongement réserverait 2,2 Go réels.
  it.skipIf(process.platform === 'win32')('au-delà de 2 Gio : même motif exact, jamais « verrouillé » ; « Relire » n’est plus muet', async () => {
    const d = await importDocx('Compte rendu');
    const size = 2200 * MIO;
    const fd = openSync(d.workingPath!, 'r+');
    try {
      ftruncateSync(fd, size);
    } finally {
      closeSync(fd);
    }
    await expect(app.call('documents.syncExternal', { documentId: d.item.id })).rejects.toMatchObject({ code: 'VALIDATION', message: relevé(2200) });
    expect(await app.call('documents.syncExternal', { projectId, automatic: true })).toEqual([]);
    const refusal = { code: 'VALIDATION', message: refusé(2200) };
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: writeDocx(join(env.root, 'v2.docx')) })).rejects.toMatchObject(refusal);
    await expect(app.call('documents.setArchived', { documentId: d.item.id, archived: true })).rejects.toMatchObject(refusal);
    const after = await app.call('documents.get', { documentId: d.item.id });
    expect([after.versions.length, after.archived, after.workingCopy]).toEqual([1, false, 'modified']);
  });
});
