/**
 * « Ouvrir un export chiffré » (UC-03, UC-22, UC-30 ; REV-DE-2, SEC-01, D-302) : relit un export écrit chiffré par Project OS (données de
 * l'Espace de travail, Journal, « Tout ce qui la concerne »), dit ce qu'il contient et, avec une destination, en enregistre une copie en
 * clair. Comme `backup.verifyProjectDossier` : sans Espace de travail ouvert, jamais d'écriture dans un Espace de travail, aucune trace.
 * Le contenu passe au fil de l'eau ; chaque bloc est authentifié, et la copie n'apparaît qu'une fois entière.
 */
import { closeSync, fsyncSync, lstatSync, openSync, writeSync, type Stats } from 'node:fs';
import { basename } from 'node:path';
import type { EncryptedExportContent, EncryptedExportRead } from '../../../core/contracts/api/backup';
import { PosError } from '../../../core/contracts/errors';
import { hasEncryptedExtension } from '../../../core/backup/dossier';
import { isPersonTracesHtml } from '../../../core/people/everything';
import { prepareExportTarget, streamExportFile, type ExportTarget } from '../../util/export-target';
import { realPathOf, requireAbsolute } from '../../util/paths';
import type { AwayPlaces, Destination } from './away';
import { PosencReader, peekPosencHeader, type PosencHeader } from './crypto';
import { EXPORT_FORMAT, explainWriteFailure } from './export';
import { throwIfAborted, yieldToLoop, type RunControl } from './operation';
import { INSIDE_ANY_WORKSPACE, refuseInsideAnyWorkspace } from './project-dossier';

export const OPEN_EXPORT_PHASE = 'Ouverture de l’export';
const COPY_PHASE = 'Écriture de la copie en clair';
const WHAT = 'La copie en clair';
const INSIDE_OPEN = `${WHAT} doit se trouver en dehors du dossier de l’Espace de travail ouvert. Rien n’a été écrit.`;
const OVER_READ = `${WHAT} ne peut pas remplacer l’export lu : choisissez un autre nom. Rien n’a été écrit.`;
const NOT_AN_EXPORT = 'Ce fichier n’est pas un export chiffré de Project OS. Rien n’a été écrit.';
/** Assez pour reconnaître le contenu ; le reste n'est lu que pour la copie. */
const HEAD_BYTES = 4096;

export interface OpenExportParams {
  path: string;
  password: string;
  destination?: string | undefined;
  overwrite?: boolean | undefined;
}

/** Un autre fichier chiffré de Project OS : dire par quel geste il s'ouvre. */
function requireExport(header: PosencHeader | null): void {
  if (header === null) throw new PosError('VALIDATION', 'Ce fichier n’est pas chiffré par Project OS : si c’est un export en clair, il est déjà lisible tel quel.');
  if (header.kind === 'posbackup') throw new PosError('VALIDATION', 'Ce fichier est une sauvegarde : utilisez « Vérifier une sauvegarde » ou « Restaurer une sauvegarde ».');
  if (header.kind === 'dossier') throw new PosError('VALIDATION', 'Ce fichier est l’archive d’un projet : utilisez « Ouvrir une archive de projet ».');
  if (header.kind !== 'export' && header.kind !== 'audit-csv') throw new PosError('VALIDATION', NOT_AN_EXPORT);
}

function contentOf(header: PosencHeader, head: string): EncryptedExportContent {
  if (header.kind === 'audit-csv') return 'journal';
  if (isPersonTracesHtml(head)) return 'person';
  if (head.startsWith('{') && head.includes(`"${EXPORT_FORMAT}"`)) return 'data';
  throw new PosError('VALIDATION', NOT_AN_EXPORT);
}

function requireFile(path: string): void {
  let st: Stats;
  try {
    st = lstatSync(path);
  } catch {
    throw new PosError('NOT_FOUND', 'Le fichier de l’export est introuvable.', { path });
  }
  if (st.isSymbolicLink()) throw new PosError('VALIDATION', 'Le fichier choisi est un lien : il n’est jamais suivi. Choisissez l’export lui-même. Rien n’a été lu.', { path });
  if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin choisi n’est pas un fichier : choisissez l’export chiffré.', { path });
}

/** Destination de la copie : hors de tout Espace de travail, jamais sur le fichier lu, jamais sous un nom qui paraîtrait protégé. */
function copyTarget(source: string, destination: string, overwrite: boolean | undefined, workspaceDir: string | null): ExportTarget {
  const example = 'C:\\Users\\vous\\Documents\\journal.csv';
  const wanted = requireAbsolute(destination, example);
  if (hasEncryptedExtension(basename(wanted))) {
    throw new PosError('VALIDATION', `${WHAT} ne peut pas porter l’extension d’un fichier chiffré (.posexport, .posbackup, .posdossier) : choisissez un autre nom.`, { path: wanted });
  }
  if (realPathOf(wanted) === realPathOf(source)) throw new PosError('VALIDATION', OVER_READ, { path: wanted });
  refuseInsideAnyWorkspace(wanted);
  return prepareExportTarget(destination, { workspaceDir, overwrite, what: WHAT, example });
}

async function readExport(path: string, p: OpenExportParams, to: Destination | null, workspaceDir: string | null, ctl: RunControl): Promise<EncryptedExportRead> {
  const source = requireAbsolute(path, 'C:\\Users\\vous\\Documents\\export.posexport');
  requireFile(source);
  requireExport(peekPosencHeader(source));
  const reader = await PosencReader.open(source, { password: p.password });
  try {
    // Le premier bloc éprouve le mot de passe avant de toucher à la destination.
    const content = contentOf(reader.header, reader.readAt(0, Math.min(reader.size, HEAD_BYTES)).toString('utf8'));
    const read = { path: p.path, content, size: reader.size };
    if (to === null) return { ...read, output: null };
    to.requireRoom?.(reader.size);
    const failure = 'La copie en clair n’a pas pu être écrite.';
    const written = await streamExportFile(copyTarget(source, to.path, p.overwrite, workspaceDir), failure, async (temp) => {
      const fd = openSync(temp, 'wx', 0o600);
      try {
        let done = 0;
        for (const chunk of reader.chunks(0, reader.size)) {
          throwIfAborted(ctl);
          for (let w = 0; w < chunk.length; ) w += writeSync(fd, chunk, w, chunk.length - w);
          done += chunk.length;
          ctl.onProgress?.({ phase: COPY_PHASE, doneBytes: done, totalBytes: reader.size, currentEntry: null });
          await yieldToLoop();
        }
        throwIfAborted(ctl);
        fsyncSync(fd);
      } catch (e) {
        throw explainWriteFailure(e, failure);
      } finally {
        closeSync(fd);
      }
    });
    return { ...read, output: { path: written.path, replaced: written.replaced } };
  } finally {
    reader.close();
  }
}

/** Lit l'export choisi (ou sa copie apportée d'un serveur) et, avec une destination, en rend une copie en clair. */
export async function openEncryptedExport(p: OpenExportParams, places: AwayPlaces, workspaceDir: string | null, ctl: RunControl): Promise<EncryptedExportRead> {
  const { destination } = p;
  if (destination !== undefined && (await places.sameFile(p.path, destination, 'Rien n’a été écrit.', ctl.signal))) throw new PosError('VALIDATION', OVER_READ, { path: destination });
  return places.fromFile(p.path, { ctl }, (path) => {
    if (destination === undefined) return readExport(path, p, null, workspaceDir, ctl);
    const inside = { open: INSIDE_OPEN, any: INSIDE_ANY_WORKSPACE };
    return places.toFile(destination, { ctl, isClosed: () => false, action: 'préparer la copie en clair', inside }, async (to) => {
      const r = await readExport(path, p, to, workspaceDir, ctl);
      await to.deliver?.();
      return r;
    });
  });
}
