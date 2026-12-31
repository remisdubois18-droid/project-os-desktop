/**
 * CONTRAT DE MODULE « visits » (D-1131, UC-16) : la page « Noter en visite » à emporter sur un téléphone, et le retour de ses notes. Le fichier de
 * notes vient de l'extérieur : il se relit d'abord (`readNotes`), et rien n'est écrit avant que la personne confirme (`importNotes`).
 */
import { z } from 'zod';
import type { FieldNotesPlan } from '../../visits/field-notes';
import { FIELD_RESERVES_MAX } from '../../visits/field-notes';
import type { Id } from '../entities';
import type { TwinCards } from '../../domain/import-twins';
import { idSchema, type ModuleApi } from './common';
import { twinChoices } from './guests';

const pathParam = z.string().min(1).max(4096);
const mark = z.string().regex(/^[0-9a-f]{32}$/);

export const visitsParams = {
  /** `visitId` à `null` : page d'une visite qui n'existe pas encore. `withOpen` : avec les réserves encore à lever, pour les relire sur place. */
  'visits.exportSheet': z.strictObject({ projectId: idSchema, visitId: idSchema.nullable(), withOpen: z.boolean(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  'visits.readNotes': z.strictObject({ projectId: idSchema, filePath: pathParam }),
  /** `digest` : celui de la relecture. `skip` : réserves que la personne ne veut pas créer. */
  'visits.importNotes': z.strictObject({ projectId: idSchema, filePath: pathParam, digest: z.string().regex(/^[0-9a-f]{64}$/), skip: z.array(mark).max(FIELD_RESERVES_MAX) }),
  /** Réserves et visites créées deux fois : les mêmes notes, importées par deux personnes avant d'avoir échangé (D-1481). */
  'visits.twins': z.strictObject({ projectId: idSchema }),
  'visits.keepTwins': z.strictObject({ projectId: idSchema, keep: twinChoices }),
};

export interface FieldNotesPreview extends FieldNotesPlan {
  digest: string;
}
export interface FieldNotesImported {
  visit: { id: Id; ref: string; created: boolean };
  /** Références des réserves créées. */
  reserves: string[];
  /** Lieux et entreprises que le projet ne connaît pas : à choisir dans la fiche. */
  unmatched: string[];
  /** Réserves déjà entrées, corrigées depuis sur le téléphone : à reporter dans la fiche. */
  changed: string[];
  photos: number;
  /** Photos qui n'ont pas pu être jointes, dites en clair ; le même fichier, importé de nouveau, ne reprend qu'elles. */
  failed: string[];
}

export interface VisitsResults {
  'visits.exportSheet': { path: string; replaced: boolean };
  'visits.readNotes': FieldNotesPreview;
  'visits.importNotes': FieldNotesImported;
  'visits.twins': TwinCards[];
  'visits.keepTwins': { removed: number; restored: number };
}

export type VisitsApi = ModuleApi<typeof visitsParams, VisitsResults>;
