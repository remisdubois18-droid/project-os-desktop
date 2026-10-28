/** B1-VISIONNEUSE-DOCUMENTS, étape 1 : droit, portée, capture et paramètres de `documents.viewVersion`. */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules } from '../../src/core/access';
import { GUEST_READ_METHODS } from '../../src/backend/modules/access/reach';
import { documentsModule } from '../../src/backend/modules/documents';

const RULES = buildRules(API_MODULE_PARAMS);

describe('documents.viewVersion', () => {
  it('lecture, portée « le document », comme l’aperçu PDF', () => {
    const r = RULES.get('documents.viewVersion');
    expect(r).toBeDefined();
    expect(r).toMatchObject({ nature: 'read' });
    const p = RULES.get('documents.previewPdf')!;
    expect(r!.target).toEqual(p.target);
    expect(r!.status).toBe('precise');
  });
  it('absente des lectures d’un invité de réunion', () => {
    expect(GUEST_READ_METHODS.has('documents.viewVersion')).toBe(false);
    expect(GUEST_READ_METHODS.has('documents.previewFile')).toBe(true);
  });
  it('déclarée non captée', () => {
    expect(documentsModule.replication?.uncapturedMethods).toContain('documents.viewVersion');
  });
  it('paramètres stricts et identifiants bornés', () => {
    const s = API_MODULE_PARAMS.documents!['documents.viewVersion'] as import('zod').ZodType;
    const prev = API_MODULE_PARAMS.documents!['documents.previewPdf'] as import('zod').ZodType;
    expect(s.safeParse({ documentId: 'd1' }).success).toBe(true);
    expect(s.safeParse({ documentId: 'd1', versionId: 'v1' }).success).toBe(true);
    expect(s.safeParse({ documentId: 'd1', extra: 1 }).success).toBe(false);
    expect(s.safeParse({}).success).toBe(false);
    for (const bad of [{ documentId: '' }, { documentId: 'x'.repeat(65) }, { documentId: 'd', versionId: '' }, { documentId: 'd', versionId: 'x'.repeat(65) }, { documentId: 1 }]) {
      expect(s.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
      expect(prev.safeParse(bad).success).toBe(false);
    }
  });
});
