/**
 * Tranche l3-6 (D-293 Q28) : écrans du choix « déplacer une carte change son statut ». Rendu statique (modèle : `klibre-ecrans.test.ts`)
 * et textes. Audit US-029 : sans réponse, le statut suit la colonne (aucun bandeau de question) ; la ligne du tableau dit le mode ; la fenêtre de commentaire ou d'exception et le panneau de refus nomment la carte et les raisons ; vocabulaire sans jargon ni
 * « (s) ». Le geste de bout en bout est essayé par `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`. Essai écrit avant le code.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../src/renderer/components/toast';
import { KanbanModeNote } from '../../src/renderer/features/projects/views/KanbanModeNote';
import { KanbanStatusDialog } from '../../src/renderer/features/projects/views/KanbanStatusDialog';
import { KanbanTransitionDialog } from '../../src/renderer/features/projects/views/KanbanTransitionDialog';
import * as T from '../../src/renderer/features/projects/views/kanban-status-messages';
import { MODE_STEPS_WHY } from '../../src/renderer/features/projects/views/kanban-columns-messages';
import { followMode } from '../../src/renderer/features/projects/views/use-status-follow';

const INTERNAL = /(?<![\p{L}\p{N}])(?:flux|workflows?|transitions?|rangs?|revs?|dérogations?|clés?|identifiants?|builtin)(?![\p{L}\p{N}])|\(s\)/iu;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const render = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));

describe('le mode par défaut (audit US-029)', () => {
  it('sans réponse, le statut suit la colonne ; « non » seulement après un choix explicite', () => {
    expect(followMode(null)).toBe('oui');
    expect(followMode(undefined)).toBe('oui');
    expect(followMode({ followsStatus: true, setAt: 'x', setBy: 'C' })).toBe('oui');
    expect(followMode({ followsStatus: false, setAt: 'x', setBy: 'C' })).toBe('non');
  });
  it('plus aucun bandeau de question ni réponse « Plus tard »', () => {
    expect(Object.keys(T)).not.toContain('QUESTION_TEXT');
    expect(Object.keys(T)).not.toContain('ANSWER_LATER');
    expect(Object.keys(T)).not.toContain('FOLLOW_LINE_WAIT');
  });
});

describe('la ligne du tableau', () => {
  const note = (follow: Record<string, unknown> | undefined) =>
    render(createElement(KanbanModeNote, { steps: true, methodName: 'Hybride', limited: false, defaultWhyOpen: true, ...(follow ? { follow } : {}) } as never));
  it('« Oui » : la phrase seule (C6 : « Changer… » est une entrée du menu du tableau), un « Pourquoi ? » neuf', () => {
    const html = note({ mode: 'oui', canChange: true, noStatusColumn: false });
    expect(html).toContain('data-status-follow="oui"');
    expect(html).toContain('data-board-mode="free"');
    const t = text(html);
    expect(t).toContain('Déplacer une carte change son statut');
    expect(t).not.toContain('choix du chef de projet');
    expect(t).not.toContain('Changer…');
    expect(html).not.toContain('data-testid="kanban-mode-line"'); // une seule phrase sur la ligne
    expect(t).toContain(T.MODE_FOLLOW_WHY);
    expect(t).not.toContain(MODE_STEPS_WHY);
  });
  it('« Non » : la phrase inverse, l’explication d’avant ; jamais de « Changer… » sur la ligne', () => {
    const html = note({ mode: 'non', canChange: false, noStatusColumn: false });
    expect(html).toContain('data-status-follow="non"');
    const t = text(html);
    expect(t).toContain('Déplacer une carte ne change pas son statut (choix du chef de projet)');
    expect(t).not.toContain('Changer…');
    expect(t).toContain(MODE_STEPS_WHY);
  });
  it('aucune colonne ne correspond à un statut : le « Pourquoi ? » le dit', () => {
    const t = text(note({ mode: 'oui', canChange: true, noStatusColumn: true }));
    expect(t).toContain('Déplacer une carte la range, sans changer son statut');
    expect(t).not.toContain('Déplacer une carte change son statut');
    expect(t).toContain('Aucune colonne de ce tableau ne correspond à un statut de la méthode : déplacer une carte ne fait que la ranger.');
  });
  it('sans `follow` (tableau sans statuts communs) : aucune ligne de choix', () => {
    const html = render(createElement(KanbanModeNote, { steps: false, methodName: 'Libre', limited: false }));
    expect(html).not.toContain('data-status-follow');
    expect(text(html)).not.toContain('choix du chef de projet');
  });
});

describe('fenêtre du choix', () => {
  it('les deux choix avec leur aperçu ; retour à « Non » : les cartes qui reviennent', () => {
    const t = text(render(createElement(KanbanStatusDialog, { current: true, previewYes: [], previewNo: ['A-2', 'A-5'], busy: false, error: null, onConfirm: () => undefined, onClose: () => undefined })));
    expect(t).toContain('Avec « Non », les cartes reviennent dans la colonne où elles sont rangées : A-2, A-5.');
    expect(t).toContain('Les gestes groupés');
  });
});

describe('refus, commentaire et exception justifiée', () => {
  const base = { cardRef: 'A-3', fromLabel: 'À faire', toLabel: 'Terminée', optionLabel: 'Terminer', columnLabel: 'À faire', reasons: ['Reliez au moins un document à la tâche avant de la terminer.'], busy: false, error: null, onSubmit: () => undefined, onDerogate: () => undefined, onClose: () => undefined };
  it('passage non prévu : la carte, les deux statuts, la carte reste', () => {
    const html = render(createElement(KanbanTransitionDialog, { ...base, kind: 'not-planned', reasons: [], derogable: false }));
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain('A-3 ne peut pas passer de « À faire » à « Terminée » : la méthode ne prévoit pas ce passage. La carte reste dans « À faire ».');
  });
  it('passage refusé : les raisons du noyau ; exception offerte seulement si la méthode la permet', () => {
    const t = text(render(createElement(KanbanTransitionDialog, { ...base, kind: 'refused', derogable: true })));
    expect(t).toContain('A-3 ne peut pas passer à « Terminée »');
    expect(t).toContain('Reliez au moins un document à la tâche avant de la terminer.');
    expect(t).toContain('Exception justifiée…');
    expect(text(render(createElement(KanbanTransitionDialog, { ...base, kind: 'refused', derogable: false })))).not.toContain('Exception justifiée…');
  });
  it('commentaire exigé et motif d’exception : libellés de la fiche', () => {
    expect(text(render(createElement(KanbanTransitionDialog, { ...base, kind: 'comment', reasons: [], derogable: false })))).toContain('Commentaire pour « Terminer »');
    const t = text(render(createElement(KanbanTransitionDialog, { ...base, kind: 'derogation', derogable: true })));
    expect(t).toContain('Motif de l’exception justifiée (« Terminer »)');
    expect(t).toContain('L’exception justifiée et les conditions non remplies seront tracées dans l’historique.');
    expect(t).toContain('Passer avec une exception justifiée');
  });
});

describe('vocabulaire de kanban-status-messages', () => {
  const all: string[] = [];
  for (const [, v] of Object.entries(T)) {
    if (typeof v === 'string') all.push(v);
    else if (typeof v === 'function') {
      for (const args of [[['A-1', 'A-2']], [[]], ['A-3', 'À faire', 'Terminée'], ['A-3', 'En cours', 2, 4, 'En cours'], ['Une raison.'], ['A-3', 'Une raison.', 'À faire'], ['Terminer'], [true], [false]]) {
        try {
          all.push(String((v as (...a: unknown[]) => unknown)(...args)));
        } catch {
          /* jeu d'arguments suivant */
        }
      }
    }
  }
  it('aucun mot interne, aucun « (s) », « Project OS » en deux mots', () => {
    expect(all.length).toBeGreaterThan(20);
    for (const s of all) {
      expect(s, s).not.toMatch(INTERNAL);
      expect(s, s).not.toMatch(/ProjectOS|Project-OS/);
    }
  });
  it('pluriels par `plural` : une carte, plusieurs cartes, aucune', () => {
    expect(T.previewYes(['A-1'])).toBe('Avec « Oui », 1 carte rejoindra la colonne de son statut : A-1.');
    expect(T.previewYes([])).toBe('Avec « Oui », aucune carte ne change de colonne.');
    expect(T.previewNo([])).toBe('Avec « Non », aucune carte ne change de colonne.');
  });
});
