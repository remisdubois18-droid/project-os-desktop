/**
 * Protocole du point de synchronisation (chantier K, mission 3 ; `SYNC_PROTOCOL`). Formes échangées, validées des deux
 * côtés (le point ne fait jamais confiance au poste, ni le poste au point). Aucune donnée n'est exposée hors de ces
 * routes : jamais l'API générique ni `shell.*`.
 *
 * - `GET  /v1/health` : protocole, état, heure ;
 * - `POST /v1/register` : inscription d'un poste → nœud attribué par le point et numéro d'ordre courant ;
 * - `GET  /v1/snapshot` : archive de sauvegarde de l'espace du point et son numéro d'ordre (état initial d'un poste) ;
 * - `POST /v1/ops` : envoi d'opérations → résultat par opération (appliquée, doublon, refusée) ;
 * - `GET  /v1/ops?after=N` : opérations appliquées par le point après le numéro `N` ;
 * - `POST /v1/tokens`, `POST /v1/tokens/revoke` : jeton par compte, émis ou révoqué par un administrateur.
 */
import { z } from 'zod';

const id = z.string().min(1).max(64);

export const syncOperationSchema = z.strictObject({
  id,
  method: z.string().min(1).max(120),
  params: z.unknown(),
  createdIds: z.array(id).max(10_000),
  baseRevs: z.record(z.string(), z.number().int()),
  accountId: id,
  accountName: z.string().min(1).max(200),
  hlc: z.string().min(1).max(200),
  at: z.string().min(1).max(40),
  node: id,
});

export const pushRequestSchema = z.strictObject({ node: id, ops: z.array(syncOperationSchema).max(500) });

export type PushOutcome =
  | { id: string; status: 'applied'; seq: number }
  /** Déjà reçue (même identifiant) : jamais rejouée une seconde fois (revue P31-10) ; son résultat d'origine est rendu. */
  | { id: string; status: 'duplicate'; seq: number | null; original: 'applied' | 'refused' }
  | { id: string; status: 'refused'; code: string; message: string };

export interface PushResponse {
  results: PushOutcome[];
}

export const pushResponseSchema = z.strictObject({
  results: z.array(
    z.union([
      z.strictObject({ id, status: z.literal('applied'), seq: z.number().int() }),
      z.strictObject({ id, status: z.literal('duplicate'), seq: z.number().int().nullable(), original: z.enum(['applied', 'refused']) }),
      z.strictObject({ id, status: z.literal('refused'), code: z.string().max(40), message: z.string().max(4000) }),
    ]),
  ),
});

export const pullResponseSchema = z.strictObject({
  ops: z.array(syncOperationSchema.extend({ seq: z.number().int() })).max(1000),
  last: z.number().int(),
});
export type PullResponse = z.infer<typeof pullResponseSchema>;

export const registerResponseSchema = z.strictObject({ node: id, seq: z.number().int(), accountId: id, accountName: z.string() });
export type RegisterResponse = z.infer<typeof registerResponseSchema>;

export const tokenRequestSchema = z.strictObject({ accountId: id });
export const tokenResponseSchema = z.strictObject({ accountId: id, accountName: z.string(), token: z.string().min(24).max(200) });
