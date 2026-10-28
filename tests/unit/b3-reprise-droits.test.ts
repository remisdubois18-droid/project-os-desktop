/** B3 étape 2 : droit, portée, capture et paramètres de `documents.reusePlan` ; paramètre `carryOver` de `documents.generate`. */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules } from '../../src/core/access';
import { GUEST_READ_METHODS } from '../../src/backend/modules/access/reach';
import { documentsModule } from '../../src/backend/modules/documents';

const RULES = buildRules(API_MODULE_PARAMS);
const schema = (m: string) => API_MODULE_PARAMS.documents![m] as import('zod').ZodType;

describe('documents.reusePlan', () => {
  it('lecture, cible « le document avant le projet » comme la génération', () => {
    const r = RULES.get('documents.reusePlan');
    expect(r).toBeDefined();
    expect(r).toMatchObject({ nature: 'read', status: 'precise' });
    expect(r!.target).toEqual(RULES.get('documents.generate')!.target);
  });
  it('absente des lectures d’un invité de réunion', () => {
    expect(GUEST_READ_METHODS.has('documents.reusePlan')).toBe(false);
  });
  it('déclarée non captée', () => {
    expect(documentsModule.replication?.uncapturedMethods).toContain('documents.reusePlan');
  });
  it('paramètres stricts : clé inconnue refusée, identifiants bornés comme ceux de `documents.previewPdf`', () => {
    const s = schema('documents.reusePlan');
    const ok = { projectId: 'p1', templateId: 't1', fromDocumentId: 'd1' };
    expect(s.safeParse(ok).success).toBe(true);
    expect(s.safeParse({ ...ok, fromVersionId: 'v1', documentId: 'd1', templateVersion: 2 }).success).toBe(true);
    expect(s.safeParse({ ...ok, extra: 1 }).success).toBe(false);
    expect(s.safeParse({ projectId: 'p1', templateId: 't1' }).success).toBe(false);
    for (const key of ['projectId', 'templateId', 'fromDocumentId', 'fromVersionId', 'documentId']) {
      for (const bad of ['', 'x'.repeat(65), 1]) expect(s.safeParse({ ...ok, [key]: bad }).success, `${key}=${String(bad).slice(0, 5)}`).toBe(false);
    }
    expect(s.safeParse({ ...ok, templateVersion: 0 }).success).toBe(false);
  });
  it('« documentId » de premier niveau reste le nom du seul document écrit : la source se nomme fromDocumentId', () => {
    const s = schema('documents.reusePlan') as unknown as { shape: Record<string, unknown> };
    expect(Object.keys(s.shape)).toEqual(expect.arrayContaining(['fromDocumentId', 'fromVersionId']));
  });
});

describe('documents.generate — paramètre facultatif carryOver', () => {
  const s = schema('documents.generate');
  const base = { projectId: 'p1', templateId: 't1' };
  const co = { fromDocumentId: 'd1', fromVersionId: 'v1', fields: ['resume'], slots: ['objectif'] };
  it('facultatif : sans lui, la forme d’avant est inchangée', () => {
    expect(s.safeParse({ ...base, title: 'T' }).success).toBe(true);
    expect(s.safeParse({ ...base, documentId: 'd1' }).success).toBe(true);
  });
  it('strict : champ en plus refusé, tableaux bornés, identifiants bornés, clés de la grammaire des clés', () => {
    expect(s.safeParse({ ...base, carryOver: co }).success).toBe(true);
    expect(s.safeParse({ ...base, carryOver: { ...co, texte: 'valeur' } }).success).toBe(false);
    expect(s.safeParse({ ...base, carryOver: { ...co, fields: Array.from({ length: 201 }, (_, i) => `k${i}`) } }).success).toBe(false);
    expect(s.safeParse({ ...base, carryOver: { ...co, slots: Array.from({ length: 201 }, (_, i) => `s${i}`) } }).success).toBe(false);
    expect(s.safeParse({ ...base, carryOver: { ...co, fields: ['Pas Une Clé'] } }).success).toBe(false);
    expect(s.safeParse({ ...base, carryOver: { ...co, fromDocumentId: '' } }).success).toBe(false);
    expect(s.safeParse({ ...base, carryOver: { ...co, fromVersionId: 'x'.repeat(65) } }).success).toBe(false);
  });
});
