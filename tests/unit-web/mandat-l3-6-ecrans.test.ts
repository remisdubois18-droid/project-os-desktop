/**
 * Tranche l3-6 (D-293 Q28) : écrans du choix « déplacer une carte change son statut ». Rendu statique (modèle : `klibre-ecrans.test.ts`)
 * et textes. Le bandeau n'est offert qu'avec le droit, sur un projet modifiable, éligible et sans réponse ; la ligne du tableau dit le
 * mode ; la fenêtre de commentaire ou d'exception et le panneau de refus nomment la carte et les raisons ; vocabulaire sans jargon ni
 * « (s) ». Le geste de bout en bout est essayé par `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`. Essai écrit avant le code.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../src/renderer/components/toast';
import { KanbanModeNote } from '../../src/renderer/features/projects/views/KanbanModeNote';
import { KanbanStatusDialog } from '../../src/renderer/features/projects/views/KanbanStatusDialog';
import { KanbanStatusQuestion } from '../../src/renderer/features/projects/views/KanbanStatusQuestion';
import { KanbanTransitionDialog } from '../../src/renderer/features/projects/views/KanbanTransitionDialog';
import * as T from '../../src/renderer/features/projects/views/kanban-status-messages';
import { MODE_STEPS_WHY } from '../../src/renderer/features/projects/views/kanban-columns-messages';
import { followMode, statusQuestionVisible } from '../../src/renderer/features/projects/views/use-status-follow';

const INTERNAL = /(?<![\p{L}\p{N}])(?:flux|workflows?|transitions?|rangs?|revs?|dérogations?|clés?|identifiants?|builtin)(?![\p{L}\p{N}])|\(s\)/iu;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const render = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));

describe('le bandeau de la première utilisation', () => {
  const base = { choice: null, canSet: true, writable: true, copy: false, limited: false, eligible: true, later: false } as const;
  it('offert seulement avec le droit, sur un projet modifiable, éligible, hors copie et lecture limitée, sans réponse ni « Plus tard »', () => {
    expect(statusQuestionVisible(base)).toBe(true);
    expect(statusQuestionVisible({ ...base, canSet: false })).toBe(false);
    expect(statusQuestionVisible({ ...base, writable: false })).toBe(false);
    expect(statusQuestionVisible({ ...base, copy: true })).toBe(false);
    expect(statusQuestionVisible({ ...base, limited: true })).toBe(false);
    expect(statusQuestionVisible({ ...base, eligible: false })).toBe(false);
    expect(statusQuestionVisible({ ...base, later: true })).toBe(false);
    expect(statusQuestionVisible({ ...base, choice: { followsStatus: false, setAt: 'x', setBy: 'Claire' } })).toBe(false);
    expect(statusQuestionVisible({ ...base, choice: undefined })).toBe(false);
  });
  it('rendu : une région titrée, la question, trois réponses et l’aperçu', () => {
    const html = render(createElement(KanbanStatusQuestion, { preview: ['A-1', 'A-4', 'A-7'], busy: false, error: null, onAnswer: () => undefined, onLater: () => undefined }));
    expect(html).toContain('role="region"');
    expect(html).toContain('data-testid="kanban-status-question"');
    const t = text(html);
    expect(t).toContain('Déplacer une carte doit-il changer le statut de l’action et l’avancement du projet ?');
    for (const b of ['Oui, le statut suit la colonne', 'Non, le tableau reste un rangement', 'Plus tard']) expect(t).toContain(b);
    expect(t).toContain('Avec « Oui », 3 cartes rejoindront la colonne de leur statut : A-1, A-4, A-7.');
  });
  it('mode dit à la ligne : « oui », « non », « attente »', () => {
    expect(followMode(null)).toBe('attente');
    expect(followMode({ followsStatus: true, setAt: 'x', setBy: 'C' })).toBe('oui');
    expect(followMode({ followsStatus: false, setAt: 'x', setBy: 'C' })).toBe('non');
  });
});

describe('la ligne du tableau', () => {
  const note = (follow: Record<string, unknown> | undefined) =>
    render(createElement(KanbanModeNote, { steps: true, methodName: 'Hybride', limited: false, defaultWhyOpen: true, ...(follow ? { follow } : {}) } as never));
  it('« Oui » : la phrase, « Changer… » pour qui a le droit, un « Pourquoi ? » neuf', () => {
    const html = note({ mode: 'oui', canChange: true, noStatusColumn: false, onChange: () => undefined });
    expect(html).toContain('data-status-follow="oui"');
    expect(html).toContain('data-board-mode="free"');
    const t = text(html);
    expect(t).toContain('Déplacer une carte change son statut (choix du chef de projet)');
    expect(t).toContain('Changer…');
    expect(t).toContain(T.MODE_FOLLOW_WHY);
    expect(t).not.toContain(MODE_STEPS_WHY);
  });
  it('« Non » : la phrase inverse, l’explication d’avant ; sans le droit, pas de « Changer… »', () => {
    const html = note({ mode: 'non', canChange: false, noStatusColumn: false, onChange: () => undefined });
    expect(html).toContain('data-status-follow="non"');
    const t = text(html);
    expect(t).toContain('Déplacer une carte ne change pas son statut (choix du chef de projet)');
    expect(t).not.toContain('Changer…');
    expect(t).toContain(MODE_STEPS_WHY);
  });
  it('aucune colonne ne correspond à un statut : le « Pourquoi ? » le dit', () => {
    const t = text(note({ mode: 'attente', canChange: true, noStatusColumn: true, onChange: () => undefined }));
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
