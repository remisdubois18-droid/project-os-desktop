/**
 * Dossier temporaire propre à chaque processus d'essai (D228-PORT-0) : options de retrait de `tests/setup-tmpdir.ts`, sorties
 * du montage pour être éprouvées. Ne dépend que de `node:fs`.
 */
import type { RmOptions } from 'node:fs';

/**
 * Retrait du dossier d'un processus d'essai : reprises bornées de Node pour un verrou passager (EBUSY, EPERM, ENOTEMPTY :
 * antivirus, indexation de Windows). Sans reprise à faire, le retrait est celui d'avant.
 */
export const OPTIONS_RETRAIT_TEMPORAIRE: RmOptions & { maxRetries: number; retryDelay: number } = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };
