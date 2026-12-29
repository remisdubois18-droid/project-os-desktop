/** CONTRAT DE MODULE « whatif » (D-1050, D-1051 ; UC-16, UC-18) : études du planning, méthodes `study.*`. Aucune n'écrit dans le projet étudié. */
import { z } from 'zod';
import { chanceContentSchema, STUDY_KINDS, STUDY_NAME_MAX, variantContentSchema, type PlanStudy } from '../../whatif/model';
import { idSchema, revSchema, type ModuleApi } from './common';

const name = z.string().max(STUDY_NAME_MAX * 4);

export const whatifParams = {
  /** Études d'un projet, de la plus ancienne à la plus récente ; celles qu'une version plus récente a écrites sont laissées de côté. */
  'study.list': z.strictObject({ projectId: idSchema, kind: z.enum(STUDY_KINDS).optional() }),
  'study.create': z.discriminatedUnion('kind', [
    z.strictObject({ projectId: idSchema, kind: z.literal('variant'), name, content: variantContentSchema }),
    z.strictObject({ projectId: idSchema, kind: z.literal('chance'), name, content: chanceContentSchema }),
  ]),
  /** Nom ou contenu ; une étude changée ailleurs entre-temps est refusée (`CONFLICT`). */
  'study.update': z.strictObject({ id: idSchema, rev: revSchema, name: name.optional(), content: z.union([variantContentSchema, chanceContentSchema]).optional() }),
  'study.remove': z.strictObject({ id: idSchema }),
};

export type WhatifApi = ModuleApi<
  typeof whatifParams,
  { 'study.list': PlanStudy[]; 'study.create': PlanStudy; 'study.update': PlanStudy; 'study.remove': { id: string } }
>;
