/**
 * Chantier D6 de l'audit du 18/12/2026 (REG-01, PIL-01 ; décision D-479) — bloc `modules.menu` d'une méthode : les rubriques du menu
 * du projet rangées derrière le réglage « Afficher les outils avancés » (éteint par défaut) et les écrans montrés en version simple
 * tant que ce réglage est éteint. Ce que montre le menu d'un projet reste défini par sa méthode (livrable de la méthode) : la Méthode
 * simple 1.15.0 porte ce bloc ; une méthode sans bloc garde son menu complet, comme avant.
 *
 * Identifiant RÉSERVÉ (comme `modules.starter`) : aucun module ne porte l'identifiant `menu`. Le bloc est contrôlé par le noyau
 * (`menuBlockIssues`, appelé à la publication), lu ici par une seule fonction (`resolveMenuBlock`). Présentation seulement : rien ne
 * se cache aux droits (une rubrique rangée reste ouvrable par un lien et par le réglage) et aucune donnée n'en dépend.
 *
 * - `advanced` : rubriques rangées (`tab:<module>` ou `view:<vue de la méthode>`). `types` : types d'élément qui gardent la rubrique
 *   au menu quand le projet en a (une vue y compte déjà ses propres types) — un projet qui a déjà des données ne les voit pas disparaître.
 * - `simpleScreens` : écrans montrés en version simple tant que les outils avancés sont éteints (`raid` : la liste des risques seule,
 *   les sections vides repliées hors de la vue ; `planning` : la frise et la liste Début · Fin · Responsable · Avancement, la
 *   planification avancée repliée).
 * - `simpleLabels` : nom d'une rubrique tant que les outils avancés sont éteints (« Risques » pour la liste simple des risques).
 */
import { z } from 'zod';
import { keySchema, type MethodDefinition } from '../contracts/method';

export const MENU_MODULE_ID = 'menu' as const;

/** Écrans qui ont une version simple. */
export const SIMPLE_SCREENS = ['raid', 'planning'] as const;
export type SimpleScreen = (typeof SIMPLE_SCREENS)[number];

/** Clé d'une rubrique du menu du projet : `tab:<module>` ou `view:<vue>`. */
export const RUBRIQUE_KEY_PATTERN = /^(tab|view):[a-z][a-z0-9_-]{0,63}$/;
const rubriqueKey = z.string().regex(RUBRIQUE_KEY_PATTERN, 'Rubrique attendue : « tab:<module> » ou « view:<vue> ».');

export const MenuBlockSchema = z.strictObject({
  advanced: z
    .array(z.strictObject({ key: rubriqueKey, types: z.array(keySchema).max(20).optional() }))
    .max(40),
  simpleScreens: z.array(z.enum(SIMPLE_SCREENS)).max(SIMPLE_SCREENS.length).optional(),
  simpleLabels: z.array(z.strictObject({ key: rubriqueKey, label: z.string().trim().min(1).max(80) })).max(40).optional(),
});
export type MenuBlockDef = z.infer<typeof MenuBlockSchema>;

export interface ResolvedMenuBlock {
  /** Rubriques rangées → types d'élément qui les gardent au menu. */
  advanced: ReadonlyMap<string, readonly string[]>;
  simpleScreens: ReadonlySet<SimpleScreen>;
  simpleLabels: ReadonlyMap<string, string>;
}

/** Bloc lu, ou `null` (absent ou invalide : le menu reste complet, rien n'est caché sur un bloc illisible). */
export function resolveMenuBlock(def: MethodDefinition): ResolvedMenuBlock | null {
  const raw = def.modules?.[MENU_MODULE_ID];
  if (raw === undefined) return null;
  const parsed = MenuBlockSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    advanced: new Map(parsed.data.advanced.map((a) => [a.key, a.types ?? []])),
    simpleScreens: new Set(parsed.data.simpleScreens ?? []),
    simpleLabels: new Map((parsed.data.simpleLabels ?? []).map((l) => [l.key, l.label])),
  };
}

/** Problèmes du bloc (publication, import) : forme, vues et types inconnus, rubriques en double. */
export function menuBlockIssues(def: MethodDefinition): { path: string; message: string }[] {
  const raw = def.modules?.[MENU_MODULE_ID];
  if (raw === undefined) return [];
  const path = `modules.${MENU_MODULE_ID}`;
  const parsed = MenuBlockSchema.safeParse(raw);
  if (!parsed.success) return parsed.error.issues.map((i) => ({ path: [path, ...i.path.map(String)].join('.'), message: i.message }));
  const issues: { path: string; message: string }[] = [];
  const typeKeys = new Set(def.objectTypes.map((t) => t.key));
  const viewKeys = new Set(def.views.map((v) => v.key));
  const seen = new Set<string>();
  parsed.data.advanced.forEach((a, i) => {
    if (seen.has(a.key)) issues.push({ path: `${path}.advanced.${i}.key`, message: `Rubrique en double : ${a.key}.` });
    seen.add(a.key);
    if (a.key.startsWith('view:') && !viewKeys.has(a.key.slice(5))) issues.push({ path: `${path}.advanced.${i}.key`, message: `Vue inconnue de la méthode : ${a.key.slice(5)}.` });
    (a.types ?? []).forEach((t, j) => {
      if (!typeKeys.has(t)) issues.push({ path: `${path}.advanced.${i}.types.${j}`, message: `Type inconnu de la méthode : ${t}.` });
    });
  });
  (parsed.data.simpleLabels ?? []).forEach((l, i) => {
    if (l.key.startsWith('view:') && !viewKeys.has(l.key.slice(5))) issues.push({ path: `${path}.simpleLabels.${i}.key`, message: `Vue inconnue de la méthode : ${l.key.slice(5)}.` });
  });
  return issues;
}

/** Vrai si la méthode montre cet écran en version simple tant que les outils avancés sont éteints. */
export function hasSimpleScreen(def: MethodDefinition, screen: SimpleScreen): boolean {
  return resolveMenuBlock(def)?.simpleScreens.has(screen) === true;
}
