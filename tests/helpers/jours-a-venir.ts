/**
 * Jours comptés depuis celui de l'essai (D-1445). Une réservation ou un prêt « à venir » écrit avec une date fixe finit par être passé : l'essai
 * échoue alors sans que rien n'ait changé, et bloque toutes les demandes. `npm run test:plus-tard` trouve les dates fixes qui restent.
 */
import { addDays, toIsoDate } from '../../src/core/domain/dates';

export const dansJours = (jours: number): string => addDays(toIsoDate(new Date()), jours);
