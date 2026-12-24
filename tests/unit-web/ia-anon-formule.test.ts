/**
 * IA-ANON, étape 5 (UC-41) — écran de la proposition de formule : résultat calculé sur le poste, « Appliquer au
 * brouillon » seulement pour une formule que les règles de la méthode acceptent.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { FormulaProposalView, formulaConnections } from '../../src/renderer/features/providers/FormulaByAssistant';
import { FORMULA_INTRO, FORMULA_NO_SAMPLE } from '../../src/renderer/features/providers/anonymize-texts';

const expression = { op: 'sub' as const, args: [{ field: 'a' }, { field: 'b' }] };
const html = (p: Parameters<typeof FormulaProposalView>[0]['proposal']) => renderToStaticMarkup(createElement(FormulaProposalView, { proposal: p, fields: [], onApply: () => undefined }));

describe('proposition de formule', () => {
  it('formule acceptée : résultat calculé montré, bouton « Appliquer au brouillon »', () => {
    const markup = html({ expression, next: {} as MethodDefinition, issues: [], samples: [{ ref: 'B-1', title: 'Serveurs', result: 750 }, { ref: 'B-2', title: 'Licences', result: null }] });
    expect(markup).toContain('data-formula-proposal="valide"');
    expect(markup).toContain('750');
    expect(markup).toContain('aucun résultat (valeur manquante)');
    expect(markup).toContain('Appliquer au brouillon');
  });
  it('formule refusée par les règles de la méthode : raisons dites, aucun bouton', () => {
    const markup = html({ expression, next: null, issues: ['La formule de « X » utilise un champ inconnu : b.'], samples: [] });
    expect(markup).toContain('data-formula-proposal="refusee"');
    expect(markup).toContain('champ inconnu');
    expect(markup).not.toContain('<button');
  });
  it('sans élément lisible : l’écran le dit au lieu d’inventer un exemple', () => {
    expect(html({ expression, next: {} as MethodDefinition, issues: [], samples: [] })).toContain(FORMULA_NO_SAMPLE);
  });
  it('le texte de présentation dit que seule la structure part et que rien n’est publié', () => {
    expect(FORMULA_INTRO).toContain('aucune valeur, aucun élément');
    expect(FORMULA_INTRO).toContain('Rien n’est publié');
  });
  it('connexions proposées : celles accordées à l’assistant Administration', () => {
    const cfg = (id: string, assistants: string[]) => ({ id, enabled: true, capability: 'assistant', consent: { by: 'A', at: 'x', destination: 'd', dataSent: [], assistants, kinds: [] } }) as unknown as ProviderConfig;
    expect(formulaConnections([cfg('admin', ['administration']), cfg('projet', ['project'])]).map((c) => c.id)).toEqual(['admin']);
  });
});
