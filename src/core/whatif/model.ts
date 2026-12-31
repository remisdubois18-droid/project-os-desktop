/**
 * Études du planning (D-1050, D-1051 ; UC-16, UC-18) : ce qu'une personne essaie sans toucher au projet. Deux sortes, dans la même table :
 * - `variant` : une variante, faite de dates et de dépendances changées ; le reste se lit toujours dans le projet ;
 * - `chance` : les réglages du calcul « chance de tenir la date » (un seul par projet).
 * Aucun nom de personne n'y est gardé : dates, liens et identifiants d'éléments seulement.
 */
import { z } from 'zod';
import { isIsoDate } from '../domain/dates';
import { DEPENDENCY_TYPES, LAG_MAX, LAG_MIN } from '../domain/link-timing';

export const STUDY_NAME_MAX = 120;
/** Variantes gardées par projet. */
export const VARIANTS_MAX = 20;
export const STUDY_ENTRIES_MAX = 5000;

export const STUDY_KINDS = ['variant', 'chance'] as const;
export type StudyKind = (typeof STUDY_KINDS)[number];

const id = z.string().min(1).max(64);
const day = z.string().max(10).refine(isIsoDate, 'Date invalide.');
const dates = z.record(z.string().min(1).max(120), day.nullable());
const timing = { dependencyType: z.enum(DEPENDENCY_TYPES).optional(), lagDays: z.number().int().min(LAG_MIN).max(LAG_MAX).optional() };

const halves = z.strictObject({ start: z.boolean(), end: z.boolean() });
/** Une fiche dans la variante : ses dates et ses demi-journées (D-1368) essayées, et celles du projet quand elles ont été changées. */
const variantItem = z.strictObject({ dates, was: dates, halves: halves.optional(), halvesWas: halves.optional() });
export const variantContentSchema = z.strictObject({
  items: z.record(id, variantItem),
  /** Dépendances ajoutées ; `id` propre à la variante. */
  added: z.array(z.strictObject({ id, fromId: id, toId: id, ...timing })).max(STUDY_ENTRIES_MAX),
  /** Dépendances du projet retirées dans la variante. */
  removed: z.array(id).max(STUDY_ENTRIES_MAX),
  /** Type et décalage changés d'une dépendance du projet. */
  changed: z.record(id, z.strictObject(timing)),
});
export type VariantContent = z.infer<typeof variantContentSchema>;
export const EMPTY_VARIANT: VariantContent = { items: {}, added: [], removed: [], changed: {} };

export const SPREADS = ['sure', 'low', 'normal', 'high'] as const;
export type Spread = (typeof SPREADS)[number];
export const chanceContentSchema = z.strictObject({
  /** Incertitude des tâches qui n'ont pas la leur. */
  spread: z.enum(SPREADS),
  items: z.record(id, z.enum(SPREADS)),
  /** Date à tenir ; `null` : la fin prévue du planning. */
  target: day.nullable(),
  /** Tirer aussi les risques ouverts, avec leur probabilité et leur retard. */
  risks: z.boolean(),
});
export type ChanceContent = z.infer<typeof chanceContentSchema>;
export const DEFAULT_CHANCE: ChanceContent = { spread: 'normal', items: {}, target: null, risks: true };

export type StudyContent<K extends StudyKind = StudyKind> = K extends 'variant' ? VariantContent : ChanceContent;
interface StudyOf<K extends StudyKind> {
  id: string;
  projectId: string;
  kind: K;
  name: string;
  content: StudyContent<K>;
  rev: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}
export type VariantStudy = StudyOf<'variant'>;
export type ChanceStudy = StudyOf<'chance'>;
export type PlanStudy = VariantStudy | ChanceStudy;

/** Contenu lisible, sinon `null` (écrit par une version plus récente, ou abîmé) : l'étude est alors laissée de côté, jamais réécrite. */
export function readStudy(kind: string, text: string): { kind: 'variant'; content: VariantContent } | { kind: 'chance'; content: ChanceContent } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (kind === 'variant') {
    const r = variantContentSchema.safeParse(raw);
    return r.success ? { kind, content: r.data } : null;
  }
  if (kind !== 'chance') return null;
  const r = chanceContentSchema.safeParse(raw);
  return r.success ? { kind, content: r.data } : null;
}

const without = <T>(o: Readonly<Record<string, T>>, gone: ReadonlySet<string>): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => !gone.has(k)));

/** Étude sans ce qui parle d'éléments effacés pour de bon. */
export function forgetItems(study: NonNullable<ReturnType<typeof readStudy>>, gone: ReadonlySet<string>): string {
  if (study.kind === 'chance') return JSON.stringify({ ...study.content, items: without(study.content.items, gone) });
  const c = study.content;
  return JSON.stringify({ ...c, items: without(c.items, gone), added: c.added.filter((l) => !gone.has(l.fromId) && !gone.has(l.toId)) });
}
