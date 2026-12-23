/** Bloc `recovery` de l'en-tête d'une sauvegarde : la clé du fichier, fermée pour la feuille de secours (`sheet.ts`). Sans la base. */
import { z } from 'zod';
import { PublicKeySchema, RecoveryEnvelopeSchema } from '../../workspace/recovery-key';

/** Champs inconnus laissés de côté : une version suivante peut en ajouter. */
const SheetBlockSchema = z.object({
  publicKey: PublicKeySchema,
  createdAt: z.iso.datetime().max(64),
  workspaceId: z.string().min(1).max(256),
  envelope: RecoveryEnvelopeSchema,
});
/** Bloc `recovery` de l'en-tête d'une sauvegarde. */
export type SheetBlock = z.infer<typeof SheetBlockSchema>;

/** Bloc lu dans une en-tête ; absent s'il n'est pas reconnu : le mot de passe ouvre le fichier sans lui. */
export function readSheetBlock(raw: unknown): SheetBlock | undefined {
  const parsed = SheetBlockSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}
