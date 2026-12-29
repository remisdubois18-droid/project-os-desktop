/**
 * « Dans le projet » d'un document, d'une réunion ou d'un point de validation (D-875) : là dès le départ, ou seulement si une règle de la méthode
 * l'ajoute (`appliesByDefault: false`). Une règle « est ajouté » n'a d'effet que sur un élément absent au départ : la choisir règle donc
 * l'élément, et la retirer le remet dès le départ. Fonctions pures.
 */
import type { MethodDefinition } from '../contracts/method';
import type { ConditionalRule } from '../contracts/method-v2';

export type AppliedKind = 'deliverable' | 'meeting' | 'point';

type Applied = { id: string; appliesByDefault?: boolean | undefined };

const elements = (def: MethodDefinition, kind: AppliedKind): readonly Applied[] =>
  kind === 'deliverable' ? (def.deliverables ?? []) : kind === 'meeting' ? (def.expectedMeetings ?? []) : def.phases.flatMap((p) => p.points ?? []);

/** L'élément est-il demandé dès le départ ? Un élément inconnu compte comme tel : il n'y a rien à régler. */
export const appliesFromStart = (def: MethodDefinition, kind: AppliedKind, id: string): boolean => elements(def, kind).find((e) => e.id === id)?.appliesByDefault !== false;

export function withAppliesFromStart(def: MethodDefinition, kind: AppliedKind, id: string, on: boolean): MethodDefinition {
  if (appliesFromStart(def, kind, id) === on || !elements(def, kind).some((e) => e.id === id)) return def;
  const set = <T extends Applied>(list: readonly T[]): T[] =>
    list.map((e) => {
      if (e.id !== id) return e;
      const { appliesByDefault: _before, ...rest } = e;
      return (on ? rest : { ...rest, appliesByDefault: false }) as T;
    });
  if (kind === 'deliverable') return { ...def, deliverables: set(def.deliverables ?? []) };
  if (kind === 'meeting') return { ...def, expectedMeetings: set(def.expectedMeetings ?? []) };
  return { ...def, phases: def.phases.map((p) => (p.points?.some((pt) => pt.id === id) ? { ...p, points: set(p.points) } : p)) };
}

const added = (rules: readonly ConditionalRule[]): Map<string, { kind: AppliedKind; id: string }> =>
  new Map(rules.flatMap((r) => r.then.flatMap((e) => (e.do === 'include' && e.target.kind !== 'projectField' ? [[`${e.target.kind}:${e.target.id}`, { kind: e.target.kind, id: e.target.id }] as const] : []))));

/** Une autre règle vise-t-elle déjà l'élément autrement (obligatoire, facultatif, retiré) ? Le rendre absent au départ la priverait d'effet. */
function shaped(rules: readonly ConditionalRule[], e: { kind: AppliedKind; id: string }): boolean {
  const on = (r: ConditionalRule, adds: boolean) => r.then.some((x) => x.target.kind === e.kind && x.target.id === e.id && (x.do === 'include') === adds);
  return rules.some((r) => on(r, false) && !on(r, true));
}

/**
 * `next` avec les éléments réglés d'après ses règles : ce qu'une règle vient d'ajouter est absent au départ, ce que plus aucune n'ajoute
 * y revient. Un élément qu'une autre règle vise déjà autrement n'est pas touché : « À vérifier » dit alors quoi régler. Un élément dont les règles n'ont pas changé garde le réglage choisi par la personne.
 */
export function settleAdded(before: MethodDefinition, next: MethodDefinition): MethodDefinition {
  const [was, is] = [added(before.conditionalRules ?? []), added(next.conditionalRules ?? [])];
  let def = next;
  for (const [key, e] of is) if (!was.has(key) && !shaped(next.conditionalRules ?? [], e)) def = withAppliesFromStart(def, e.kind, e.id, false);
  for (const [key, e] of was) if (!is.has(key)) def = withAppliesFromStart(def, e.kind, e.id, true);
  return def;
}
