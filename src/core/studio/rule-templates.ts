/**
 * Modèles de règles de la méthode (SM-22, §19) : génériques, sans règle propre à une organisation. Un modèle remplit la condition
 * d'une règle avec les questions de la méthode ; la personne choisit ensuite l'élément visé et l'effet (aucun effet n'est deviné).
 * Modèles : criticité, type de projet, budget, fournisseur, données personnelles, décision d'un point.
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';
import type { ConditionalRule, MethodRuleCondition } from '../contracts/method-v2';
import { targetedPointIds } from './rule-editing';

export interface RuleTemplate {
  key: 'criticite' | 'type' | 'budget' | 'fournisseur' | 'donnees_personnelles' | 'point';
  label: string;
  /** Ce que dit le modèle, en une phrase. */
  help: string;
}

export const RULE_TEMPLATES: readonly RuleTemplate[] = [
  { key: 'criticite', label: 'Criticité', help: 'Quand la criticité du projet atteint un niveau, quelque chose change.' },
  { key: 'type', label: 'Type de projet', help: 'Selon le type de projet, quelque chose change.' },
  { key: 'budget', label: 'Budget', help: 'Quand le budget est renseigné, quelque chose change.' },
  { key: 'fournisseur', label: 'Fournisseur', help: 'Quand un fournisseur externe intervient, quelque chose change.' },
  { key: 'donnees_personnelles', label: 'Données personnelles', help: 'Quand le projet contient des données personnelles, quelque chose change.' },
  { key: 'point', label: 'Décision d’un point', help: 'Quand un point de validation est refusé, quelque chose change.' },
];

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const matches = (f: FieldDef, re: RegExp): boolean => re.test(f.key) || re.test(f.label);
const choices = (def: MethodDefinition, re: RegExp): FieldDef[] => def.projectFields.filter((f) => f.type === 'enum' && (f.options ?? []).length > 1 && matches(f, re));

/** Le choix « oui » d'une question à liste, ou la valeur vraie d'une case. */
function yesCondition(f: FieldDef): MethodRuleCondition | null {
  if (f.type === 'boolean') return { op: 'eq', field: f.key, value: true };
  const yes = (f.options ?? []).find((o) => /^(oui|yes|true|vrai)$/i.test(o.key) || /^oui$/i.test(o.label));
  return yes ? { op: 'eq', field: f.key, value: yes.key } : null;
}

/** Règle de la méthode tirée du modèle (`level` : rang du niveau de criticité qui la déclenche, le deuxième par défaut), avec les questions de la méthode quand elles existent ; `null` : rien dans la méthode ne correspond. */
export function ruleFromTemplate(def: MethodDefinition, templateKey: string, id: string, level = 1): ConditionalRule | null {
  const rule = (label: string, when: MethodRuleCondition): ConditionalRule => ({ id, label, when, then: [] });
  switch (templateKey) {
    case 'criticite': {
      const named = def.projectCriticality ? def.projectFields.find((f) => f.key === def.projectCriticality!.field) : undefined;
      const f = named && named.type === 'enum' && (named.options ?? []).length > 1 ? named : choices(def, /critic|urgence|priorit/i)[0];
      const from = f?.options?.[level];
      return f && from ? rule(`Criticité ${lower(from.label)}`, { op: 'at_least', field: f.key, value: from.key }) : null;
    }
    case 'type': {
      const f = choices(def, /type/i)[0];
      const first = f?.options?.[0];
      return f && first ? rule(`Type : ${first.label}`, { op: 'eq', field: f.key, value: first.key }) : null;
    }
    case 'budget': {
      const f = def.projectFields.find((x) => matches(x, /budget|co[uû]t|montant/i) && (x.type === 'number' || x.type === 'text'));
      return f ? rule(`${f.label} renseigné`, { op: 'filled', field: f.key }) : null;
    }
    case 'fournisseur':
    case 'donnees_personnelles': {
      const re = templateKey === 'fournisseur' ? /fournisseur|prestataire/i : /donn[ée]es?\s+personnelles?|rgpd/i;
      for (const f of def.projectFields.filter((x) => matches(x, re))) {
        const when = yesCondition(f);
        if (when) return rule(`${f.label} : Oui`, when);
      }
      return null;
    }
    case 'point': {
      // Un point déjà ajouté ou retiré par une autre règle de la méthode n'est pas proposé : il ne peut pas être lu (ARB-I-07).
      const targeted = targetedPointIds(def);
      const p = def.phases.flatMap((s) => [...(s.points ?? []).map((pt) => ({ id: pt.id, label: pt.label })), ...(s.exit?.id ? [{ id: s.exit.id, label: s.exit.label ?? s.label }] : [])]).find((x) => !targeted.has(x.id));
      return p ? rule(`${p.label} refusé`, { op: 'point', point: p.id, is: 'refused' }) : null;
    }
    default:
      return null;
  }
}
