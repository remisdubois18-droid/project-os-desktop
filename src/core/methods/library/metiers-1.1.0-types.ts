/**
 * Types communs des méthodes par type de projet 1.1.0 : ceux de la 1.0.0 (`metiers-1.0.0-types.ts`, figés), avec la règle « la fin ne précède
 * pas le début » qui manquait à la vague, à la session et au marché (audit du 2026-12-29, FM-11). FIGÉS une fois livrés : une évolution est un nouveau fichier.
 */
import type { ObjectTypeDef } from '../../contracts/method';
import { TYPE_MARCHE as MARCHE_1_0_0, TYPE_SESSION_FORMATION as SESSION_1_0_0, TYPE_VAGUE_DEPLOIEMENT as VAGUE_1_0_0 } from './metiers-1.0.0-types';

type TypeRule = NonNullable<ObjectTypeDef['rules']>[number];

/** Règle « fin après début », de la même forme que celle de la campagne et du lot. */
const finApresDebut = (debut: string, fin: string, message: string): TypeRule => ({
  key: 'fin_apres_debut',
  severity: 'error',
  message,
  condition: {
    op: 'any',
    conditions: [
      { op: 'not', condition: { op: 'filled', field: debut } },
      { op: 'not', condition: { op: 'filled', field: fin } },
      { op: 'gte', field: fin, otherField: debut },
    ],
  },
});

export const TYPE_VAGUE_DEPLOIEMENT: ObjectTypeDef = { ...VAGUE_1_0_0, rules: [finApresDebut('debut', 'fin', 'La fin de la vague ne peut pas précéder son début.')] };

export const TYPE_SESSION_FORMATION: ObjectTypeDef = {
  ...SESSION_1_0_0,
  rules: [finApresDebut('date_session', 'dernier_jour', 'Le dernier jour de la session ne peut pas précéder sa date.')],
};

export const TYPE_MARCHE: ObjectTypeDef = {
  ...MARCHE_1_0_0,
  rules: [...(MARCHE_1_0_0.rules ?? []), finApresDebut('date_debut', 'date_fin', 'La date de fin du marché ne peut pas précéder sa date de début.')],
};
