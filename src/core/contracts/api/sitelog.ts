/**
 * CONTRAT DE MODULE « sitelog » (D-1560, D-1561, UC-16) : la page du journal de chantier à emporter sur un téléphone, et le retour de ses notes. Le
 * fichier vient de l'extérieur : il se relit d'abord (`readNotes`), et rien n'est écrit avant que la personne confirme (`importNotes`).
 */
import { z } from 'zod';
import { SITE_NOTES_DAYS_MAX, type SiteNotesPlan } from '../../sitelog/phone';
import type { TwinCards } from '../../domain/import-twins';
import { idSchema, type ModuleApi } from './common';
import { twinChoices } from './guests';

const pathParam = z.string().min(1).max(4096);

export const sitelogParams = {
  'sitelog.exportSheet': z.strictObject({ projectId: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  'sitelog.readNotes': z.strictObject({ projectId: idSchema, filePath: pathParam }),
  /** `digest` : celui de la relecture. `skip` : journées que la personne ne veut pas reprendre. */
  'sitelog.importNotes': z.strictObject({ projectId: idSchema, filePath: pathParam, digest: z.string().regex(/^[0-9a-f]{64}$/), skip: z.array(z.string().regex(/^[0-9a-f]{32}$/)).max(SITE_NOTES_DAYS_MAX) }),
  /** Journées créées deux fois : les mêmes notes, importées par deux personnes avant d'avoir échangé (D-1562). */
  'sitelog.twins': z.strictObject({ projectId: idSchema }),
  'sitelog.keepTwins': z.strictObject({ projectId: idSchema, keep: twinChoices }),
};

export interface SiteNotesPreview extends SiteNotesPlan {
  digest: string;
}
export interface SiteNotesImported {
  /** Dates des journées créées, puis de celles qui ont été complétées. */
  created: string[];
  completed: string[];
  /** Ce que le projet dit autrement : gardé, à reporter à la main. */
  toReport: string[];
  photos: number;
  /** Photos qui n'ont pas pu être jointes, dites en clair ; le même fichier, importé de nouveau, ne reprend qu'elles. */
  failed: string[];
}

export interface SitelogResults {
  'sitelog.exportSheet': { path: string; replaced: boolean };
  'sitelog.readNotes': SiteNotesPreview;
  'sitelog.importNotes': SiteNotesImported;
  'sitelog.twins': TwinCards[];
  'sitelog.keepTwins': { removed: number; restored: number };
}

export type SitelogApi = ModuleApi<typeof sitelogParams, SitelogResults>;
