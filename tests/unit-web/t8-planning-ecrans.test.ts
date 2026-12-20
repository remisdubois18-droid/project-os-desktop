/**
 * T8b — écrans du Planning : réglages (groupes de boutons radio natifs, entrées inactives dites), tableau assemblé comme le Kanban
 * (essais d'égalité), câblage de la vue (sources). Le relevé des vues Kanban des méthodes fournies est comparé à la fiche.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PROVISIONAL_COLUMN_LABEL, boardMode } from '../../src/core/domain/board';
import { intakeColumnId, withoutArchived } from '../../src/core/domain/board-archive';
import type { Item } from '../../src/core/contracts/entities';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { DisplayToggle, TimelineControls } from '../../src/renderer/features/projects/views/TimelineControls';
import { assembleColumns, columnsSource } from '../../src/renderer/features/projects/views/board-columns-view';
import { buildColumns, withoutArchivedColumns } from '../../src/renderer/features/projects/views/use-board-state';
import timelineSource from '../../src/renderer/features/projects/views/TimelineView.tsx?raw';
import controlsSource from '../../src/renderer/features/projects/views/TimelineControls.tsx?raw';

const noop = () => undefined;
const render = (over: Partial<Parameters<typeof TimelineControls>[0]> = {}) =>
  renderToStaticMarkup(createElement(TimelineControls, { scale: 'auto', groupBy: 'none', scaleReasons: {}, groupReasons: {}, onScale: noop, onGroup: noop, announcement: '', open: true, panelId: 'reglages', hideColumn: false, ...over }));

describe('réglages du Planning', () => {
  it('deux groupes de boutons radio nommés, quatre choix chacun, le choix courant coché', () => {
    const html = render({ scale: 'week', groupBy: 'label' });
    expect(html).toContain('role="radiogroup" aria-label="Échelle du temps"');
    expect(html).toContain('role="radiogroup" aria-label="Regrouper par"');
    expect((html.match(/type="radio"/g) ?? []).length).toBe(8);
    for (const t of ['Automatique', 'Par jour', 'Par semaine', 'Par mois', 'Aucun regroupement', 'Responsable', 'Étiquette', 'Colonne']) expect(html).toContain(t);
    expect((html.match(/checked=""/g) ?? []).length).toBe(2);
  });
  it('une entrée inactive reste focalisable (aria-disabled, jamais disabled), sa raison est un texte visible relié par aria-describedby, jamais un title', () => {
    const html = render({ groupReasons: { column: 'Ce projet a plusieurs tableaux : choisissez le regroupement dans le tableau.' } });
    expect(html).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(html).not.toContain('title=');
    const input = /<input[^>]*aria-disabled="true"[^>]*aria-describedby="([^"]+)"[^>]*>/.exec(html);
    expect(input).not.toBeNull();
    expect(html).toContain(`id="${input![1]}" class="timeline-radio-reason">Ce projet a plusieurs tableaux`);
  });
  it('une région aria-live annonce les changements', () => {
    expect(render({ announcement: 'Échelle du temps : par jour.' })).toMatch(/role="status" aria-live="polite"[^>]*>Échelle du temps : par jour\.</);
  });
  it('tient dans une seule ligne de réglages (une view-toolbar)', () => {
    expect((render().match(/view-toolbar/g) ?? []).length).toBe(1);
    expect(controlsSource).not.toMatch(/\(s\)/);
  });
  it('C1 (PIL-07) : repliés par défaut sous « Affichage » (seule l’annonce reste dans la page) ; « Colonne » retiré d’un projet sans tableau', () => {
    const closed = render({ open: false });
    expect(closed).not.toContain('type="radio"');
    expect(closed).toContain('role="status"');
    const noColumn = render({ hideColumn: true });
    expect((noColumn.match(/type="radio"/g) ?? []).length).toBe(7);
    expect(noColumn).not.toContain('Colonne');
    const toggle = renderToStaticMarkup(createElement(DisplayToggle, { open: false, panelId: 'reglages', scale: 'week', groupBy: 'assignee', onToggle: noop }));
    expect(toggle).toContain('aria-expanded="false"');
    expect(toggle).toContain('aria-controls="reglages"');
    expect(toggle).toContain('Affichage');
    expect(toggle).toContain('par semaine, par responsable');
    expect(timelineSource).toContain("hideColumn = !source.ok && source.reason === 'none'");
  });
});

describe('relevé des tableaux des méthodes fournies (fiche : « Par colonne » inactif pour au moins cinq méthodes)', () => {
  const methods = [...BUILTIN_METHODS.filter((m) => m.key === 'builtin.simple' && m.version === '1.6.0'), ...METHOD_LIBRARY.map((e) => e.definition)];
  it('1 à 3 vues Kanban, mode fixe', () => {
    const counts = Object.fromEntries(methods.map((m) => [m.key, m.views.filter((v) => v.kind === 'kanban').length]));
    expect(counts).toMatchObject({ 'pret.agile': 2, 'pret.cycle_v': 2, 'pret.hybride': 2, 'pret.iterations_courtes': 2, 'pret.services': 3, 'pret.cinq_temps': 1, 'pret.etapes': 1, 'pret.flux': 1 });
  });
  it('« Par colonne » : plusieurs tableaux = inactif avec sa raison ; un seul tableau qui couvre les éléments du Planning = actif', () => {
    const verdicts = Object.fromEntries(methods.map((m) => [m.key, m.views.filter((v) => v.kind === 'timeline').map((v) => columnsSource(m, v)).map((r) => (r.ok ? 'ok' : r.reason))]));
    for (const key of ['pret.agile', 'pret.cycle_v', 'pret.hybride', 'pret.iterations_courtes', 'pret.services']) expect(verdicts[key], key).toEqual(['several']);
    for (const key of ['pret.cinq_temps', 'pret.etapes', 'pret.flux']) expect(verdicts[key]!.every((v) => v === 'ok' || v === 'none'), key).toBe(true);
  });
  it('mode mixte ou projet sans tableau : inactif', () => {
    const m = structuredClone(methods.find((x) => x.key === 'pret.flux')!);
    const kanban = m.views.find((v) => v.kind === 'kanban')!;
    expect(columnsSource(m, { typeKeys: kanban.typeKeys })).toMatchObject({ ok: true });
    expect(columnsSource({ ...m, views: m.views.filter((v) => v.kind !== 'kanban') }, { typeKeys: kanban.typeKeys })).toEqual({ ok: false, reason: 'none' });
    expect(columnsSource(m, { typeKeys: ['inconnu'] })).toEqual({ ok: false, reason: 'none' });
  });
});

/** Ce que fait `KanbanView.tsx` (l. 105, 285-288), écrit une seconde fois ici : le comparatif de l'égalité. */
function kanbanColumns(a: Parameters<typeof assembleColumns>[0]) {
  const items = withoutArchived([...a.items], a.hidden);
  const visible = withoutArchivedColumns(a.board, a.archivedColumns);
  const intake = intakeColumnId(visible?.columns ?? [], new Set(), a.intakeId);
  return buildColumns({ mode: a.mode, workflow: a.workflow, items, board: visible, limited: a.limited, intakeId: intake }).columns.map((c) => ({ id: c.key, label: c.label, cardIds: c.cards.map((i) => i.id) }));
}
const card = (n: number, state = 'todo'): Item => ({ id: `c${n}`, ref: `C-${n}`, typeKey: 'carte', title: `Carte ${n}`, state, fields: {} }) as unknown as Item;
const board = (placements: [string, string][], cols = ['k1', 'k2', 'k3']) => ({
  projectId: 'p', viewKey: 'kanban', mode: 'free' as const, display: [], limits: [],
  columns: cols.map((id, i) => ({ id, label: `Colonne ${id}`, rank: String(i + 1) })),
  placements: placements.map(([itemId, columnId]) => ({ itemId, columnId })),
});
const free = { mode: 'free' as const, workflow: null, limited: false, archivedColumns: new Set<string>(), hidden: new Set<string>(), intakeId: null as string | null };

describe('les colonnes du Planning et de la section sont celles du Kanban (égalité)', () => {
  const items = [1, 2, 3, 4, 5].map((n) => card(n));
  const cases: [string, Parameters<typeof assembleColumns>[0]][] = [
    ['carte sans rangement : première colonne', { ...free, items, board: board([['c1', 'k2']]) }],
    ['colonne des cartes nouvelles non première', { ...free, items, intakeId: 'k3', board: board([['c1', 'k2']]) }],
    ['colonne archivée et ses cartes', { ...free, items, archivedColumns: new Set(['k2']), hidden: new Set(['c2']), board: board([['c1', 'k1'], ['c2', 'k2'], ['c3', 'k3']]) }],
    ['carte archivée une à une', { ...free, items, hidden: new Set(['c4']), board: board([['c4', 'k1']]) }],
    ['colonne des cartes nouvelles archivée : repli sur la première visible', { ...free, items, intakeId: 'k1', archivedColumns: new Set(['k1']), board: board([]) }],
    ['rangement vers une colonne absente', { ...free, items, board: board([['c1', 'fantome']]) }],
    ['tableau sans colonne : colonne provisoire « Cartes »', { ...free, items, board: board([], []) }],
    ['tableau non lu (lecture limitée) en mode libre', { ...free, items, board: null, limited: true }],
  ];
  for (const [name, args] of cases) {
    it(name, () => {
      const got = assembleColumns(args);
      expect(got.columns).toEqual(kanbanColumns(args));
    });
  }
  it('valeurs attendues : sans rangement dans la colonne des cartes nouvelles, colonne archivée absente, provisoire nommée « Cartes »', () => {
    expect(assembleColumns({ ...free, items, intakeId: 'k3', board: board([['c1', 'k2']]) }).columns.map((c) => [c.id, c.cardIds])).toEqual([['k1', []], ['k2', ['c1']], ['k3', ['c2', 'c3', 'c4', 'c5']]]);
    const archived = assembleColumns({ ...free, items, archivedColumns: new Set(['k2']), hidden: new Set(['c2']), board: board([['c1', 'k1'], ['c2', 'k2']]) });
    expect(archived.columns.map((c) => c.id)).toEqual(['k1', 'k3']);
    expect(archived.items.map((i) => i.id)).not.toContain('c2');
    expect(assembleColumns({ ...free, items, board: board([], []) }).columns).toEqual([{ id: '', label: PROVISIONAL_COLUMN_LABEL, cardIds: ['c1', 'c2', 'c3', 'c4', 'c5'] }]);
  });
  it('mode fixe : tableau lu, puis lecture limitée = colonnes des étapes de la méthode (sans nom venant d’un tableau non lu)', () => {
    const def = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.flux')!.definition;
    const view = def.views.find((v) => v.kind === 'kanban')!;
    const info = boardMode(def, view);
    expect(info.mode).toBe('fixed');
    const typed = [{ ...card(1), typeKey: view.typeKeys[0]!, state: info.workflow!.states[0]!.key }, { ...card(2), typeKey: view.typeKeys[0]!, state: info.workflow!.states[1]!.key }] as Item[];
    const args = { mode: 'fixed' as const, workflow: info.workflow, items: typed, board: null, limited: true, archivedColumns: new Set<string>(), hidden: new Set<string>(), intakeId: null };
    const got = assembleColumns(args);
    expect(got.columns).toEqual(kanbanColumns(args));
    expect(got.columns.map((c) => c.label)).toEqual(expect.arrayContaining([info.workflow!.states[0]!.label]));
  });
});

describe('l3-6 (D-293) : projet en « Oui », le Planning range comme le Kanban', () => {
  const items = [card(1, 'doing'), card(2, 'doing'), card(3, 'todo')];
  const oui = (follows: boolean) => ({
    ...board([['c2', 'k3']]),
    statusChoice: { followsStatus: follows, setAt: '2026-12-08T10:00:00.000Z', setBy: 'Claire' },
    statusColumns: [{ columnId: 'k1', stateKey: 'todo' }, { columnId: 'k2', stateKey: 'doing' }],
  });
  it('« Oui » : la carte sans rangement passée « En cours » est dans la colonne de son statut ; la colonne libre l’emporte', () => {
    expect(assembleColumns({ ...free, items, board: oui(true) }).columns.map((c) => [c.id, c.cardIds])).toEqual([['k1', ['c3']], ['k2', ['c1']], ['k3', ['c2']]]);
  });
  it('« Non » et lecture limitée : les rangements lus, comme avant', () => {
    expect(assembleColumns({ ...free, items, board: oui(false) }).columns.map((c) => [c.id, c.cardIds])).toEqual([['k1', ['c1', 'c3']], ['k2', []], ['k3', ['c2']]]);
    expect(assembleColumns({ ...free, items, board: oui(true), limited: true }).columns.map((c) => c.id)).toEqual(['']);
  });
});

describe('câblage du Planning (sources)', () => {
  it('« Automatique » et la région Planning, les lignes, « En retard » et « Non planifiés » restent', () => {
    expect(timelineSource).toContain('role="region" aria-label="Planning" tabIndex={0}');
    expect(timelineSource).toContain('<h3>Non planifiés ({unplanned.length})</h3>');
    expect(timelineSource).toContain('className="timeline-row" data-item-ref={item.ref}');
    expect(timelineSource).toContain('{late.has(item.id) && <OverdueTag compact />}');
    expect(timelineSource).toContain("const items = [...filter.kept].sort((a, b) => refNumber(a.ref) - refNumber(b.ref));");
  });
  it('la portée d’export ne dépend ni de l’échelle ni du regroupement : chaque élément une fois', () => {
    const scope = /const exportScope = useMemo<ViewExportScope>\(([\s\S]*?)\n  \);/.exec(timelineSource)![1]!;
    expect(scope).not.toMatch(/scale|group|lane|display/);
    expect(scope).toContain('shownIds: filter.kept.map((i) => i.id)');
  });
  it('chaque groupe est un role="group" nommé par son titre ; aucun appel direct ; réglages avant la zone défilante', () => {
    expect(timelineSource).toContain('role="group" aria-labelledby={titleId}');
    expect(timelineSource).not.toMatch(/(?<![.\w])call\(|label\.get|board\.get|history\./);
    expect(timelineSource.indexOf('<TimelineControls')).toBeLessThan(timelineSource.indexOf('className="timeline-scroll"'));
  });
});
