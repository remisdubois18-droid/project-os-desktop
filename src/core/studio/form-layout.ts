/**
 * Composition des formulaires (UC-08) — PRÉPARATION, en attente du contrat partagé.
 *
 * Statut : proposition du chantier B (voir docs/chantiers/B-studio.md, « Demandes au coordinateur »).
 * Le contrat de méthode (`method.ts`) ne contient pas encore de bloc de sections : le type ci-dessous
 * est la forme proposée, dupliquée ici pour préparer et tester la logique pure. Dès que la coordination
 * l'aura ajouté au contrat, ce type sera remplacé par celui du contrat, sans changement de comportement.
 *
 * Principes :
 * - bloc FACULTATIF : absent → une seule section implicite, dans l'ordre des champs (comportement actuel) ;
 * - PRÉSENTATION UNIQUEMENT : une section regroupe et ordonne des champs, rien de plus. Ce n'est jamais
 *   une permission : un champ placé ou non dans une section reste lu, validé, historisé, exporté et
 *   affiché dans les vues. Les droits de lecture et de modification relèvent de UC-36 ;
 * - aucune perte d'affichage : un champ oublié dans les sections est montré dans une section finale.
 */
import type { Issue } from '../contracts/errors';
import type { FieldDef } from '../contracts/method';

/** Forme proposée pour `ObjectTypeDef.form` (et `MethodDefinition.projectForm` pour la fiche projet). */
export interface ProposedFormLayout {
  sections: ProposedFormSection[];
}

export interface ProposedFormSection {
  key: string;
  label: string;
  description?: string;
  /** Clés des champs, dans l'ordre d'affichage. */
  fields: string[];
  /** Section repliée à l'ouverture du formulaire (présentation seulement). */
  collapsed?: boolean;
}

export interface ResolvedSection {
  key: string;
  label: string;
  description?: string;
  collapsed: boolean;
  fields: FieldDef[];
  /** Section implicite (bloc absent) ou section finale des champs non placés. */
  implicit: boolean;
}

export const UNPLACED_SECTION_KEY = '_autres';
export const UNPLACED_SECTION_LABEL = 'Autres informations';

/**
 * Sections à afficher pour une liste de champs. Tolérant : clés inconnues ignorées et champs en double
 * affichés une seule fois (la validation, elle, les signale : `checkFormLayout`).
 */
export function resolveFormLayout(fields: readonly FieldDef[], layout: ProposedFormLayout | undefined): ResolvedSection[] {
  if (!layout || layout.sections.length === 0) {
    return [{ key: '_formulaire', label: '', collapsed: false, fields: [...fields], implicit: true }];
  }
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const placed = new Set<string>();
  const sections: ResolvedSection[] = layout.sections.map((s) => {
    const list: FieldDef[] = [];
    for (const k of s.fields) {
      const f = byKey.get(k);
      if (!f || placed.has(k)) continue;
      placed.add(k);
      list.push(f);
    }
    return {
      key: s.key,
      label: s.label,
      ...(s.description ? { description: s.description } : {}),
      collapsed: s.collapsed === true,
      fields: list,
      implicit: false,
    };
  });
  const rest = fields.filter((f) => !placed.has(f.key));
  if (rest.length > 0) sections.push({ key: UNPLACED_SECTION_KEY, label: UNPLACED_SECTION_LABEL, collapsed: false, fields: rest, implicit: true });
  return sections.filter((s) => s.fields.length > 0 || !s.implicit);
}

/** Contrôles proposés pour la validation de méthode (à intégrer par la coordination). */
export function checkFormLayout(fields: readonly FieldDef[], layout: ProposedFormLayout | undefined, path: string): Issue[] {
  if (!layout) return [];
  const issues: Issue[] = [];
  const known = new Set(fields.map((f) => f.key));
  const sectionKeys = new Set<string>();
  const seen = new Map<string, string>();
  layout.sections.forEach((s, i) => {
    const p = `${path}.sections[${i}]`;
    const name = s.label.trim() || s.key;
    if (sectionKeys.has(s.key)) issues.push({ path: p, message: `Section en double : ${s.key}.` });
    sectionKeys.add(s.key);
    if (s.label.trim() === '') issues.push({ path: `${p}.label`, message: 'Une section doit avoir un libellé.' });
    for (const k of s.fields) {
      if (!known.has(k)) issues.push({ path: `${p}.fields`, message: `La section « ${name} » cite un champ inconnu : ${k}.` });
      else if (seen.has(k)) issues.push({ path: `${p}.fields`, message: `Le champ ${k} est placé deux fois (sections « ${seen.get(k)} » et « ${name} »).` });
      else seen.set(k, name);
    }
  });
  return issues;
}

/** Aides d'édition (pures) pour le futur éditeur de sections du Studio. */
export function moveFieldToSection(layout: ProposedFormLayout, fieldKey: string, sectionKey: string | null): ProposedFormLayout {
  return {
    sections: layout.sections.map((s) => {
      const without = s.fields.filter((k) => k !== fieldKey);
      return s.key === sectionKey ? { ...s, fields: [...without, fieldKey] } : { ...s, fields: without };
    }),
  };
}

/** Retire un champ supprimé de toutes les sections. */
export function forgetField(layout: ProposedFormLayout, fieldKey: string): ProposedFormLayout {
  return moveFieldToSection(layout, fieldKey, null);
}
