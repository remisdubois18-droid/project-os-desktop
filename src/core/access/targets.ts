/**
 * Cible d'un appel d'API et résolution de sa portée à partir des paramètres (chantier K, RC-03). Logique pure : les
 * recherches (objet, projet d'une entité) sont fournies par l'appelant (`TargetLookup`), le backend les fait en base.
 */
import type { FieldValues } from '../contracts/entities';

/** Règle de résolution de la cible d'une méthode (précision tenue par K). */
export type TargetRule =
  /** Méthode de l'espace (aucun projet). */
  | { kind: 'workspace' }
  /** Paramètre = identifiant de projet (obligatoire) ; `typeParam` : clé de type (ou liste d'une seule clé). */
  | { kind: 'project'; param: string; typeParam?: string }
  /** Projet si le paramètre est présent, sinon l'espace. */
  | { kind: 'optionalProject'; param: string }
  /** Paramètre = identifiant d'un objet du noyau : projet, type, valeurs (pour une règle). */
  | { kind: 'item'; param: string }
  /** Création d'un objet : projet, type et valeurs fournies (la règle porte sur l'objet à créer). */
  | { kind: 'newItem'; project: string; type: string; title?: string; fields?: string }
  /** Paramètre = identifiant d'une entité quelconque : objet du noyau, sinon projet d'après l'historique. */
  | { kind: 'entity'; param: string }
  /** Première règle qui s'applique (paramètre présent). */
  | { kind: 'firstOf'; rules: TargetRule[] };

/** Objet visé, tel que lu pour évaluer une règle. */
export interface TargetSubject {
  title: string;
  state: string | null;
  fields: FieldValues;
}

/** Cible résolue d'un appel. `projectId` nul : cible de l'espace. */
export interface CallTarget {
  projectId: string | null;
  typeKey?: string | undefined;
  objectId?: string | undefined;
  subject?: TargetSubject | undefined;
  /** Identifiant fourni mais introuvable : la cible reste l'espace (seule une permission sur l'espace s'applique). */
  unresolved?: string | undefined;
}

export interface TargetLookup {
  /** Objet du noyau (table des objets), ou `null`. */
  item(id: string): { projectId: string; typeKey: string; subject: TargetSubject } | null;
  /** Vrai si l'identifiant est celui d'un projet. */
  isProject(id: string): boolean;
  /** Projet d'une entité d'après l'historique (premier événement rattaché à un projet), ou `null`. */
  projectOfEntity(id: string): string | null;
}

export const WORKSPACE_TARGET: CallTarget = { projectId: null };

/** Valeur d'un chemin pointé (`payload.title`) dans des paramètres. */
export function paramAt(params: unknown, path: string): unknown {
  let v: unknown = params;
  for (const k of path.split('.')) {
    if (v === null || typeof v !== 'object') return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  return v;
}

function has(params: unknown, rule: TargetRule): boolean {
  switch (rule.kind) {
    case 'workspace':
      return true;
    case 'project':
    case 'optionalProject':
    case 'item':
    case 'entity':
      return typeof paramAt(params, rule.param) === 'string';
    case 'newItem':
      return typeof paramAt(params, rule.project) === 'string';
    case 'firstOf':
      return rule.rules.some((r) => has(params, r));
  }
}

function typeOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string') return value[0];
  return undefined;
}

/** Résout la cible d'un appel. Jamais d'exception : un identifiant inconnu donne une cible d'espace marquée. */
export function resolveTarget(rule: TargetRule, params: unknown, lookup: TargetLookup): CallTarget {
  switch (rule.kind) {
    case 'workspace':
      return WORKSPACE_TARGET;
    case 'project':
    case 'optionalProject': {
      const id = paramAt(params, rule.param);
      if (typeof id !== 'string') return WORKSPACE_TARGET;
      if (!lookup.isProject(id)) return { projectId: null, unresolved: id };
      const typeKey = rule.kind === 'project' && rule.typeParam ? typeOf(paramAt(params, rule.typeParam)) : undefined;
      return typeKey ? { projectId: id, typeKey } : { projectId: id };
    }
    case 'item':
    case 'entity': {
      const id = paramAt(params, rule.param);
      if (typeof id !== 'string') return WORKSPACE_TARGET;
      const item = lookup.item(id);
      if (item) return { projectId: item.projectId, typeKey: item.typeKey, objectId: id, subject: item.subject };
      if (rule.kind === 'entity') {
        if (lookup.isProject(id)) return { projectId: id, objectId: id };
        const projectId = lookup.projectOfEntity(id);
        if (projectId) return { projectId, objectId: id };
      }
      return { projectId: null, objectId: id, unresolved: id };
    }
    case 'newItem': {
      const id = paramAt(params, rule.project);
      if (typeof id !== 'string') return WORKSPACE_TARGET;
      if (!lookup.isProject(id)) return { projectId: null, unresolved: id };
      const typeKey = typeOf(paramAt(params, rule.type));
      const title = rule.title ? paramAt(params, rule.title) : undefined;
      const fields = rule.fields ? paramAt(params, rule.fields) : undefined;
      return {
        projectId: id,
        typeKey,
        subject: {
          title: typeof title === 'string' ? title : '',
          state: null,
          fields: fields && typeof fields === 'object' && !Array.isArray(fields) ? (fields as FieldValues) : {},
        },
      };
    }
    case 'firstOf': {
      const first = rule.rules.find((r) => has(params, r));
      return first ? resolveTarget(first, params, lookup) : WORKSPACE_TARGET;
    }
  }
}

/** Texte lisible d'une règle de résolution (catalogue). */
export function targetRuleText(rule: TargetRule): string {
  switch (rule.kind) {
    case 'workspace':
      return 'espace';
    case 'project':
      return `projet (${rule.param}${rule.typeParam ? `, type ${rule.typeParam}` : ''})`;
    case 'optionalProject':
      return `projet (${rule.param}) ou espace`;
    case 'item':
      return `objet (${rule.param}) et son projet`;
    case 'newItem':
      return `projet (${rule.project}) et type (${rule.type}) de l’objet créé`;
    case 'entity':
      return `élément (${rule.param}) et son projet`;
    case 'firstOf':
      return rule.rules.map(targetRuleText).join(' ou ');
  }
}
