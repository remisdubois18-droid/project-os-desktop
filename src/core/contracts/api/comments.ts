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
 * - chaque méthode d'écriture rend le fil à jour de la carte ; `comment.counts` rend le décompte par carte d'un projet.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { idSchema, type ModuleApi } from './common';

/** Marge de transport seulement : la règle de longueur, avec sa phrase pour la personne, est celle du noyau. */
const TRANSPORT_TEXT_MAX = 100_000;
const text = z.string().max(TRANSPORT_TEXT_MAX);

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
}

export interface CommentThread {
  itemId: string;
  /** Tous les commentaires de la carte, supprimés compris (ligne « supprimé »), dans l'ordre de leur création. */
  comments: CommentRecord[];
  /** Nombre de commentaires non supprimés. */
  count: number;
}

export interface CommentCounts {
  projectId: string;
  /** Commentaires non supprimés par carte ; une carte sans commentaire est absente. */
  counts: Record<string, number>;
}

export const commentParams = {
  'comment.list': z.strictObject({ itemId: idSchema }),
  'comment.add': z.strictObject({ itemId: idSchema, text }),
  'comment.edit': z.strictObject({ id: idSchema, text }),
  'comment.remove': z.strictObject({ id: idSchema }),
  'comment.counts': z.strictObject({ projectId: idSchema }),
};

export interface CommentResults {
  'comment.list': CommentThread;
  'comment.add': CommentThread;
  'comment.edit': CommentThread;
  'comment.remove': CommentThread;
  'comment.counts': CommentCounts;
}

export type CommentApi = ModuleApi<typeof commentParams, CommentResults>;
