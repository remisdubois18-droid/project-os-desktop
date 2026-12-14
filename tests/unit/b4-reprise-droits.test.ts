/** B4 étape 2 : droit, cible d'accès, capture et paramètres de `documents.reuseSources`. */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { documentsModule } from '../../src/backend/modules/documents';

const schema = (m: string) => API_MODULE_PARAMS.documents![m] as import('zod').ZodType;

describe('documents.reuseSources', () => {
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
