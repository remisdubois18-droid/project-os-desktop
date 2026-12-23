/**
 * T7a — écrans : repère « Cases 2/5 » de la carte du tableau (rendu statique), panneau des listes (lecture du source : un composant
 * à crochets et appels ne se rend pas statiquement). Aucune date du jour.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KanbanCardBadges } from '../../src/renderer/features/projects/views/KanbanCardBadges';
import panelSource from '../../src/renderer/features/projects/ChecklistPanel.tsx?raw';
import editorSource from '../../src/renderer/features/projects/ItemEditor.tsx?raw';

const render = (counts: Parameters<typeof KanbanCardBadges>[0]['counts']) => renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts }));

describe('T7a : repère de la carte du tableau', () => {
  it('« Cases 2/5 » lu en mots avec la référence de la carte ; une icône et « 2/5 » pour l’œil (D-514)', () => {
    const html = render({ comments: 0, files: 0, cases: { done: 2, total: 5 } });
    expect(html).toMatch(/data-count="cases" data-short="2\/5"><svg[^>]*aria-hidden="true".*<span class="sr-only">Cases 2\/5 sur C-4<\/span>/);
    expect(html).not.toMatch(/<img|role="img"|progress/);
  });
  it('rien quand la carte n’a pas de case ou que rien n’est lu', () => {
    expect(render({ comments: 0, files: 0, cases: null })).toBe('');
    expect(render({ comments: 0, files: 0 })).toBe('');
    expect(render(undefined)).toBe('');
  });
  it('s’ajoute aux autres repères dans la même ligne, sans les changer', () => {
    const html = render({ comments: 3, files: 2, cases: { done: 0, total: 1 } });
    expect(html).toContain('Cases 0/1');
    expect(html).toContain('3 commentaires');
    expect(html).toContain('2 pièces jointes');
    expect(html.indexOf('Cases 0/1')).toBeLessThan(html.indexOf('3 commentaires'));
  });
});

describe('T7b : repère « 1 case en retard »', () => {
  it('écrit en mots, avec la référence de la carte ; rien à zéro ; rien sur une carte « Terminé »', () => {
    const html = renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts: { comments: 0, files: 0, cases: { done: 0, total: 3 }, late: 1 } }));
    expect(html).toMatch(/data-count="late"[^>]*>1 case en retard<span class="sr-only"> sur C-4<\/span>/);
    expect(html).toContain('Cases 0/3');
    const two = renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts: { comments: 0, files: 0, cases: { done: 0, total: 3 }, late: 2 } }));
    expect(two).toContain('2 cases en retard');
    expect(render({ comments: 0, files: 0, cases: null, late: 0 })).toBe('');
    const done = renderToStaticMarkup(createElement(KanbanCardBadges, { itemRef: 'C-4', counts: { comments: 0, files: 0, cases: { done: 0, total: 3 }, late: 1 }, hideLate: true }));
    expect(done).not.toContain('en retard');
    expect(done).toContain('Cases 0/3');
  });
  it('le panneau passe la date du jour en paramètre, n’offre la conversion que pour une carte vivante, garde « En retard » en mots', () => {
    expect(panelSource).toContain('isCaseLate(entry, ctx.today)');
    expect(panelSource).toContain('todayProp ?? toIsoDate(new Date())');
    expect(panelSource).toContain('CASE_LATE');
    expect(panelSource).toContain('const canConvert = !!convert && !deleted;');
    // D-319 : la date s'enregistre au départ du champ ; la personne, choisie dans la liste, dès qu'elle est choisie.
    expect(panelSource).toContain('onBlur={() => save()}');
    expect(panelSource).toContain('save(v);');
  });
});

describe('T7a : panneau des listes', () => {
  const panel = panelSource;
  const editor = editorSource;
  it('la fiche ne garde qu’une ligne d’appel, avec une clé par carte (aucun état d’une carte à l’autre, L6)', () => {
    expect(editor).toMatch(/<ChecklistPanel key=\{item\.id\} itemId=\{item\.id\}/);
    expect(editor).not.toContain('function ChecklistBlock');
  });
  it('aucune lecture de droit (V1 locale, D-428), garde les repères d’essai existants, aucun HTML écrit', () => {
    expect(panel).not.toContain('permissionFor');
    expect(panel).toContain('data-testid="checklist-block"');
    expect(panel).toContain('data-testid="checklist-counter"');
    expect(panel).toContain('data-checklist-entry=');
    expect(panel).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);
  });
  it('clavier : Entrée valide (formulaires), Échap annule un renommage et la confirmation, le focus est rendu (L5)', () => {
    expect(panel.match(/e\.key === 'Escape'/g)!.length).toBeGreaterThanOrEqual(3);
    expect(panel).toContain('autoFocus');
    expect(panel).toContain('pendingFocus');
    expect(panel).toContain(':not(:disabled)');
  });
  it('une écriture à la fois : les contrôles sont désactivés pendant l’appel', () => {
    expect(panel).toMatch(/disabled=\{busy/);
  });
});
