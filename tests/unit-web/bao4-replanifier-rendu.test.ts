/**
 * BAO-4 relance 5 (relecture m6 et m9, UC-18) — rendu statique (`react-dom/server`) de la section « À replanifier » : sur un
 * projet non modifiable (`canApply` faux), aucun bouton « Appliquer », les propositions se lisent et une phrase dit pourquoi ;
 * sinon, un bouton par date proposée. Et la phrase de
 * l'élément annulé qui porte des temps (pourquoi l'écart total ne se recalcule pas à la main depuis le pied du tableau).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cancelledVarianceText } from '../../src/renderer/features/timesheets/model';
import type { ReplanEntry } from '../../src/renderer/features/timesheets/replan';
import { ReplanView } from '../../src/renderer/features/timesheets/ReplanView';

const entry: ReplanEntry = {
  itemId: 'a-1',
  ref: 'A-1',
  title: 'Migration',
  rev: 4,
  endKey: 'echeance',
  remaining: 6,
  end: '2026-10-07',
  start: '2026-09-24',
  pace: { date: '2026-10-15', rhythm: 1, text: 'Au rythme prévu : …' },
  capacity: { date: null, text: 'Selon la capacité : pas de proposition, capacité non lue (la lecture de la charge du projet, rubrique « Charge », a échoué).' },
  note: null,
};
const noop = () => undefined;
const render = (canApply: boolean, startOpen = true) =>
  renderToStaticMarkup(
    createElement(ReplanView, { ids: 'r', startOpen, text: '1 élément à replanifier : …', entries: [entry], canApply, unit: 'j', asOf: '2026-10-08', busy: false, errors: new Map(), onApply: noop, onDismiss: noop, onOpen: noop }),
  );

describe('relecture m6 — « Appliquer cette date » seulement sur un projet modifiable', () => {
  it('projet non modifiable (`canApply` faux) : aucun bouton « Appliquer », la proposition se lit, la phrase de lecture est là', () => {
    const html = render(false);
    expect(html).not.toContain('Appliquer cette date');
    expect(html).not.toMatch(/aria-label="Appliquer le/);
    expect(html).toContain('Au rythme prévu : …');
    expect(html).toContain('data-timesheets="a-replanifier-lecture"');
    // « Ne pas appliquer » ne change rien (fermeture locale) : il reste offert.
    expect(html).toContain('Ne pas appliquer');
  });

  it('projet modifiable : un bouton pour la seule proposition qui a une date, pas de phrase de lecture', () => {
    const html = render(true);
    expect(html.match(/<button[^>]*Appliquer cette date/g)?.length).toBe(1);
    expect(html).toContain('Appliquer cette date (15/10/2026)');
    expect(html).not.toContain('data-timesheets="a-replanifier-lecture"');
  });
});

describe('D-1511 — la section tient en une ligne tant qu’on ne l’ouvre pas', () => {
  it('repliée : son nom et son nombre se lisent, le reste est caché ; dépliée à l’arrivée d’un lien', () => {
    expect(render(true, false)).toMatch(/aria-expanded="false" aria-controls="r-replan-body">.*À replanifier \(1\)<\/button><\/h2><div id="r-replan-body" hidden="">/);
    expect(render(true)).toMatch(/aria-expanded="true".*<div id="r-replan-body">/);
  });
});

describe('relecture m9 — élément annulé qui porte des temps', () => {
  it('une phrase dit pourquoi l’écart total ne se recalcule pas à la main ; aucune sans annulé à temps', () => {
    expect(cancelledVarianceText([{ status: 'cancelled', actual: 0 }, { status: 'open', actual: 3 }])).toBeNull();
    expect(cancelledVarianceText([{ status: 'cancelled', actual: 3 }])).toBe(
      '1 élément annulé porte des temps : ils restent dans la charge réalisée, mais un élément annulé n’a ni reste ni écart. L’écart total ne se recalcule donc pas à la main depuis le pied du tableau (charge réalisée + charge restante − charge totale).',
    );
    expect(cancelledVarianceText([{ status: 'cancelled', actual: 3 }, { status: 'cancelled', actual: 1 }])).toMatch(/^2 éléments annulés portent des temps : /);
  });
});
