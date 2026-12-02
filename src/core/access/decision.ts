/**
 * Décision d'accès (chantier K, R-21) : refus par défaut ; permissions effectives = union des attributions du compte ;
 * portée effective = intersection de la portée de l'attribution (espace ou projet) et de celle de la permission
 * (espace, projet, type d'objet, objet) ; règle explicite facultative évaluée sur l'objet visé. Chaque décision dit
 * **pourquoi** (attribution, rôle, permission) ou ce qui manque. Logique pure et déterministe.
 *
 * Ce modèle de portée est unique dans le produit : le chantier N le reprend pour l'octroi des permissions
 * d'extension par rôles (lot X3) au lieu d'en concevoir un second (revue NOUVEAU-KLMN-5).
 */
import type {
  AccessAccount,
  AccessAssignment,
  AccessGrantReason,
  AccessPermission,
  AccessRole,
  AccessScope,
  AssignmentScope,
  CapabilitySelector,
  EffectiveCapability,
} from '../contracts/api/access';
import type { Condition } from '../contracts/method';
import { evaluateCondition } from '../domain/conditions';
import { DEFAULT_GROUP, NATURE_LABELS, groupLabel, type CapabilityRule } from './catalog';
import { MANAGER_READ_PERMISSIONS, MANAGER_READ_ROLE_ID, MANAGER_READ_ROLE_NAME, profileOfRole, type DerivedRead, type ProfileGrant } from './sharing';
import type { CallTarget } from './targets';

/** Valeur de règle qui désigne le compte courant (son nom, tel qu'utilisé dans les champs « personne »). */
export const ME = '@moi';

/** Portée effective d'une permission dans une attribution. `null` : l'intersection est vide. */
export type EffectiveScope =
  | { kind: 'workspace' }
  | { kind: 'project'; projectId: string }
  | { kind: 'type'; typeKey: string; projectId?: string | undefined }
  | { kind: 'object'; objectId: string; projectId?: string | undefined };

export function intersectScope(assignment: AssignmentScope, permission: AccessScope): EffectiveScope | null {
  if (assignment.kind === 'workspace') return permission;
  const p = assignment.projectId;
  switch (permission.kind) {
    case 'workspace':
      return { kind: 'project', projectId: p };
    case 'project':
      return permission.projectId === p ? { kind: 'project', projectId: p } : null;
    case 'type':
      return permission.projectId && permission.projectId !== p ? null : { kind: 'type', typeKey: permission.typeKey, projectId: p };
    case 'object':
      return { kind: 'object', objectId: permission.objectId, projectId: p };
  }
}

/** Vrai si la portée effective couvre la cible. */
export function scopeCovers(scope: EffectiveScope, target: CallTarget): boolean {
  switch (scope.kind) {
    case 'workspace':
      return true;
    case 'project':
      return target.projectId === scope.projectId;
    case 'type':
      return target.typeKey !== undefined && target.typeKey === scope.typeKey && target.projectId !== null && (!scope.projectId || target.projectId === scope.projectId);
    case 'object':
      return target.objectId !== undefined && target.objectId === scope.objectId && (!scope.projectId || target.projectId === scope.projectId);
  }
}

/** Capacités dont la règle suit le droit (`equivalentTo` : une capacité ou une liste). */
function equivalentMethods(rule: CapabilityRule): readonly string[] {
  return rule.equivalentTo === undefined ? [] : typeof rule.equivalentTo === 'string' ? [rule.equivalentTo] : rule.equivalentTo;
}

export function selectorCovers(selector: CapabilitySelector, rule: CapabilityRule): boolean {
  switch (selector.kind) {
    case 'all':
      return true;
    case 'capability':
      return selector.method === rule.method || equivalentMethods(rule).includes(selector.method);
    case 'group':
      // Le groupe `default` désigne les méthodes sous la règle par défaut ; un autre groupe, seulement des méthodes précisées.
      if (selector.group === DEFAULT_GROUP) return rule.status === 'default' && (!selector.nature || selector.nature === rule.nature);
      return rule.status !== 'default' && rule.group === selector.group && (!selector.nature || selector.nature === rule.nature);
    case 'nature':
      return rule.status !== 'default' && rule.nature === selector.nature;
  }
}

/** Remplace `@moi` par le nom du compte dans une règle. */
export function bindMe(cond: Condition, me: string): Condition {
  switch (cond.op) {
    case 'all':
    case 'any':
      return { ...cond, conditions: cond.conditions.map((c) => bindMe(c, me)) };
    case 'not':
      return { ...cond, condition: bindMe(cond.condition, me) };
    case 'in':
      return { ...cond, values: cond.values.map((v) => (v === ME ? me : v)) };
    case 'filled':
      return cond;
    default:
      return 'value' in cond && cond.value === ME ? { ...cond, value: me } : cond;
  }
}

/** Libellés des projets pour les explications. */
export type ProjectNames = (projectId: string) => string;

export function scopeText(scope: EffectiveScope | AccessScope | AssignmentScope, projectName: ProjectNames): string {
  switch (scope.kind) {
    case 'workspace':
      return 'tout l’espace';
    case 'project':
      return `le projet « ${projectName(scope.projectId)} »`;
    case 'type':
      return `les objets de type « ${scope.typeKey} »${scope.projectId ? ` du projet « ${projectName(scope.projectId)} »` : ''}`;
    case 'object':
      return `l’objet ${scope.objectId}${'projectId' in scope && scope.projectId ? ` du projet « ${projectName(scope.projectId)} »` : ''}`;
  }
}

export function selectorText(selector: CapabilitySelector, labelOf: (method: string) => string): string {
  switch (selector.kind) {
    case 'all':
      return 'toutes les capacités';
    case 'capability':
      return `« ${labelOf(selector.method)} » (${selector.method})`;
    case 'group':
      return `groupe « ${groupLabel(selector.group)} »${selector.nature ? ` (${NATURE_LABELS[selector.nature]})` : ''}`;
    case 'nature':
      // Élision devant une voyelle (revue MC36-P-6) : « d'écriture », « d'administration », « de lecture ».
      return `toutes les capacités ${/^[aeéèêiou]/i.test(NATURE_LABELS[selector.nature]) ? 'd’' : 'de '}${NATURE_LABELS[selector.nature]}`;
  }
}

/** Texte lisible d'une permission (journal, écrans). */
export function permissionText(p: AccessPermission, labelOf: (method: string) => string, projectName: ProjectNames): string {
  return `${selectorText(p.grant, labelOf)} — ${scopeText(p.scope, projectName)}${p.rule ? ` — si ${ruleText(p.rule)}` : ''}`;
}

export function ruleText(rule: Condition | null | undefined): string | null {
  if (!rule) return null;
  return JSON.stringify(rule);
}

/** Données d'accès de l'espace, pour une décision. */
export interface AccessState {
  accounts: AccessAccount[];
  roles: AccessRole[];
  assignments: AccessAssignment[];
  /**
   * Lectures dérivées du responsable (N+1, P1b) : calculées par l'appelant à partir des comptes et des attributions
   * (`derivedReads`), jamais enregistrées. Lecture seule : uniquement les permissions du rôle Lecture, sur un projet.
   */
  derivedReads?: readonly DerivedRead[] | undefined;
  /**
   * Droits calculés des profils (droits simples, S3a-1a) : calculés par l'appelant (`profileGrants`), jamais enregistrés.
   * **Absent** (tout état construit avant S3a-1b) : chaque lecteur lit les `permissions` enregistrées de chaque rôle, rôles
   * système compris, comme avant les profils. **Présent** : les `permissions` d'un rôle qui porte un profil et celles de
   * `systeme-lecture`, `systeme-modification`, `systeme-suppression` ne sont **jamais lues** (`profileOfRole`) ; leurs
   * droits sont ceux de ce champ. Rôles d'avant et « Partage : Propriétaire » : lus dans leur ligne, dans les deux cas.
   */
  profileGrants?: readonly ProfileGrant[] | undefined;
}

export interface Grant extends AccessGrantReason {
  scope: EffectiveScope;
  rule: Condition | null;
}

/** Toutes les permissions du compte qui couvrent la capacité, avec leur portée effective (ignore la cible). */
export function grantsFor(state: AccessState, accountId: string, rule: CapabilityRule, projectName: ProjectNames): Grant[] {
  const roles = new Map(state.roles.map((r) => [r.id, r]));
  const out: Grant[] = [];
  const computed = state.profileGrants;
  for (const asg of state.assignments) {
    if (asg.accountId !== accountId) continue;
    const role = roles.get(asg.roleId);
    if (!role) continue;
    // Champ présent : un rôle à profil (ou système à profil de base) n'est jamais lu dans sa ligne.
    if (computed !== undefined && profileOfRole(role) !== undefined) continue;
    role.permissions.forEach((perm: AccessPermission, index) => {
      if (!selectorCovers(perm.grant, rule)) return;
      const scope = intersectScope(asg.scope, perm.scope);
      if (!scope) return;
      out.push({
        assignmentId: asg.id,
        roleId: role.id,
        roleName: role.name,
        permissionIndex: index,
        scope,
        scopeText: scopeText(scope, projectName),
        rule: perm.rule ?? null,
        ruleText: ruleText(perm.rule),
      });
    });
  }
  for (const g of computed ?? []) {
    if (g.accountId !== accountId) continue;
    const held: AssignmentScope = g.projectId === null ? { kind: 'workspace' } : { kind: 'project', projectId: g.projectId };
    g.permissions.forEach((perm, index) => {
      if (!selectorCovers(perm.grant, rule)) return;
      const scope = intersectScope(held, perm.scope);
      if (!scope) return;
      out.push({
        assignmentId: g.assignmentId,
        roleId: g.roleId,
        roleName: g.roleName,
        permissionIndex: index,
        scope,
        scopeText: scopeText(scope, projectName),
        rule: perm.rule ?? null,
        ruleText: ruleText(perm.rule),
      });
    });
  }
  for (const d of state.derivedReads ?? []) {
    if (d.accountId !== accountId) continue;
    // Née de profils : seulement les lectures qu'elle porte ; sinon tout `MANAGER_READ_PERMISSIONS`, comme avant.
    (d.permissions ?? MANAGER_READ_PERMISSIONS).forEach((perm, index) => {
      if (!selectorCovers(perm.grant, rule)) return;
      const scope = intersectScope({ kind: 'project', projectId: d.projectId }, perm.scope);
      if (!scope) return;
      out.push({
        assignmentId: `${MANAGER_READ_ROLE_ID}:${d.viaAccountId}:${d.projectId}`,
        roleId: MANAGER_READ_ROLE_ID,
        roleName: MANAGER_READ_ROLE_NAME,
        permissionIndex: index,
        scope,
        scopeText: scopeText(scope, projectName),
        rule: null,
        ruleText: null,
      });
    });
  }
  return out;
}

export type DecisionOutcome = 'always' | 'individual' | 'granted' | 'denied';

export interface Decision {
  allowed: boolean;
  outcome: DecisionOutcome;
  /** Attributions qui accordent (au moins une si accordé). */
  reasons: AccessGrantReason[];
  /** Explication en français, affichée telle quelle en cas de refus. */
  message: string;
}

export interface DecideInput {
  rule: CapabilityRule;
  target: CallTarget;
  /** Compte courant (mode équipe) ; `null` : aucun compte choisi sur ce poste. */
  account: { id: string; name: string; active: boolean } | null;
  state: AccessState;
  projectName: ProjectNames;
}

function targetText(target: CallTarget, projectName: ProjectNames): string {
  if (target.projectId === null) {
    if (target.incoherent) return 'l’espace (données incohérentes : seule une permission sur tout l’espace s’applique)';
    return target.unresolved ? 'l’espace (élément introuvable : seule une permission sur tout l’espace s’applique)' : 'l’espace';
  }
  return `le projet « ${projectName(target.projectId)} »${target.typeKey ? ` (type « ${target.typeKey} »)` : ''}`;
}

/** Décision pour un appel, en mode équipe. */
export function decide(input: DecideInput): Decision {
  const { rule, target, account, state, projectName } = input;
  const what = `« ${rule.label} » (${rule.method})`;
  if (rule.status === 'always') return { allowed: true, outcome: 'always', reasons: [], message: `${what} est toujours permise : ${rule.always}` };
  if (!account) {
    return {
      allowed: false,
      outcome: 'denied',
      reasons: [],
      message: `Opération refusée : aucun compte n’est choisi sur ce poste pour cet espace d’équipe. Choisissez votre compte dans « Membres et rôles ».`,
    };
  }
  if (!account.active) {
    return { allowed: false, outcome: 'denied', reasons: [], message: `Opération refusée : le compte « ${account.name} » est désactivé.` };
  }
  const grants = grantsFor(state, account.id, rule, projectName);
  const covering = grants.filter((g) => scopeCovers(g.scope, target));
  const failedRules: string[] = [];
  const accepted: Grant[] = [];
  for (const g of covering) {
    if (!g.rule) {
      accepted.push(g);
      continue;
    }
    if (!target.subject) {
      failedRules.push(`la règle du rôle « ${g.roleName} » porte sur un objet, et cette opération n’en vise aucun`);
      continue;
    }
    const res = evaluateCondition(bindMe(g.rule, account.name), target.subject);
    if (res.ok) accepted.push(g);
    else failedRules.push(`règle du rôle « ${g.roleName} » non remplie : ${res.reasons.join(' ; ')}`);
  }
  // Liste de l'espace utile à tous : accordée par une permission sur n'importe quelle portée.
  if (accepted.length === 0 && rule.anyScope && target.projectId === null && !target.unresolved && grants.length > 0) accepted.push(...grants.filter((g) => !g.rule));
  // Tout compte actif crée ses projets et lit les listes de l'espace (P1a, RC-16) : aucune attribution n'est exigée.
  if (accepted.length === 0 && rule.anyAccount && target.projectId === null && !target.unresolved) {
    return {
      allowed: true,
      outcome: 'granted',
      reasons: [],
      message: `${what} accordée à « ${account.name} » : permise à tout compte actif de l’équipe.`,
    };
  }
  if (accepted.length > 0) {
    return {
      allowed: true,
      outcome: 'granted',
      reasons: accepted.map(strip),
      message: `${what} accordée à « ${account.name} » par ${accepted.map((g) => `le rôle « ${g.roleName} » (${g.scopeText})`).join(', ')}.`,
    };
  }
  let why: string;
  if (failedRules.length > 0) why = failedRules.join(' ; ');
  else if (grants.length > 0) why = `accordée seulement sur ${[...new Set(grants.map((g) => g.scopeText))].join(', ')}`;
  else why = 'aucun rôle attribué à ce compte ne l’accorde';
  return {
    allowed: false,
    outcome: 'denied',
    reasons: [],
    message: `Opération refusée : le compte « ${account.name} » n’a pas la permission « ${rule.label} » sur ${targetText(target, projectName)} — ${why}. Demandez-la à une personne qui gère les droits de l’espace.`,
  };
}

function strip(g: Grant): AccessGrantReason {
  return { assignmentId: g.assignmentId, roleId: g.roleId, roleName: g.roleName, permissionIndex: g.permissionIndex, scopeText: g.scopeText, ruleText: g.ruleText };
}

/**
 * Aperçu des permissions effectives d'un compte (sans objet précis) : pour l'espace, ou pour un projet. Une permission
 * à règle est montrée comme accordée « sous condition » (partielle) : elle dépend de l'objet visé.
 */
export function effectiveCapability(input: Omit<DecideInput, 'target'> & { projectId: string | null }): EffectiveCapability {
  const { rule, account, state, projectName, projectId } = input;
  const base = { method: rule.method, label: rule.label, nature: rule.nature, group: rule.group, status: rule.status };
  if (rule.status === 'always') return { ...base, decision: 'always', reasons: [], explanation: `Toujours permise : ${rule.always}` };
  if (!account || !account.active) return { ...base, decision: 'denied', reasons: [], explanation: account ? 'Compte désactivé.' : 'Aucun compte.' };
  const grants = grantsFor(state, account.id, rule, projectName);
  const target: CallTarget = { projectId };
  const full = grants.filter((g) => !g.rule && (scopeCovers(g.scope, target) || (rule.anyScope && projectId === null)));
  if (full.length > 0) {
    return { ...base, decision: 'granted', reasons: full.map(strip), explanation: `Accordée par ${full.map((g) => `le rôle « ${g.roleName} » (${g.scopeText})`).join(', ')}.` };
  }
  if (rule.anyAccount && projectId === null) {
    return { ...base, decision: 'granted', reasons: [], explanation: 'Permise à tout compte actif de l’équipe.' };
  }
  if (grants.length > 0) {
    const where = grants.map((g) => `${g.scopeText}${g.rule ? ' sous condition' : ''} (rôle « ${g.roleName} »)`);
    return { ...base, decision: 'partial', reasons: grants.map(strip), explanation: `Accordée seulement pour ${[...new Set(where)].join(', ')}.` };
  }
  return {
    ...base,
    decision: 'denied',
    reasons: [],
    explanation: rule.status === 'default' ? 'Refusée : méthode sans précision, accordée seulement par une permission explicite (son nom, le groupe « sans précision » ou toutes les capacités).' : 'Refusée : aucun rôle attribué ne l’accorde.',
  };
}
