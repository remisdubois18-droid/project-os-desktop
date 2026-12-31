/**
 * Export d'une version publiée du compte rendu en HTML, Word ou PDF (D-1405), ou avec un modèle de l'organisation en Word, ODT ou PDF (UC-32, UC-23, UC-25 ; SCR-A5, décision du propriétaire du
 * 2026-10-25) : sans `targetPath`, copie rangée comme pièce jointe de la réunion (circuit `files.stage` puis
 * `meetings.addAttachment`) ; avec `targetPath`, fichier écrit au chemin choisi, jamais dans l'espace (R-41,
 * `prepareExportTarget` / `writeExportFile`). Source : version publiée seulement.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { addDays, isIsoDate, localDay } from '../../../core/domain/dates';
import { printHtml } from '../../../core/documents/print-html';
import { chosenMinutes } from '../../../core/meetings/chosen-minutes';
import { minutesDocxParts } from '../../../core/meetings/minutes-docx';
import { minutesPdfDocument, minutesPrintDocument, type MinutesHead } from '../../../core/meetings/minutes-print';
import { meetingDate } from '../../../core/meetings/preparation';
import { MINUTES_RENDER_SERVICE, type MinutesOutputFormat, type MinutesRenderService, type MinutesRendering } from '../../../core/documents/minutes-sources';
import { meetingHoursLabel, meetingHoursOfRow, MINUTES_TEMPLATE_NAME_MAX, type MeetingHoursColumns, type MinutesVersion } from '../../../core/contracts/api/meetings';
import { awayFromQueue } from '../../shared/call-place';
import { sha256 } from '../../util/hash';
import { pdfDatedAt } from '../../util/pdf-date';
import { ZipWriter } from '../../util/zip';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { markedPackage } from '../../util/ai-mark';
import { markAiFile } from '../../workspace/ai-mark';
import type { WorkspaceSession } from '../../workspace/session';
import { charterHeads, charterPrint } from '../documents/charter';
import type { ModuleContext } from '../types';
import { safeFileName } from './service-support';
import { removeWorkDirectory } from '../../util/files';
import { temporaryFolder } from '../../util/private-dir';

/**
 * Date fixe des entrées du paquet Word (CH-154, demande D8 de BAO-9) : 1980-01-01 00:00, point de départ des dates ZIP.
 * Construite en heure locale, car `dosDateTime` (util/zip.ts) lit l'heure locale : les champs ZIP valent donc 1980-01-01 00:00
 * quel que soit le fuseau, et deux exports de la même version publiée sont égaux à l'octet.
 */
const DOCX_FIXED_DATE = new Date(1980, 0, 1, 0, 0, 0);

/** Paquet Word complet en mémoire : types de contenu en tête, comme les autres paquets du produit. */
function docxBytes(parts: { name: string; text: string }[]): Buffer {
  const w = ZipWriter.inMemory();
  for (const p of parts) w.add(p.name, Buffer.from(p.text, 'utf8'), DOCX_FIXED_DATE);
  w.finish();
  return w.bytes();
}

/**
 * Compte rendu validé écrit dans le dossier de son projet (D-485) : l'export Word simple, sans modèle. Il se fait sans convertisseur ni
 * réglage, s'ouvre partout, et deux rendus de la même version sont égaux à l'octet.
 */
export const minutesFile = (session: WorkspaceSession, version: MinutesVersion): Buffer => markAiFile(session, plainMinutesFile(session, version));

function plainMinutesFile(session: WorkspaceSession, version: MinutesVersion, older = false): Buffer {
  const head = headOf(session, version.meetingId);
  return docxBytes(minutesDocxParts(older ? { ...head, project: null } : head, version, version.sections));
}

/**
 * Même version telle qu'elle a pu être écrite avant, ou par un autre ordinateur : sans la marque du texte d'une IA (D-1249), avec la tête d'avant
 * (sans projet, jour ni heures), ou publiée la veille ou le lendemain selon le fuseau (D-1503). Un fichier déjà écrit ainsi se reconnaît, il n'est
 * pas écrit deux fois. Le premier rendu porte le jour de cet ordinateur.
 */
export const olderMinutesFiles = (session: WorkspaceSession, version: MinutesVersion): Buffer[] => {
  const day = localDay(version.publishedAt);
  const days = isIsoDate(day) ? [day, addDays(day, -1), addDays(day, 1)] : [version.publishedAt];
  return days.flatMap((publishedAt) => {
    const plain = plainMinutesFile(session, { ...version, publishedAt });
    return [plain, markedPackage(plain) ?? plain, plainMinutesFile(session, { ...version, publishedAt }, true)];
  });
};

/** Réunion telle qu'elle est au moment de l'export ; un fuseau autre que celui du poste est nommé, comme à l'écran. */
function headOf(session: WorkspaceSession, meetingId: string): MinutesHead {
  const meeting = session.items.get(meetingId);
  const project = session.projects.get(meeting.projectId);
  const hours = meetingHoursOfRow(session.db.get<MeetingHoursColumns>('SELECT start_time, end_time, time_zone FROM meeting_details WHERE meeting_id = ?', meetingId));
  return {
    title: `${meeting.ref} — ${meeting.title}`,
    project: project.name,
    date: meetingDate(session.projects.methodOf(project), meeting),
    // Sans heures saisies, rien n'est dit : « Journée entière » serait une affirmation que personne n'a faite.
    hours: hours && meetingHoursLabel(hours, Intl.DateTimeFormat().resolvedOptions().timeZone),
  };
}

/** Rangements en cours, par clé : chaque nouvelle demande attend la précédente (réussie ou non) avant de s'exécuter. */
const pending = new Map<string, Promise<unknown>>();
function serialized<T>(key: string, job: () => Promise<T>): Promise<T> {
  const before = pending.get(key);
  const run = (before === undefined ? Promise.resolve() : awayFromQueue(() => before)).then(job, job);
  const tail = run.catch(() => undefined);
  pending.set(key, tail);
  void tail.then(() => {
    if (pending.get(key) === tail) pending.delete(key);
  });
  return run;
}


/** Service interne de rendu du module des documents (inscrit à l'ouverture de l'espace) ; absent : refus net, jamais un export simple à la place. */
function renderer(session: ReturnType<ModuleContext['requireSession']>): MinutesRenderService {
  return session.service<MinutesRenderService>(MINUTES_RENDER_SERVICE, () => {
    throw new PosError('UNSUPPORTED', 'Le rendu du compte rendu avec un modèle n’est pas disponible dans cet Espace de travail.');
  });
}

/**
 * Nom de la pièce avec un modèle : `CR-<référence>-v<n>-<nom>-m<k>-<empreinte>.<ext>` (contrat v3, nom avec code confirmé D-284 (4)).
 * `<nom>` = nom du modèle au moment du rendu, borné ; l'empreinte (rendu natif) et l'extension ne sont jamais tronquées.
 */
function minutesPieceName(ref: string, version: number, r: MinutesRendering): string {
  const name = Array.from(r.templateName).slice(0, MINUTES_TEMPLATE_NAME_MAX).join('');
  const base = safeFileName(`CR-${ref}-v${version}-${name}`);
  return `${base}-m${r.templateVersion}-${r.digest}.${r.extension}`;
}

/**
 * Compte rendu publié en PDF, sans modèle ni convertisseur (D-1405) : à la charte, par l'impression de l'application. Ses dates internes sont
 * celles de la publication : une même version donne le même fichier, que l'envoi par courriel compare à celui de l'aperçu.
 */
async function minutesPdf(ctx: ModuleContext, session: WorkspaceSession, version: MinutesVersion): Promise<Buffer> {
  const project = session.projects.get(session.items.get(version.meetingId).projectId);
  const html = printHtml(minutesPdfDocument(headOf(session, version.meetingId), version, version.sections, !charterHeads(session)));
  const pdf = Buffer.from(await ctx.print.htmlToPdf(charterPrint(session, html, project), { orientation: 'portrait', pageSize: 'A4' }));
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression du compte rendu n’a pas produit un PDF ; rien n’a été écrit.');
  return pdfDatedAt(pdf, version.publishedAt);
}

export async function exportMinutes(ctx: ModuleContext, p: ApiParams<'meetings.exportMinutes'>): Promise<ApiResult<'meetings.exportMinutes'>> {
  const session = ctx.requireSession();
  // Destination contrôlée avant toute lecture ou écriture : refus d'un chemin dans l'espace (R-41).
  // Avec un modèle : le format demandé (`docx`, `odt`, `pdf`, contrat v3) ; sans modèle : `docx`, `pdf` ou `html` (défaut).
  const ext = p.format ?? 'html';
  const target = p.targetPath
    ? prepareExportTarget(p.targetPath, {
        workspaceDir: session.info.directory,
        overwrite: p.overwrite,
        what: 'Le compte rendu exporté',
        example: `C:\\Users\\vous\\Documents\\compte-rendu.${ext}`,
        extension: `.${ext}`,
      })
    : null;
  // Lecture de la réunion par l'API : son refus (réunion supprimée, illisible) est propagé tel quel, avec ou sans modèle.
  const readMeeting = (meetingId: string) => ctx.app.call('meetings.get', { meetingId });
  const detail = await readMeeting(p.meetingId);
  const version = chosenMinutes(detail.minutesVersions, p);
  if (!version) {
    throw new PosError('NOT_FOUND', `La version ${p.version} du compte rendu n’est pas publiée : publiez le compte rendu avant de l’exporter.`, { version: p.version });
  }
  let content: string | Buffer;
  let fileName: string;
  if (p.templateId !== undefined) {
    // Modèle de l'organisation : service interne du module des documents (modèle contrôlé avant toute lecture de données).
    const rendering = await renderer(session).render(readMeeting, { templateId: p.templateId, meetingId: p.meetingId, version: p.version, format: ext as MinutesOutputFormat });
    content = Buffer.from(rendering.bytes);
    fileName = minutesPieceName(detail.meeting.ref, version.version, rendering);
  } else {
    content = ext === 'docx' ? minutesFile(session, version) : ext === 'pdf' ? await minutesPdf(ctx, session, version) : printHtml(minutesPrintDocument(headOf(session, version.meetingId), version, version.sections));
    fileName = safeFileName(`CR-${detail.meeting.ref}-v${version.version}.${ext}`);
  }

  if (target) {
    const w = writeExportFile(target, content, 'Le compte rendu n’a pas pu être écrit à cet emplacement.');
    return { fileName, attachment: null, written: { path: w.path, size: w.size, sha256: w.sha256, replaced: w.replaced } };
  }

  // Une seule pièce par version et format, y compris si deux rangements arrivent en même temps : ils passent l'un après
  // l'autre pour la même réunion et le même nom, et le second relit les pièces avant d'ajouter (rend l'existante).
  return serialized(`${session.info.directory}\u0000${p.meetingId}\u0000${fileName}`, async () => {
    const current = await ctx.app.call('meetings.get', { meetingId: p.meetingId });
    // V-07 : la conversion en PDF peut durer ; l'espace ouvert maintenant doit être celui de la demande, même si l'autre est
    // une copie qui contient la même réunion.
    if (session.isClosed || ctx.app.currentSession !== session) {
      throw new PosError('CONFLICT', 'Compte rendu : l’Espace de travail n’est plus ouvert. Rien n’a été rangé ; rouvrez l’Espace de travail puis recommencez.');
    }
    // Sans modèle, le nom ne dit que le numéro, qui a pu être celui d'un autre compte rendu (D-538) : le contenu décide.
    const digest = p.templateId === undefined ? sha256(Buffer.from(content)) : null;
    // La même version rangée avant une mise à jour de l'application compte aussi : pas de seconde pièce pour un même compte rendu.
    const known = digest === null ? null : [digest, ...(ext === 'docx' ? olderMinutesFiles(session, version).map((x) => sha256(x)) : [])];
    const existing = current.attachments.find((a) => (known === null ? a.fileName === fileName : known.includes(a.sha256)));
    if (existing) return { fileName: existing.fileName, attachment: existing, written: null };
    // Ce nom est pris par un autre contenu (réunion renommée, autre compte rendu) : la pièce neuve s'en distingue, l'ancienne reste.
    if (digest !== null && current.attachments.some((a) => a.fileName === fileName)) fileName = safeFileName(`CR-${detail.meeting.ref}-v${version.version}-${digest.slice(0, 8)}.${ext}`);
    // Le magasin lit un fichier : temporaire hors de l'espace, retiré ensuite (le nom du fichier devient le nom de la pièce).
    const dir = temporaryFolder('pos-cr-');
    try {
      const source = join(dir, fileName);
      writeFileSync(source, content);
      const attachment = await ctx.app.call('meetings.addAttachment', { meetingId: p.meetingId, sourcePath: source });
      return { fileName, attachment, written: null };
    } finally {
      // Encore tenu (antivirus, Windows) : la pièce est rangée, le lancement suivant retire le dossier.
      await removeWorkDirectory(dir);
    }
  });
}
