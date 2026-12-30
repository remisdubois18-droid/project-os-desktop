/**
 * CONTRAT DE MODULE « comments » — responsable : chantier D2B (commentaires libres d'une carte ; UC-37, UC-42 ; UC-16 en
 * partie : le compteur du tableau). Les méthodes de ce module sont préfixées par `comment.`. Seul le responsable du module
 * modifie ce fichier.
 *
 * Principes :
 * - une table propre répliquée (`card_comments`, portée projet) ; `Item` et `items.*` ne changent pas : un commentaire ne
 *   change ni `rev`, ni `updated_at`, ni `updated_by` de la carte ;
 * - texte brut de 1 à 2 000 caractères (`domain/card-notes.ts`) ; l'ordre du fil est celui de l'identifiant (créé par
 *   l'auteur, ordonné par le temps), jamais une heure de ligne ;
 * - seul l'auteur modifie ou supprime son commentaire ; supprimer pose `deletedAt`/`deletedBy` et **efface le texte de la
 *   table** : la ligne reste dans le fil, jamais de suppression silencieuse ;
 * - un commentaire peut viser un **endroit** d'une version PDF ou image d'un document (D-726) : fixé à la création, jamais modifié, gardé
 *   avec la ligne d'un commentaire supprimé (il ne dit rien du texte) ;
 * - une **réponse** se range sous un commentaire, sur un seul niveau ; un **fil** (un commentaire et ses réponses) se marque réglé et se rouvre
 *   par toute personne qui peut commenter, sans rien changer aux commentaires (D-1390) ;
 * - chaque méthode d'écriture rend le fil à jour de la carte ; `comment.counts` rend le décompte par carte d'un projet.
 */
import { z } from 'zod';
import { COMMENT_MAX_PER_ITEM, COMMENT_PLACE_PAGE_MAX, COMMENT_PLACE_SCALE } from '../../domain/card-notes';
import type { Timestamp } from '../entities';
import { idSchema, type ModuleApi } from './common';

/** Marge de transport seulement : la règle de longueur, avec sa phrase pour la personne, est celle du noyau. */
const TRANSPORT_TEXT_MAX = 100_000;
const text = z.string().max(TRANSPORT_TEXT_MAX);

/** Endroit commenté : une page (1 pour une image) et une position en dix-millièmes de sa largeur et de sa hauteur, depuis le coin haut gauche. */
export interface CommentPlace {
  versionId: string;
  page: number;
  x: number;
  y: number;
}

export interface CommentPlaceView extends CommentPlace {
  /** Numéro que porte aujourd'hui cette version ; `null` : elle n'est pas (ou plus) sur cet ordinateur. */
  version: number | null;
  kind: 'pdf' | 'image' | null;
}

const position = z.number().int().min(0).max(COMMENT_PLACE_SCALE);
const place = z.strictObject({ versionId: idSchema, page: z.number().int().min(1).max(COMMENT_PLACE_PAGE_MAX), x: position, y: position });

export interface CommentRecord {
  id: string;
  itemId: string;
  /** Nom de l'auteur tel qu'inscrit à la création. */
  authorName: string;
  /** `true` si l'auteur est le compte (ou le profil) actif : seul celui-là peut modifier ou supprimer. */
  mine: boolean;
  /** Texte ; vide pour un commentaire supprimé. */
  text: string;
  createdAt: Timestamp;
  /** Date de la dernière modification ; `null` tant que le commentaire n'a jamais été modifié. */
  editedAt: Timestamp | null;
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  /** Absent : le commentaire porte sur l'élément entier. */
  place?: CommentPlaceView;
  /** Réponse : le commentaire sous lequel elle se range (jamais une autre réponse). */
  replyTo?: string;
  /** Sur le premier commentaire d'un fil réglé : par qui, et quand. */
  settled?: { at: Timestamp; by: string };
}

export interface CommentThread {
  itemId: string;
  /** Tous les commentaires de la carte, supprimés compris (ligne « supprimé »), dans l'ordre de leur création. */
  comments: CommentRecord[];
  /** Nombre de commentaires non supprimés, réponses et fils réglés compris. */
  count: number;
}

export interface CommentCounts {
  projectId: string;
  /** Commentaires non supprimés par carte, réponses et fils réglés compris ; une carte sans commentaire est absente. */
  counts: Record<string, number>;
}

export const commentParams = {
  'comment.list': z.strictObject({ itemId: idSchema }),
  /** `replyTo` : un commentaire ou une réponse ; la réponse se range sous le commentaire. */
  'comment.add': z.strictObject({ itemId: idSchema, text, place: place.optional(), replyTo: idSchema.optional() }),
  'comment.edit': z.strictObject({ id: idSchema, text }),
  'comment.remove': z.strictObject({ id: idSchema }),
  /** Marque réglé (ou rouvre) le fil d'un commentaire ou d'une de ses réponses. `from` : le fil tel que la personne le lisait (`threadView`) ; changé depuis, refus. */
  'comment.settle': z.strictObject({ id: idSchema, settled: z.boolean(), from: z.strictObject({ settledAt: z.string().max(40).nullable(), ids: z.array(idSchema).max(COMMENT_MAX_PER_ITEM) }).optional() }),
  'comment.counts': z.strictObject({ projectId: idSchema }),
};

export interface CommentResults {
  'comment.list': CommentThread;
  'comment.add': CommentThread;
  'comment.edit': CommentThread;
  'comment.remove': CommentThread;
  'comment.settle': CommentThread;
  'comment.counts': CommentCounts;
}

export type CommentApi = ModuleApi<typeof commentParams, CommentResults>;
