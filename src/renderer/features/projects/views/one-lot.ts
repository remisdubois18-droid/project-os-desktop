/**
 * Avance d'une échéance qui se répète, et son annulation, en **un seul lot** (D-535) : l'action suivante, le rangement de l'action terminée et le bilan
 * voyagent ensemble. Les droits de l'équipe se jugent sur le lot entier : séparés, le rangement passerait pour une suppression.
 * Le geste garde ses propres refus et son compte rendu : une étape refusée laisse ce qui a déjà été écrit, comme avant.
 */
import type { CopyCall } from './card-copy-run';
import { withBatch, type Atomic } from '../../../api/client';

export const inOneLot: Atomic<CopyCall> = (fn) => (withBatch as unknown as Atomic<CopyCall>)(fn);
