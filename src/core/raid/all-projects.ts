/**
 * Risques et problèmes de tous les projets (D-638) : une ligne par élément, avec les règles de la page « Risques » de son projet. Chaque méthode
 * a ses niveaux : pour ranger ensemble des projets différents, un niveau vaut sa place dans l'échelle de sa méthode (du plus bas au plus haut).
 * Fonctions pures.
 */
import type { RiskLevelRef, RiskRegister } from '../contracts/api/risks';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { resolveRaidConfig } from './config';
import { computeRaidOverview, isOpenRow, type RaidRow } from './overview';

export interface RiskLine extends RaidRow {
  kind: 'risk' | 'problem';
  opportunity: boolean;
  level: RiskLevelRef | null;
  /** Place du niveau dans l'échelle de la méthode, de 0 (non classé) à 1 (le plus haut). */
  rank: number;
  open: boolean;
}

/** Niveau du plus haut au plus bas, puis échéance la plus proche, puis référence. */
export const compareRiskLines = (a: RiskLine, b: RiskLine): number => b.rank - a.rank || (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true });

/** `registers` : un registre des risques par type coté, tous statuts compris ; aucun si la méthode ne cote pas les risques. */
export function riskLines(def: MethodDefinition, items: readonly Item[], registers: readonly RiskRegister[]): RiskLine[] {
  const rated = new Map(
    registers.flatMap((r) => {
      const steps = [...r.legend].sort((a, b) => a.min - b.min).map((l) => l.key);
      return r.rows.map((x) => [x.id, { level: x.level, rank: x.level ? (steps.indexOf(x.level.key) + 1) / steps.length : 0, opportunity: x.opportunity }] as const);
    }),
  );
  const { sections } = computeRaidOverview(def, resolveRaidConfig(def), items, { scope: 'all' });
  return sections.flatMap((s) =>
    s.key === 'risks' || s.key === 'problems'
      ? s.rows.map((r): RiskLine => ({ ...r, kind: s.key === 'risks' ? 'risk' : 'problem', opportunity: false, level: null, rank: 0, ...rated.get(r.id), open: isOpenRow(r) }))
      : [],
  );
}

/** Mot de la colonne « Nature ». */
export const kindOfRisk = (r: Pick<RiskLine, 'kind' | 'opportunity'>): string => (r.kind === 'problem' ? 'Problème' : r.opportunity ? 'Opportunité' : 'Risque');
