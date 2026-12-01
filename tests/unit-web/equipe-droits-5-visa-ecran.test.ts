/**
 * EQUIPE-DROITS, étape 5 (UC-18 ; D-274, Q-5-2 : avertir seulement) — écran « Validation des temps » (rendu statique) : la phrase du viseur
 * sans personne liée, une fois, au-dessus du tableau ; la phrase de ligne pour la personne sans compte qui porte le nom du compte ; les
 * gestes restent offerts ; rien sans les drapeaux du serveur (`tests/integration/equipe-droits-5-viseur.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TimesheetReviewSettings } from '../../src/core/contracts/api/timesheets';
import { ReviewView } from '../../src/renderer/features/timesheets/ReviewView';

const MISSING =
  'Votre compte n’est lié à aucune personne de la liste des personnes : l’outil ne reconnaît pas vos propres temps dans ce tableau. Ne visez pas vos propres temps ; demandez à un autre chef de projet ou à l’administrateur de relier votre compte à votre personne.';
const LIKE = 'Cette personne porte le nom de votre compte : si ce sont vos temps, ne les visez pas.';
const ALL = { settings: true, approve: true, refuse: true, unapprove: true };
const base: TimesheetReviewSettings = { projectId: 'p-1', asOf: '2026-12-02', mode: 'visa', period: 'month', canManage: true, canReview: true, gestures: ALL };
const NOV = { start: '2026-11-01', end: '2026-11-30' };
const periods: NonNullable<TimesheetReviewSettings['periods']> = [
  { personId: 'h', name: 'Hugo', ...NOV, state: 'to_review', quantity: 2, entries: 1 },
  { personId: 'm', name: 'Marc', ...NOV, state: 'to_review', quantity: 2, entries: 1, namedLikeCaller: true },
];
const noop = () => undefined;
const render = (settings: TimesheetReviewSettings) =>
  renderToStaticMarkup(createElement(ReviewView, { ids: 'v', settings, unit: 'j', writable: true, busy: false, onSettings: noop, onApprove: noop, onUnapprove: noop, onRefuse: noop }));
const count = (html: string, text: string) => html.split(text).length - 1;
const rowOf = (html: string, name: string) => new RegExp(`<tr[^>]*><th scope="row">${name}</th>[\\s\\S]*?</tr>`).exec(html)![0];

describe('EQUIPE-DROITS 5 — écran du visa : viseur sans personne liée', () => {
  it('la phrase une fois, au-dessus du tableau (note) ; la phrase de ligne sur « Marc » seul ; « Viser » et « Refuser » restent offerts sur cette ligne', () => {
    const html = render({ ...base, ownPersonMissing: true, periods });
    expect(count(html, MISSING)).toBe(1);
    expect(html).toContain(`<p class="timesheets-note" role="note" data-timesheets="validation-sans-personne">${MISSING}</p>`);
    expect(html.indexOf('validation-sans-personne')).toBeLessThan(html.indexOf('validation-etats'));
    expect(count(html, LIKE)).toBe(1);
    const marc = rowOf(html, 'Marc');
    expect(marc).toContain('data-timesheets="validation-nom-du-compte"');
    expect(marc).toContain(LIKE);
    expect(marc).toContain('aria-label="Viser les temps de Marc du 01/11/2026 au 30/11/2026"');
    expect(marc).toContain('aria-label="Refuser les temps de Marc du 01/11/2026 au 30/11/2026"');
    expect(marc).not.toContain('validation-propres-temps');
    const hugo = rowOf(html, 'Hugo');
    expect(hugo).not.toContain('validation-nom-du-compte');
    expect(hugo).toContain('aria-label="Viser les temps de Hugo');
  });

  it('avertissement sans aucune ligne homonyme : la phrase du haut seule', () => {
    const html = render({ ...base, ownPersonMissing: true, periods: [periods[0]!] });
    expect(count(html, MISSING)).toBe(1);
    expect(html).not.toContain(LIKE);
    expect(html).not.toContain('validation-nom-du-compte');
  });

  it('sans les drapeaux du serveur : aucune des deux phrases (compte lié, poste seul, lecteur)', () => {
    const plain = periods.map(({ namedLikeCaller: _n, ...r }) => r);
    for (const settings of [{ ...base, periods: plain }, { ...base, canReview: false, gestures: { ...ALL, approve: false } }, { ...base, mode: 'none' as const }]) {
      const html = render(settings);
      expect(html).not.toContain('validation-sans-personne');
      expect(html).not.toContain(MISSING);
      expect(html).not.toContain(LIKE);
    }
  });
});
