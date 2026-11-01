/**
 * TL3B-EXPORT-CHOIX, étape 2 — les phrases du choix à l'export : françaises, sans jargon, et les passages d'autres chantiers
 * qui disaient « l'export n'en tient pas compte » gardent leur texte par défaut. Rendu statique de la barre et de la mention ;
 * la fenêtre d'export elle-même (état local « ouverte ») n'est pas rendable statiquement : elle est essayée par l'e2e
 * `tests/e2e/tl3b-export-choix.spec.ts`. Essais écrits dans la même passe que le code.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EXPORT_CHOICE_LEGEND, EXPORT_NO_CHOICE, EXPORT_SHOWN_EMPTY, EXPORT_SHOWN_TOO_MANY, exportSentences } from '../../src/renderer/features/documents/export-scope';
import { ArchiveMention } from '../../src/renderer/features/projects/views/KanbanArchivePanel';
import { KanbanFilterBar } from '../../src/renderer/features/projects/views/KanbanFilterBar';
import { EMPTY_FILTER } from '../../src/renderer/features/projects/views/kanban-filter';
import { SHARED_FILTER_NOTE } from '../../src/renderer/features/projects/views/kanban-filter-messages';
import { archivedMention, archivedMentionChoice } from '../../src/renderer/features/projects/views/kanban-archive-messages';

const JARGON = /\b(rôle|flux|clé|identifiant|itemIds|scope|snapshot|cliché)\b|\(s\)/i;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’');

describe('phrases du choix', () => {
  const cases = [
    { total: 10, shownIds: Array.from({ length: 4 }, (_, i) => `i${i}`), filterActive: true, archived: 0 },
    { total: 10, shownIds: Array.from({ length: 8 }, (_, i) => `i${i}`), filterActive: false, archived: 2 },
    { total: 3, shownIds: ['a', 'b', 'c'], filterActive: true, archived: 0 },
    { total: 5, shownIds: [], filterActive: true, archived: 0 },
    { total: 0, shownIds: [], filterActive: false, archived: 0 },
  ];
  it('claires, sans jargon, sans « (s) », jamais le texte du filtre', () => {
    for (const s of cases) for (const r of [{ query: false, hideClosed: false }, { query: true, hideClosed: true }]) {
      const t = exportSentences(s, r);
      for (const x of [t.headline, t.all, t.shown, t.shownDisabled ?? '']) expect(x).not.toMatch(JARGON);
    }
    for (const x of [EXPORT_NO_CHOICE, EXPORT_CHOICE_LEGEND, EXPORT_SHOWN_EMPTY, EXPORT_SHOWN_TOO_MANY]) expect(x).not.toMatch(JARGON);
  });
});

describe('passages d’autres chantiers : texte par défaut inchangé', () => {
  it('SHARED_FILTER_NOTE : sans paramètre, elle dit encore que l’export n’en tient pas compte (essais de TL3 et D2A)', () => {
    expect(SHARED_FILTER_NOTE()).toMatch(/L’export de la vue n’en tient pas compte\.$/);
    expect(SHARED_FILTER_NOTE('éléments')).toMatch(/L’export de la vue n’en tient pas compte\.$/);
  });
  it('SHARED_FILTER_NOTE : dans la Liste, elle dit que l’on choisit à l’export', () => {
    const t = SHARED_FILTER_NOTE('éléments', 'choice');
    expect(t).toContain('À l’export, vous choisissez : tout, ou seulement ce qui est affiché.');
    expect(t).not.toContain('n’en tient pas compte');
    expect(t.replace(/ À l’export.*$/, '')).toBe(SHARED_FILTER_NOTE('éléments').replace(/ L’export de la vue n’en tient pas compte\.$/, ''));
  });
  it('la barre : la note change seulement avec `exportRule`', () => {
    const bar = (extra: object) => text(renderToStaticMarkup(createElement(KanbanFilterBar, { filter: EMPTY_FILTER, onChange: () => undefined, labels: [], people: [], hidden: 0, defaultOpen: true, shared: true, what: 'éléments', ...extra })));
    expect(bar({})).toContain('n’en tient pas compte');
    expect(bar({ exportRule: 'choice' })).toContain('vous choisissez : tout, ou seulement ce qui est affiché');
    expect(bar({ exportRule: 'choice' })).not.toContain('n’en tient pas compte');
  });
  it('archivedMention garde son texte (essais de T4a) ; la variante de la Liste ajoute la réserve', () => {
    expect(archivedMention(3, true)).toMatch(/L’export de la vue les contient\.$/);
    expect(archivedMention(3, false)).not.toContain('export');
    const t = archivedMentionChoice(3);
    expect(t).toContain('3 éléments archivés masqués.');
    expect(t).toMatch(/L’export de la vue les contient, sauf si vous choisissez « seulement ce qui est affiché »\.$/);
    expect(t).not.toContain('contient. ');
  });
  it('la mention rendue : variante seulement dans la Liste (`exportRule`), Calendrier et Planning inchangés', () => {
    const m = (props: object) => text(renderToStaticMarkup(createElement(ArchiveMention, { count: 2, ...props })));
    expect(m({ withExport: true })).toBe(` ${archivedMention(2, true)} `.replace(/’/g, '’'));
    expect(m({ withExport: true, exportRule: 'choice' })).toContain('sauf si vous choisissez');
    expect(m({ withExport: false })).not.toContain('export');
    expect(m({ withExport: false, exportRule: 'choice' })).not.toContain('export');
    expect(m({ count: 0, withExport: true, exportRule: 'choice' })).toBe('');
  });
});
