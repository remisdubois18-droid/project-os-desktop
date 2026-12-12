/**
 * CONTRAT DE MODULE « batch » — responsable : coordination (audit du 2026-12-11, constat DATA-01, décision D-314).
 * Les méthodes de ce module sont préfixées par `batch.`.
 *
 * Lot atomique de l'écran : un geste fait de plusieurs appels s'enregistre en entier ou pas du tout.
 * - `batch.begin` ouvre le lot et rend son numéro ; les appels du geste portent ce numéro (`InvokeOptions.batch`) ;
 * - `batch.commit` valide le lot ; `batch.abort` l'annule (sans effet si le lot n'est déjà plus ouvert) ;
 * - pendant un lot, les autres appels de l'écran attendent sa fin ; un lot resté sans appel est annulé ;
 * - un appel marqué d'un lot qui n'est plus ouvert est refusé (`CONFLICT`, `details.batch = 'gone'`), rien n'est écrit.
 * Gestionnaires : application (`src/backend/app/batch-gate.ts`).
 */
import { z } from 'zod';
import { idSchema, noParams, type ModuleApi } from './common';

export const batchParams = {
  'batch.begin': noParams,
  'batch.commit': z.strictObject({ id: idSchema }),
  'batch.abort': z.strictObject({ id: idSchema }),
};

export type BatchApi = ModuleApi<
  typeof batchParams,
  {
    'batch.begin': { id: string };
    'batch.commit': { committed: true };
    'batch.abort': { aborted: true };
  }
>;
