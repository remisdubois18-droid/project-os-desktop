/**
 * K-LIBRE, étape 3b : le tableau d'un projet a des colonnes libres, quelle que soit sa méthode, et le glisser, Alt + flèches et
 * l'ajout rapide ne changent jamais l'étape d'une carte (D-66). Rendu statique (modèle : `d1b-kanban-ecrans.test.ts`) et textes.
 * Le comportement de bout en bout (souris réelle, relance) est essayé par `tests/e2e/klibre-kanban-colonnes.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BoardState } from '../../src/core/contracts/api/boards';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ViewDef, WorkflowDef } from '../../src/core/contracts/method';
import { PROVISIONAL_COLUMN_ID, cutColumnName } from '../../src/core/domain/board';
import { CAPABILITY_PRECISIONS as ACCESS_CATALOG } from '../../src/core/access/catalog';
import { ToastProvider } from '../../src/renderer/components/toast';
import { FUNCTION_TOPICS } from '../../src/renderer/features/help/functions-help';
import { KanbanAddColumn } from '../../src/renderer/features/projects/views/KanbanAddColumn';
import { KanbanBoardMenu } from '../../src/renderer/features/projects/views/KanbanBoardMenu';
import { KanbanCard } from '../../src/renderer/features/projects/views/KanbanCard';
import { boardMenuEntries } from '../../src/core/domain/board-menu';
import { KanbanColumnsPanel } from '../../src/renderer/features/projects/views/KanbanColumnsPanel';
import { KanbanLimitDialog } from '../../src/renderer/features/projects/views/KanbanLimitDialog';
import { KanbanModeNote } from '../../src/renderer/features/projects/views/KanbanModeNote';
import { KanbanQuickAdd } from '../../src/renderer/features/projects/views/KanbanQuickAdd';
import * as COLUMN_TEXTS from '../../src/renderer/features/projects/views/kanban-columns-messages';
import * as CARD_TEXTS from '../../src/renderer/features/projects/views/kanban-messages';
import { boardAccess, buildColumns, stepColumnNames, stepMention } from '../../src/renderer/features/projects/views/use-board-state';

const workflow: WorkflowDef = {
  key: 'action',
  label: 'Suivi',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};
const item = (id: string, ref: string, state: string | null, rank = ''): Item => ({ id, ref, state, rank, typeKey: 'action', projectId: 'p', title: `Titre ${ref}`, fields: {}, rev: 1 }) as unknown as Item;
// `node:fs` hors du typage du projet web (même astuce que `d2a-filtre-pur.test.ts`).
const nodeFs = 'node:fs';
const fs = async () => (await import(nodeFs)) as { readFileSync(u: URL, e: string): string; readdirSync(u: URL): string[] };
const VIEWS = new URL('../../src/renderer/features/projects/views/', import.meta.url);
const board = (over: Partial<BoardState> = {}): BoardState => ({ projectId: 'p', viewKey: 'kanban', mode: 'free', columns: [], placements: [], display: [], ...over });

/** Mots du jargon interne, pluriels compris, limites de mots Unicode (« Revenir… » et « Ranger » passent, « rang » et « rev » seuls échouent). */
const INTERNAL = /(?<![\p{L}\p{N}])(?:flux|workflows?|transitions?|rangs?|revs?|dérogations?|clés?|identifiants?|builtin)(?![\p{L}\p{N}])|\(s\)/iu;
const UUID_SHAPE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, '’').replace(/&quot;/g, '"');
const noInternal = (html: string) => expect(text(html)).not.toMatch(INTERNAL);
const render = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));

describe('colonnes affichées : lues du tableau, jamais des étapes de la méthode', () => {
  const cards = [item('1', 'A-1', 'a_faire', '0001'), item('2', 'A-2', 'en_cours', '0002'), item('3', 'A-3', 'annulee', '0003'), item('4', 'A-4', 'a_faire', '0004')];
  const columns = [{ id: 'k2', label: 'Revue', rank: 'G' }, { id: 'k1', label: 'À faire', rank: 'W' }];

  it('tableau à étapes : les colonnes du tableau, dans leur ordre, les cartes sans placement dans la première, l’étape ne décide de rien', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: board({ columns, placements: [{ itemId: '3', columnId: 'k1' }, { itemId: '2', columnId: 'k2' }] }), limited: false });
    expect(r.columns.map((c) => [c.key, c.label, c.cards.map((x) => x.ref)])).toEqual([
      ['k2', 'Revue', ['A-1', 'A-2', 'A-4']],
      ['k1', 'À faire', ['A-3']],
    ]);
    expect(r.columns.every((c) => c.category === undefined)).toBe(true);
  });
  it('tableau à étapes sans colonne : une colonne provisoire « Cartes » porte toutes les cartes', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: board(), limited: false });
    expect(r.columns).toHaveLength(1);
    expect(r.columns[0]).toMatchObject({ key: PROVISIONAL_COLUMN_ID, label: 'Cartes', provisional: true });
    expect(r.columns[0]!.cards).toHaveLength(4);
  });
  it('limite de cartes lue sous l’identifiant de la colonne', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: board({ columns, limits: [{ columnKey: 'k2', limit: 3 }, { columnKey: 'en_cours', limit: 9 }] }), limited: false });
    expect(r.columns.map((c) => c.limit)).toEqual([3, undefined]);
  });
  it('repli en lecture seule (lecture limitée ou copie partielle) : cartes à étapes rangées par étape, colonnes d’après les étapes de la méthode sans réglage', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: null, limited: true });
    expect(r.columns.map((c) => [c.label, c.cards.map((x) => x.ref)])).toEqual([['À faire', ['A-1', 'A-4']], ['En cours', ['A-2']], ['Terminée', []], ['Annulée', ['A-3']]]);
    const shown = buildColumns({ mode: 'fixed', workflow, items: cards, board: board({ columns }), limited: true });
    expect(shown.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Terminée', 'Annulée']); // l'organisation lue n'est pas montrée
  });
  it('repli pour des cartes sans étapes : la colonne « Cartes »', () => {
    const r = buildColumns({ mode: 'free', workflow: null, items: cards.map((c) => ({ ...c, state: null })), board: null, limited: true });
    expect(r.columns).toHaveLength(1);
    expect(r.columns[0]).toMatchObject({ provisional: true, label: 'Cartes' });
  });
  it('droits : seul le droit d’ajouter une colonne règle ; lecture limitée = repli', () => {
    expect(boardAccess({ readOnly: false, read: 'yes', arrange: 'yes' })).toEqual({ limited: false, canArrange: true });
    expect(boardAccess({ readOnly: true, read: 'yes', arrange: 'yes' })).toEqual({ limited: false, canArrange: false });
    expect(boardAccess({ readOnly: false, read: 'partial', arrange: 'yes' })).toEqual({ limited: true, canArrange: false });
  });
});

describe('étape d’une carte : du texte, jamais un bouton', () => {
  const labels = { a_faire: 'À faire', en_cours: 'En cours' };
  it('stepMention : « Statut « X » » pour une carte à étapes, rien pour une carte sans étape ou inconnue', () => {
    expect(stepMention({ state: 'en_cours' }, labels)).toBe('Statut « En cours »');
    expect(stepMention({ state: 'inconnue' }, labels)).toBe('Statut « inconnue »');
    expect(stepMention({ state: null }, labels)).toBeNull();
  });
  const props = (state: string | null) => ({
    item: item('7', 'A-7', state),
    def: { objectTypes: [], workflows: [] } as unknown as MethodDefinition,
    stateLabels: labels,
    dragging: false,
    overdue: false,
    dropSpot: undefined,
    readOnly: false,
    computedKeys: [],
    computed: undefined,
    onOpen: () => undefined,
    onDragStart: () => undefined,
    onDragEnd: () => undefined,
    onKeyDown: () => undefined,
  });
  it('la carte à étapes montre son étape en texte, liée à la carte, sans « Exception justifiée… » ni bouton d’étape', () => {
    const html = renderToStaticMarkup(createElement(KanbanCard, props('en_cours')));
    expect(html).toContain('data-testid="kanban-card-step"');
    expect(html).toContain('Statut « En cours »');
    expect(html).toMatch(/aria-describedby="kanban-step-7"/);
    expect(html).toContain('id="kanban-step-7"');
    expect(html).not.toContain('kanban-derogate');
    expect(html).not.toMatch(/Déroger|Exception justifiée/);
    expect((html.match(/<button/g) ?? []).length).toBe(1); // « ouvrir la carte » seulement
    noInternal(html);
  });
  it('la carte sans étape ne montre aucune mention', () => {
    const html = renderToStaticMarkup(createElement(KanbanCard, props(null)));
    expect(html).not.toContain('kanban-card-step');
    expect(html).not.toContain('aria-describedby');
  });
});

describe('ligne du tableau et « Pourquoi ? »', () => {
  const base = { methodName: 'Méthode simple', limited: false };
  const entries = (canColumns: boolean) => boardMenuEntries({ status: 'active', copy: false, canColumns, canLabels: false, canClose: false, canReopen: false });
  const boardMenu = (canColumns: boolean) => renderToStaticMarkup(createElement(KanbanBoardMenu, { keys: entries(canColumns), status: 'active', copy: false, onSelect: () => undefined, defaultOpen: true }));
  it('cartes à étapes : « Vos colonnes : à votre idée. », « Pourquoi ? » dit que le tableau ne change ni l’étape ni l’avancement et où l’étape se change', () => {
    const closed = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true }));
    expect(text(closed)).toContain('Vos colonnes : à votre idée.');
    expect(closed).toContain('aria-expanded="false"');
    // TL2 : « Colonnes » n'est plus un bouton de la ligne ; la porte est l'entrée « Colonnes… » du menu du tableau.
    expect(closed).not.toContain('data-testid="kanban-columns-open"');
    expect(boardMenu(true)).toContain('data-testid="kanban-board-menu-columns"');
    expect(text(boardMenu(true))).toContain('Colonnes…');
    const open = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true, defaultWhyOpen: true }));
    expect(open).toContain('aria-expanded="true"');
    const why = text(open);
    expect(why).toContain('déplacer une carte ne change ni son statut, ni l’avancement du projet, ni le tableau de bord, ni les rappels');
    expect(why).toContain('ouvrez-la et utilisez le volet « Statut »');
    noInternal(open);
  });
  it('cartes sans étapes : la même ligne, la phrase de D1B pour « Pourquoi ? » (sans dire que le tableau de bord les compte)', () => {
    const open = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: false, defaultWhyOpen: true }));
    expect(text(open)).toContain('Vos colonnes : à votre idée.');
    expect(text(open)).toContain('Votre méthode (« Méthode simple ») ne fixe pas de statuts pour ces cartes');
    expect(text(open)).not.toMatch(/tableau de bord (les )?compte/);
    noInternal(open);
  });
  it('plus aucune ligne de colonnes masquées, aucun mot « mode fixe » ni « tableau libre »', () => {
    for (const steps of [true, false]) {
      const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps, defaultWhyOpen: true }));
      expect(html).not.toContain('kanban-hidden-line');
      expect(html).not.toContain('kanban-hidden-show');
      expect(text(html)).not.toMatch(/masqu|regroup|mode fixe|tableau libre|étapes de votre méthode/i);
    }
  });
  it('sans le droit de régler : aucune commande ; repli en lecture seule : la phrase qui le dit', () => {
    const none = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true }));
    expect(none).not.toContain('data-testid="kanban-columns-open"');
    expect(boardMenu(false)).not.toContain('kanban-board-menu-columns'); // l'entrée est absente (le menu garde l'historique du projet)
    const steps = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true, limited: true }));
    expect(text(steps)).toContain('en lecture seule');
    expect(text(steps)).toContain('ne vous est pas montrée');
    const stepless = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: false, limited: true }));
    expect(text(stepless)).toContain('Les colonnes de ce tableau ne vous sont pas montrées');
    noInternal(steps);
    noInternal(stepless);
  });
});

describe('fenêtre « Colonnes » : colonnes libres, sans Masquer ni Regrouper', () => {
  const columns = [{ id: 'k1', label: 'À faire', rank: 'G' }, { id: 'k2', label: 'En cours', rank: 'P' }, { id: 'k3', label: 'En cours', rank: 'W' }];
  const panel = (extra: Record<string, unknown> = {}) =>
    render(createElement(KanbanColumnsPanel, { projectId: 'p', viewKey: 'kanban', columns, placements: [{ itemId: '1', columnId: 'k2' }], items: [item('1', 'A-1', 'en_cours')], onArchive: async () => undefined, onClose: () => undefined, ...extra }));
  it('chaque colonne : monter, descendre, renommer, archiver la colonne (D-87 : « Retirer » n’existe plus), avec le nom de la colonne ; aucune commande d’affichage', () => {
    const html = panel();
    for (const command of ['Monter', 'Descendre', 'Renommer', 'Archiver la colonne']) expect((html.match(new RegExp(`aria-label="${command} « `, 'g')) ?? []).length, command).toBe(3);
    expect(html).not.toMatch(/Retirer|Masquer|Afficher|Regrouper|Revenir aux colonnes de la méthode|data-testid="kanban-columns-reset"/);
    expect(html).toMatch(/data-col-action="up"[^>]*disabled/); // la première ne monte pas
    noInternal(html);
  });
  it('« Archiver la colonne » dit ce qu’elle fait (la colonne se range avec ses cartes et se restaure) ; la colonne des cartes nouvelles est inactive et dit pourquoi', () => {
    const html = panel();
    const said = text(html);
    expect(said).toContain('Archiver cette colonne la range avec ses cartes ; vous pourrez la restaurer.');
    expect(said).toContain('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
    expect(html).toMatch(/data-col-action="archive"[^>]*disabled=""[^>]*aria-describedby="kanban-archive-why-k1"|aria-describedby="kanban-archive-why-k1"[^>]*disabled=""/);
    expect(html).not.toContain('kanban-remove-confirm');
    noInternal(html);
  });
  it('un tableau sans colonne n’ouvre pas la fenêtre', () => {
    expect(text(panel({ columns: [] }))).not.toContain('Colonnes du tableau');
  });
});

describe('invitations d’un tableau sans colonne', () => {
  const add = (extra: Record<string, unknown>) => render(createElement(KanbanAddColumn, { projectId: 'p', viewKey: 'kanban', columns: [], provisional: true, stepNames: null, ...extra }));
  it('cartes à étapes (au plus 10) : « Commencer avec les statuts de la méthode » et « Commencer avec À faire, En cours, Fait »', () => {
    const html = add({ stepNames: ['À faire', 'En cours', 'Terminée'] });
    expect(html).toContain('Commencer avec les statuts de la méthode');
    expect(html).toContain('Commencer avec À faire, En cours, Fait');
    expect(html).toContain('data-testid="kanban-start-steps"');
    expect(html).toContain('data-testid="kanban-start-columns"');
    noInternal(html);
  });
  it('cartes sans étapes : seulement « Commencer avec À faire, En cours, Fait »', () => {
    const html = add({});
    expect(html).not.toContain('Commencer avec les statuts de la méthode');
    expect(html).toContain('Commencer avec À faire, En cours, Fait');
  });
  it('quand le tableau a des colonnes, aucune invitation', () => {
    const html = add({ provisional: false, columns: [{ id: 'k', label: 'À faire', rank: 'G' }], stepNames: ['À faire'] });
    expect(html).not.toContain('Commencer avec');
  });
  it('noms de départ tirés de la méthode : au plus 10 étapes, noms coupés à 60 signes de façon idempotente, aucun nom refusé par la règle des noms', () => {
    const states = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `s${i}`, label: `Étape ${i + 1}`, category: 'active' as const }));
    expect(stepColumnNames({ ...workflow, states: states(10) })).toHaveLength(10);
    expect(stepColumnNames({ ...workflow, states: states(11) })).toBeNull();
    expect(stepColumnNames({ ...workflow, states: [] })).toBeNull();
    expect(stepColumnNames(null)).toBeNull();
    const long = 'é'.repeat(59) + 'é' + 'x'.repeat(40);
    const names = stepColumnNames({ ...workflow, states: [{ key: 'a', label: long, category: 'todo' }, { key: 'b', label: '  Fait  ', category: 'done' }] })!;
    expect(names[0]!.length).toBeLessThanOrEqual(60);
    expect(cutColumnName(names[0]!)).toBe(names[0]);
    expect(names[1]).toBe('Fait');
    expect(stepColumnNames({ ...workflow, states: [{ key: 'a', label: 'Deux\nlignes', category: 'todo' }] })).toBeNull(); // un nom que la règle refuserait : pas d’invitation
  });
});

describe('ajout rapide : une carte à l’étape de départ de son type, rangée dans la colonne', () => {
  const view = { key: 'kanban', label: 'Tableau', kind: 'kanban', typeKeys: ['action'] } as unknown as ViewDef;
  const ctx = { project: { id: 'p' }, method: { definition: { objectTypes: [{ key: 'action', label: 'Action', fields: [] }], workflows: [], views: [view] } }, createItem: () => undefined } as never;
  it('le formulaire se repère par la colonne, jamais par une étape', () => {
    const html = render(createElement(KanbanQuickAdd, { ctx, view, state: 'k2', stateLabel: 'Revue', place: { columnId: 'k2', first: false }, readOnly: false, defaultOpen: true }));
    expect(html).toContain('data-column-id="k2"');
    expect(html).not.toContain('data-state');
    noInternal(html);
  });
  it('le fichier n’écrit jamais d’étape', async () => {
    expect((await fs()).readFileSync(new URL('KanbanQuickAdd.tsx', VIEWS), 'utf8')).not.toContain('items.transition');
  });
});

describe('aucune écriture d’étape dans les écrans du tableau, hors du choix du chef de projet (l3-6, D-293 Q28)', () => {
  it('« items.transition » n’apparaît que dans `use-status-follow.ts`, nulle part ailleurs du dossier des vues', async () => {
    const { readFileSync, readdirSync } = await fs();
    const offenders = readdirSync(VIEWS)
      .filter((f: string) => /\.(ts|tsx)$/.test(f))
      .filter((f: string) => readFileSync(new URL(f, VIEWS), 'utf8').includes('items.transition'));
    expect(offenders).toEqual(['use-status-follow.ts']);
  });
});

describe('fenêtre de limite : cartes terminées non comptées (demande 12 de D3)', () => {
  const dialog = (extra: Record<string, unknown>) =>
    render(createElement(KanbanLimitDialog, { projectId: 'p', viewKey: 'kanban', columnKey: 'k', label: 'En cours', current: 3, cards: 3, onClose: () => undefined, onState: () => undefined, ...extra }));
  it('sans carte terminée : la phrase d’avant ; avec : « (terminées non comptées) »', () => {
    expect(text(dialog({}))).not.toContain('terminées non comptées');
    expect(text(dialog({ notCounted: 2 }))).toContain('Cette colonne contient déjà 3 cartes (terminées non comptées) : la limite sera signalée comme atteinte.');
  });
});

describe('textes : aucun mot interne, aucune promesse devenue fausse', () => {
  const strings = (mod: Record<string, unknown>, args: Record<string, unknown[][]> = {}): string[] => {
    const out: string[] = [];
    for (const [name, value] of Object.entries(mod)) {
      if (typeof value === 'string') out.push(value);
      else if (Array.isArray(value)) out.push(...value.map(String));
      else if (typeof value === 'function') {
        const tries = args[name] ?? [['Idées', 2, 5], ['Idées', 1], ['A-3', 'Idées'], [3, 4], ['Idées']];
        for (const t of tries) {
          try {
            out.push(String((value as (...a: unknown[]) => unknown)(...t)));
            break;
          } catch {
            /* mauvais jeu d'arguments pour cette fonction : suivant */
          }
        }
      }
    }
    return out;
  };
  it('kanban-columns-messages et kanban-messages : sans jargon, sans identifiant, sans « (s) »', () => {
    const all = [...strings(COLUMN_TEXTS as never, { modeFreeWhy: [['Méthode simple']], columnMoved: [['Idées', 2, 5]], columnEdge: [['Idées', 'first']] }), ...strings(Object.fromEntries(Object.entries(CARD_TEXTS).filter(([name]) => !/^(derogationTitle|DEROGATION_TRACE_NOTE)$/.test(name))) as never)];
    // `derogationTitle` et `DEROGATION_TRACE_NOTE` ne servent plus qu'à `KanbanReason.tsx`, que le tableau n'appelle plus (« Demandes » 6).
    expect(all.length).toBeGreaterThan(40);
    for (const sentence of all) {
      expect(sentence, sentence).not.toMatch(INTERNAL);
      expect(sentence, sentence).not.toMatch(UUID_SHAPE);
    }
  });
  it('les phrases de refus du glisser, du mode fixe, de Masquer et de Regrouper n’existent plus', () => {
    for (const gone of ['NO_STEPS_MESSAGE', 'notAllowedTitle', 'notAllowedLines', 'addedInFirstColumn', 'DEROGATE_BUTTON', 'derogationHint']) expect(CARD_TEXTS, gone).not.toHaveProperty(gone);
    for (const gone of ['modeFixedLine', 'MODE_FIXED_WHY', 'LIMITED_FIXED', 'COLUMN_HIDE', 'COLUMN_SHOW', 'COLUMN_MERGE', 'COLUMNS_RESET', 'resetAsk', 'hideAsk', 'hiddenLine', 'mergeAsk', 'shownName', 'startColumnCannotHide']) expect(COLUMN_TEXTS, gone).not.toHaveProperty(gone);
  });
  it('libellés de droits de l’écran des rôles : plus de « tableau libre » ni de « colonnes de la méthode » ; les deux droits d’affichage disent qu’ils sont sans effet', () => {
    const label = (key: string) => (ACCESS_CATALOG as Record<string, { label: string }>)[key]!.label;
    expect(label('board.placeCard')).toBe('Ranger une carte dans une colonne du tableau');
    expect(label('board.createColumn')).toBe('Ajouter une colonne au tableau');
    expect(label('board.createColumns')).toBe('Ajouter plusieurs colonnes au tableau');
    expect(label('board.updateColumn')).toBe('Renommer ou déplacer une colonne du tableau');
    expect(label('board.removeColumn')).toBe('Retirer une colonne du tableau');
    expect(label('board.setDisplay')).toBe('Réglage d’affichage ancien (sans effet)');
    expect(label('board.resetDisplay')).toBe('Réglage d’affichage ancien (sans effet)');
    for (const [key, entry] of Object.entries(ACCESS_CATALOG)) if (key.startsWith('board.')) expect(entry.label, key).not.toMatch(/tableau libre|colonnes? de la méthode/i);
  });
  it('aide du sujet « Kanban » : colonnes à soi, outil facultatif, l’étape se change en ouvrant la carte', () => {
    const kanban = FUNCTION_TOPICS.find((t) => t.id === 'kanban')!;
    expect(kanban.text).toContain('Le tableau Kanban range les cartes d’un projet en colonnes que vous créez, nommez, déplacez et archivez comme vous voulez.');
    // l3-6 (D-293 Q28) : le choix du chef de projet, par projet, est dit.
    expect(kanban.text).toContain('C’est un outil facultatif : déplacer une carte ne change ni son statut ni l’avancement du projet, sauf si le chef de projet a choisi, pour son projet, que le statut suit la colonne');
    expect(kanban.text).toContain('Pour changer le statut d’une carte, ouvrez-la');
    expect(kanban.text).not.toMatch(/tableau libre|celles de la méthode|quand la méthode n’en fixe pas/);
  });
});
