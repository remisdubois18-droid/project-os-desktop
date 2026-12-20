/** EDITEUR, étape E2 — écran de l'éditeur riche en rendu statique : repères du champ, barre d'outils en français, un seul arrêt de tabulation. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichEditor } from '../../src/renderer/components/rich-editor/RichEditor';
import { RichEditorCore } from '../../src/renderer/components/rich-editor/RichEditorCore';

const noop = () => undefined;
const props = { id: 'item-f-desc', value: '**abc**', onChange: noop, toolbarLabel: 'Mise en forme de la description', onMarksMode: noop, 'aria-describedby': 'h', 'aria-labelledby': 'l', 'aria-invalid': true };

describe('éditeur riche chargé', () => {
  const html = renderToStaticMarkup(createElement(RichEditorCore, props));
  it('la zone garde les repères du champ : id, nom, description, erreur', () => {
    expect(html).toMatch(/<div id="item-f-desc" class="rich-editor-zone" data-invalid="true">/);
    const zone = /<div[^>]*data-testid="rich-editor-input"[^>]*>/.exec(html)?.[0] ?? '';
    for (const attr of ['role="textbox"', 'aria-multiline="true"', 'aria-labelledby="l"', 'aria-describedby="h"', 'aria-invalid="true"', 'tabindex="0"', 'contentEditable="true"']) expect(zone).toContain(attr);
  });
  it('barre en français, nommée, à un seul arrêt de tabulation, état « appuyé » annoncé', () => {
    expect(html).toContain('role="toolbar" aria-label="Mise en forme de la description"');
    // Boutons de la barre ; « Raccourcis et collage » (aide repliée, D-395) est hors de la barre et de son arrêt de tabulation.
    // VIS-11 (audit du 18/12/2026) : boutons en petites icônes ; le nom du geste est leur nom accessible et leur bulle d'aide.
    const buttons = [...html.matchAll(/<button[^>]*data-rich-action[^>]*>.*?<span class="sr-only">([^<]*)<\/span><\/button>/g)].map((b) => [b[0], b[1] ?? ''] as const);
    for (const b of buttons) expect(b[0]).toContain(`title="${b[1]}"`);
    expect(html).toMatch(/<button[^>]*more-help-toggle[^>]*aria-expanded="false"[^>]*>Raccourcis et collage<\/button>/);
    expect(buttons.map((b) => b[1])).toEqual(['Gras', 'Italique', 'Souligné', 'Titre', 'Liste à puces', 'Liste numérotée', 'Lien', 'Modifier avec les signes de mise en forme']);
    expect(buttons.filter((b) => b[0].includes('tabindex="0"'))).toHaveLength(1);
    expect(buttons.filter((b) => b[0].includes('tabindex="-1"'))).toHaveLength(buttons.length - 1);
    for (const b of buttons) expect(b[0]).toContain('aria-pressed="false"');
  });
  it('sans bascule donnée, aucun bouton « avec ses marques »', () => {
    expect(renderToStaticMarkup(createElement(RichEditorCore, { ...props, onMarksMode: undefined }))).not.toContain('Modifier avec les signes de mise en forme');
  });
  it('aucun lien, aucune image, aucun HTML tiré de la valeur', () => {
    const hostile = renderToStaticMarkup(createElement(RichEditorCore, { ...props, value: '<img src=x onerror=alert(1)><a href="javascript:x">x</a>' }));
    expect(hostile).not.toMatch(/<(a|img|script)[\s>]/);
    expect(hostile).not.toContain('href');
  });
});

describe('éditeur riche en attente (chargement à la demande)', () => {
  it('la zone porte déjà l’id et le nom du champ, et offre la saisie « avec ses marques »', () => {
    const html = renderToStaticMarkup(createElement(RichEditor, props));
    expect(html).toMatch(/<div id="item-f-desc" class="rich-editor-zone" role="group" aria-labelledby="l">/);
    expect(html).toContain('role="status"');
    expect(html).toContain('Modifier avec les signes de mise en forme');
  });
});
