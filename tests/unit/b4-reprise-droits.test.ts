/** B4 étape 2 : droit, cible d'accès, capture et paramètres de `documents.reuseSources`. */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules } from '../../src/core/access';
import { GUEST_READ_METHODS } from '../../src/backend/modules/access/reach';
import { documentsModule } from '../../src/backend/modules/documents';

const RULES = buildRules(API_MODULE_PARAMS);
const schema = (m: string) => API_MODULE_PARAMS.documents![m] as import('zod').ZodType;

describe('documents.reuseSources', () => {
  it('lecture précise, cible = le projet où l’on génère (comme la seconde règle de `documents.reusePlan`)', () => {
    const r = RULES.get('documents.reuseSources');
    expect(r).toBeDefined();
    expect(r).toMatchObject({ nature: 'read', status: 'precise' });
    const plan = RULES.get('documents.reusePlan')!;
    expect(plan.target).toMatchObject({ kind: 'firstOf' });
    expect(r!.target).toEqual({ kind: 'project', param: 'projectId' });
  });
  it('absente des lectures d’un invité de réunion', () => {
    expect(GUEST_READ_METHODS.has('documents.reuseSources')).toBe(false);
  });
  it('déclarée non captée', () => {
    expect(documentsModule.replication?.uncapturedMethods).toContain('documents.reuseSources');
  });
  it('paramètres stricts : clé inconnue refusée, identifiant borné, formes hostiles refusées', () => {
    const s = schema('documents.reuseSources');
    expect(s.safeParse({ projectId: 'p1' }).success).toBe(true);
    expect(s.safeParse({ projectId: 'p1', extra: 1 }).success).toBe(false);
    expect(s.safeParse({}).success).toBe(false);
    // Une chaîne courte hors forme (`../x`) passe le contrat, comme pour `documents.reusePlan` : la base ne la reconnaît pas (NOT_FOUND).
    for (const bad of ['', 'x'.repeat(65), 'x'.repeat(10_000), 1, {}, null]) {
      expect(s.safeParse({ projectId: bad }).success, String(bad).slice(0, 5)).toBe(false);
    }
  });
});
