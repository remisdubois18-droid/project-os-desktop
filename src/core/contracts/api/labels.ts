/**
 * CONTRAT DE MODULE « labels » — responsable : chantier D2a (étiquettes d'un projet, posées sur les cartes du tableau
 * Kanban ; UC-37, UC-42). Les méthodes de ce module sont préfixées par `label.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un jeu d'étiquettes **par projet** (partagé par tous ses tableaux) ; deux tables répliquées de portée projet : `labels`
 *   (nom, clé de couleur) et `label_assignments` (pose d'une étiquette sur une carte : un ensemble de couples) ;
 * - `Item` et `items.*` ne changent pas : poser une étiquette ne change ni `rev`, ni `updated_at`, ni `updated_by` de la carte ;
 * - palette fixe de huit couleurs nommées (`domain/labels.ts`) ; la base ne garde que la clé ;
 * - toutes les écritures posent une valeur absolue ; `label.remove` supprime l'étiquette **et toutes ses poses** par son
 *   identifiant : rien n'est calculé d'après l'état du poste qui rejoue. Chaque méthode rend l'état à jour du projet.
 */
import { z } from 'zod';
import { LABEL_NAME_MAX, type LabelAssignmentRecord, type LabelRecord } from '../../domain/labels';
import { ARCHIVE_MAX_CARDS } from '../../domain/board-archive';
import { idSchema, replayIdSchema, type ModuleApi } from './common';

export type { LabelAssignmentRecord, LabelRecord };

/** Étiquettes d'un projet (dans l'ordre d'affichage : nom plié puis identifiant) et leurs poses. */
export interface LabelState {
  projectId: string;
  labels: LabelRecord[];
  assignments: LabelAssignmentRecord[];
}

const name = z.string().trim().min(1, 'Le nom de l’étiquette est obligatoire.').max(LABEL_NAME_MAX, `Le nom d’une étiquette tient en ${LABEL_NAME_MAX} signes au plus.`);
/** Clé de couleur : la palette est contrôlée à l'origine (une clé plus récente reçue au rejeu s'affiche en gris). */
const color = z.string().regex(/^[a-z]{1,20}$/, 'Choisissez une couleur de la palette.');

export const labelParams = {
  'label.get': z.strictObject({ projectId: idSchema }),
  'label.create': z.strictObject({ projectId: idSchema, name, color }),
  'label.update': z
    .strictObject({ projectId: idSchema, id: idSchema, name: name.optional(), color: color.optional() })
    .refine((p) => p.name !== undefined || p.color !== undefined, 'Rien à changer : donnez un nom ou une couleur.'),
  'label.remove': z.strictObject({ projectId: idSchema, id: idSchema }),
  'label.attach': z.strictObject({ itemId: idSchema, labelId: idSchema }),
  'label.detach': z.strictObject({ itemId: idSchema, labelId: idSchema }),
  /**
   * T5a : poser ou enlever **une** étiquette sur une liste de 1 à 500 cartes choisies, en valeur absolue (`attached`), tout ou rien.
   * Idempotente. Rend `{ changedIds }` (les cartes envoyées qui ont réellement changé), jamais l'état du projet.
   */
  'label.setOnCards': z.strictObject({
    projectId: idSchema,
    labelId: idSchema,
    itemIds: z.array(replayIdSchema).min(1, 'Aucune carte choisie.').max(ARCHIVE_MAX_CARDS, `On n’étiquette pas plus de ${ARCHIVE_MAX_CARDS} cartes à la fois : procédez en deux fois.`),
    attached: z.boolean(),
  }),
};

export interface LabelResults {
  'label.get': LabelState;
  'label.create': LabelState;
  'label.update': LabelState;
  'label.remove': LabelState;
  'label.attach': LabelState;
  'label.detach': LabelState;
  'label.setOnCards': { changedIds: string[] };
}

export type LabelApi = ModuleApi<typeof labelParams, LabelResults>;
