/** D-1519 (GA-32) : dans une méthode proposée par l'IA, « Validation : » ne se lit qu'une fois devant le nom d'un point. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emptyWizardAnswers } from '../../src/core/studio/wizard-model';
import { MethodProposalView } from '../../src/renderer/features/studio/ProposeMethodDialog';

describe('méthode proposée', () => {
  it('ne répète pas le mot « Validation »', () => {
    const answers = { ...emptyWizardAnswers(), name: 'Formations', stepsText: 'Étude\nSession', validations: { 0: 'Validation : Étude', 1: 'Accord du comité' } };
    const html = renderToStaticMarkup(createElement(MethodProposalView, { answers }));
    expect(html).toContain('<li>Validation : Étude</li>');
    expect(html).toContain('<li>Validation : Accord du comité</li>');
  });
});
