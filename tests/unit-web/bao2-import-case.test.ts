/**
 * BAO-2 (D-259), étape 4 — case « Garder la hiérarchie » de l'assistant d'import : offerte pour la table « Tâches » d'un XML
 * de projet ou d'un MPX (un `.mpp` est lu comme un XML de projet), absente pour les autres formats ; cochée par défaut.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import { ImportHierarchyField, offersHierarchy } from '../../src/renderer/features/projects/wbs/ImportHierarchyField';

describe('BAO-2 — case « Garder la hiérarchie »', () => {
  it('offerte pour les tâches d’un planning seulement', () => {
    expect(offersHierarchy({ format: 'mspdi', sheet: 'Tâches' })).toBe(true);
    expect(offersHierarchy({ format: 'mpx', sheet: 'Tâches' })).toBe(true);
    expect(offersHierarchy({ format: 'mpx', sheet: 'Ressources' })).toBe(false);
    for (const format of ['csv', 'xlsx', 'vcf', 'ics', 'accdb', 'odb'] as const) expect(offersHierarchy({ format, sheet: 'Tâches' }), format).toBe(false);
  });

  it('cochée par défaut (réglage absent ou vrai), décochée si faux ; rien pour un CSV', () => {
    const preview = (format: string) => ({ source: { format, sheet: format === 'csv' ? null : 'Tâches' } }) as unknown as ImportPreview;
    const html = (format: string, keepHierarchy?: boolean) =>
      renderToStaticMarkup(createElement(ImportHierarchyField, { preview: preview(format), settings: keepHierarchy === undefined ? {} : { keepHierarchy }, onChange: () => undefined }));
    expect(html('mspdi')).toMatch(/data-testid="imports-keep-hierarchy"[^>]*checked=""/);
    expect(html('mspdi')).toContain('Garder la hiérarchie');
    expect(html('mpx', true)).toMatch(/checked=""/);
    expect(html('mpx', false)).not.toMatch(/checked=""/);
    expect(html('csv')).toBe('');
  });
});
