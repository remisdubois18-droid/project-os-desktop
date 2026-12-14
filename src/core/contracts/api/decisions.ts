/**
 * CONTRAT DE MODULE « decisions » — responsable : chantier REGISTRE-DECISIONS (audit du 2026-12-11, FUN-07, US-032 ; D-317).
 * Les méthodes de ce module sont préfixées par `decisions.`. Seul le responsable du module modifie ce fichier.
 *
 * Une seule méthode, de **lecture** : `decisions.register`, le registre unique des décisions d'un projet (`projectId`) ou de tout
 * l'espace (sans `projectId` : vue portefeuille). Aucune table, aucune migration, aucune écriture, aucun événement : chaque module
 * qui garde des décisions les lit lui-même par son crochet `readDecisions` (`src/backend/modules/types.ts`) et les rend sous la
 * forme commune `DecisionEntry` (`src/core/decisions`). Projets supprimés et copies partielles exclus.
 */
import { z } from 'zod';
import type { DecisionRegister } from '../../decisions';
import { idSchema, type ModuleApi } from './common';

export type { DecisionEntry, DecisionRegister, DecisionOutcome, DecisionTarget, DecisionMeeting, DecisionProject } from '../../decisions';

export const decisionsParams = {
  'decisions.register': z.strictObject({ projectId: idSchema.optional() }),
};

export interface DecisionsResults {
  'decisions.register': DecisionRegister;
}

export type DecisionsApi = ModuleApi<typeof decisionsParams, DecisionsResults>;
