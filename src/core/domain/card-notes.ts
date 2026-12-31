/**
 * Commentaires et pièces jointes d'une carte (D2B, UC-37, UC-42) : bornes et règles pures, sans état. Lu par le service, par
 * l'écran et par les essais : une seule source pour chaque borne. Ce fichier n'importe rien hors du noyau.
 *
 * Commentaire : texte brut, gardé tel quel, sans mise en forme ; l'écran y reconnaît les mentions et les adresses (`text-links.ts`, D-1390).
 * Les bornes sont proposées par D2B et restent à ratifier ; les modifier ici suffit, aucun autre fichier n'écrit un chiffre.
 */

import { DIRECTION_CONTROLS } from './archive-paths';
import { isProgramFile, normalizedExtension } from '../documents/program-files';

/** Longueur maximale du texte d'un commentaire (environ une page). */
export const COMMENT_TEXT_MAX = 2000;
/** Nombre maximal de commentaires d'une carte : borne contre une entrée fabriquée, très au-delà de l'usage réel. */
export const COMMENT_MAX_PER_ITEM = 500;
/** Commentaires d'un fil lus à la fois : les supprimés comptent, et une équipe en écrit de plusieurs ordinateurs, au-delà du nombre permis à chacun. */
export const THREAD_READ_MAX = 10_000;

export const COMMENT_EMPTY_MESSAGE = 'Le commentaire est vide : écrivez quelques mots avant de le publier.';
export const COMMENT_DELETED_MESSAGE = 'Ce commentaire a été supprimé : il ne peut plus être modifié.';
export const COMMENT_NOT_AUTHOR_MESSAGE = 'Ce commentaire a été écrit sous un autre profil de ce poste : seul son auteur peut le modifier.';
export const COMMENT_CARD_DELETED_MESSAGE = 'Cet élément a été supprimé : restaurez-le avant de modifier ses commentaires.';

export const commentTooLongMessage = (): string => `Le commentaire est trop long : ${COMMENT_TEXT_MAX.toLocaleString('fr-FR')} caractères au plus.`;
export const commentLimitMessage = (): string => `Un élément porte au plus ${COMMENT_MAX_PER_ITEM} commentaires.`;

/** Nombre de caractères tels que la personne les compte (un caractère hors plan de base compte pour un). */
export const characterCount = (text: string): number => Array.from(text).length;

/** Texte nettoyé d'un commentaire : fins de ligne ramenées à `\n`, blancs de bord retirés, retours à la ligne gardés. */
export const normalizeCommentText = (raw: string): string => raw.replace(/\r\n?/g, '\n').trim();

export type CommentTextCheck = { ok: true; text: string } | { ok: false; message: string };

/** Texte à enregistrer, ou la phrase du refus (vide, trop long). */
export function validateCommentText(raw: string): CommentTextCheck {
  const text = normalizeCommentText(raw);
  if (text === '') return { ok: false, message: COMMENT_EMPTY_MESSAGE };
  if (characterCount(text) > COMMENT_TEXT_MAX) return { ok: false, message: commentTooLongMessage() };
  return { ok: true, text };
}

/* ------------------------------------------------------------------------------------------------ Endroit commenté (D-726) */

/** Une position se garde en dix-millièmes de la largeur et de la hauteur de la page : la même à tout agrandissement, sans arrondi flottant. */
export const COMMENT_PLACE_SCALE = 10_000;
/** Borne contre une entrée fabriquée : la partie locale ne compte pas les pages d'un PDF. */
export const COMMENT_PLACE_PAGE_MAX = 100_000;
export const COMMENT_PLACE_VERSION_MESSAGE = 'Cette version du document n’existe pas (ou plus) : rouvrez le document et recommencez.';
export const COMMENT_PLACE_KIND_MESSAGE = 'Seuls un PDF et une image reçoivent un commentaire à un endroit précis. Commentez le document en entier.';
export const COMMENT_PLACE_IMAGE_MESSAGE = 'Une image n’a qu’une page.';

/** Où se trouve l'endroit commenté, en toutes lettres. `version` absente : la version n'existe plus. */
export function commentPlaceText(place: { version: number | null; page: number; kind: 'pdf' | 'image' | null }): string {
  const version = place.version === null ? 'd’une version absente de cet ordinateur' : `de la version ${place.version}`;
  return place.kind === 'image' ? `Sur l’image ${version}` : `Page ${place.page} ${version}`;
}

/* ------------------------------------------------------------------------------------------------ Réponses et fil réglé (D-1390) */

export const REPLY_DELETED_MESSAGE = 'Ce commentaire a été supprimé : répondez à un autre commentaire.';
export const REPLY_PLACE_MESSAGE = 'Une réponse suit l’endroit de son commentaire : elle n’en choisit pas un autre.';
export const REPLY_ELSEWHERE_MESSAGE = 'Ce commentaire est sur un autre élément : rouvrez la fiche et recommencez.';
export const THREAD_EMPTY_MESSAGE = 'Ce commentaire a été supprimé, et personne n’y a répondu : il n’y a rien à marquer comme réglé.';

/** Ce qu'il faut savoir d'un commentaire pour le ranger. */
export interface ThreadMember {
  id: string;
  /** Commentaire auquel il répond, tel qu'il est gardé. */
  parentId: string | null;
  deletedAt: string | null;
}

/**
 * Commentaire sous lequel chacun se range : un seul niveau. Un commentaire dont le parent n'est pas là (pas encore arrivé, d'un autre élément) ou
 * qui se répond en rond se lit à la première place, jamais caché.
 */
export function threadRoots(members: readonly ThreadMember[]): Map<string, string> {
  const byId = new Map(members.map((m) => [m.id, m] as const));
  const roots = new Map<string, string>();
  for (const m of members) {
    let at = m;
    const seen = new Set([m.id]);
    for (let up = at.parentId === null ? undefined : byId.get(at.parentId); up; up = up.parentId === null ? undefined : byId.get(up.parentId)) {
      if (seen.has(up.id)) {
        at = m;
        break;
      }
      seen.add(up.id);
      at = up;
    }
    roots.set(m.id, at.id);
  }
  return roots;
}

/** Commentaires d'un fil qui se lisent encore. */
export const livingIds = (members: readonly { id: string; deletedAt: string | null }[]): string[] => members.flatMap((m) => (m.deletedAt === null ? [m.id] : [])).sort();

/** Commentaires que lisait la personne qui a réglé le fil, tels qu'ils sont gardés. Contenu illisible : elle n'en lisait aucun. */
export function settledIds(kept: string | null): string[] | null {
  if (kept === null) return null;
  try {
    const ids = JSON.parse(kept) as unknown;
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Le fil est-il réglé ? `known` : les commentaires que lisait la personne qui l'a réglé. Un autre le rouvre dès qu'il arrive, quelle que soit l'heure
 * des ordinateurs : personne ne doit le manquer. Un fil dont tout est supprimé n'est plus réglé, il ne reste rien à replier.
 */
export function threadSettled(members: readonly ThreadMember[], known: readonly string[] | null): boolean {
  const living = livingIds(members);
  return known !== null && living.length > 0 && living.every((id) => known.includes(id));
}

export const threadChangedMessage = (settled: boolean): string => `Ce commentaire a changé entre-temps : relisez-le avant de le ${settled ? 'marquer comme réglé' : 'rouvrir'}.`;

/** Ce que la personne lit d'un fil : réglé quand, et avec quels commentaires. Un geste qui le dit est refusé si le fil a changé. */
export interface ThreadView {
  settledAt: string | null;
  ids: string[];
}
export function threadView(comments: readonly { id: string; deletedAt: string | null; replyTo?: string; settled?: { at: string } }[], rootId: string): ThreadView {
  return { settledAt: comments.find((c) => c.id === rootId)?.settled?.at ?? null, ids: livingIds(comments.filter((c) => c.id === rootId || c.replyTo === rootId)) };
}

/** Fils dans l'ordre où ils ont commencé, chacun avec ses réponses dans l'ordre où elles sont écrites. */
export function commentGroups<C extends { id: string; replyTo?: string }>(comments: readonly C[]): { root: C; replies: C[] }[] {
  const ids = new Set(comments.map((c) => c.id));
  const groups = new Map<string, { root: C; replies: C[] }>();
  const isReply = (c: C): boolean => c.replyTo !== undefined && c.replyTo !== c.id && ids.has(c.replyTo);
  for (const c of comments) if (!isReply(c)) groups.set(c.id, { root: c, replies: [] });
  for (const c of comments) {
    if (!isReply(c)) continue;
    const group = groups.get(c.replyTo!);
    if (group) group.replies.push(c);
    else groups.set(c.id, { root: c, replies: [] });
  }
  return [...groups.values()];
}

/** Seul l'auteur modifie ou supprime son commentaire (aucune modération). Un auteur inconnu ne change rien. */
export const canChangeComment = (authorId: string, actorId: string): boolean => authorId !== '' && authorId === actorId;

/* ------------------------------------------------------------------------------------------------ Pièces jointes */

/**
 * Taille maximale d'une pièce à l'ajout : 128 Mio (ancienne borne de transport de la synchronisation, retirée avec le mode équipe,
 * D-313). D-SD-5 : aucune limite de taille d'un document ; accord d'ORCH du 2026-10-28 (réversible).
 */
export const CARD_FILE_MAX_BYTES = 128 * 1024 * 1024;
/** Nombre maximal de pièces d'une carte : un tableau lisible, un coût d'espace borné, borne contre une entrée fabriquée. */
export const CARD_FILE_MAX_PER_ITEM = 20;
/** Longueur maximale du nom d'une pièce, extension comprise : le chemin du fichier garde une marge sous les 260 caractères de Windows. */
export const CARD_FILE_NAME_MAX = 80;

export const CARD_FILE_MEETING_MESSAGE = 'Les fichiers d’une réunion se joignent dans l’onglet « Tenue » de la réunion.';
export const CARD_FILE_DOCUMENT_MESSAGE = 'Un document garde ses fichiers dans la rubrique « Documents ».';
export const CARD_FILE_INVALID_MESSAGE = 'Cet élément ou cette pièce jointe n’est pas valide : rien n’a été appliqué.';
export const CARD_FILE_CARD_DELETED_MESSAGE = 'Cet élément a été supprimé : restaurez-le avant de modifier ses pièces jointes.';
export const CARD_FILE_NOT_FOUND_MESSAGE = 'Cette pièce jointe n’existe plus : rouvrez la fiche et recommencez.';
export const CARD_FILE_NOT_A_FILE_MESSAGE = 'Le chemin indiqué n’est pas un fichier.';
export const CARD_FILE_LINK_MESSAGE = 'Ce fichier est un lien : joignez le fichier lui-même.';

const formatMegabytes = (bytes: number): string => `${(Math.round((bytes / 1024 / 1024) * 10) / 10).toString().replace('.', ',')} Mo`;
export const cardFileTooBigMessage = (): string => `Le fichier dépasse la taille maximale de ${formatMegabytes(CARD_FILE_MAX_BYTES)}.`;
export const cardFileLimitMessage = (): string => `Un élément porte au plus ${CARD_FILE_MAX_PER_ITEM} pièces jointes.`;

const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/**
 * Nom portable d'une pièce : caractères interdits remplacés, points et espaces de bord retirés, nom réservé évité, au plus
 * `CARD_FILE_NAME_MAX` caractères **en gardant l'extension** (on coupe le nom d'avant l'extension, jamais sa fin).
 *
 * **Idempotent** (`cardFileName(cardFileName(x)) === cardFileName(x)`, CORR-AUDIT-47 point 7) : la coupe d'un nom long peut
 * faire apparaître en fin de nom un suffixe court après un point, qu'une seconde passe prend pour l'extension ; la passe
 * est donc répétée jusqu'à un nom stable (la longueur ne croît jamais, deux passes suffisent en pratique ; borne de sûreté).
 */
export function cardFileName(name: string): string {
  let current = cardFileNameOnce(name);
  for (let pass = 0; pass < 8; pass++) {
    const next = cardFileNameOnce(current);
    if (next === current) break;
    current = next;
  }
  return current;
}

function cardFileNameOnce(name: string): string {
  const cleaned = name
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '_')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  const base = cleaned === '' ? 'fichier' : cleaned;
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 && Array.from(base.slice(dot)).length <= 16 ? base.slice(dot) : '';
  const stem = ext ? base.slice(0, dot) : base;
  const room = Math.max(1, CARD_FILE_NAME_MAX - Array.from(ext).length);
  let cut = Array.from(stem).slice(0, room).join('').replace(/[.\s]+$/g, '');
  if (cut === '') cut = 'fichier';
  if (RESERVED.test(cut)) cut = `${cut}_`;
  const out = `${cut}${ext}`;
  return Array.from(out).length <= CARD_FILE_NAME_MAX ? out : `${Array.from(cut).slice(0, Math.max(1, room - 1)).join('')}${ext}`;
}

/** Vrai si le fichier peut être joint : jamais un programme (liste unique de `documents/program-files.ts`, aucune liste propre). */
export const isAttachable = (name: string): boolean => !isProgramFile(name);

/**
 * ATQ-03 (audit du 21/12/2026, décision du propriétaire du 21/12/2026, complément proposé à D-377) : types refusés à l'AJOUT
 * d'une pièce sur une carte, en plus des programmes. Ils lancent du code ou une connexion d'un double-clic dans l'explorateur
 * (aide compilée, image disque montée, complément Excel, connexion à distance, paquet d'installation), et l'application ne
 * s'en sert jamais ni ne les ouvre (D-377). Les pièces déjà jointes restent gardées et lisibles (`isAttachable` inchangé).
 * L'import d'un document et les pièces de réunion gardent leur règle (D-377 : la liste d'interdits de l'import n'est pas étendue).
 */
export const REFUSED_CARD_FILE_EXTENSIONS: readonly string[] = ['.chm', '.iso', '.img', '.vhd', '.vhdx', '.xll', '.rdp', '.msix', '.appx'];

/** Vrai si une nouvelle pièce de carte de ce nom est refusée pour son type (normalisation de `program-files.ts`, `:` compris). */
export function isRefusedCardFileType(name: string): boolean {
  const base = name.split(/[\\/]/).pop() ?? '';
  return [normalizedExtension(base), normalizedExtension(base.replace(/:/g, '_'))].some((ext) => REFUSED_CARD_FILE_EXTENSIONS.includes(ext));
}

/** Phrase du refus (rien n'est ajouté). */
export const CARD_FILE_TYPE_REFUSAL =
  'Ce type de fichier ne peut pas être joint à un élément : en double-cliquant dessus, il peut lancer un programme ou se connecter à un autre ordinateur (aide compilée, image disque, complément Excel, connexion à distance, paquet d’installation). Rien n’a été ajouté.';

/**
 * ATQ-03 (audit du 21/12/2026) : caractères invisibles qui changent l'ordre d'affichage des lettres (forçages et isolements de
 * direction). « Compte-rendu‮fdp.chm » s'affiche « Compte-rendumhc.pdf » : un fichier d'aide compilée se fait passer pour un PDF,
 * dans l'application comme dans l'explorateur de fichiers. Aucun nom de fichier ordinaire n'en a besoin.
 * Vrai si le nom porte un de ces caractères (une nouvelle pièce est alors refusée).
 */
export const hasDirectionControl = (name: string): boolean => DIRECTION_CONTROLS.test(name);

/** Phrase du refus d'une pièce dont le nom porte un tel caractère (rien n'est déposé). */
export const DIRECTION_CONTROL_REFUSAL =
  'Le nom de ce fichier contient des caractères invisibles qui inversent l’ordre de ses lettres à l’écran : il peut cacher son vrai type. Renommez-le avant de le joindre.';
