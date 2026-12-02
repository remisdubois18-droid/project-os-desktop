/**
 * EQUIPE-DROITS, S2b — monde commun aux essais (noyau pur, rien n'est branché) : un projet Alpha, un projet Bêta qui porte
 * **les mêmes clés de type**, l'espace ; tout est jugé par `decide`, sur les permissions calculées d'un profil.
 */
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import {
  ACCESS_PROFILE_FORMAT,
  ACCESS_PROFILE_VERSION,
  ACCESS_RUBRICS,
  type AccessPermission,
  type AccessProfile,
  type AccessProfileCellRight,
  type AccessRubricKey,
  type AssignmentScope,
} from '../../src/core/contracts/api/access';
import { buildRules, compileProfile, compileProfileWorkspace, decide, profileGrants, type AccessState, type CallTarget, type CapabilityRule } from '../../src/core/access';

export const RULES = buildRules(API_MODULE_PARAMS);
export const ALPHA = '01JS2B00000000000000ALPHA0';
export const BETA = '01JS2B000000000000000BETA0';
export const SECRET = 'Titre que Paul ne doit pas lire dans un refus';

export type Types = Parameters<typeof compileProfile>[2];
/** Un type par trait, plus un type sans trait : chaque rubrique d'éléments a au moins un type. */
export const TYPES = [
  { key: 'action', traits: ['action'] },
  { key: 'decision', traits: ['decision'] },
  { key: 'risque', traits: ['risk'] },
  { key: 'jalon', traits: ['milestone'] },
  { key: 'livrable', traits: ['deliverable'] },
  { key: 'changement', traits: ['change'] },
  { key: 'cout', traits: ['cost'] },
  { key: 'reunion', traits: ['meeting'] },
  { key: 'document', traits: ['document'] },
  { key: 'note', traits: [] },
] as unknown as Types;
/** La même méthode, avec en plus un type à deux traits : « réunion » et « document » — rangé en Réunions (`GRID_ELEMENT_LINE_ORDER`). */
export const TYPES_TWO_TRAITS = [...TYPES, { key: 'seance-dossier', traits: ['document', 'meeting'] }] as unknown as Types;

export const prof = (cells: Partial<Record<AccessRubricKey, AccessProfileCellRight>>): AccessProfile => ({ format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells });
export const every = (right: AccessProfileCellRight, rubrics: readonly AccessRubricKey[] = ACCESS_RUBRICS): AccessProfile => prof(Object.fromEntries(rubrics.map((r) => [r, right])));
export const without = (right: AccessProfileCellRight, missing: AccessRubricKey): AccessProfile => every(right, ACCESS_RUBRICS.filter((r) => r !== missing));

export const typed = (projectId: string, typeKey: string): CallTarget => ({ projectId, typeKey, objectId: `objet-${typeKey}`, subject: { title: SECRET, state: null, fields: {} } });
export const onProject = (projectId: string): CallTarget => ({ projectId });
/** Entité résolue au seul projet par l'historique (point d'ordre du jour, participant, circuit de visa…) : jamais de type. */
export const entity = (projectId: string): CallTarget => ({ projectId, objectId: 'entite-sans-type' });
export const WORKSPACE: CallTarget = { projectId: null };
export const UNRESOLVED: CallTarget = { projectId: null, objectId: 'introuvable', unresolved: 'introuvable' };

export const PAUL = { id: 'paul', name: 'Paul', active: true };
const WS: AssignmentScope = { kind: 'workspace' };
/** Le rôle porte les permissions calculées et est attribué sur tout l'espace : seules les portées calculées bornent ce qu'il ouvre. */
export function world(permissions: readonly AccessPermission[], scope: AssignmentScope = WS): AccessState {
  const accounts: AccessState['accounts'] = [{ ...PAUL, note: '', createdAt: '', createdBy: '', rev: 1 }];
  const roles: AccessState['roles'] = [{ id: 'role', name: 'Rôle de l’essai', description: '', permissions: [...permissions], fromPreset: null, createdAt: '', rev: 1 }];
  const assignments: AccessState['assignments'] = [{ id: 'attribution', accountId: PAUL.id, roleId: 'role', scope, createdAt: '', createdBy: '' }];
  // S3a-1b : champ obligatoire, toujours calculé (ici un rôle d'avant qui porte les permissions calculées : aucune entrée).
  return { accounts, roles, assignments, profileGrants: profileGrants(accounts, roles, assignments, []) };
}
export const rule = (method: string): CapabilityRule => {
  const r = RULES.get(method);
  if (!r) throw new Error(`méthode absente du catalogue : ${method}`);
  return r;
};
export const judge = (state: AccessState, method: string, target: CallTarget) => decide({ rule: rule(method), target, account: PAUL, state, projectName: (id) => (id === ALPHA ? 'Alpha' : 'Bêta') });
export const can = (state: AccessState, method: string, target: CallTarget): boolean => judge(state, method, target).allowed;

export const onAlpha = (profile: AccessProfile | null, types: Types = TYPES): AccessState => world(compileProfile(profile, ALPHA, types));
/** Un profil donné sur tout l'espace : hors des projets, plus le profil sur chaque projet (ce que fera S3a). */
export const onWorkspace = (profile: AccessProfile | null): AccessState => world([...compileProfileWorkspace(profile), ...compileProfile(profile, ALPHA, TYPES), ...compileProfile(profile, BETA, TYPES)]);
