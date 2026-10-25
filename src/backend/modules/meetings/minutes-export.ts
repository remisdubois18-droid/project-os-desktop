/**
 * Export d'une version publiée du compte rendu en HTML ou Word (UC-32, UC-23, UC-25 ; SCR-A5, décision du propriétaire du
 * 2026-10-25) : sans `targetPath`, copie rangée comme pièce jointe de la réunion (circuit `files.stage` puis
 * `meetings.addAttachment`) ; avec `targetPath`, fichier écrit au chemin choisi, jamais dans l'espace (R-41,
 * `prepareExportTarget` / `writeExportFile`). Source : version publiée seulement.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { printHtml } from '../../../core/documents/print-html';
import { minutesDocxParts } from '../../../core/meetings/minutes-docx';
import { minutesPrintDocument } from '../../../core/meetings/minutes-print';
import { ZipWriter } from '../../util/zip';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { ModuleContext } from '../types';
import { safeFileName } from './service';

/** Paquet Word complet en mémoire : types de contenu en tête, comme les autres paquets du produit. */
function docxBytes(parts: { name: string; text: string }[]): Buffer {
  const w = ZipWriter.inMemory();
  for (const p of parts) w.add(p.name, Buffer.from(p.text, 'utf8'));
  w.finish();
  return w.bytes();
}

export async function exportMinutes(ctx: ModuleContext, p: ApiParams<'meetings.exportMinutes'>): Promise<ApiResult<'meetings.exportMinutes'>> {
  const session = ctx.requireSession();
  // Destination contrôlée avant toute lecture ou écriture : refus d'un chemin dans l'espace (R-41).
  const ext = p.format === 'docx' ? 'docx' : 'html';
  const target = p.targetPath
    ? prepareExportTarget(p.targetPath, {
        workspaceDir: session.info.directory,
        overwrite: p.overwrite,
        what: 'Le compte rendu exporté',
        example: `C:\\Users\\vous\\Documents\\compte-rendu.${ext}`,
        extension: `.${ext}`,
      })
    : null;
  const detail = await ctx.app.call('meetings.get', { meetingId: p.meetingId });
  const version = detail.minutesVersions.find((v) => v.version === p.version);
  if (!version) {
    throw new PosError('NOT_FOUND', `La version ${p.version} du compte rendu n’est pas publiée : publiez le compte rendu avant de l’exporter.`, { version: p.version });
  }
  const title = `${detail.meeting.ref} — ${detail.meeting.title}`;
  const content: string | Buffer = ext === 'docx' ? docxBytes(minutesDocxParts(title, version, version.sections)) : printHtml(minutesPrintDocument(title, version, version.sections));
  const fileName = safeFileName(`CR-${detail.meeting.ref}-v${version.version}.${ext}`);

  if (target) {
    const w = writeExportFile(target, content, 'Le compte rendu n’a pas pu être écrit à cet emplacement.');
    return { fileName, attachment: null, written: { path: w.path, size: w.size, sha256: w.sha256, replaced: w.replaced } };
  }

  // Une seule pièce par version et format : déjà rangée, rien n'est ajouté.
  const existing = detail.attachments.find((a) => a.fileName === fileName);
  if (existing) return { fileName, attachment: existing, written: null };
  // Le magasin lit un fichier : temporaire hors de l'espace, retiré ensuite (le nom du fichier devient le nom de la pièce).
  const dir = mkdtempSync(join(tmpdir(), 'pos-cr-'));
  try {
    const source = join(dir, fileName);
    writeFileSync(source, content);
    const attachment = await ctx.app.call('meetings.addAttachment', { meetingId: p.meetingId, sourcePath: source });
    return { fileName, attachment, written: null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
