/**
 * Cible d'un appel d'API et résolution de sa portée à partir des paramètres (chantier K, RC-03). Logique pure : les
 * recherches (objet, projet d'une entité) sont fournies par l'appelant (`TargetLookup`), le backend les fait en base.
 */
import type { FieldValues } from '../contracts/entities';
import { UUID_PATTERN } from '../domain/ids';

/** Règle de résolution de la cible d'une méthode (précision tenue par K). */
export type TargetRule =
  /** Méthode de l'espace (aucun projet). */
  | { kind: 'workspace' }
  /** Paramètre = identifiant de projet (obligatoire) ; `typeParam` : clé de type (ou liste d'une seule clé). */
  | { kind: 'project'; param: string; typeParam?: string }
  /**
   * Projet si le paramètre est présent, sinon l'espace. `workspaceWhen` : l'espace quand un autre paramètre a cette
   * valeur, même si le projet est fourni (panneaux de l'accueil, revue LK4-2 : le module ignore alors le projet).
   */
  | { kind: 'optionalProject'; param: string; workspaceWhen?: { param: string; value: string } }
  /** Paramètre = identifiant d'un objet du noyau : projet, type, valeurs (pour une règle). */
  | { kind: 'item'; param: string }
  /** Création d'un objet : projet, type et valeurs fournies (la règle porte sur l'objet à créer). */
  | { kind: 'newItem'; project: string; type: string; title?: string; fields?: string }
  /** Paramètre = identifiant d'une entité quelconque : objet du noyau, sinon projet d'après l'historique. */
  | { kind: 'entity'; param: string }
  /**
   * Identifiant d'une entité tenue par un module (enregistrement, transcription ; décision M2R2-K-3) : la cible est
   * d'abord demandée au module (crochet `resolveAccessTarget`, qui rend par exemple la réunion), puis à l'historique
   * comme pour `entity`. Une permission limitée à l'objet ou au type rendu par le module couvre ainsi l'entité.
   */
  | { kind: 'moduleEntity'; param: string }
  /**
   * Identifiant d'une proposition (P36-2) : modification ou transition → l'objet visé ; création → l'objet à créer
   * (projet, type, valeurs proposées) ; proposition inconnue → comme `entity`.
   */
  | { kind: 'proposal'; param: string }
  /** Première règle qui s'applique (paramètre présent). */
  | { kind: 'firstOf'; rules: TargetRule[] }
  /**
   * Chemin d'un fichier (revue R1-K-3) : rendu relatif au dossier réel de l'espace par `lookup.relativeFile`. Les
   * fichiers gérés sont rangés par identifiant (`files/documents/<objet>/…`, `files/meetings/<réunion>/…`,
   * `files/imports/<lot>/…`) : le premier segment en forme d'identifiant (comparé sans casse) donne la cible (objet,
   * projet, entité rattachée à un projet ; entité connue hors projet → espace). Refus prudent (cible non résolue) : hors
   * de `files/`, segment `..`, identifiant inconnu, aucun identifiant. Hors de l'espace : `outside` (`workspace` pour un
   * fichier de l'utilisateur à examiner, `unresolved` sinon).
   */
  | { kind: 'path'; param: string; outside: 'workspace' | 'unresolved' };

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
  /** Réponse du module contradictoire (M2R3-K-2) : cible prudente, motif « données incohérentes ». */
  incoherent?: boolean | undefined;
}

export interface TargetLookup {
  /** Objet du noyau (table des objets), ou `null`. */
  item(id: string): { projectId: string; typeKey: string; subject: TargetSubject } | null;
  /** Vrai si l'identifiant est celui d'un projet. */
  isProject(id: string): boolean;
  /** Projet d'une entité d'après l'historique (premier événement rattaché à un projet), ou `null`. */
  projectOfEntity(id: string): string | null;
  /**
   * Cible fournie par le module qui connaît l'identifiant (crochet `resolveAccessTarget`, demande K-3), consultée
   * avant la règle prudente quand la résolution ordinaire n'aboutit pas ; `undefined` si aucun module ne la connaît.
   */
  moduleTarget?(method: string, params: unknown): { projectId: string | null; objectId?: string | undefined } | undefined;
  /**
   * Chemin relatif (séparateur `/`) au dossier réel de l'espace, après résolution des liens et de `..` ; `null` si le
   * fichier est hors de l'espace. Sans cette recherche, un chemin est traité comme non résolu (prudent).
   */
  relativeFile?(path: string): string | null;
  /** Vrai si l'identifiant figure dans l'historique (entité connue, éventuellement hors projet). */
  knownEntity?(id: string): boolean;
  /** Proposition (table du noyau, lecture seule) : nature, objet visé, type et valeurs proposées. */
  proposal?(id: string): { projectId: string; kind: 'create' | 'update' | 'transition'; targetItemId: string | null; targetTypeKey: string; title: string; fields: FieldValues } | null;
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
    case 'moduleEntity':
    case 'proposal':
      return typeof paramAt(params, rule.param) === 'string';
    case 'newItem':
      return typeof paramAt(params, rule.project) === 'string';
    case 'firstOf':
      return rule.rules.some((r) => has(params, r));
    case 'path':
      return typeof paramAt(params, rule.param) === 'string';
  }
}

function itemTarget(id: string, lookup: TargetLookup): CallTarget | null {
  const item = lookup.item(id);
  return item ? { projectId: item.projectId, typeKey: item.typeKey, objectId: id, subject: item.subject } : null;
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
      if (rule.kind === 'optionalProject' && rule.workspaceWhen && paramAt(params, rule.workspaceWhen.param) === rule.workspaceWhen.value) return WORKSPACE_TARGET;
      const id = paramAt(params, rule.param);
      if (typeof id !== 'string') return WORKSPACE_TARGET;
      if (!lookup.isProject(id)) return { projectId: null, unresolved: id };
      const typeKey = rule.kind === 'project' && rule.typeParam ? typeOf(paramAt(params, rule.typeParam)) : undefined;
      return typeKey ? { projectId: id, typeKey } : { projectId: id };
    }
    case 'item':
    case 'entity':
    case 'moduleEntity': {
      const id = paramAt(params, rule.param);
      if (typeof id !== 'string') return WORKSPACE_TARGET;
      const item = lookup.item(id);
      if (item) return { projectId: item.projectId, typeKey: item.typeKey, objectId: id, subject: item.subject };
      if (rule.kind !== 'item') {
        if (lookup.isProject(id)) return { projectId: id, objectId: id };
        const projectId = lookup.projectOfEntity(id);
        if (projectId) return { projectId, objectId: id };
      }
      return { projectId: null, objectId: id, unresolved: id };
    }
    case 'proposal': {
      const id = paramAt(params, rule.param);
      if (typeof id !== 'string') return WORKSPACE_TARGET;
      const p = lookup.proposal?.(id);
      if (!p) return resolveTarget({ kind: 'entity', param: rule.param }, params, lookup);
      if (p.kind !== 'create' && p.targetItemId) {
        const target = itemTarget(p.targetItemId, lookup);
        if (target && target.projectId === p.projectId) return target;
        return { projectId: p.projectId, objectId: p.targetItemId };
      }
      return { projectId: p.projectId, typeKey: p.targetTypeKey, subject: { title: p.title, state: null, fields: p.fields } };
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
    case 'path': {
      const path = paramAt(params, rule.param);
      if (typeof path !== 'string') return WORKSPACE_TARGET;
      const prudent: CallTarget = { projectId: null, unresolved: path };
      const rel = lookup.relativeFile ? lookup.relativeFile(path) : undefined;
      if (rel === undefined) return prudent;
      if (rel === null) return rule.outside === 'workspace' ? WORKSPACE_TARGET : prudent;
      const segments = rel.split('/');
      if (segments[0] !== 'files' || segments.some((x) => x === '..' || x === '.')) return prudent;
      for (const raw of segments.slice(1)) {
        const segment = raw.toLowerCase();
        if (!UUID_PATTERN.test(segment)) continue;
        const item = itemTarget(segment, lookup);
        if (item) return item;
        if (lookup.isProject(segment)) return { projectId: segment, objectId: segment };
        const projectId = lookup.projectOfEntity(segment);
        if (projectId) return { projectId, objectId: segment };
        return lookup.knownEntity?.(segment) ? WORKSPACE_TARGET : prudent;
      }
      return prudent;
    }
  }
}

/**
 * Cible d'un appel : résolution ordinaire, puis, si un identifiant reste introuvable, le module qui le connaît
 * (`moduleTarget`) ; sinon la règle prudente (cible « espace », seule une permission sur tout l'espace s'applique).
 */
export function resolveCallTarget(rule: TargetRule, method: string, params: unknown, lookup: TargetLookup): CallTarget {
  // Entité tenue par un module : le module d'abord (M2R2-K-3), l'historique ensuite.
  // Seul le paramètre de la règle est transmis : un autre identifiant ajouté à l'appel ne choisit pas la cible.
  const id = rule.kind === 'moduleEntity' ? paramAt(params, rule.param) : undefined;
  if (rule.kind === 'moduleEntity' && typeof id === 'string') {
    const first = fromModule(method, { [rule.param]: id }, lookup);
    if (first) return first;
  }
  const target = resolveTarget(rule, params, lookup);
  if (!target.unresolved) return target;
  return fromModule(method, params, lookup) ?? target;
}

/**
 * Cible rendue par le module qui connaît l'identifiant, ou `null` (aucun module, projet inconnu). Si l'objet rendu est
 * connu et appartient à un autre projet que celui du module, la réponse se contredit : cible prudente (tout l'espace ;
 * décision M2R3-K-2, défense en profondeur).
 */
function fromModule(method: string, params: unknown, lookup: TargetLookup): CallTarget | null {
  const found = lookup.moduleTarget?.(method, params);
  if (!found) return null;
  if (found.projectId === null) return WORKSPACE_TARGET;
  if (!lookup.isProject(found.projectId)) return null;
  const item = found.objectId ? itemTarget(found.objectId, lookup) : null;
  if (item && item.projectId !== found.projectId) return { projectId: null, unresolved: found.objectId, incoherent: true };
  if (item) return item;
  return found.objectId ? { projectId: found.projectId, objectId: found.objectId } : { projectId: found.projectId };
}

/** Texte lisible d'une règle de résolution (catalogue). */
export function targetRuleText(rule: TargetRule): string {
  switch (rule.kind) {
    case 'workspace':
      return 'espace';
    case 'project':
      return `projet (${rule.param}${rule.typeParam ? `, type ${rule.typeParam}` : ''})`;
    case 'optionalProject':
      return rule.workspaceWhen ? `projet (${rule.param}) ou espace (toujours l’espace si ${rule.workspaceWhen.param} = ${rule.workspaceWhen.value})` : `projet (${rule.param}) ou espace`;
    case 'item':
      return `objet (${rule.param}) et son projet`;
    case 'newItem':
      return `projet (${rule.project}) et type (${rule.type}) de l’objet créé`;
    case 'entity':
      return `élément (${rule.param}) et son projet`;
    case 'moduleEntity':
      return `élément (${rule.param}) : objet rattaché selon son module (réunion), sinon son projet`;
    case 'proposal':
      return `proposition (${rule.param}) : objet visé (modification, transition) ou objet à créer (création) et son projet`;
    case 'firstOf':
      return rule.rules.map(targetRuleText).join(' ou ');
    case 'path':
      return `fichier (${rule.param}) : projet de l’élément dont il dépend ; élément connu hors projet (modèle de document) : espace, accordé par une lecture sur n’importe quelle portée ; fichier de l’espace sans élément connu : lecture sur tout l’espace${rule.outside === 'workspace' ? ' ; fichier hors de l’espace : espace, accordé par une lecture sur n’importe quelle portée' : ' ; fichier hors de l’espace : refus prudent'}`;
  }
}
