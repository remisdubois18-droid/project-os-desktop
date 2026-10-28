/**
 * B2 (UC-25) — formulaire des champs du document à la génération : rendu statique (`react-dom/server`) des parties
 * pures de `GenerationFields.tsx`. Les clics et le focus se prouvent à l'e2e (`b2-modeles-champs.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { generationFieldGroups } from '../../src/core/documents/generation-fields';
import { GenerationFields, refusalSummary, yesNoValue } from '../../src/renderer/features/documents/GenerationFields';
import { champsMethod } from '../fixtures/modeles-champs/method';

const defs = champsMethod().objectTypes.find((t) => t.key === 'note')!.fields;
const render = (over: Partial<Parameters<typeof GenerationFields>[0]> = {}, used: string[] = ['echeance']) =>
  renderToStaticMarkup(
    createElement(GenerationFields, {
      groups: generationFieldGroups(defs, used),
      values: {},
      errors: {},
      onChange: () => undefined,
      referenceOptions: (refType) => (refType === 'action' ? [{ id: 'a1', label: 'A-1 — Recenser' }] : []),
      idPrefix: 'g',
      ...over,
    }),
  );

describe('formulaire des champs', () => {
  it('libellé, marque « obligatoire », aide = description du champ, options d’une liste', () => {
    const html = render();
    expect(html).toContain('Nature');
    expect(html).toContain('Le genre de note.');
    expect(html).toContain('Information');
    expect(html).toContain('Décision');
    expect(html).toContain('aria-required="true"');
  });

  it('les champs facultatifs non utilisés sont dans une section repliée « Autres informations (facultatif) » ; le calculé n’y est pas', () => {
    const html = render();
    expect(html).toContain('<details');
    expect(html).toContain('Autres informations (facultatif)');
    expect(html).not.toContain('Montant doublé');
    expect(html.indexOf('Échéance')).toBeLessThan(html.indexOf('Autres informations (facultatif)'));
    expect(html.indexOf('Montant<')).toBeGreaterThan(html.indexOf('Autres informations (facultatif)'));
  });

  it('un refus montre « Ce champ est obligatoire. » sous le champ fautif et ouvre la section qui le porte', () => {
    const html = render({ errors: { nature: 'Ce champ est obligatoire.', montant: '« Montant » doit être ≤ 1000.' } });
    expect(html).toContain('Ce champ est obligatoire.');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/<details[^>]*open/);
  });

  it('oui/non obligatoire sans valeur par défaut : deux choix « Oui » et « Non », aucun présélectionné', () => {
    const html = render();
    const radios = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(2);
    expect(radios.some((r) => r.includes('checked'))).toBe(false);
    expect(html).toContain('Oui');
    expect(html).toContain('Non');
    expect(html).not.toMatch(/type="checkbox"[^>]*name="confidentiel"/);
  });

  it('« Non » est une valeur (false) ; « Oui » vaut true ; une réponse déjà donnée est présélectionnée', () => {
    expect(yesNoValue('non')).toBe(false);
    expect(yesNoValue('oui')).toBe(true);
    const html = render({ values: { confidentiel: false } });
    expect((html.match(/<input[^>]*type="radio"[^>]*>/g) ?? []).filter((r) => r.includes('checked'))).toHaveLength(1);
  });

  it('oui/non facultatif ou à valeur par défaut : case à cocher', () => {
    const facultatif = defs.map((d) => (d.key === 'confidentiel' ? { ...d, required: false } : d));
    const html = render({ groups: generationFieldGroups(facultatif, ['confidentiel']) });
    expect(html).toMatch(/type="checkbox"[^>]*name="confidentiel"|name="confidentiel"[^>]*type="checkbox"/);
  });

  it('référence : propose les éléments du projet ; personne : champ de saisie', () => {
    const html = render({ groups: generationFieldGroups(defs, ['action_liee', 'redacteur']) });
    expect(html).toContain('A-1 — Recenser');
    expect(html).toContain('name="redacteur"');
  });

  it('aucun mot interne ni « (s) »', () => {
    const html = render({ errors: { nature: 'Ce champ est obligatoire.' } });
    for (const mot of ['emplacement', 'Studio', 'trait', 'rattachement', 'fields.', '(s)']) expect(html).not.toContain(mot);
  });
});

describe('résumé du refus', () => {
  it('dit quels champs manquent, avec l’accord du nombre', () => {
    expect(refusalSummary(defs, { nature: 'x' })).toBe('1 champ est à corriger : Nature.');
    expect(refusalSummary(defs, { nature: 'x', confidentiel: 'y' })).toBe('2 champs sont à corriger : Nature, Confidentiel.');
  });
});
