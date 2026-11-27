/**
 * BAO-22 (D-259), étape 1b — écran de la matrice de décision. Rendus réels (`react-dom/server`). Le score montré est celui de
 * l'aide de BAO-17 (par `scoreDecisionMatrix`) ; la phrase « Ce score aide à comparer ; il ne décide pas. » est à côté du score ;
 * aucune option n'est « retenue », aucun bouton « Décider » ; lecture seule sans bouton ni champ ; aucun appel.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DecisionMatrixData } from '../../src/core/analyses/model';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: (method: string) => {
      calls.push(method);
      return Promise.reject(new Error(`appel inattendu : ${method}`));
    },
    toApiError: (e: unknown) => e,
  }),
);

const { DecisionMatrixContent } = await import('../../src/renderer/features/analyses/DecisionMatrixContent');
const { MATRIX_AID_NOTE, cleanMatrix, nextMatrixId, scoreText, creatableKinds } = await import('../../src/renderer/features/analyses/analyses-text');
const source = (await import('../../src/renderer/features/analyses/DecisionMatrixContent.tsx?raw')).default;

const DATA: DecisionMatrixData = {
  criteria: [
    { id: 'c1', label: 'Coût', weight: 3, direction: 'higher_worse' },
    { id: 'c2', label: 'Qualité', weight: 2, direction: 'higher_better' },
  ],
  options: [
    { id: 'o1', label: 'Logiciel A', scores: { c1: 2, c2: 5 } }, // 85
    { id: 'o2', label: 'Logiciel B', scores: { c1: 4, c2: 3 } }, // 35
    { id: 'o3', label: 'Logiciel C', scores: { c1: 1 } }, // incomplète
    { id: 'o5', label: 'Logiciel E', scores: { c1: 2, c2: 5 } }, // 85, à égalité
  ],
};
const render = (data: DecisionMatrixData, editable: boolean) => renderToStaticMarkup(createElement(DecisionMatrixContent, { data, editable, onChange: () => undefined, ctx: {} as never }));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('matrice de décision à l’écran', () => {
  it('lecture : notes, score en pour cent, rang proposé, « à égalité », « incomplète », phrase de l’aide ; aucun bouton ni champ', () => {
    const html = render(DATA, false);
    expect(html).not.toMatch(/<button|<input|<select/);
    expect(html).toContain(MATRIX_AID_NOTE);
    expect(MATRIX_AID_NOTE).toBe('Ce score aide à comparer ; il ne décide pas.');
    const t = text(html);
    // Résultat dans l'ordre du score ; égalité dans l'ordre de saisie ; option incomplète à la fin, sans score ni rang.
    expect(t).toContain('Logiciel A 85 % 1 (à égalité)');
    expect(t).toContain('Logiciel E 85 % 1 (à égalité)');
    expect(t).toContain('Logiciel B 35 % 3 Complète'); // A et E au rang 1, B troisième (rang de compétition)
    expect(t).toContain('Logiciel C — — Incomplète : 1 note sur 2');
    expect(t.indexOf('Logiciel A 85 %')).toBeLessThan(t.indexOf('Logiciel E 85 %'));
    expect(t.indexOf('Logiciel E 85 %')).toBeLessThan(t.indexOf('Logiciel B 35 %'));
    expect(t.indexOf('Logiciel B 35 %')).toBeLessThan(t.indexOf('Logiciel C — —'));
    // Poids et sens des critères écrits.
    expect(t).toContain('Coût (poids 3, plus haut = moins bien)');
    expect(t).toContain('Qualité (poids 2, plus haut = mieux)');
    expect(html).not.toMatch(/retenue|Décider|choisie/i);
    expect(calls).toEqual([]);
  });

  it('phrase de l’aide à côté du score : dans la même section que le tableau du résultat', () => {
    const html = render(DATA, false);
    const section = html.match(/<section[^>]*data-matrice="resultat"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
    expect(section).toContain(MATRIX_AID_NOTE);
    expect(section).toContain('85 %');
  });

  it('modifiable : nom, poids (1 à 10) et sens des critères ; note par option (vide, 1 à 5) ; ajouter et retirer ; pas de « Décider »', () => {
    const html = render(DATA, true);
    expect(html).toContain('aria-label="Nom du critère 1"');
    expect(html).toContain('aria-label="Poids de Coût"');
    expect(html).toContain('aria-label="Sens de Coût"');
    expect(html).toContain('aria-label="Nom de l’option 2"');
    expect(html).toContain('aria-label="Note de Logiciel C pour Qualité"');
    for (const b of ['Ajouter un critère', 'Ajouter une option', 'Retirer le critère Coût', 'Retirer l’option Logiciel A']) expect(html).toContain(b);
    const poids = html.match(/<select aria-label="Poids de Coût"[\s\S]*?<\/select>/)![0];
    expect([...poids.matchAll(/<option value="(\d+)"/g)].map((m) => m[1])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    const note = html.match(/<select aria-label="Note de Logiciel C pour Qualité"[\s\S]*?<\/select>/)![0];
    expect([...note.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1])).toEqual(['', '1', '2', '3', '4', '5']);
    expect(html).toContain(MATRIX_AID_NOTE);
    expect(html).not.toMatch(/Décider|retenue/i);
  });

  it('vide : phrase d’aide à la saisie, aucun score', () => {
    const t = text(render({ criteria: [], options: [] }, false));
    expect(t).toContain('Aucun critère ni option : ajoutez des critères et des options pour comparer.');
    expect(t).not.toContain('%');
  });

  it('aides : nom du suivant, texte du score, nettoyage avant l’envoi', () => {
    expect(nextMatrixId('c', ['c1', 'c7', 'o2'])).toBe('c8');
    expect(nextMatrixId('o', [])).toBe('o1');
    expect(scoreText(85.00000000000001)).toBe('85 %');
    expect(scoreText(100 / 3)).toBe('33,3 %');
    expect(scoreText(null)).toBe('—');
    expect(
      cleanMatrix({
        criteria: [
          { id: 'c1', label: '  Coût ', weight: 3, direction: 'higher_worse' },
          { id: 'c2', label: '  ', weight: 1, direction: 'higher_better' },
        ],
        options: [
          { id: 'o1', label: ' A ', scores: { c1: 2, c9: 4 } },
          { id: 'o2', label: '', scores: {} },
        ],
      }),
    ).toEqual({ criteria: [{ id: 'c1', label: 'Coût', weight: 3, direction: 'higher_worse' }], options: [{ id: 'o1', label: 'A', scores: { c1: 2 } }] });
  });

  it('la matrice est offerte à la création ; le dossier d’opportunité aussi (étape 3)', () => {
    expect(creatableKinds().map((k) => k.kind)).toEqual(['swot', 'pareto', 'ishikawa', 'decision_matrix', 'opportunity']);
  });

  it('garde de source : le score vient de `scoreDecisionMatrix` (aide de BAO-17) ; aucun calcul, aucun `call(`', () => {
    expect(source).toMatch(/scoreDecisionMatrix\(/);
    expect(source).not.toMatch(/\bcall\(/);
    expect(source).not.toMatch(/weight\s*\*|\*\s*[a-z.]*weight/i);
  });
});
