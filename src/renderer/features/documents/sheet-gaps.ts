/**
 * NOV-01 (audit du 21/12/2026) : avant de générer un livrable, les rubriques de la fiche projet que le modèle reprend et qui sont
 * vides. Logique pure (essai sans application) : lit les correspondances **valeurs simples** de la version publiée
 * (`project.fields.<clé>` et `project.description`), jamais les listes ni les sections « à rédiger ». Rien n'est écrit ni bloqué :
 * l'écran propose de remplir la fiche ou de générer quand même, et une valeur absente reste signalée dans le document.
 */
import type { Binding } from '../../../core/contracts/api/documents';
import type { FieldValue, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { projectFormSections } from '../../../core/domain/method-model';
import { parseSource } from '../../../core/documents/sources';

export interface SheetGap {
  /** Clé du champ de la fiche (`description` pour la description du projet). */
  key: string;
  label: string;
  /** Section de la fiche qui porte le champ (`null` pour la description, en tête de fiche). */
  section: string | null;
  /** La section est repliée à l'ouverture de la fiche (« Cadrage ») : c'est elle qu'il faut déplier. */
  collapsed: boolean;
}

/** Vide : absent, `null`, texte blanc ou liste vide. Un nombre 0 ou un booléen faux sont des valeurs. */
export function isEmptyValue(v: FieldValue | undefined): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/**
 * Rubriques vides de la fiche reprises par ces correspondances, dans l'ordre de la fiche (description d'abord, puis les sections),
 * chacune une seule fois. Un champ inconnu de la méthode est ignoré (la validation du modèle le signale ailleurs).
 */
export function sheetGaps(def: MethodDefinition, project: Pick<Project, 'description' | 'fields'>, bindings: readonly Binding[]): SheetGap[] {
  const wanted = new Set<string>();
  for (const b of bindings) {
    if (b.kind !== 'scalar') continue;
    const p = parseSource(b.source);
    if (!p || p.scope !== 'project') continue;
    if ('field' in p && p.field) wanted.add(p.field);
    else if ('attr' in p && p.attr === 'description') wanted.add('description');
  }
  const out: SheetGap[] = [];
  if (wanted.has('description') && isEmptyValue(project.description)) out.push({ key: 'description', label: 'Description', section: null, collapsed: false });
  for (const section of projectFormSections(def)) {
    for (const f of section.fields) {
      if (wanted.has(f.key) && !f.formula && isEmptyValue(project.fields[f.key])) out.push({ key: f.key, label: f.label, section: section.label === null ? null : section.key, collapsed: section.collapsed });
    }
  }
  return out;
}

/**
 * Section à ouvrir sur la fiche : la première section **repliée** qui porte une rubrique vide (elle serait sinon invisible), sinon la
 * première section qui en porte une ; `null` : rien à viser (description seule).
 */
export function sectionToOpen(gaps: readonly SheetGap[]): string | null {
  return gaps.find((g) => g.collapsed && g.section !== null)?.section ?? gaps.find((g) => g.section !== null)?.section ?? null;
}

/** Repère d'ouverture d'une section de la fiche projet (`TabOpening.anchor`), lu par la fiche pour la déplier. */
export const sheetSectionAnchor = (section: string): string => `fiche-section:${section}`;
