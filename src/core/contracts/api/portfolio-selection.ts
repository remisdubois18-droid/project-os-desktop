/**
 * CONTRAT DE MODULE « portfolio », partie « choix selon le budget » (D-576). Un **essai** garde une limite de budget, une limite de
 * jours et les choix imposés par la personne ; ce qui est retenu est calculé à la lecture par `core/portfolio/selection.ts`, à partir
 * des projets actifs et des demandes non terminées du moment. Le logiciel propose, la personne décide : retenir un choix, c'est
 * l'enregistrer comme arbitrage, avec l'essai figé tel qu'il était (`ArbitrationInputs.selection`). Aucun projet n'est modifié.
 */
import { z } from 'zod';
import type { Id, Timestamp } from '../entities';
import { idSchema, type ModuleApi } from './common';
import type { PortfolioCriterion } from './portfolio';

export type SelectionKind = 'project' | 'request';
/** `auto` : au calcul de choisir ; `in` : toujours retenu ; `out` : jamais retenu. */
export type SelectionMode = 'auto' | 'in' | 'out';

/** Choix imposé ou chiffre saisi pour un projet ou une demande, dans cet essai seulement. */
export interface SelectionEntry {
  kind: SelectionKind;
  id: Id;
  mode: SelectionMode;
  /** Coût saisi pour cet essai (dans sa devise) ; null : celui du budget du projet ou de la demande. */
  cost: number | null;
  /** Charge saisie pour cet essai, en jours ; null : celle de la demande. */
  loadDays: number | null;
}

export interface PortfolioSelection {
  id: Id;
  name: string;
  /** Budget à ne pas dépasser ; null : sans limite. */
  budget: number | null;
  currency: string;
  /** Jours de travail disponibles ; null : sans limite. */
  loadDays: number | null;
  note: string;
  entries: SelectionEntry[];
  archivedAt: Timestamp | null;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

/** Projet ou demande sur lequel porte le choix, avec ses chiffres du moment. */
export interface SelectionCandidate {
  kind: SelectionKind;
  id: Id;
  /** Code du projet ou référence de la demande. */
  ref: string | null;
  name: string;
  program: string | null;
  direction: string | null;
  /** Score de priorité en pour cent ; null : note manquante ou aucun critère. */
  score: number | null;
  scores: Record<Id, number>;
  /** Budget prévu du projet, ou coût prévu de la demande ; null : non renseigné. */
  cost: number | null;
  currency: string;
  loadDays: number | null;
  /** Projet dont le budget est encore vide : référence de la demande d'origine, qui donne le coût. */
  costFrom?: string;
}

export interface PortfolioSelections {
  selections: PortfolioSelection[];
  candidates: SelectionCandidate[];
  criteria: PortfolioCriterion[];
  rules: string[];
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const amount = (label: string) => z.number().min(0, `${label} : nombre positif attendu.`).max(1e12, `${label} : nombre trop grand.`).nullable();

export const SELECTION_MAX = 30;

export const portfolioSelectionParams = {
  /** Essais enregistrés, projets et demandes du moment. */
  'portfolio.selections': z.strictObject({ today: isoDate }),
  /** Crée (sans `id`) ou modifie un essai ; `rev` : version lue, obligatoire pour modifier. */
  'portfolio.saveSelection': z.strictObject({
    id: idSchema.optional(),
    rev: z.number().int().min(1).optional(),
    name: z.string().trim().min(1, 'Nom de l’essai obligatoire.').max(120, 'Nom de l’essai : 120 signes au plus.').regex(/^[^\r\n]*$/, 'Nom de l’essai : sur une seule ligne.'),
    budget: amount('Budget'),
    currency: z.string().trim().min(1, 'La devise est obligatoire.').max(16, 'Devise : 16 signes au plus.'),
    loadDays: amount('Jours disponibles'),
    note: z.string().trim().max(4_000, 'Note : 4 000 signes au plus.').optional(),
    entries: z
      .array(z.strictObject({ kind: z.enum(['project', 'request']), id: idSchema, mode: z.enum(['auto', 'in', 'out']), cost: amount('Coût'), loadDays: amount('Charge') }))
      .max(5_000, 'Au plus 5 000 choix.')
      .refine((es) => new Set(es.map((e) => `${e.kind}:${e.id}`)).size === es.length, 'Un projet ou une demande est cité deux fois.'),
  }),
  /** Met de côté (`archived: true`) ou remet un essai. */
  'portfolio.archiveSelection': z.strictObject({ id: idSchema, archived: z.boolean() }),
} as const;

export interface PortfolioSelectionResults {
  'portfolio.selections': PortfolioSelections;
  'portfolio.saveSelection': PortfolioSelection;
  'portfolio.archiveSelection': PortfolioSelection;
}
export type PortfolioSelectionApi = ModuleApi<typeof portfolioSelectionParams, PortfolioSelectionResults>;
