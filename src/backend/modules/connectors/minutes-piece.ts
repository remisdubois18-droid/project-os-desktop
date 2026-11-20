/**
 * Pièce jointe « compte rendu publié d'une réunion » (chantier BAO-9, étape 2 ; UC-32, UC-39) : fabrication **unique**,
 * sortie de `microsoft/service.ts` (CONN-M365-2) sans changement de comportement, et commune aux deux voies d'envoi :
 * Microsoft 365 (`microsoft/service.ts`) et la messagerie du projet (SMTP, `mail-service.ts`).
 *
 * Une seule règle pour les deux voies :
 * - seule une version **publiée** se joint (jamais le brouillon) ;
 * - la réunion et le fichier sont lus par l'API (`meetings.get`, `meetings.exportMinutes`), donc avec le contrôle
 *   d'accès du compte de l'appel : aucune seconde fabrication du document ;
 * - le fichier passe par un dossier de travail privé du poste, hors de l'espace, effacé dans tous les cas ; seul un
 *   fichier écrit dans ce dossier est lu ;
 * - une seule limite de taille (`M365_ATTACHMENT_MAX_BYTES`), lue sur le disque puis en mémoire ;
 * - une seule liste de types de contenu (`MINUTES_CONTENT_TYPES`), un par format de `M365_MINUTES_FORMATS`.
 *
 * L'appelant contrôle **avant** d'appeler ici ce qui ne demande aucune lecture (compte, adresses, objet, réunion du
 * projet attendu).
 */
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { M365_ATTACHMENT_MAX_BYTES, type M365MailAttachment } from '../../../core/contracts/api/connectors';
import type { MeetingDetail, MinutesExport } from '../../../core/contracts/api/meetings';
import { PosError } from '../../../core/contracts/errors';
import { sha256 } from '../../util/hash';
import { isWithinDirectory } from '../../util/paths';

/**
 * Lectures demandées au reste du produit, toujours par l'API (`ctx.app.call`, voir `microsoft/handlers.ts`) : le
 * contrôle d'accès du compte de l'appel s'applique — jamais autour.
 */
export interface MinutesPiecePorts {
  /** Réunion et ses versions publiées (`meetings.get`). */
  meeting(meetingId: string): Promise<MeetingDetail>;
  /** Fichier d'une version publiée du compte rendu, écrit à `targetPath` (`meetings.exportMinutes`). */
  exportMinutes(p: { meetingId: string; version: number; format: 'docx' | 'html'; targetPath: string }): Promise<MinutesExport>;
}

/** Type de contenu de la pièce jointe, par format du compte rendu exporté. */
export const MINUTES_CONTENT_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  html: 'text/html; charset=utf-8',
} as const;

/** Pièce jointe prête : ce que l'aperçu en dit, et ses octets. */
export interface Piece {
  info: M365MailAttachment;
  content: Buffer;
}

/**
 * Fichier d'une version **publiée** du compte rendu, pour la pièce jointe. Lecture de la réunion et fabrication du
 * fichier par l'API (`meetings.get`, `meetings.exportMinutes`) : droits du compte de l'appel, version non publiée
 * refusée, aucune seconde fabrication du document. Le fichier passe par un dossier de travail privé du poste, hors
 * de l'espace, effacé dans tous les cas.
 */
export async function minutesPiece(ports: MinutesPiecePorts, meetingId: string | undefined, want: { version: number; format: 'docx' | 'html' }): Promise<Piece> {
  if (!meetingId) throw new PosError('VALIDATION', 'Le compte rendu joint est celui d’une réunion : envoyez-le depuis l’écran de cette réunion. Rien n’a été envoyé.');
  const versions = (await ports.meeting(meetingId)).minutesVersions.map((v) => v.version);
  if (versions.length === 0) throw new PosError('VALIDATION', 'Cette réunion n’a pas de compte rendu publié. Publiez le compte rendu avant de l’envoyer. Rien n’a été envoyé.');
  if (!versions.includes(want.version)) throw new PosError('VALIDATION', `La version ${want.version} du compte rendu n’est pas publiée. Rien n’a été envoyé.`);
  const tooBig = (size: number) =>
    new PosError('VALIDATION', `Le compte rendu à joindre pèse ${size.toLocaleString('fr-FR')} octets : au-delà de 2 Mo, Project OS ne le joint pas (il n’envoie pas en plusieurs morceaux). Rien n’a été envoyé.`);
  const dir = mkdtempSync(join(tmpdir(), 'pos-m365-cr-'));
  try {
    const out = await ports.exportMinutes({ meetingId, version: want.version, format: want.format, targetPath: join(dir, `compte-rendu.${want.format}`) });
    // Seul un fichier écrit dans le dossier de travail créé ici est lu (jamais un chemin rendu d'ailleurs).
    if (!out.written || !isWithinDirectory(dir, out.written.path)) throw new PosError('CONFLICT', 'Le compte rendu n’a pas pu être préparé pour l’envoi. Rien n’a été envoyé.');
    // Taille lue sur le fichier lui-même, avant de le charger.
    const onDisk = statSync(out.written.path).size;
    if (onDisk > M365_ATTACHMENT_MAX_BYTES) throw tooBig(onDisk);
    const content = readFileSync(out.written.path);
    if (content.length > M365_ATTACHMENT_MAX_BYTES) throw tooBig(content.length);
    return { content, info: { fileName: out.fileName, format: want.format, version: want.version, latestVersion: Math.max(...versions), size: content.length, sha256: sha256(content) } };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
