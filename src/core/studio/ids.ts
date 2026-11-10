/**
 * Identifiants des éléments neufs d'une méthode au format 2 (SM-13, ADR-0019, ARB-I-12) : documents et réunions attendus, points
 * de validation, règles de la méthode, catégories, prérequis.
 *
 * - opaques : tirés au hasard (`globalThis.crypto`, comme `domain/ids.ts`), JAMAIS tirés d'un libellé — un élément retiré puis
 *   recréé sous le même nom ne reprend pas l'historique de l'ancien (pas de fausse continuité) ;
 * - conformes à `KEY_PATTERN`, 64 signes au plus, avec un préfixe qui dit le genre (lisible dans un fichier, jamais montré) ;
 * - uniques dans toute la méthode, tous genres confondus : un identifiant n'est jamais redonné tant qu'il figure dans la liste
 *   « déjà pris » passée à la fonction (le contrôle croisé refuse un doublon).
 */
import type { MethodDefinition } from '../contracts/method';

export const METHOD_ELEMENT_KINDS = ['deliverable', 'meeting', 'point', 'rule', 'category', 'check'] as const;
export type MethodElementKind = (typeof METHOD_ELEMENT_KINDS)[number];

export const METHOD_ELEMENT_PREFIXES: Readonly<Record<MethodElementKind, string>> = {
  deliverable: 'doc_',
  meeting: 'reu_',
  point: 'pt_',
  rule: 'regle_',
  category: 'cat_',
  check: 'pre_',
};

/** 80 bits de hasard, en 16 signes de l'alphabet de `KEY_PATTERN` (minuscules et chiffres). */
function randomPart(): string {
  const bytes = new Uint8Array(10);
  globalThis.crypto.getRandomValues(bytes);
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n.toString(36).padStart(16, '0');
}

/** Identifiant neuf du genre donné, différent de tous ceux de `taken` (ceux de la méthode, tous genres confondus). */
export function newMethodElementId(kind: MethodElementKind, taken: Iterable<string>): string {
  const used = taken instanceof Set ? (taken as Set<string>) : new Set(taken);
  for (;;) {
    const id = `${METHOD_ELEMENT_PREFIXES[kind]}${randomPart()}`;
    if (!used.has(id)) return id;
  }
}

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : []);
const idOf = (v: unknown): string[] => (typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'string' ? [(v as { id: string }).id] : []);

/**
 * Identifiants déjà pris dans une définition, tous genres confondus (dans l'ordre de la définition, doublons gardés) : la liste
 * à passer à `newMethodElementId`. Tolère une définition d'une forme inattendue (brouillon en cours d'édition).
 */
export function methodElementIds(def: MethodDefinition): string[] {
  const d = def as unknown as Record<string, unknown>;
  const pointIds = (p: unknown): string[] => [...idOf(p), ...list((p as { checks?: unknown } | null)?.checks).flatMap(idOf)];
  return [
    ...list(d.phases).flatMap((phase) => [...pointIds(phase.exit), ...list(phase.points).flatMap(pointIds)]),
    ...pointIds(d.closure),
    ...list(d.deliverableCategories).flatMap(idOf),
    ...list(d.deliverables).flatMap(idOf),
    ...list(d.expectedMeetings).flatMap(idOf),
    ...list(d.conditionalRules).flatMap(idOf),
  ];
}
