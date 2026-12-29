/**
 * CH-70 tranche B.1 — UI-07 « Premier projet et états vides guidés » : l'assistant annonce ses deux étapes et
 * décrit les champs réellement obligatoires de la méthode choisie — jamais « seul le nom » quand la méthode en
 * impose d'autres. Le parcours complet (retour sans perte, création du premier objet) est couvert côté produit
 * assemblé (`tests/e2e/ux-six-familles.spec.ts`, parcours de création existants).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { NewProjectWizard, requiredFieldsSentence } from '../../src/renderer/features/projects/NewProjectWizard';

/** Enregistrement minimal d'une version de méthode pour l'essai (seule la définition est lue). */
function recordOf(projectFields: MethodVersionRecord['definition']['projectFields']): MethodVersionRecord {
  return { definition: { ...blankMethod, projectFields } } as MethodVersionRecord;
}

describe('UI-07 — étapes de l’assistant annoncées', () => {
  it('l’étape 1 est annoncée avec le choix de méthode, sans total tant que la méthode n’est pas lue (UXI-11)', () => {
    const html = renderToStaticMarkup(createElement(NewProjectWizard, { onClose: () => {}, onCreated: () => {} }));
    expect(html).toContain('>Étape 1</p>');
    expect(html).toContain('data-testid="wizard-step"');
    expect(html).toContain('Méthode du projet');
  });
});

describe('UI-07 — champs obligatoires exacts', () => {
  it('définition non encore lue : aucune affirmation sur les champs requis', () => {
    expect(requiredFieldsSentence(undefined)).toBeNull();
  });

  it('méthodes sans champ de fiche obligatoire : seul le nom est obligatoire', () => {
    const record = { definition: simpleMethod } as MethodVersionRecord;
    expect(requiredFieldsSentence(record)).toBe('Seul le nom du projet est obligatoire.');
    expect(requiredFieldsSentence(recordOf([]))).toBe('Seul le nom du projet est obligatoire.');
  });

  it('méthode exigeant d’autres champs : la phrase les nomme tous', () => {
    const record = recordOf([
      { key: 'code', label: 'Code affaire', type: 'text', required: true },
      { key: 'pole', label: 'Pôle', type: 'text' },
      { key: 'debut', label: 'Début', type: 'date', required: true },
    ]);
    expect(requiredFieldsSentence(record)).toBe('Champs obligatoires : Nom du projet, Code affaire, Début.');
  });
});
