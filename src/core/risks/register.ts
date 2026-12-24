/**
 * Registre et matrice des risques (UC-17), calculés en une seule passe sur la même sélection d'objets :
 * chaque risque du registre coté a exactement une case dans la matrice, les autres sont listés « non cotés ».
 * Fonctions pures : aucune date courante, aucun libellé métier codé (tout vient de la méthode).
 */
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type {
  RiskLevelConfig,
  RiskLevelRef,
  RiskMatrix,
  RiskMatrixCell,
  RiskOptionRef,
  RiskRegister,
  RiskRow,
  RiskScope,
  RiskTypeConfig,
  RisksConfigState,
} from '../contracts/api/risks';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { evaluateExpression } from '../domain/expressions';
import { isIsoDate } from '../domain/dates';
import { displayValue, isEmpty } from '../domain/fields';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { plural } from '../domain/text';

export interface RiskSelection {
  typeKey?: string | undefined;
  scope?: RiskScope | undefined;
}

/** Niveau d'une criticité : le plus élevé dont le seuil est atteint ; null si aucun. */
export function levelOf(levels: RiskLevelConfig[], score: number | null): RiskLevelRef | null {
  if (score === null || !Number.isFinite(score)) return null;
  let found: RiskLevelConfig | null = null;
  for (const l of levels) if (score >= l.min) found = l;
  return found ? { key: found.key, label: found.label, color: found.color ?? null } : null;
}

export function scale(field: FieldDef | undefined): RiskOptionRef[] {
  return (field?.options ?? []).map((o, i) => ({ key: o.key, label: o.label, rank: i + 1 }));
}

export function optionOf(scaleRefs: RiskOptionRef[], value: FieldValue | undefined): RiskOptionRef | null {
  return typeof value === 'string' ? scaleRefs.find((o) => o.key === value) ?? null : null;
}

function fieldOf(type: ObjectTypeDef, key: string | undefined): FieldDef | undefined {
  return key ? type.fields.find((f) => f.key === key) : undefined;
}

/**
 * Criticité d'une combinaison : champ configuré (sa formule évaluée sur la probabilité et l'impact seuls pour une
 * case de matrice, sa valeur stockée pour un objet), ou produit des rangs sans champ configuré.
 */
export function cellScore(type: ObjectTypeDef, cfg: RiskTypeConfig, p: RiskOptionRef, i: RiskOptionRef): number | null {
  if (!cfg.scoreField) return p.rank * i.rank;
  const formula = fieldOf(type, cfg.scoreField)?.formula;
  if (!formula) return null;
  const v = evaluateExpression(formula, { [cfg.probabilityField]: p.key, [cfg.impactField]: i.key });
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** D-570 : vrai si le risque est une opportunité (option désignée par la méthode) ; sans champ réglé, tout risque est une menace. */
export function isOpportunity(cfg: Pick<RiskTypeConfig, 'natureField' | 'opportunityOption'>, fields: FieldValues): boolean {
  return !!cfg.natureField && !!cfg.opportunityOption && fields[cfg.natureField] === cfg.opportunityOption;
}

/** Montant ou délai saisi : un nombre fini, sinon `null`. */
export function amountOf(fields: FieldValues, key: string | undefined): number | null {
  const v = key ? fields[key] : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function dateOf(fields: FieldValues, key: string | undefined): string | null {
  const v = key ? fields[key] : undefined;
  return isIsoDate(v) ? v : null;
}

/** Niveau écrit d'un risque dans un document : une opportunité n'a pas de niveau. */
export const riskLevelText = (row: Pick<RiskRow, 'opportunity' | 'level'>): string => (row.opportunity ? 'Opportunité' : (row.level?.label ?? 'Non coté'));

/**
 * D-570 : la même matrice, chaque risque dans la case où il serait après traitement (`placed`, options de probabilité et d'impact) ;
 * un risque sans « après » saisi garde sa case.
 */
export function matrixAfter(matrix: RiskMatrix, placed: ReadonlyMap<string, { probability: string; impact: string }>): RiskMatrix {
  return {
    ...matrix,
    unratedIds: matrix.unratedIds.filter((id) => !placed.has(id)),
    cells: matrix.cells.map((c) => ({
      ...c,
      itemIds: [
        ...c.itemIds.filter((id) => !placed.has(id)),
        ...[...placed].filter(([id, at]) => at.probability === c.probability && at.impact === c.impact && !c.itemIds.includes(id)).map(([id]) => id),
        ...c.itemIds.filter((id) => placed.get(id)?.probability === c.probability && placed.get(id)?.impact === c.impact),
      ],
    })),
  };
}

function describeScore(type: ObjectTypeDef, cfg: RiskTypeConfig): string {
  const pl = fieldOf(type, cfg.probabilityField)?.label ?? cfg.probabilityField;
  const il = fieldOf(type, cfg.impactField)?.label ?? cfg.impactField;
  if (!cfg.scoreField) {
    return `Criticité = rang de « ${pl} » × rang de « ${il} » (rang 1 = première option de l’échelle).`;
  }
  const sf = fieldOf(type, cfg.scoreField);
  const label = sf?.label ?? cfg.scoreField;
  return sf?.formula
    ? `Criticité = valeur du champ calculé « ${label} » (formule de la méthode, recalculée à chaque modification de « ${pl} » ou « ${il} »).`
    : `Criticité = valeur saisie du champ « ${label} » (sans formule : les cases de la matrice ne sont pas colorées).`;
}

function emptyRegister(state: RisksConfigState, explanation: string): RiskRegister {
  return {
    configured: false,
    issues: state.issues,
    types: [],
    typeKey: null,
    scope: 'open',
    rows: [],
    matrix: null,
    legend: [],
    explanations: [explanation],
    treatmentColumns: [],
    ownerLabel: null,
    scoreLabel: 'Criticité',
  };
}

export function computeRiskRegister(def: MethodDefinition, state: RisksConfigState, items: Item[], selection: RiskSelection = {}): RiskRegister {
  const config = state.config;
  if (!config) {
    return emptyRegister(
      state,
      state.issues.length
        ? 'La configuration du module Risques de la méthode est invalide : corrigez « Risques » dans Méthodes, onglet « Modules ».'
        : 'La méthode de ce projet ne cote pas les risques. Ils se règlent dans Méthodes, onglet « Modules ».',
    );
  }
  const scope: RiskScope = selection.scope ?? 'open';
  const configured = config.types
    .map((cfg) => ({ cfg, type: findType(def, cfg.typeKey) }))
    .filter((x): x is { cfg: RiskTypeConfig; type: ObjectTypeDef } => !!x.type);
  const chosen = configured.find((x) => x.cfg.typeKey === selection.typeKey) ?? configured[0];
  if (!chosen) return emptyRegister(state, 'Aucun type de risque configuré n’existe dans la méthode.');
  const { cfg, type } = chosen;

  const workflow = findWorkflow(def, type.key);
  const probabilities = scale(fieldOf(type, cfg.probabilityField));
  const impacts = scale(fieldOf(type, cfg.impactField));
  const ownerKey = cfg.ownerField ?? type.roles?.assignee;
  const ownerField = fieldOf(type, ownerKey);
  const treatmentDefs = (cfg.treatmentFields ?? []).map((k) => fieldOf(type, k)).filter((f): f is FieldDef => !!f);

  const rows: RiskRow[] = items
    .filter((it) => !it.deletedAt && it.typeKey === type.key)
    .map((it): RiskRow => {
      const st = findState(workflow, it.state);
      const probability = optionOf(probabilities, it.fields[cfg.probabilityField]);
      const impact = optionOf(impacts, it.fields[cfg.impactField]);
      const rated = !!probability && !!impact;
      let score: number | null = null;
      if (cfg.scoreField) {
        const v = it.fields[cfg.scoreField];
        score = typeof v === 'number' && Number.isFinite(v) ? v : null;
      } else if (rated) score = probability.rank * impact.rank;
      const owner = ownerKey ? it.fields[ownerKey] : undefined;
      const opportunity = isOpportunity(cfg, it.fields);
      const categoryDef = fieldOf(type, cfg.categoryField);
      const categoryValue = categoryDef ? it.fields[categoryDef.key] : undefined;
      return {
        id: it.id,
        ref: it.ref,
        title: it.title,
        typeKey: it.typeKey,
        state: it.state,
        stateLabel: st?.label ?? null,
        category: st?.category ?? null,
        probability,
        impact,
        rated,
        score,
        // D-570 : une opportunité n'est pas « critique » ; sans niveau, elle ne compte nulle part comme un risque élevé.
        level: opportunity ? null : levelOf(config.levels, score),
        opportunity,
        categoryLabel: typeof categoryValue === 'string' ? (categoryDef?.options?.find((o) => o.key === categoryValue)?.label ?? categoryValue) : null,
        cost: amountOf(it.fields, cfg.costField),
        delay: amountOf(it.fields, cfg.delayField),
        proximity: dateOf(it.fields, cfg.proximityField),
        owner: typeof owner === 'string' && owner.trim() ? owner : null,
        treatment: treatmentDefs.map((f) => ({ key: f.key, label: f.label, value: isEmpty(it.fields[f.key]) ? '' : displayValue(f, it.fields[f.key]) })),
      };
    })
    .filter((r) => scope === 'all' || r.category === null || r.category === 'todo' || r.category === 'active')
    .sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));

  const cells: RiskMatrixCell[] = [];
  for (const p of probabilities) {
    for (const i of impacts) {
      const score = cellScore(type, cfg, p, i);
      cells.push({
        probability: p.key,
        impact: i.key,
        score,
        level: levelOf(config.levels, score),
        itemIds: rows.filter((r) => !r.opportunity && r.probability?.key === p.key && r.impact?.key === i.key).map((r) => r.id),
      });
    }
  }
  const matrix: RiskMatrix = {
    probabilities,
    impacts,
    probabilityLabel: fieldOf(type, cfg.probabilityField)?.label ?? cfg.probabilityField,
    impactLabel: fieldOf(type, cfg.impactField)?.label ?? cfg.impactField,
    cells,
    unratedIds: rows.filter((r) => !r.opportunity && !r.rated).map((r) => r.id),
  };

  // Une échelle modifiée sans mettre à jour la formule laisse des cases et des risques sans criticité : le signaler.
  const issues: RiskRegister['issues'] = [];
  const scoreDef = fieldOf(type, cfg.scoreField);
  if (scoreDef?.formula) {
    const missing = cells.filter((c) => c.score === null);
    if (missing.length) {
      const first = missing[0]!;
      const pl = probabilities.find((p) => p.key === first.probability)!.label;
      const il = impacts.find((i) => i.key === first.impact)!.label;
      issues.push({
        path: `modules.risks.types.${config.types.indexOf(cfg)}.scoreField`,
        message: `La formule de « ${scoreDef.label} » ne donne aucune valeur pour ${plural(missing.length, 'case', 'cases')} de la matrice (ex. « ${pl} » × « ${il} ») : vérifiez qu’elle couvre toutes les options de « ${fieldOf(type, cfg.probabilityField)?.label ?? cfg.probabilityField} » et « ${fieldOf(type, cfg.impactField)?.label ?? cfg.impactField} ».`,
      });
    }
    for (const r of rows) {
      if (r.rated && r.score === null) issues.push({ path: `rows.${r.ref}`, message: `${r.ref} est coté mais sa criticité n’est pas calculable : il n’a pas de niveau.` });
    }
  }

  const legend = config.levels.map((l) => ({ key: l.key, label: l.label, color: l.color ?? null, min: l.min }));
  const thresholds = legend.map((l) => `${l.label} à partir de ${l.min}`).join(', ');
  const scopeText =
    scope === 'open'
      ? `Sélection : « ${type.pluralLabel} » dans un état « à faire » ou « en cours » des statuts du type (${rows.length}).`
      : `Sélection : « ${type.pluralLabel} » dans tous les états, y compris terminés et annulés (${rows.length}).`;

  return {
    configured: true,
    issues,
    types: configured.map((x) => ({ typeKey: x.type.key, label: x.type.pluralLabel })),
    typeKey: type.key,
    scope,
    rows,
    matrix,
    legend,
    explanations: [
      describeScore(type, cfg),
      `Niveau = le plus élevé dont le seuil est atteint : ${thresholds} (seuils définis par la méthode).`,
      scopeText,
      `Le registre et la matrice portent sur la même sélection ; ${plural(matrix.unratedIds.length, 'risque sans cotation complète n’a', 'risques sans cotation complète n’ont')} pas de case.`,
    ],
    treatmentColumns: treatmentDefs.map((f) => ({ key: f.key, label: f.label })),
    ownerLabel: ownerField?.label ?? null,
    scoreLabel: fieldOf(type, cfg.scoreField)?.label ?? 'Criticité',
  };
}
