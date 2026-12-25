/**
 * Modèles de listes à cocher d'une méthode (audit US-037, FUN-11) — bloc `modules.checklists` d'une définition de méthode :
 * pour un type d'élément, les listes et leurs cases proposées (par exemple, la check-list de bascule d'une mise en production).
 * Rien n'est posé tout seul : la fiche d'un élément de ce type propose « Ajouter les listes du modèle », qui crée, en une seule
 * écriture, les listes absentes (même titre) avec leurs cases ; une liste déjà présente n'est ni changée ni doublée.
 * Un type qui a un modèle accepte des listes à cocher même sans le trait `action`. Règles pures, sans lecture ni écriture.
 */
import { z } from 'zod';
import { CHECKLIST_MAX_ENTRIES, CHECKLIST_TEXT_MAX } from '../contracts/api/checklists';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type MethodDefinition } from '../contracts/method';
import { readDeclared } from './method-reader';
import { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS } from './checklist-lists';

export const CHECKLISTS_MODULE_ID = 'checklists';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

export const ChecklistTemplateListSchema = z.strictObject({
  title: z.string().trim().min(1, 'Le titre de la liste est obligatoire.').max(CHECKLIST_LIST_TITLE_MAX),
  entries: z.array(z.string().trim().min(1, 'Le texte de la case est obligatoire.').max(CHECKLIST_TEXT_MAX)).max(CHECKLIST_MAX_ENTRIES),
});

export const ChecklistTemplateSchema = z.strictObject({
  typeKey: keySchema,
  lists: z.array(ChecklistTemplateListSchema).min(1, 'Au moins une liste.').max(CHECKLIST_MAX_LISTS),
});

export const ChecklistsConfigSchema = z.strictObject({
  templates: z.array(ChecklistTemplateSchema).max(50),
});

export type ChecklistTemplateList = z.infer<typeof ChecklistTemplateListSchema>;
export type ChecklistTemplate = z.infer<typeof ChecklistTemplateSchema>;
export type ChecklistsConfig = z.infer<typeof ChecklistsConfigSchema>;

const PREFIX = `modules.${CHECKLISTS_MODULE_ID}`;

/** Cohérence avec la définition : types existants, un seul modèle par type, titres de listes distincts, total des cases borné. */
export function crossCheckChecklistsConfig(config: ChecklistsConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  config.templates.forEach((t, i) => {
    const p = `${PREFIX}.templates.${i}`;
    if (seen.has(t.typeKey)) issues.push({ path: `${p}.typeKey`, message: `Modèle de listes configuré deux fois pour le type ${t.typeKey}.` });
    seen.add(t.typeKey);
    if (!def.objectTypes.some((x) => x.key === t.typeKey)) issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${t.typeKey}.` });
    const titles = new Set<string>();
    t.lists.forEach((l, j) => {
      const key = l.title.trim().toLocaleLowerCase('fr');
      if (titles.has(key)) issues.push({ path: `${p}.lists.${j}.title`, message: `Deux listes du modèle portent le titre « ${l.title.trim()} ».` });
      titles.add(key);
    });
    const total = t.lists.reduce((n, l) => n + l.entries.length, 0);
    if (total > CHECKLIST_MAX_ENTRIES) issues.push({ path: `${p}.lists`, message: `Le modèle compte ${total} cases : un élément en porte ${CHECKLIST_MAX_ENTRIES} au plus.` });
  });
  return issues;
}

export function validateChecklistsConfig(block: unknown, def?: MethodDefinition): { config: ChecklistsConfig | null; issues: Issue[] } {
  const parsed = ChecklistsConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheckChecklistsConfig(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

/** Crochet `validateMethodBlock` du module `checklists` : la définition est jugée telle qu'elle se déclare. */
export function validateChecklistsBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateChecklistsConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateChecklistsConfig(block, read.definition).issues;
}

/** Modèle de listes d'un type, s'il y en a un et si le bloc est valide ; sinon `null`. */
export function checklistTemplateOf(def: MethodDefinition, typeKey: string): ChecklistTemplate | null {
  const block = def.modules?.[CHECKLISTS_MODULE_ID];
  if (block === undefined) return null;
  return validateChecklistsConfig(block, def).config?.templates.find((t) => t.typeKey === typeKey) ?? null;
}

/** Listes du modèle encore absentes de l'élément (comparées par titre, sans tenir compte de la casse ni des blancs de bord). */
export function missingTemplateLists(template: ChecklistTemplate, presentTitles: readonly string[]): ChecklistTemplateList[] {
  const present = new Set(presentTitles.map((t) => t.trim().toLocaleLowerCase('fr')));
  return template.lists.filter((l) => !present.has(l.title.trim().toLocaleLowerCase('fr')));
}
