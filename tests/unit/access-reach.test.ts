/**
 * Réception d'un projet par le poste (R-48, lot L3 ; arbitrage REP-20261008-1700-K-L3) : calcul pur `projectReach`
 * — projet entier, partie en lecture seule, invité, rien — et permission dérivée « invité » (`guestReadGranted`,
 * portée objet, lecture seule, port `guestsOf` fourni en L4).
 */
import { describe, expect, it } from 'vitest';
import type { AccessAccount, AccessAssignment, AccessPermission, AccessRole } from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules, profileGrants, type AccessState } from '../../src/core/access';
import { guestReadGranted, projectReach, type ProjectReachInput } from '../../src/backend/modules/access/reach';

const RULES = buildRules(API_MODULE_PARAMS);
const P1 = 'p1';
const P2 = 'p2';

const alice: AccessAccount = { id: 'a', name: 'Alice', active: true, note: '', createdAt: '', createdBy: '', rev: 1 };

function state(perms: AccessPermission[][], scopes: AccessAssignment['scope'][], acc: AccessAccount = alice): AccessState {
  const roles: AccessRole[] = perms.map((p, i) => ({ id: `r${i}`, name: `Rôle ${i}`, description: '', permissions: p, fromPreset: null, createdAt: '', rev: 1 }));
  const assignments: AccessAssignment[] = scopes.map((scope, i) => ({ id: `as${i}`, accountId: acc.id, roleId: `r${i}`, scope, createdAt: '', createdBy: '' }));
  return { accounts: [acc], roles, assignments, profileGrants: profileGrants([acc], roles, assignments, []) };
}

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS, rule?: AccessPermission['rule']): AccessPermission => ({
  grant: { kind: 'capability', method },
  scope,
  ...(rule ? { rule } : {}),
});
const itemProject = (objectId: string) => (objectId === 'o1' || objectId === 'm1' ? P1 : null);
const base = { rules: RULES, itemProject };
const reach = (s: AccessState, projectId = P1, extra: Partial<ProjectReachInput> = {}) => projectReach({ ...base, state: s, account: alice, projectId, ...extra });

describe('projectReach — ce qu’un poste reçoit d’un projet', () => {
  it('« Lire un projet » sans règle, portée espace ou projet couvrant → projet entier', () => {
    expect(reach(state([[cap('projects.get')]], [WS]))).toBe('entire');
    expect(reach(state([[cap('projects.get', { kind: 'project', projectId: P1 })]], [WS]))).toBe('entire');
    // Une permission de portée plus large qu'une lecture précise (nature « lecture », « toutes ») couvre aussi.
    expect(reach(state([[{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]], [WS]))).toBe('entire');
    expect(reach(state([[{ grant: { kind: 'all' }, scope: WS }]], [WS]))).toBe('entire');
    // L'attribution borne la portée : une permission d'espace attribuée sur un projet ne couvre que lui.
    const onP1 = state([[cap('projects.get')]], [{ kind: 'project', projectId: P1 }]);
    expect(reach(onP1)).toBe('entire');
    expect(reach(onP1, P2)).toBe('none');
  });

  it('lecture d’un type ou d’un objet du projet → partie en lecture seule', () => {
    expect(reach(state([[cap('items.list', { kind: 'type', typeKey: 'action' })]] , [WS]))).toBe('partial');
    expect(reach(state([[cap('items.list', { kind: 'type', typeKey: 'action', projectId: P1 })]] , [WS]))).toBe('partial');
    expect(reach(state([[cap('items.list', { kind: 'type', typeKey: 'action', projectId: P1 })]] , [WS]), P2)).toBe('none');
    expect(reach(state([[cap('items.get', { kind: 'object', objectId: 'o1' })]] , [WS]))).toBe('partial');
    expect(reach(state([[cap('items.get', { kind: 'object', objectId: 'o1' })]] , [WS]), P2)).toBe('none');
  });

  it('lecture du projet sous règle (« @moi ») → partie, jamais projet entier', () => {
    const mine = { op: 'eq', field: 'responsable', value: '@moi' } as const;
    expect(reach(state([[cap('projects.get', WS, mine)]], [WS]))).toBe('partial');
    expect(reach(state([[cap('projects.get', { kind: 'project', projectId: P1 }, mine)]], [WS]))).toBe('partial');
    // Une règle portant sur un autre projet ne couvre pas celui-ci.
    expect(reach(state([[cap('projects.get', { kind: 'project', projectId: P2 }, mine)]], [WS]))).toBe('none');
    expect(reach(state([[cap('projects.get', { kind: 'project', projectId: P2 }, mine)]], [WS]), P2)).toBe('partial');
    // Une lecture à règle sur un type du projet est déjà « dans le projet » (readsWithin).
    expect(reach(state([[cap('items.get', { kind: 'type', typeKey: 'action', projectId: P1 }, mine)]], [WS]))).toBe('partial');
  });

  it('écriture seule, aucun droit, compte absent ou désactivé → rien', () => {
    expect(reach(state([[cap('items.create')], [cap('items.update')]], [WS]))).toBe('none');
    expect(reach(state([], []))).toBe('none');
    expect(projectReach({ ...base, state: state([[cap('projects.get')]], [WS]), account: null, projectId: P1 })).toBe('none');
    const off = { ...alice, active: false };
    expect(projectReach({ ...base, state: state([[cap('projects.get')]], [WS], off), account: off, projectId: P1 })).toBe('none');
  });

  it('invité : port `guestsOf` non vide pour une réunion du projet → invité ; port absent ou vide → rien', () => {
    const none = state([], []);
    const guestsOf = (objectId: string) => (objectId === 'm1' ? ['a'] : []);
    expect(reach(none, P1, { meetingIds: ['m1', 'm2'], guestsOf })).toBe('guest');
    expect(reach(none, P1, { meetingIds: ['m2'], guestsOf })).toBe('none');
    expect(reach(none, P1, { meetingIds: ['m1'] })).toBe('none');
    expect(reach(none, P1, { meetingIds: ['m1'], guestsOf: null })).toBe('none');
    // Ordre des verdicts : un lecteur du projet n'est jamais « invité » pour lui (le point choisit le mode).
    expect(reach(state([[cap('projects.get')]], [WS]), P1, { meetingIds: ['m1'], guestsOf })).toBe('entire');
    expect(reach(state([[cap('items.list', { kind: 'type', typeKey: 'action' })]], [WS]), P1, { meetingIds: ['m1'], guestsOf })).toBe('partial');
  });
});

describe('guestReadGranted — permission dérivée « invité » (portée objet, lecture seule, liste positive)', () => {
  const read = RULES.get('items.get')!;
  const write = RULES.get('items.update')!;
  const guestsOf = (objectId: string) => (objectId === 'm1' ? ['a'] : []);

  it('lecture d’un objet dont le compte est invité → accordée', () => {
    expect(guestReadGranted({ account: alice, method: 'items.get', rule: read, target: { projectId: P1, objectId: 'm1' }, guestsOf })).toBe(true);
  });

  it('lectures internes `meetings.*` hors liste positive : jamais accordées à un invité (CTRL nº8)', () => {
    for (const m of ['meetings.get', 'meetings.preparation', 'meetings.checkProposal'] as const) {
      expect(guestReadGranted({ account: alice, method: m, rule: RULES.get(m)!, target: { projectId: P1, objectId: 'm1' }, guestsOf })).toBe(false);
    }
  });

  it('lectures expansives ou contournables hors liste : historique, écarts de document, fichier de l’espace (contre-revue CTRL)', () => {
    // `history.list` expose identifiants de comptes et titres réels des objets liés ; `documents.divergences`
    // résout les objets courants du projet ; `shell.openPath` laisserait ouvrir `files/recordings/<réunion>/…`.
    for (const m of ['history.list', 'documents.divergences', 'shell.openPath'] as const) {
      expect(guestReadGranted({ account: alice, method: m, rule: RULES.get(m)!, target: { projectId: P1, objectId: 'm1' }, guestsOf })).toBe(false);
    }
  });

  it('jamais : écriture, cible sans objet, autre objet, compte désactivé ou absent', () => {
    expect(guestReadGranted({ account: alice, method: 'items.update', rule: write, target: { projectId: P1, objectId: 'm1' }, guestsOf })).toBe(false);
    expect(guestReadGranted({ account: alice, method: 'items.get', rule: read, target: { projectId: P1 }, guestsOf })).toBe(false);
    expect(guestReadGranted({ account: alice, method: 'items.get', rule: read, target: { projectId: P1, objectId: 'm2' }, guestsOf })).toBe(false);
    expect(guestReadGranted({ account: { ...alice, active: false }, method: 'items.get', rule: read, target: { projectId: P1, objectId: 'm1' }, guestsOf })).toBe(false);
    expect(guestReadGranted({ account: null, method: 'items.get', rule: read, target: { projectId: P1, objectId: 'm1' }, guestsOf })).toBe(false);
  });
});
