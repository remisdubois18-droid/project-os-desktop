/**
 * Aides d'édition du bloc `modules.raid` dans un brouillon de méthode (Studio, emplacement du module RAID). Fonctions
 * pures : les autres blocs de modules et les autres réglages du bloc sont conservés ; un bloc vidé est retiré.
 */
import type { MethodDefinition } from '../contracts/method';
import { validateMethodDraft } from '../domain/method-validation';
import { setModuleBlock } from '../studio/module-blocks';
import { RAID_MODULE_ID, type RaidConfig, type RaidRiskReviewConfig } from './config';

/** Bloc brut du brouillon, lu comme un objet (un bloc qui n'en est pas un est traité comme vide par l'édition). */
export function raidBlockOf(def: MethodDefinition): RaidConfig {
  const b = def.modules?.[RAID_MODULE_ID];
  return typeof b === 'object' && b !== null && !Array.isArray(b) ? (b as RaidConfig) : {};
}

/** Remplace le bloc ; les listes vides sont retirées, un bloc vide est retiré de la définition. */
export function withRaidBlock(def: MethodDefinition, block: RaidConfig): MethodDefinition {
  const next: Record<string, unknown> = { ...block };
  for (const k of ['problems', 'assumptions', 'riskReviews', 'decisions'] as const) if (Array.isArray(next[k]) && (next[k] as unknown[]).length === 0) delete next[k];
  return setModuleBlock(def, RAID_MODULE_ID, Object.keys(next).length ? next : undefined);
}

/** Désigne (ou retire) un type comme type de problème. */
export function setProblemType(def: MethodDefinition, typeKey: string, on: boolean): MethodDefinition {
  const block = raidBlockOf(def);
  const list = (block.problems ?? []).filter((p) => p.typeKey !== typeKey);
  return withRaidBlock(def, { ...block, problems: on ? [...list, { typeKey }] : list });
}

/**
 * Désigne (`on`), règle ou retire un type comme type d'hypothèse (audit US-035) ; `invalidState` : statut « invalidée » (vide :
 * aucun, le geste « Transformer en risque » est alors proposé sur toute hypothèse). L'ordre des hypothèses est gardé.
 */
export function setAssumptionType(def: MethodDefinition, typeKey: string, on: boolean, invalidState?: string): MethodDefinition {
  const block = raidBlockOf(def);
  const current = block.assumptions ?? [];
  if (!on) return withRaidBlock(def, { ...block, assumptions: current.filter((a) => a.typeKey !== typeKey) });
  const entry = invalidState ? { typeKey, invalidState } : { typeKey };
  const at = current.findIndex((a) => a.typeKey === typeKey);
  const next = at < 0 ? [...current, entry] : current.map((a, i) => (i === at ? entry : a));
  return withRaidBlock(def, { ...block, assumptions: next });
}

/** Remplace (ou retire, `undefined`) le réglage de revue d'un type de risque ; les propriétés vides sont retirées. */
export function setRiskReview(def: MethodDefinition, typeKey: string, cfg: RaidRiskReviewConfig | undefined): MethodDefinition {
  const block = raidBlockOf(def);
  const list = (block.riskReviews ?? []).filter((r) => r.typeKey !== typeKey);
  if (!cfg) return withRaidBlock(def, { ...block, riskReviews: list });
  const clean = Object.fromEntries(Object.entries(cfg).filter(([, v]) => v !== undefined && v !== '')) as RaidRiskReviewConfig;
  const at = (block.riskReviews ?? []).findIndex((r) => r.typeKey === typeKey);
  const next = [...list];
  next.splice(at < 0 ? next.length : at, 0, clean);
  return withRaidBlock(def, { ...block, riskReviews: next });
}

/** Réglage de revue proposé pour un type : premier champ date pour la prochaine revue, second pour la dernière. */
export function newRiskReview(def: MethodDefinition, typeKey: string): RaidRiskReviewConfig {
  const dates = def.objectTypes.find((t) => t.key === typeKey)?.fields.filter((f) => f.type === 'date') ?? [];
  const cfg: RaidRiskReviewConfig = { typeKey, nextReviewField: dates[0]?.key ?? '' };
  if (dates[1]) cfg.lastReviewField = dates[1].key;
  return cfg;
}

/** Désigne (ou retire, `''`) le champ du « pourquoi » d'un type de décision ; les autres champs choisis (D-572) sont gardés. */
export function setDecisionReason(def: MethodDefinition, typeKey: string, reasonField: string): MethodDefinition {
  const block = raidBlockOf(def);
  const list = (block.decisions ?? []).filter((d) => d.typeKey !== typeKey);
  const current = block.decisions?.find((d) => d.typeKey === typeKey);
  return withRaidBlock(def, { ...block, decisions: reasonField ? [...list, { ...current, typeKey, reasonField }] : list });
}

/** D-572 : désigne (ou retire, `''`) un champ du suivi d'une décision ; sans effet tant que le « pourquoi » n'est pas choisi. */
export function setDecisionField(def: MethodDefinition, typeKey: string, key: 'dueField' | 'reviewField' | 'optionsField' | 'consequencesField', field: string): MethodDefinition {
  const block = raidBlockOf(def);
  const decisions = (block.decisions ?? []).map((d) => {
    if (d.typeKey !== typeKey) return d;
    const { [key]: _, ...rest } = d;
    return field ? { ...rest, [key]: field } : rest;
  });
  return withRaidBlock(def, { ...block, decisions });
}

/**
 * Brouillon vérifié avant d'être transmis au Studio (`apply`) : le juge des brouillons (`validateMethodDraft`, celui de
 * l'exemple « Problème » et des packs ; il accepte un brouillon déclaré au format 1 qui porte un membre plus récent, que
 * `validateMethodDefinition`, juge « tel que déclaré », refuserait). Invalide : refus écrit, rien n'est transmis.
 */
export function checkedDraft(next: MethodDefinition): { ok: true } | { ok: false; message: string } {
  const v = validateMethodDraft(next);
  if (v.ok) return { ok: true };
  return { ok: false, message: `Le brouillon deviendrait invalide : ${v.issues.map((i) => i.message).join(' ; ')}` };
}
