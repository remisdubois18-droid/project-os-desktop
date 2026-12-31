/**
 * Compte rendu d'une visite pour `documents.exportRegister` (D-792). Le texte est relu ici ; seules les photos, réduites par l'écran, arrivent avec la
 * demande : chacune doit appartenir à la visite ou à ses réserves, et ses octets disent son type et sa taille.
 */
import { VISIT_PHOTOS_MAX_CHARS } from '../../../core/contracts/api/documents-exports';
import type { Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { PrintDocument } from '../../../core/documents/print-html';
import { build, type ProjectList } from '../../../core/documents/project-lists-print';
import { cleanCaption, reportPhotos, reserveTable, visitReportBody, visitWords, type ReportPhoto, type VisitReport } from '../../../core/documents/visit-report';
import { fileLinkId } from '../../../core/domain/link-fields';
import { plural } from '../../../core/domain/text';
import { IMAGE_MAX_PIXELS, imageDimensions, sniffImage } from './view';

interface SentPhoto {
  id: string;
  data: string;
  caption?: string | undefined;
}

function readPhotos(report: VisitReport, sent: readonly SentPhoto[]): Map<string, ReportPhoto> {
  if (sent.reduce((n, x) => n + x.data.length, 0) > VISIT_PHOTOS_MAX_CHARS) throw new PosError('VALIDATION', 'Les photos de cette visite sont trop lourdes pour un seul fichier.');
  const own = new Set(reportPhotos(report).map(fileLinkId));
  const out = new Map<string, ReportPhoto>();
  for (const { id, data, caption } of sent) {
    const bytes = Buffer.from(data, 'base64');
    const mime = sniffImage(bytes);
    const size = imageDimensions(bytes);
    if (!own.has(id) || !mime || !size || size.width < 1 || size.height < 1 || size.width * size.height > IMAGE_MAX_PIXELS) continue;
    out.set(id, { picture: { mime, data: bytes.toString('base64') }, ...size, ...(caption !== undefined ? { caption: cleanCaption(caption) } : {}) });
  }
  return out;
}

export function visitReportContent(project: Pick<Project, 'name' | 'code'>, report: VisitReport, sent: readonly SentPhoto[], format: 'pdf' | 'xlsx'): { rows: number; summary: string; list: ProjectList; layout: Partial<PrintDocument> } {
  const { visit, seen, earlier } = report;
  const summary = `${visitWords(report)} ${plural(seen.length, 'réserve vue', 'réserves vues')}, ${visit.open} à lever.`;
  const list = build([{ heading: 'Visite', columns: ['Réf.', 'Visite', 'Personnes présentes', 'Constats'], rows: [[visit.ref, visit.title, visit.people ?? '—', visit.notes ?? '—']] }, ...(seen.length > 0 ? [reserveTable('Réserves vues à cette visite', seen)] : []), ...(earlier.length > 0 ? [reserveTable('Autres réserves à lever', earlier)] : [])]);
  const title = `Compte rendu de visite : ${visit.ref} ${visit.title}`;
  const subtitle = `${project.code ? `${project.code} — ` : ''}${project.name}. ${summary}`;
  const found = { rows: 1 + seen.length, summary, list };
  if (format === 'xlsx') return { ...found, layout: { title, subtitle } };
  const { body, pictures } = visitReportBody(report, readPhotos(report, sent));
  return { ...found, layout: { title, subtitle, orientation: 'portrait', body, pictures, tables: [] } };
}
