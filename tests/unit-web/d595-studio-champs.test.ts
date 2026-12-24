/** D-595, D-596 — éditeurs du Studio : ce que chaque geste écrit dans la méthode, et ce que l'écran montre. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { conditionList, conditionOf, DependentListEditor, FieldWhenEditors, PresentationEditor } from '../../src/renderer/features/studio/FieldRulesEditor';
import { describeEffect, fieldRuleParts } from '../../src/core/studio/method-words';
import { effectOf, effectsFor, TransitionFieldsEditor } from '../../src/renderer/features/studio/TransitionFieldsEditor';
import { CHAMPS_INCIDENT as F, FLUX_INCIDENT } from '../fixtures/champs-sous-condition';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));

const field = (key: string): FieldDef => F.find((f) => f.key === key)!;
const none = () => undefined;

describe('conditions d’un champ', () => {
  it('une seule condition reste simple, plusieurs sont toutes requises, aucune ne laisse rien', () => {
    const a = { op: 'filled', field: 'x' } as const;
    const b = { op: 'filled', field: 'y' } as const;
    expect(conditionOf([a])).toEqual(a);
    expect(conditionOf([a, b])).toEqual({ op: 'all', conditions: [a, b] });
    expect(conditionOf([])).toBeUndefined();
    expect(conditionList({ op: 'all', conditions: [a, b] })).toEqual([a, b]);
    expect(conditionList({ op: 'any', conditions: [a, b] })).toEqual([{ op: 'any', conditions: [a, b] }]);
  });
  it('le champ lui-même n’est pas proposé, ni le statut sans statuts, ni un message', () => {
    const html = renderToStaticMarkup(createElement(FieldWhenEditors, { field: field('motif_urgence'), siblings: F, states: [], idBase: ['f'], onChange: none }));
    expect(html).toContain('Afficher seulement dans certains cas');
    expect(html).not.toContain('value="motif_urgence"');
    expect(html).not.toContain('value="state"');
    expect(html).not.toContain('Message d’explication');
  });
  it('un champ toujours obligatoire n’offre pas d’obligation sous condition', () => {
    const html = renderToStaticMarkup(createElement(FieldWhenEditors, { field: { ...field('solution'), required: true }, siblings: F, states: [], idBase: ['f'], onChange: none }));
    expect(html).not.toContain('Obligatoire seulement');
  });
});

describe('présentation, liste liée et lecture', () => {
  it('une note n’a ni unité ni décimales ; un montant montre un exemple', () => {
    const render = (f: FieldDef) => renderToStaticMarkup(createElement(PresentationEditor, { field: f, idBase: ['f'], onChange: none }));
    expect(render(field('avis'))).not.toContain('Unité');
    expect(render(field('cout'))).toContain('Exemple');
    expect(render(field('solution'))).toBe('');
  });
  it('un choix parent retiré reste visible, pour pouvoir le décocher', () => {
    const cause = { ...field('cause'), options: [{ key: 'panne', label: 'Panne', parents: ['ancien'] }] };
    expect(renderToStaticMarkup(createElement(DependentListEditor, { field: cause, siblings: F, idBase: ['f'], onChange: none }))).toContain('ancien (retiré)');
  });
  it('résume les réglages en français', () => {
    expect(fieldRuleParts(field('motif_urgence'), F)).toEqual(['affiché si Urgent est égal à oui', 'obligatoire si Domaine est égal à « Matériel »']);
    expect(fieldRuleParts(field('cause'), F)).toEqual(['choix selon « Domaine »']);
  });
});

describe('champs d’une transition', () => {
  it('propose les mises à jour qui conviennent au champ', () => {
    expect(effectsFor(field('cloture'))).toEqual(['today', 'value', 'clear']);
    expect(effectsFor(field('clos_par'))).toEqual(['me', 'value', 'clear']);
    expect(effectsFor({ key: 'r', label: 'R', type: 'reference', required: true })).toEqual([]);
    expect(effectOf(field('domaine'), 'value')).toEqual({ field: 'domaine', to: 'value', value: 'materiel' });
    expect(effectOf(field('cloture'), 'clear', true)).toEqual({ field: 'cloture', to: 'clear' });
  });
  it('un champ déjà cité n’est plus proposé ; un champ calculé non plus', () => {
    const html = renderToStaticMarkup(createElement(TransitionFieldsEditor, { t: FLUX_INCIDENT.transitions![0]!, fields: F, idBase: ['t'], onChange: none }));
    const picker = html.slice(html.indexOf('Demander un champ'), html.indexOf('Mises à jour automatiques'));
    expect(picker).toContain('value="contact"');
    expect(picker).not.toContain('value="solution"');
    expect(picker).not.toContain('value="cloture"');
  });
  it('se lit en une phrase', () => {
    expect(describeEffect({ field: 'cloture', to: 'today', onlyIfEmpty: true }, F)).toBe('Clos le prend la date du jour s’il est vide');
    expect(describeEffect({ field: 'domaine', to: 'value', value: 'logiciel' }, F)).toBe('Domaine prend la valeur « Logiciel »');
  });
});
