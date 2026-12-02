/**
 * EQUIPE-DROITS, étape 3b (UC-36, UC-08) — mots des droits, logique pure : le refus de `decide` ne dit plus le nom de méthode
 * (libellé du catalogue seul) ; les messages « toujours permise » et « accordée » de l'aperçu le gardent (repère voulu, colonne
 * « Capacité ») ; le texte « toujours permise » d'`access.setStationPolicy` dit « exception justifiée, tracée », plus « dérogation ».
 * Aucune décision ne change : `allowed` et `outcome` sont relus.
 */
import { describe, expect, it } from 'vitest';
import type { AccessAccount, AccessAssignment, AccessPermission, AccessRole } from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules, decide, profileGrants, WORKSPACE_TARGET, type AccessState, type CallTarget } from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const WS = { kind: 'workspace' } as const;
const account: AccessAccount = { id: 'a', name: 'Alice', active: true, note: '', createdAt: '', createdBy: '', rev: 1 };
const names = (id: string) => ({ p1: 'Alpha' })[id] ?? id;
function state(perms: AccessPermission[]): AccessState {
  const roles: AccessRole[] = [{ id: 'r0', name: 'Saisie', description: '', permissions: perms, fromPreset: null, createdAt: '', rev: 1 }];
  const assignments: AccessAssignment[] = [{ id: 'as0', accountId: 'a', roleId: 'r0', scope: WS, createdAt: '', createdBy: '' }];
  return { accounts: [account], roles, assignments, profileGrants: profileGrants([account], roles, assignments, []) };
}
const check = (method: string, target: CallTarget, s: AccessState) => decide({ rule: RULES.get(method)!, target, account, state: s, projectName: names });
const inAlpha: CallTarget = { projectId: 'p1', typeKey: 'action' };
const METHOD_NAME = /\b[a-z]+\.[a-zA-Z]+\b/;

describe('EQUIPE-DROITS 3b — mots de `decide`', () => {
  it('refus : libellé du catalogue seul, aucun nom de méthode', () => {
    const refused = check('items.create', inAlpha, state([]));
    expect({ allowed: refused.allowed, outcome: refused.outcome }).toEqual({ allowed: false, outcome: 'denied' });
    expect(refused.message).toBe(
      'Opération refusée : le compte « Alice » n’a pas la permission « Créer un objet » sur le projet « Alpha » (type « action ») — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
    );
    expect(refused.message).not.toMatch(METHOD_NAME);
    // Refus « accordée seulement sur … » : même règle.
    const elsewhere = check('items.create', { projectId: 'p1', typeKey: 'decision' }, state([{ grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'risque' } }]));
    expect(elsewhere.message).toBe(
      'Opération refusée : le compte « Alice » n’a pas la permission « Créer un objet » sur le projet « Alpha » (type « decision ») — accordée seulement sur les objets de type « risque ». Demandez-la à une personne qui gère les droits de l’espace.',
    );
  });

  it('« accordée » et « toujours permise » : texte inchangé, nom de méthode gardé (aperçu, colonne « Capacité »)', () => {
    const granted = check('items.create', inAlpha, state([{ grant: { kind: 'capability', method: 'items.create' }, scope: WS }]));
    expect({ allowed: granted.allowed, outcome: granted.outcome }).toEqual({ allowed: true, outcome: 'granted' });
    expect(granted.message).toBe('« Créer un objet » (items.create) accordée à « Alice » par le rôle « Saisie » (tout l’espace).');
    const always = check('app.info', WORKSPACE_TARGET, state([]));
    expect(always.outcome).toBe('always');
    expect(always.message.startsWith(`« ${RULES.get('app.info')!.label} » (app.info) est toujours permise : `)).toBe(true);
  });

  it('`access.setStationPolicy` : « exception justifiée, tracée », plus « dérogation »', () => {
    const rule = RULES.get('access.setStationPolicy')!;
    expect(rule.status).toBe('always');
    expect(rule.always).toBe(
      'Réglage propre au poste (jamais répliqué) ; choisir un compte protégé demande toujours son code. Renforcer l’exigence est libre ; le retrait de l’exigence (exception justifiée, tracée) demande « Modifier ou désactiver un compte » et la preuve de son propre code, contrôlées par le service.',
    );
    expect(rule.always).not.toMatch(/dérogation/i);
  });
});
