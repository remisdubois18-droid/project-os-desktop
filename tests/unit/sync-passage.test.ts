/**
 * MC23-K-3 : `passageCheck` (« Garder la mienne » d'un passage refusé par le point) applique aussi les règles d'erreur
 * du type, évaluées au statut visé. Méthode d'essai : la méthode simple dont la règle « responsable si en cours » est
 * rendue bloquante (elle dépend du statut visé ; le workflow des actions n'a pas de condition de passage).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { passageCheck } from '../../src/backend/modules/sync/service';
import type { WorkspaceSession } from '../../src/backend/workspace/session';

const RULE_MESSAGE = 'Une action en cours ou bloquée devrait avoir un responsable.';

function testMethod(): MethodDefinition {
  const def = structuredClone(simpleMethod) as MethodDefinition;
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.rules = (action.rules ?? []).map((r) => (r.key === 'responsable_si_en_cours' ? { ...r, severity: 'error' as const } : r));
  return def;
}

/** Session minimale : un objet « action » et la méthode d'essai pour son projet. */
function sessionWith(fields: Record<string, unknown>, def: MethodDefinition): WorkspaceSession {
  const row = { project_id: 'p1', type_key: 'action', title: 'Action', fields: JSON.stringify(fields) };
  return {
    db: { get: () => row },
    projects: { get: () => ({ id: 'p1' }), methodOf: () => def },
  } as unknown as WorkspaceSession;
}

describe('MC23-K-3 : passageCheck et règles d’erreur du type', () => {
  it('passage vers « En cours » sans responsable : non permis, avec le message de la règle', () => {
    expect(passageCheck(sessionWith({}, testMethod()), 'i1', 'a_faire', 'en_cours')).toEqual({ allowed: false, reasons: [RULE_MESSAGE], commentRequired: false });
  });

  it('même passage avec un responsable, ou vers un statut que la règle ne vise pas : permis', () => {
    expect(passageCheck(sessionWith({ responsable: 'Lou' }, testMethod()), 'i1', 'a_faire', 'en_cours')).toMatchObject({ allowed: true, reasons: [] });
    expect(passageCheck(sessionWith({}, testMethod()), 'i1', 'a_faire', 'terminee')).toMatchObject({ allowed: true, reasons: [] });
  });

  it('règle en alerte seulement (méthode fournie) : le passage reste permis', () => {
    expect(passageCheck(sessionWith({}, simpleMethod), 'i1', 'a_faire', 'en_cours')).toMatchObject({ allowed: true });
  });
});
