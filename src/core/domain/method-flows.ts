/**
 * Automatismes qu'une méthode propose à ses projets (D-634), bloc `modules.flows`. Une méthode n'en crée aucun : la personne les ajoute à son
 * projet, où ils se modifient et s'arrêtent comme les autres (D-603). Aucune personne n'y est nommée : une méthode sert à plusieurs équipes.
 */
import { z } from 'zod';
import { FLOW_NAME_MAX, FlowSpecSchema, type FlowSpec } from '../contracts/api/flows';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { flowProblem, flowSentence } from './flows';

export const FLOWS_MODULE_ID = 'flows';
export const METHOD_FLOWS_MAX = 20;
const PATH = `modules.${FLOWS_MODULE_ID}`;

export const MethodFlowSchema = z.strictObject({ key: keySchema, name: z.string().trim().min(1).max(FLOW_NAME_MAX), spec: FlowSpecSchema });
export type MethodFlow = z.infer<typeof MethodFlowSchema>;
const BlockSchema = z.strictObject({ items: z.array(MethodFlowSchema).max(METHOD_FLOWS_MAX) });

/** Automatismes lisibles du bloc ; un seul abîmé ne fait pas disparaître les autres. Jamais d'exception. */
export function methodFlows(def: Pick<MethodDefinition, 'modules'>): MethodFlow[] {
  const items = (def.modules?.[FLOWS_MODULE_ID] as { items?: unknown } | null | undefined)?.items;
  return (Array.isArray(items) ? items : []).flatMap((raw) => {
    const read = MethodFlowSchema.safeParse(raw);
    return read.success ? [read.data] : [];
  });
}

/** Ceux que la méthode permet encore, à proposer dans un projet. */
export const offeredFlows = (def: MethodDefinition): MethodFlow[] => methodFlows(def).filter((f) => !namesSomeone(f.spec) && flowProblem(f.spec, def) === null);

export const namesSomeone = (spec: FlowSpec): boolean => spec.only.some((c) => c.kind === 'person') || spec.then.some((a) => a.kind === 'person');

/** Contrôle du bloc à la validation, à la publication et à l'import. */
export function validateFlowsBlock(block: unknown, def: MethodDefinition): Issue[] {
  const read = BlockSchema.safeParse(block);
  if (!read.success) return read.error.issues.map((i) => ({ path: [PATH, ...i.path].join('.'), message: i.message }));
  const seen = new Set<string>();
  return read.data.items.flatMap((f, i) => {
    const path = `${PATH}.items.${i}`;
    const twice = seen.has(f.key);
    seen.add(f.key);
    const why = namesSomeone(f.spec) ? 'il nomme une personne, et une méthode sert à plusieurs équipes.' : flowProblem(f.spec, def);
    return [...(twice ? [{ path, message: `Automatisme en double : ${f.key}.` }] : []), ...(why ? [{ path, message: `L’automatisme « ${f.name} » ne peut pas agir : ${why}` }] : [])];
  });
}

/** Méthode avec ces automatismes ; aucun : le bloc est retiré. */
export function withMethodFlows(def: MethodDefinition, items: MethodFlow[]): MethodDefinition {
  const { [FLOWS_MODULE_ID]: _gone, ...others } = def.modules ?? {};
  const modules = items.length ? { ...others, [FLOWS_MODULE_ID]: { items } } : others;
  const { modules: _m, ...rest } = def;
  return Object.keys(modules).length ? { ...rest, modules } : rest;
}

/** La phrase entière d'un automatisme. */
export function flowText(spec: FlowSpec, def: MethodDefinition): string {
  const said = flowSentence(spec, def);
  return `${said.when}${said.only ? `, si ${said.only}` : ''}, ${said.then.join(', puis ')}.`;
}
