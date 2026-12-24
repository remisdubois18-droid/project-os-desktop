/**
 * Colonne « Niveau de risque » des vues génériques (écart EC-09, demande E-6) : même règle que le registre du module
 * (criticité et seuils du bloc `modules.risks`). Rien n'est recalculé ici : les lignes viennent de `computeRiskRegister`.
 */
import type { Item, ModuleCell, ModuleColumnDef } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { displayValue } from '../domain/fields';
import { RISKS_MODULE_ID, resolveRisksConfig } from './config';
import { computeRiskRegister } from './register';

export const RISK_LEVEL_COLUMN = `${RISKS_MODULE_ID}.level`;

/** Colonne proposée pour les types de risque configurés par la méthode (aucune sans configuration valide). */
export function riskViewColumns(def: MethodDefinition): ModuleColumnDef[] {
  const config = resolveRisksConfig(def).config;
  const typeKeys = (config?.types ?? []).map((t) => t.typeKey).filter((k) => def.objectTypes.some((t) => t.key === k));
  if (typeKeys.length === 0) return [];
  return [
    {
      key: RISK_LEVEL_COLUMN,
      module: RISKS_MODULE_ID,
      label: 'Niveau de risque',
      typeKeys,
      description: 'Niveau calculé par le module Risques à partir de la criticité et des seuils de la méthode, comme dans la section « Risques » de la rubrique « RAID ».',
    },
  ];
}

const SCORE = { key: 'score', label: 'Criticité', type: 'number' } as const;

/** Niveau de chaque risque (objets non supprimés des types configurés, tous états), par identifiant d'objet. */
export function riskLevelCells(def: MethodDefinition, items: Item[]): Record<string, ModuleCell> {
  const state = resolveRisksConfig(def);
  const out: Record<string, ModuleCell> = {};
  for (const cfg of state.config?.types ?? []) {
    const register = computeRiskRegister(def, state, items, { typeKey: cfg.typeKey, scope: 'all' });
    if (register.typeKey !== cfg.typeKey) continue;
    for (const r of register.rows) {
      const score = r.score === null ? null : displayValue(SCORE, r.score);
      if (r.opportunity) out[r.id] = { text: 'Opportunité', sort: null, tone: null, color: null, detail: 'Une opportunité n’a pas de niveau de risque.' };
      else if (r.level) out[r.id] = { text: r.level.label, sort: r.score, tone: null, color: r.level.color, detail: `Criticité ${score}` };
      else if (!r.rated) out[r.id] = { text: 'Non coté', sort: null, tone: null, color: null, detail: 'Probabilité ou impact non renseigné.' };
      else {
        out[r.id] = {
          text: 'Sans niveau',
          sort: r.score,
          tone: null,
          color: null,
          detail: score === null ? 'Criticité non calculable.' : `Criticité ${score} : sous le premier seuil de la méthode.`,
        };
      }
    }
  }
  return out;
}
