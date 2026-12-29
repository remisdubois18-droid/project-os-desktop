/** Contrat du module « rollout » (D-864 ; UC-11, UC-16) : les lignes et les vagues sont des éléments ordinaires, seule leur suite se lit ici. */
import { z } from 'zod';
import type { MovedWave } from '../../rollout/waves';
import type { ModuleApi } from './common';

export const rolloutParams = {
  /** Vagues que ce poste vient de déplacer et dont des lignes gardent des dates en dehors, rendues une seule fois : l'écran propose de les décaler. */
  'rollout.takeMoved': z.strictObject({}),
} as const;

export type RolloutApi = ModuleApi<typeof rolloutParams, { 'rollout.takeMoved': MovedWave[] }>;
