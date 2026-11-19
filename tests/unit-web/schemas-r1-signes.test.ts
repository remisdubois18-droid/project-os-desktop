/**
 * SCHEMAS relance 1 — `cleanLabel` borne un libellé à 300 unités (la borne du modèle) **sans couper un signe en deux** : un
 * caractère hors du plan de base placé à la limite est retiré entier.
 */
import { describe, expect, it } from 'vitest';
import { DIAGRAM_LIMITS } from '../../src/core/diagrams';
import { cleanLabel, renameNode } from '../../src/renderer/features/diagrams/model-ops';
import { sampleMindmap } from '../fixtures/schemas/models';

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe('SCHEMAS relance 1 — libellé coupé par signe', () => {
  it('un émoji à cheval sur la borne est retiré entier', () => {
    const text = `a${'😀'.repeat(200)}`;
    const clean = cleanLabel(text);
    expect(LONE.test(clean)).toBe(false);
    expect(clean.length).toBeLessThanOrEqual(DIAGRAM_LIMITS.labelChars);
    expect(clean).toBe(`a${'😀'.repeat(149)}`);
  });

  it('le renommage garde un libellé bien formé, accepté par le noyau', () => {
    const r = renameNode(sampleMindmap(), 'n1', `a${'😀'.repeat(200)}`);
    expect(r.ok).toBe(true);
    if (r.ok) expect(LONE.test(r.model.nodes.find((n) => n.id === 'n1')!.label)).toBe(false);
  });

  it('texte ordinaire : inchangé, borné à 300', () => {
    expect(cleanLabel('  Bonjour   le\nmonde  ')).toBe('Bonjour le monde');
    expect(cleanLabel('é'.repeat(400))).toHaveLength(300);
  });
});
