/**
 * Pas d'élévation de privilèges (relance 1 du chantier K, revue du moment C, essais E1 et E2) : un compte n'accorde,
 * ne modifie ou ne retire que des permissions qu'il **détient lui-même**, sur la même portée ou une portée plus
 * étroite. « Toutes les capacités » (donc le rôle administrateur) ne s'accorde que par un compte qui la détient sur tout
 * l'espace, sans règle. Principe général de sécurité (moindre privilège), pas une règle d'organisation. Logique pure.
 */
import type { AccessPermission, AccessScope, CapabilitySelector } from '../contracts/api/access';
import type { Condition } from '../contracts/method';
import type { CapabilityRule } from './catalog';
import { intersectScope, scopeText, selectorCovers, selectorText, type AccessState, type EffectiveScope, type ProjectNames } from './decision';
import { MANAGER_READ_PERMISSIONS, profileOfRole } from './sharing';
import type { TargetLookup } from './targets';
import { plural } from '../domain/text';

/** Permission telle qu'elle s'appliquerait (portée effective, après l'éventuelle attribution). */
export interface GrantedPermission {
  grant: CapabilitySelector;
  scope: EffectiveScope;
  rule: Condition | null;
}

interface Held extends GrantedPermission {}

/** Permissions effectives détenues par un compte (union de ses attributions). */
export function heldPermissions(state: AccessState, accountId: string): Held[] {
  const roles = new Map(state.roles.map((r) => [r.id, r]));
  const out: Held[] = [];
  const computed = state.profileGrants;
  for (const asg of state.assignments) {
    if (asg.accountId !== accountId) continue;
    const role = roles.get(asg.roleId);
    // Champ `profileGrants` présent (S3a-1a) : un rôle à profil (ou système à profil de base) n'est jamais lu dans sa ligne.
    if (!role || (computed !== undefined && profileOfRole(role) !== undefined)) continue;
    for (const p of role.permissions) {
      const scope = intersectScope(asg.scope, p.scope);
      if (scope) out.push({ grant: p.grant, scope, rule: p.rule ?? null });
    }
  }
  for (const g of computed ?? []) {
    if (g.accountId !== accountId) continue;
    for (const p of g.permissions) {
      const scope = intersectScope(g.projectId === null ? { kind: 'workspace' } : { kind: 'project', projectId: g.projectId }, p.scope);
      if (scope) out.push({ grant: p.grant, scope, rule: p.rule ?? null });
    }
  }
  for (const d of state.derivedReads ?? []) {
    if (d.accountId !== accountId) continue;
    // Née de profils : seulement les lectures qu'elle porte ; sinon tout `MANAGER_READ_PERMISSIONS`, comme avant.
    for (const p of d.permissions ?? MANAGER_READ_PERMISSIONS) {
      const scope = intersectScope({ kind: 'project', projectId: d.projectId }, p.scope);
      if (scope) out.push({ grant: p.grant, scope, rule: p.rule ?? null });
    }
  }
  return out;
}

/** Vrai si la portée `outer` contient la portée `inner` (même portée ou plus étroite). */
export function scopeContains(outer: EffectiveScope, inner: EffectiveScope, lookup: Pick<TargetLookup, 'item'>): boolean {
  if (outer.kind === 'workspace') return true;
  const innerProject = inner.kind === 'workspace' ? null : inner.kind === 'project' ? inner.projectId : inner.projectId ?? (inner.kind === 'object' ? lookup.item(inner.objectId)?.projectId : undefined) ?? null;
  switch (outer.kind) {
    case 'project':
      return innerProject === outer.projectId;
    case 'type': {
      if (outer.projectId && innerProject !== outer.projectId) return false;
      if (inner.kind === 'type') return inner.typeKey === outer.typeKey && (!outer.projectId || inner.projectId === outer.projectId);
      if (inner.kind === 'object') return lookup.item(inner.objectId)?.typeKey === outer.typeKey;
      return false;
    }
    case 'object':
      return inner.kind === 'object' && inner.objectId === outer.objectId && (!outer.projectId || innerProject === outer.projectId);
  }
}

function sameRule(a: Condition | null, b: Condition | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Une permission détenue couvre-t-elle une capacité sur une portée, avec une règle au moins aussi large ? */
function holdsCapability(held: Held[], rule: CapabilityRule, scope: EffectiveScope, wantedRule: Condition | null, lookup: Pick<TargetLookup, 'item'>): boolean {
  return held.some((h) => selectorCovers(h.grant, rule) && scopeContains(h.scope, scope, lookup) && (h.rule === null || sameRule(h.rule, wantedRule)));
}

export interface DelegationCheck {
  ok: boolean;
  /** Explication en français, pour un refus. */
  message: string;
}

/**
 * Le compte peut-il accorder (ou retirer) cette permission, à cette portée effective ? `rules` : toutes les règles du
 * catalogue (pour les groupes et les natures, chaque capacité couverte doit être détenue).
 */
export function canDelegate(
  held: Held[],
  wanted: GrantedPermission,
  rules: Map<string, CapabilityRule>,
  lookup: Pick<TargetLookup, 'item'>,
  projectName: ProjectNames,
): DelegationCheck {
  const labelOf = (m: string) => rules.get(m)?.label ?? m;
  const what = `${selectorText(wanted.grant, labelOf)} sur ${scopeText(wanted.scope, projectName)}`;
  if (wanted.grant.kind === 'all') {
    const ok = held.some((h) => h.grant.kind === 'all' && h.scope.kind === 'workspace' && h.rule === null);
    return {
      ok,
      message: ok ? '' : `« toutes les capacités » (et donc un rôle administrateur) ne s’accorde que par un compte qui les détient sur tout l’espace, sans règle`,
    };
  }
  // Groupe des méthodes sans précision : couvre aussi les méthodes futures ; il faut le détenir tel quel (ou « toutes »).
  if (wanted.grant.kind === 'group' && wanted.grant.group === 'default') {
    const ok = held.some(
      (h) =>
        (h.grant.kind === 'all' || (h.grant.kind === 'group' && h.grant.group === 'default' && (!h.grant.nature || h.grant.nature === (wanted.grant as { nature?: string }).nature))) &&
        scopeContains(h.scope, wanted.scope, lookup) &&
        (h.rule === null || sameRule(h.rule, wanted.rule)),
    );
    return { ok, message: ok ? '' : `vous ne détenez pas vous-même ${what}` };
  }
  const covered = [...rules.values()].filter((r) => r.status !== 'always' && selectorCovers(wanted.grant, r));
  const missing = covered.filter((r) => !holdsCapability(held, r, wanted.scope, wanted.rule, lookup));
  if (missing.length === 0) return { ok: true, message: '' };
  const sample = missing.slice(0, 3).map((r) => `« ${r.label} » (${r.method})`).join(', ');
  return { ok: false, message: `vous ne détenez pas vous-même ${what} (manque notamment : ${sample}${missing.length > 3 ? `, et ${plural(missing.length - 3, 'autre', 'autres')}` : ''})` };
}

/** Permission d'un rôle telle qu'elle s'applique dans une attribution (`null` : sans effet à cette portée). */
export function asGranted(p: AccessPermission, assignment: { kind: 'workspace' } | { kind: 'project'; projectId: string }): GrantedPermission | null {
  const scope = intersectScope(assignment, p.scope as AccessScope);
  return scope ? { grant: p.grant, scope, rule: p.rule ?? null } : null;
}
