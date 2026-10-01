/**
 * Conflits de synchronisation (C4, ADR-K9) : logique pure, sans entrée-sortie. Le point compare, clé par clé, les
 * changements faits par l'auteur (valeur de base lue, valeur écrite) à l'état actuel de l'objet ; il en tire une fusion
 * automatique (clés différentes) ou un conflit (même clé, valeurs différentes).
 */
import type { ConflictDetail } from './protocol';
import type { FieldChange } from './operations';

/** État actuel d'un objet du noyau au point (valeurs des clés comparables). */
export interface ItemSnapshot {
  rev: number;
  title: string;
  phase: string | null;
  state: string;
  fields: Record<string, unknown>;
  deleted: boolean;
  projectId: string;
}

/** Égalité de valeurs de champs (JSON : ordre des clés d'objet sans importance). */
export function sameValue(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

function canonical(v: unknown): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(',')}}`;
}

/** Valeur actuelle d'une clé (`title`, `phase`, `state`, `fields.<clé>`). */
export function currentValue(item: ItemSnapshot, key: string): unknown {
  if (key === 'title') return item.title;
  if (key === 'phase') return item.phase;
  if (key === 'state') return item.state;
  if (key.startsWith('fields.')) return item.fields[key.slice('fields.'.length)] ?? null;
  return undefined;
}

/** Clés que l'auteur a lui-même fournies dans `items.update` (les champs calculés n'en font jamais partie). */
export function providedKeys(params: { title?: unknown; phase?: unknown; fields?: Record<string, unknown> | undefined }): string[] {
  const keys: string[] = [];
  if (params.title !== undefined) keys.push('title');
  if (params.phase !== undefined) keys.push('phase');
  for (const k of Object.keys(params.fields ?? {})) keys.push(`fields.${k}`);
  return keys;
}

export type UpdateAnalysis =
  /** Rejouée telle quelle réduite aux clés changées (révision actuelle) : fusion, ou simple réduction si à jour. */
  | { kind: 'apply'; params: Record<string, unknown>; merged: boolean }
  | { kind: 'conflict'; detail: ConflictDetail };

/**
 * `items.update` : l'opération est **réduite** aux clés fournies qui ont réellement changé (jamais une réécriture des
 * autres clés avec des valeurs lues avant) ; révision dépassée : fusion si aucune de ces clés n'a changé au point vers
 * une autre valeur, sinon conflit `same-field`. Objet supprimé au point : conflit `deleted-modified`.
 */
export function analyzeUpdate(
  params: { id: string; rev: number; title?: unknown; phase?: unknown; fields?: Record<string, unknown> | undefined },
  changes: readonly FieldChange[] | undefined,
  item: ItemSnapshot,
  concurrent?: boolean,
): UpdateAnalysis {
  const provided = providedKeys(params);
  const changed = changes ? changes.filter((c) => provided.includes(c.key)) : provided.map((key) => ({ key, before: undefined, after: undefined }));
  const reduced = (rev: number): Record<string, unknown> => {
    const out: Record<string, unknown> = { id: params.id, rev };
    const keys = new Set(changed.map((c) => c.key));
    if (keys.has('title')) out.title = params.title;
    if (keys.has('phase')) out.phase = params.phase;
    const fields: Record<string, unknown> = {};
    for (const k of Object.keys(params.fields ?? {})) if (keys.has(`fields.${k}`)) fields[k] = params.fields![k];
    if (Object.keys(fields).length) out.fields = fields;
    return out;
  };
  // Concurrence : base causale si connue (révisions locales et du point pouvant différer), sinon la révision.
  const stale = concurrent ?? item.rev !== params.rev;
  if (item.deleted) {
    return {
      kind: 'conflict',
      detail: { kind: 'deleted-modified', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: changed.map((c) => ({ key: c.key, base: c.before ?? null, mine: c.after ?? null, theirs: null })) },
    };
  }
  if (!stale) return { kind: 'apply', params: changes ? reduced(item.rev) : { ...params, rev: item.rev }, merged: false };
  // Sans changements connus (opération d'une version antérieure), aucune fusion sûre : conflit sur les clés fournies.
  if (!changes) {
    return {
      kind: 'conflict',
      detail: { kind: 'same-field', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: provided.map((key) => ({ key, base: null, mine: valueOfParam(params, key), theirs: currentValue(item, key) ?? null })) },
    };
  }
  const clashes = changed.filter((c) => {
    const theirs = currentValue(item, c.key);
    return !sameValue(theirs, c.before) && !sameValue(theirs, c.after);
  });
  if (clashes.length) {
    // Toute l'opération est présentée (revue MC10-K-2) : les clés en conflit **et** les autres clés changées par l'auteur
    // (celles-ci ne sont jamais perdues ni appliquées à moitié en silence ; l'arbitrage décide de l'ensemble).
    return {
      kind: 'conflict',
      detail: { kind: 'same-field', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: changed.map((c) => ({ key: c.key, base: c.before ?? null, mine: c.after ?? null, theirs: currentValue(item, c.key) ?? null })) },
    };
  }
  return { kind: 'apply', params: reduced(item.rev), merged: true };
}

function valueOfParam(params: { title?: unknown; phase?: unknown; fields?: Record<string, unknown> | undefined }, key: string): unknown {
  if (key === 'title') return params.title ?? null;
  if (key === 'phase') return params.phase ?? null;
  return params.fields?.[key.slice('fields.'.length)] ?? null;
}

/**
 * `items.transition` à révision dépassée : rejouée sur la révision actuelle si l'état de départ lu par l'auteur est
 * toujours l'état de l'objet ; sinon conflit `transition-invalid`. Objet supprimé : `deleted-modified`.
 */
export function analyzeTransition(params: { id: string; rev: number; to: string }, changes: readonly FieldChange[] | undefined, item: ItemSnapshot, concurrent?: boolean): UpdateAnalysis {
  const from = changes?.find((c) => c.key === 'state')?.before;
  const detail = (kind: ConflictDetail['kind']): UpdateAnalysis => ({
    kind: 'conflict',
    detail: { kind, entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: [{ key: 'state', base: from ?? null, mine: params.to, theirs: item.deleted ? null : item.state }] },
  });
  if (item.deleted) return detail('deleted-modified');
  if (!(concurrent ?? item.rev !== params.rev)) return { kind: 'apply', params: { ...params, rev: item.rev }, merged: false };
  if (from !== undefined && sameValue(from, item.state)) return { kind: 'apply', params: { ...params, rev: item.rev }, merged: true };
  return detail('transition-invalid');
}

/** `items.delete` d'un objet modifié depuis la lecture de l'auteur : conflit `deleted-modified` (jamais en silence). */
export function analyzeDelete(params: { id: string; rev: number }, item: ItemSnapshot, concurrent?: boolean): UpdateAnalysis {
  if (item.deleted || !(concurrent ?? item.rev !== params.rev)) return { kind: 'apply', params: { ...params, rev: item.rev }, merged: false };
  return { kind: 'conflict', detail: { kind: 'deleted-modified', entityKind: 'item', entityId: params.id, projectId: item.projectId, fields: [{ key: 'deleted', base: false, mine: true, theirs: false }] } };
}

/** Libellés présentés des sortes de conflits. */
export const CONFLICT_KIND_LABELS: Record<ConflictDetail['kind'], string> = {
  'same-field': 'même champ modifié sur deux postes',
  'deleted-modified': 'objet supprimé d’un côté, modifié de l’autre',
  'transition-invalid': 'changement de statut devenu impossible',
  reference: 'référence lisible différente au point',
  'project-code': 'code de projet déjà utilisé',
  'document-version': 'deux versions d’un même document',
  'right-removed': 'droit retiré pendant le travail hors ligne',
  'proposal-decision': 'décision d’une proposition différente au point',
};
