/**
 * T8b — écrans du Planning : réglages (groupes de boutons radio natifs, entrées inactives dites), tableau assemblé comme le Kanban
 * (essais d'égalité), câblage de la vue (sources). Le relevé des vues Kanban des méthodes fournies est comparé à la fiche.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PROVISIONAL_COLUMN_LABEL, boardMode } from '../../src/core/domain/board';
import { intakeColumnId, withoutArchived } from '../../src/core/domain/board-archive';
import { withProjectBoards } from '../../src/core/domain/project-boards';
import type { Item, ProjectBoard } from '../../src/core/contracts/entities';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { TimelineControls } from '../../src/renderer/features/projects/views/TimelineControls';
import { assembleColumns, columnsSource } from '../../src/renderer/features/projects/views/board-columns-view';
import { buildColumns, withoutArchivedColumns } from '../../src/renderer/features/projects/views/use-board-state';
import timelineSource from '../../src/renderer/features/projects/views/TimelineView.tsx?raw';
import controlsSource from '../../src/renderer/features/projects/views/TimelineControls.tsx?raw';

const noop = () => undefined;
const render = (over: Partial<Parameters<typeof TimelineControls>[0]> = {}) =>
  renderToStaticMarkup(createElement(TimelineControls, { scale: 'auto', groupBy: 'none', scaleReasons: {}, groupReasons: {}, onScale: noop, onGroup: noop, announcement: '', ...over }));

describe('réglages du Planning', () => {
  it('deux groupes de boutons radio nommés, quatre choix chacun, le choix courant coché', () => {
    const html = render({ scale: 'week', groupBy: 'label' });
    expect(html).toContain('role="radiogroup" aria-label="Échelle du temps"');
    expect(html).toContain('role="radiogroup" aria-label="Regrouper par"');
    expect((html.match(/type="radio"/g) ?? []).length).toBe(8);
    for (const t of ['Automatique', 'Par jour', 'Par semaine', 'Par mois', 'Aucun regroupement', 'Responsable', 'Étiquette', 'Colonne']) expect(html).toContain(t);
    expect((html.match(/checked=""/g) ?? []).length).toBe(2);
  });
  it('un choix de plus par champ « Plusieurs personnes », dit sur le bouton (D-613)', () => {
    const html = render({ groupBy: 'field:equipe', peopleFields: [{ key: 'field:equipe', label: 'Participants' }] });
    expect((html.match(/type="radio"/g) ?? []).length).toBe(9);
    expect(html).toContain('Affichage · Participants');
    expect(html).toMatch(/checked=""[^>]*\/><span>Participants/);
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
  it('tient sous un seul bouton « Affichage », fermé au départ, qui dit les choix faits (D-522)', () => {
    expect(render()).toMatch(/aria-expanded="false"[^>]*>Affichage<[\s\S]*class="timeline-panel"[^>]*hidden/);
    expect(render({ scale: 'week', groupBy: 'assignee' })).toContain('Affichage · Par semaine · Responsable');
    expect(controlsSource).not.toMatch(/\(s\)/);
  });
});

describe('relevé des tableaux des méthodes fournies (fiche : « Par colonne » inactif pour au moins cinq méthodes)', () => {
  const methods = [...BUILTIN_METHODS.filter((m) => m.key === 'builtin.simple' && m.version === '1.6.0'), ...METHOD_LIBRARY.map((e) => e.definition)];
  it('1 à 3 vues Kanban, mode fixe', () => {
    const counts = Object.fromEntries(methods.map((m) => [m.key, m.views.filter((v) => v.kind === 'kanban').length]));
    expect(counts).toMatchObject({ 'pret.agile': 3, 'pret.cycle_v': 2, 'pret.hybride': 3, 'pret.iterations_courtes': 3, 'pret.services': 3, 'pret.cinq_temps': 1, 'pret.etapes': 1, 'pret.flux': 1 });
  });
  it('« Par colonne » : plusieurs tableaux = inactif avec sa raison ; un seul tableau qui a des éléments du Planning = actif', () => {
    const verdicts = Object.fromEntries(methods.map((m) => [m.key, m.views.filter((v) => v.kind === 'timeline').map((v) => columnsSource(m, v)).map((r) => (r.ok ? 'ok' : r.reason))]));
    for (const key of ['pret.agile', 'pret.cycle_v', 'pret.hybride', 'pret.iterations_courtes', 'pret.services']) expect(verdicts[key], key).toEqual(['several']);
    // coherence-7 : un Planning qui montre aussi des jalons absents du tableau se regroupe ; ils vont « Dans aucune colonne ».
    for (const key of ['builtin.simple', 'pret.cinq_temps', 'pret.etapes', 'pret.flux']) expect(verdicts[key]!.every((v) => v === 'ok'), key).toBe(true);
  });
  it('sans tableau, avec les seuls tableaux ajoutés au projet, ou sans élément commun avec le tableau : chaque cas a sa raison', () => {
    const m = structuredClone(methods.find((x) => x.key === 'pret.flux')!);
    const kanban = m.views.find((v) => v.kind === 'kanban')!;
    expect(columnsSource(m, { typeKeys: kanban.typeKeys })).toMatchObject({ ok: true });
    const bare = { ...m, views: m.views.filter((v) => v.kind !== 'kanban') };
    expect(columnsSource(bare, { typeKeys: kanban.typeKeys })).toEqual({ ok: false, reason: 'none' });
    const added = { id: 'b1', viewKey: 'ajoute', name: 'Suivi', typeKeys: kanban.typeKeys, labelId: null, retiredAt: null } as unknown as ProjectBoard;
    expect(columnsSource(withProjectBoards(bare, [added]), { typeKeys: kanban.typeKeys })).toEqual({ ok: false, reason: 'added' });
    // coherence-7 : le projet a un tableau, mais aucun élément commun avec la vue.
    expect(columnsSource(m, { typeKeys: [...kanban.typeKeys, 'inconnu'] })).toMatchObject({ ok: true });
    expect(columnsSource(m, { typeKeys: ['inconnu'] })).toEqual({ ok: false, reason: 'mixed' });
  });
});

/** Ce que fait `KanbanView.tsx` (l. 105, 285-288), écrit une seconde fois ici : le comparatif de l'égalité. */
function kanbanColumns(a: Parameters<typeof assembleColumns>[0]) {
  const items = withoutArchived([...a.items], a.hidden);
  const visible = withoutArchivedColumns(a.board, a.archivedColumns);
  const intake = intakeColumnId(visible?.columns ?? [], new Set(), a.intakeId);
  return buildColumns({ mode: a.mode, workflow: a.workflow, items, board: visible, intakeId: intake }).columns.map((c) => ({ id: c.key, label: c.label, cardIds: c.cards.map((i) => i.id) }));
}
const card = (n: number, state = 'todo'): Item => ({ id: `c${n}`, ref: `C-${n}`, typeKey: 'carte', title: `Carte ${n}`, state, fields: {} }) as unknown as Item;
const board = (placements: [string, string][], cols = ['k1', 'k2', 'k3']) => ({
  projectId: 'p', viewKey: 'kanban', mode: 'free' as const, display: [], limits: [],
  columns: cols.map((id, i) => ({ id, label: `Colonne ${id}`, rank: String(i + 1) })),
  placements: placements.map(([itemId, columnId]) => ({ itemId, columnId })),
});
const free = { mode: 'free' as const, workflow: null, archivedColumns: new Set<string>(), hidden: new Set<string>(), intakeId: null as string | null };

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
    ['tableau non lu en mode libre', { ...free, items, board: null }],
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
  it('mode fixe : tableau non lu = colonnes des étapes de la méthode (sans nom venant d’un tableau non lu)', () => {
    const def = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.flux')!.definition;
    const view = def.views.find((v) => v.kind === 'kanban')!;
    const info = boardMode(def, view);
    expect(info.mode).toBe('fixed');
    const typed = [{ ...card(1), typeKey: view.typeKeys[0]!, state: info.workflow!.states[0]!.key }, { ...card(2), typeKey: view.typeKeys[0]!, state: info.workflow!.states[1]!.key }] as Item[];
    const args = { mode: 'fixed' as const, workflow: info.workflow, items: typed, board: null, archivedColumns: new Set<string>(), hidden: new Set<string>(), intakeId: null };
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
  it('« Non » : les rangements lus, comme avant ; tableau non lu : la colonne provisoire', () => {
    expect(assembleColumns({ ...free, items, board: oui(false) }).columns.map((c) => [c.id, c.cardIds])).toEqual([['k1', ['c1', 'c3']], ['k2', []], ['k3', ['c2']]]);
    expect(assembleColumns({ ...free, items, board: null }).columns.map((c) => c.id)).toEqual(['']);
  });
});

describe('câblage du Planning (sources)', () => {
  it('« Automatique » et la région Planning, les lignes, « En retard » et « Non planifiés » restent', () => {
    expect(timelineSource).toContain('role="region" aria-label="Planning" tabIndex={0}');
    expect(timelineSource).toContain('<h3>Non planifiés ({unplanned.length})</h3>');
    expect(timelineSource).toContain('className="timeline-row" data-item-ref={item.ref}');
    expect(timelineSource).toContain('<OverdueTag compact short due={dueOr(def, item, end) ?? undefined} who={assigneeOf(def, item)} />');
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
