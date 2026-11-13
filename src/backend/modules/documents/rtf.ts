/**
 * Adaptateur du texte enrichi (`.rtf`) — mission 4 de L (FMT-5), lu et écrit **nativement** par le moteur RTF du noyau
 * (`core/documents/rtf.ts`), sans convertisseur. Mêmes garanties que les autres formats : taille bornée, contenu actif
 * signalé (objets incorporés ou liés, champs qui chargent une ressource externe), métadonnées identifiantes du bloc
 * `\info` retirées d'une copie à la demande, valeurs relues par leurs signets (`pos:…`), budget du rendu.
 */
import { readFileSync, statSync } from 'node:fs';
import { PosError } from '../../../core/contracts/errors';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { inspectRtf, parseRtf, readRtfControls, renderRtf, rtfIdentifying, rtfParagraphTexts, withoutRtfMetadata, type RtfParse } from '../../../core/documents/rtf';
import { summarizeInspection } from '../../../core/documents/wordml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { writeFileAtomic } from '../../util/files';
import type { DocumentFormatAdapter } from './adapters';
import { packageRemarks, readCapacityError, READ_TOOL_MAX_BYTES } from './package';
import { plural } from '../../../core/domain/text';

const WRITE_FAILURE = 'Écriture du document impossible';

function read(file: string): RtfParse {
  let size: number;
  try {
    const st = statSync(file);
    if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path: file });
    size = st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
  }
  // Capacité du moteur RTF (`READ_TOOL_MAX_BYTES`), jamais celle du document (D-SD-5).
  if (size > READ_TOOL_MAX_BYTES) throw readCapacityError(size);
  return parseRtf(readFileSync(file));
}

const bytesOf = (source: string): Buffer => Buffer.from(source, 'latin1');

function reviewOf(p: RtfParse) {
  const groups = [
    { label: 'Corps du document', paragraphs: rtfParagraphTexts(p, 'body') },
    { label: 'En-têtes et pieds de page', paragraphs: rtfParagraphTexts(p, 'header') },
    { label: 'Notes de bas de page', paragraphs: rtfParagraphTexts(p, 'note') },
  ].filter((g) => g.paragraphs.some((x) => x.trim() !== ''));
  return reviewParagraphs(groups, p.images.map((img, k) => ({ name: `image ${k + 1}`, bytes: img.bytes })));
}

export const rtfAdapter: DocumentFormatAdapter = {
  format: 'rtf',
  label: 'textes enrichis (RTF)',
  extensions: ['.rtf'],
  outputExtension: '.rtf',
  readsBack: true,
  declarations: DOCUMENTS_FORMATS.filter((d) => d.format === 'rtf'),

  inspect(file) {
    const p = read(file);
    const { slots, problems } = summarizeInspection(inspectRtf(p));
    const identifying = rtfIdentifying(p);
    const remarks = packageRemarks(p.activeContent, identifying, p.images.length);
    const messages = problems.map((x) => x.message);
    if (p.brokenRows.length) messages.push(`${plural(p.brokenRows.length, 'ligne de tableau mal délimitée', 'lignes de tableau mal délimitées')} (groupes RTF fermés avant la fin de la ligne) : une liste n’y est jamais répétée.`);
    return { slots, problems: messages, notices: remarks.map((r) => r.message), remarks, identifying, activeContent: p.activeContent, unreadable: [], review: reviewOf(p) };
  },

  review(file) {
    return reviewOf(read(file));
  },

  render(template, model, out) {
    const r = renderRtf(read(template), model);
    writeFileAtomic(out, bytesOf(r.source), { failure: WRITE_FAILURE });
    return r.report;
  },

  read(file) {
    const p = read(file);
    return { controls: readRtfControls(p), text: rtfParagraphTexts(p).filter((t) => t.trim() !== '').join('\n') };
  },

  anonymizedCopy(source, out) {
    const r = withoutRtfMetadata(read(source));
    writeFileAtomic(out, bytesOf(r.source), { failure: WRITE_FAILURE });
    return r.removed;
  },

  preview(template, model) {
    const r = renderRtf(read(template), model);
    return { paragraphs: rtfParagraphTexts(parseRtf(bytesOf(r.source)), 'body'), report: r.report };
  },
};
