/**
 * BAO-8, sous-étape 4c-1 (CH-177 ; UC-18, UC-37) — Studio : deux listes de choix « Fin de la ligne » (champs `date`) et
 * « Répartition prévue » (champs `text`) dans le bloc budget, rendues par `react-dom/server` à partir de la méthode d'exemple.
 * Tant que 4c-2 n'est pas intégrée, elles n'ont aucun effet sur le budget (limite écrite au journal de 4c-1).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { ModulesEditor } from '../../src/renderer/features/studio/ModulesEditor';

function method(drop = false): MethodDefinition {
  const d = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.annees.studio', version: '1.0.0' });
  if (drop) {
    const cfg = (d.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!;
    delete cfg.endDateField;
    delete cfg.plannedSplitField;
  }
  return d;
}
const studio = (d: MethodDefinition) => renderToStaticMarkup(createElement(ModulesEditor, { def: d, issues: [], onChange: () => undefined, onNavigate: () => undefined }));
const select = (html: string, key: string) => html.match(new RegExp(`<select[^>]*id="[^"]*${key}"[^>]*>([\\s\\S]*?)</select>`))?.[1] ?? null;
const options = (inner: string) => [...inner.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
const selected = (inner: string) => inner.match(/<option value="([^"]*)" selected=""/)?.[1] ?? null;

describe('Studio : « Fin de la ligne » et « Répartition prévue » (CH-177)', () => {
  it('« Fin de la ligne » : champs `date` seulement, « (une seule année) » par défaut ; méthode d’exemple : « Fin de la ligne »', () => {
    const html = studio(method());
    expect(html).toContain('>Fin de la ligne</label>');
    const inner = select(html, 'endDateField')!;
    expect(options(inner)).toEqual([
      ['', '(une seule année)'],
      ['date_commande', 'Date de commande'],
      ['fin_ligne', 'Fin de la ligne'],
    ]);
    expect(selected(inner)).toBe('fin_ligne');
  });

  it('« Répartition prévue » : champs `text` seulement, « (aucune) » par défaut', () => {
    const inner = select(studio(method()), 'plannedSplitField')!;
    expect(options(inner)).toEqual([
      ['', '(aucune)'],
      ['fournisseur', 'Fournisseur'],
      ['repartition_prevue', 'Répartition prévue'],
    ]);
    expect(selected(inner)).toBe('repartition_prevue');
  });

  it('non désignés : rien de choisi', () => {
    const html = studio(method(true));
    expect(selected(select(html, 'endDateField')!)).toBe('');
    expect(selected(select(html, 'plannedSplitField')!)).toBe('');
  });
});
