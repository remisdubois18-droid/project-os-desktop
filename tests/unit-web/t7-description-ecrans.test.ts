/** T7c, étapes 13 et 14 — écrans de la description mise en forme (rendu statique) et gestes de la barre (fonctions pures). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DescriptionField } from '../../src/renderer/features/projects/DescriptionField';
import { RichText } from '../../src/renderer/features/projects/RichText';
import { applyGesture } from '../../src/renderer/features/projects/rich-text-text';
import { KanbanCardBadges } from '../../src/renderer/features/projects/views/KanbanCardBadges';

const noop = () => undefined;
const field = (props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(DescriptionField, { id: 'item-f-desc', name: 'desc', value: '', onChange: noop, ...props }));

describe('RichText : éléments de texte seulement', () => {
  it('rend titre, paragraphe, listes, gras et italique', () => {
    const html = renderToStaticMarkup(createElement(RichText, { text: '## Objet\n\nUn **net** et *doux*\n\n- a\n- b\n\n1. un\n2. deux' }));
    expect(html).toContain('<h3>Objet</h3>');
    expect(html).toContain('<strong>net</strong>');
    expect(html).toContain('<em>doux</em>');
    expect(html).toMatch(/<ul><li>a<\/li><li>b<\/li><\/ul>/);
    expect(html).toMatch(/<ol><li>un<\/li><li>deux<\/li><\/ol>/);
  });
  it('une balise écrite s’affiche telle quelle (échappée), sans lien ni image', () => {
    const html = renderToStaticMarkup(createElement(RichText, { text: '<b>x</b> <script>alert(1)</script> <img src=x onerror=y> [a](javascript:z) https://exemple.fr' }));
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toMatch(/<(b|script|img|a)[\s>]/i);
    expect(html).toContain('https://exemple.fr');
  });
});

describe('DescriptionField', () => {
  it('garde les repères du champ (id, nom, aria) et une barre au clavier', async () => {
    // EDITEUR (D-258) : le champ s'ouvre sur l'éditeur riche, chargé à la demande. Le premier rendu statique montre la zone en
    // attente, qui porte déjà l'`id` du champ et offre la saisie « avec ses marques ».
    const props = { 'aria-describedby': 'h', 'aria-labelledby': 'l', 'aria-invalid': true, value: 'abc' };
    const waiting = field(props);
    expect(waiting).toMatch(/<div[^>]*id="item-f-desc"/);
    expect(waiting).toContain('Modifier avec les signes de mise en forme');
    // Une fois le morceau de l'éditeur lu, le même champ rend l'éditeur : barre, aide, `id`, `aria-*` transmis par le champ.
    await import('../../src/renderer/components/rich-editor/RichEditorCore');
    await new Promise((r) => setTimeout(r, 0));
    const html = field(props);
    expect(html).toMatch(/<div[^>]*id="item-f-desc"/);
    expect(html).toContain('aria-describedby="h"');
    expect(html).toContain('aria-labelledby="l"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('role="toolbar"');
    for (const n of ['Gras', 'Italique', 'Souligné', 'Titre', 'Liste à puces', 'Liste numérotée', 'Lien', 'Modifier avec les signes de mise en forme']) expect(html).toContain(n);
    expect(html).toMatch(/aria-pressed="false"/);
    expect(html).toContain('Ctrl+B gras, Ctrl+I italique, Ctrl+U souligné, Ctrl+K lien');
    expect(html).not.toContain('<textarea');
  });
  it('lecture seule : le rendu, sans barre ni zone de saisie', () => {
    const html = field({ readOnly: true, value: '**gras**' });
    expect(html).toContain('<strong>gras</strong>');
    expect(html).not.toContain('toolbar');
    expect(html).not.toContain('<textarea');
    expect(html).toMatch(/id="item-f-desc"/);
  });
});

describe('gestes de la barre', () => {
  it('gras et italique autour de la sélection, ou curseur entre les marques', () => {
    expect(applyGesture('un mot ici', 3, 6, 'bold')).toEqual({ value: 'un **mot** ici', start: 5, end: 8 });
    expect(applyGesture('ab', 1, 1, 'italic')).toEqual({ value: 'a**b', start: 2, end: 2 });
    // Lien : l'adresse est choisie pour être remplacée ; sans texte choisi, le curseur va d'abord au texte.
    const link = applyGesture('un mot ici', 3, 6, 'link');
    expect(link.value).toBe('un [mot](https://) ici');
    expect(link.value.slice(link.start, link.end)).toBe('https://');
    expect(applyGesture('ab', 1, 1, 'link')).toEqual({ value: 'a[](https://)b', start: 2, end: 2 });
  });
  it('titre et puces en début de chaque ligne touchée', () => {
    expect(applyGesture('a\nb\nc', 2, 2, 'heading').value).toBe('a\n## b\nc');
    expect(applyGesture('a\nb\nc', 0, 5, 'bullets').value).toBe('- a\n- b\n- c');
    expect(applyGesture('a\nb\nc', 0, 5, 'numbers').value).toBe('1. a\n2. b\n3. c');
  });
  it('bornes hostiles : jamais d’exception', () => {
    expect(applyGesture('', 5, -3, 'bold').value).toBe('****');
    expect(applyGesture('x', 9, 9, 'numbers').value).toBe('1. x');
  });
});

describe('pastille « Description » (étape 14)', () => {
  it('écrit « Description » avec le nom de la carte pour les lecteurs d’écran, rien sinon', () => {
    const on = renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts: undefined, hasDescription: true }));
    expect(on).toContain('data-count="description"');
    expect(on).toContain('Description');
    expect(on).toContain('sur C-4');
    expect(renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts: undefined, hasDescription: false }))).toBe('');
    expect(renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts: undefined }))).toBe('');
  });
});
