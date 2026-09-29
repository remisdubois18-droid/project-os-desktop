/**
 * Précisions d'accès de la mission 3 de K (point 6 ; RC-03) : `documents.exportView` (L-7) et `packs.*` (G, demande 5),
 * méthode par méthode (aucun total : une méthode ajoutée ailleurs ne fait rien échouer). Propositions (P36-1, P36-2).
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules } from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);

describe('précisions de la mission 3', () => {
  it('nature, portée, sources, statut', () => {
    const expected: Record<string, [string, string, boolean, string[] | undefined]> = {
      'documents.exportView': ['read', 'project', false, undefined],
      'packs.list': ['read', 'workspace', true, undefined],
      'packs.get': ['read', 'workspace', true, undefined],
      'packs.resolveTemplates': ['read', 'workspace', true, undefined],
      'packs.read': ['read', 'workspace', true, ['path']],
      'packs.create': ['write', 'workspace', false, undefined],
      'packs.import': ['write', 'workspace', false, ['path']],
      'packs.export': ['read', 'workspace', false, undefined],
    };
    for (const [method, [nature, target, anyScope, sources]] of Object.entries(expected)) {
      const r = RULES.get(method);
      if (!r) continue; // méthode absente de l'assemblage : rien à vérifier
      expect(r.status, method).toBe('precise');
      expect([r.nature, r.target.kind, !!r.anyScope, r.sources], method).toEqual([nature, target, anyScope, sources]);
    }
    expect(RULES.get('proposals.accept')?.target).toEqual({ kind: 'proposal', param: 'id' });
    expect(RULES.get('proposals.reject')?.target).toEqual({ kind: 'proposal', param: 'id' });
    expect(RULES.get('proposals.create')?.target).toMatchObject({ kind: 'firstOf', rules: [{ kind: 'item', param: 'itemId' }, { kind: 'newItem' }] });
  });
});
