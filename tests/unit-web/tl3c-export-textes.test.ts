/**
 * TL3C-EXPORT-VUES, étape 2 — les phrases du choix dans les quatre vues et la façon dont les vues publient leurs lignes.
 * Phrases : françaises, sans jargon, mot pour mot celles de la Liste (seul le nom de la vue change). Leur vérité (leçon 8) est
 * comparée au comportement par `tests/e2e/tl3c-export-vues.spec.ts`. La fenêtre d'export (état local « ouverte ») n'est pas
 * rendable statiquement.
 * ESSAI STATIQUE DE BALAYAGE (déclaré) : les vues sont lues comme du texte (aucun import .tsx) pour prouver que chacune des quatre
 * monte le diffuseur, que le Kanban le monte APRÈS ses sorties anticipées (rien de publié pour un tableau pas prêt ou en mode mixte),
 * que le Calendrier et le Planning disent le choix dans leur mention d'archive, et que plus aucune vue n'envoie de `scope` à l'action.
 * Il ne prouve pas que les valeurs publiées sont justes : c'est le rôle des essais d'unité du registre et de l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { exportSentences } from '../../src/renderer/features/documents/export-scope';
import { ArchiveMention } from '../../src/renderer/features/projects/views/KanbanArchivePanel';
import { KanbanFilterBar } from '../../src/renderer/features/projects/views/KanbanFilterBar';
import { EMPTY_FILTER } from '../../src/renderer/features/projects/views/kanban-filter';
import { SHARED_FILTER_NOTE } from '../../src/renderer/features/projects/views/kanban-filter-messages';
import { archivedMentionChoice } from '../../src/renderer/features/projects/views/kanban-archive-messages';
import calendarSource from '../../src/renderer/features/projects/views/CalendarView.tsx?raw';
import kanbanSource from '../../src/renderer/features/projects/views/KanbanView.tsx?raw';
import listSource from '../../src/renderer/features/projects/views/ListView.tsx?raw';
import timelineSource from '../../src/renderer/features/projects/views/TimelineView.tsx?raw';
import typesSource from '../../src/renderer/features/types.ts?raw';

const JARGON = /\b(rôle|flux|clé|identifiant|itemIds|scope|snapshot|cliché|registre)\b|\(s\)/i;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’');
const SOURCES: Record<string, string> = { 'ListView.tsx': listSource, 'KanbanView.tsx': kanbanSource, 'CalendarView.tsx': calendarSource, 'TimelineView.tsx': timelineSource };
const src = (f: string) => SOURCES[f]!;
const KINDS = ['list', 'kanban', 'calendar', 'timeline'] as const;
const NONE = { query: false, hideClosed: false };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `i${i}`);

describe('phrases par sorte de vue', () => {
  const scopes = [
    { total: 10, shownIds: ids(4), filterActive: true, archived: 0 },
    { total: 10, shownIds: ids(8), filterActive: false, archived: 2 },
    { total: 3, shownIds: ids(3), filterActive: true, archived: 0 },
    { total: 5, shownIds: [], filterActive: true, archived: 0 },
    { total: 0, shownIds: [], filterActive: false, archived: 0 },
    { total: 6, shownIds: ids(6), filterActive: false, archived: 0, undated: 2 },
    { total: 6, shownIds: ids(3), filterActive: true, archived: 1, undated: 1 },
  ];
  it('claires et sans jargon, pour chaque sorte', () => {
    for (const k of KINDS) for (const s of scopes) {
      const t = exportSentences(s, NONE, k);
      for (const x of [t.headline, t.all, t.shown, t.shownDisabled ?? '']) {
        expect(x).not.toMatch(JARGON);
        expect(x).not.toMatch(/undefined|NaN|\[object/);
      }
    }
  });
  it('mêmes mots que la Liste : seul le nom de la vue change', () => {
    const s = scopes[0]!;
    const list = exportSentences(s, NONE, 'list');
    const names = { kanban: ['tableau', 'du tableau'], calendar: ['calendrier', 'du calendrier'], timeline: ['planning', 'du planning'] } as const;
    for (const k of ['kanban', 'calendar', 'timeline'] as const) {
      const t = exportSentences(s, NONE, k);
      const [noun, of] = names[k];
      expect(t.all).toBe(list.all.replace('de la liste', of));
      expect(t.shown).toBe(list.shown);
      expect(t.headline).toBe(list.headline.replace('la liste', `le ${noun}`));
      expect(t.all).not.toMatch(/cartes/);
    }
  });
  it('la Liste ne change pas : le troisième paramètre est facultatif', () => {
    for (const s of scopes) expect(exportSentences(s, NONE)).toEqual(exportSentences(s, NONE, 'list'));
  });
  it('les éléments sans date : seulement le Calendrier, avec ou sans choix offert, pluriel juste', () => {
    const none = exportSentences({ total: 6, shownIds: ids(6), filterActive: false, archived: 0, undated: 1 }, NONE, 'calendar');
    expect(none.headline).toContain('1 élément sans date est absent de la grille mais présent dans le fichier.');
    const many = exportSentences({ total: 6, shownIds: ids(3), filterActive: true, archived: 0, undated: 2 }, NONE, 'calendar');
    expect(many.headline).toContain('2 éléments sans date sont absents de la grille mais présents dans le fichier.');
    expect(exportSentences({ total: 6, shownIds: ids(6), filterActive: false, archived: 0, undated: 0 }, NONE, 'calendar').headline).not.toContain('sans date');
    for (const k of ['list', 'kanban', 'timeline'] as const) expect(exportSentences({ total: 6, shownIds: ids(6), filterActive: false, archived: 0, undated: 3 }, NONE, k).headline).not.toContain('sans date');
  });
  it('Kanban en étapes fixes : la différence N - M n’est pas attribuée au filtre seul', () => {
    // 5 éléments dans le fichier, 3 dessinés, aucun filtre ni archive : pas de choix, une phrase honnête sur le fichier.
    const t = exportSentences({ total: 5, shownIds: ids(3), filterActive: false, archived: 0 }, NONE, 'kanban');
    expect(t.headline).toBe('Le tableau compte 5 lignes : toutes seront exportées.');
  });
  it('la phrase ne cite jamais le texte du filtre', () => {
    const t = exportSentences({ total: 5, shownIds: ids(2), filterActive: true, archived: 0 }, NONE, 'kanban');
    expect(JSON.stringify(t)).not.toMatch(/mot|étiquette|Mes cartes/i);
  });
});

describe('la note du filtre et la mention d’archive : les quatre vues disent la même chose', () => {
  const bar = (what: 'cartes' | 'éléments') => text(renderToStaticMarkup(createElement(KanbanFilterBar, { filter: EMPTY_FILTER, onChange: () => undefined, labels: [], people: [], hidden: 0, defaultOpen: true, shared: true, what })));
  it('la barre du Kanban et celle des trois autres : même phrase sur l’export, sans paramètre', () => {
    for (const w of ['cartes', 'éléments'] as const) {
      expect(bar(w)).toContain('À l’export, vous choisissez : tout, ou seulement ce qui est affiché.');
      expect(bar(w)).not.toContain('n’en tient pas compte');
    }
    expect(SHARED_FILTER_NOTE('cartes')).toContain('À l’export, vous choisissez');
  });
  it('la mention du Calendrier et du Planning : la variante du choix (statique)', () => {
    for (const f of ['CalendarView.tsx', 'TimelineView.tsx', 'ListView.tsx']) {
      expect(src(f)).toContain('<ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />');
    }
    expect(text(renderToStaticMarkup(createElement(ArchiveMention, { count: 2, withExport: true, exportRule: 'choice' })))).toContain(archivedMentionChoice(2).replace(/’/g, '’'));
  });
  it('le Kanban reste sans mention d’archive (choix P7, dit aux limites)', () => {
    expect(src('KanbanView.tsx')).not.toContain('<ArchiveMention');
  });
});

describe('balayage statique : chaque vue publie, le Kanban après ses sorties anticipées', () => {
  it('les quatre vues montent le diffuseur avec le projet et la clé de la vue', () => {
    for (const f of ['ListView.tsx', 'KanbanView.tsx', 'CalendarView.tsx', 'TimelineView.tsx']) {
      expect(src(f)).toMatch(/<ExportScopePublisher projectId=\{ctx\.project\.id\} viewKey=\{view\.key\} scope=\{\w+\} \/>/);
    }
  });
  it('Kanban : le diffuseur est après « mixte » et « tableau pas prêt », et un seul', () => {
    const k = src('KanbanView.tsx');
    const at = k.indexOf('<ExportScopePublisher');
    expect(k.indexOf('<ExportScopePublisher', at + 1)).toBe(-1);
    expect(at).toBeGreaterThan(k.indexOf("if (info.mode === 'mixed') return"));
    expect(at).toBeGreaterThan(k.indexOf('if (!board.ready) return null;'));
  });
  it('plus aucune vue ni aucune action n’envoie de `scope` à l’action d’export', () => {
    for (const f of ['ListView.tsx', 'KanbanView.tsx', 'CalendarView.tsx', 'TimelineView.tsx']) expect(src(f)).not.toMatch(/<ViewActions[^>]*scope=/);
    expect(typesSource).not.toMatch(/^\s+scope\??:/m);
  });
  it('le Kanban compte « tout » avant archive et « affiché » dans les colonnes dessinées', () => {
    const k = src('KanbanView.tsx');
    expect(k).toMatch(/total: ctx\.items\.filter\(\(i\) => view\.typeKeys\.includes\(i\.typeKey\)\)\.length/);
    expect(k).toMatch(/shownIds: shownColumns\.flatMap\(\(c\) => c\.shown\.map\(\(i\) => i\.id\)\)/);
  });
});
