/**
 * D1B, étapes 5 à 7 : écrans du tableau, rendu statique (modèle : `a1-menu-plus.test.ts`). K-LIBRE : le mode fixe (colonnes =
 * étapes réglables), « Masquer » et « Regrouper » n'existent plus ; leurs essais sont remplacés, un par un, par leur contraire
 * (journal de la fiche, étape 3b). Restent : la ligne du tableau, la fenêtre « Colonnes », les colonnes libres et leurs droits.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { WorkflowDef } from '../../src/core/contracts/method';
import type { BoardState } from '../../src/core/contracts/api/boards';
import { PROVISIONAL_COLUMN_ID } from '../../src/core/domain/board';
import { ToastProvider } from '../../src/renderer/components/toast';
import { boardMenuEntries } from '../../src/core/domain/board-menu';
import { KanbanAddColumn } from '../../src/renderer/features/projects/views/KanbanAddColumn';
import { KanbanColumnsPanel } from '../../src/renderer/features/projects/views/KanbanColumnsPanel';
import { KanbanModeNote } from '../../src/renderer/features/projects/views/KanbanModeNote';
import { boardAccess, buildColumns, stepMention } from '../../src/renderer/features/projects/views/use-board-state';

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
const item = (id: string, ref: string, state: string | null, rank = ''): Item => ({ id, ref, state, rank, typeKey: 'action', projectId: 'p', title: ref, fields: {}, rev: 1 }) as unknown as Item;
const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|dérogations?|clés?|identifiants?|builtin)(?![\p{L}\p{N}])|\(s\)/iu;
const noInternal = (html: string) => expect(html.replace(/<[^>]+>/g, ' ')).not.toMatch(INTERNAL);

describe('droits et mode (fonction pure)', () => {
  it('un compte qui lit tout et peut régler : lecture et réglage', () => {
    expect(boardAccess({ readOnly: false, read: 'yes', arrange: 'yes' })).toEqual({ limited: false, canArrange: true });
  });
  it('copie partielle ou projet non actif (lecture seule) : jamais de réglage', () => {
    expect(boardAccess({ readOnly: true, read: 'yes', arrange: 'yes' })).toEqual({ limited: false, canArrange: false });
  });
  it('compte sans le droit de régler : lecture sans réglage', () => {
    expect(boardAccess({ readOnly: false, read: 'yes', arrange: 'no' })).toEqual({ limited: false, canArrange: false });
    expect(boardAccess({ readOnly: false, read: 'yes', arrange: 'partial' })).toEqual({ limited: false, canArrange: false });
  });
  it('lecture limitée (droit partiel ou refusé) : repli, jamais de réglage', () => {
    expect(boardAccess({ readOnly: false, read: 'partial', arrange: 'yes' })).toEqual({ limited: true, canArrange: false });
    expect(boardAccess({ readOnly: false, read: 'no', arrange: 'yes' })).toEqual({ limited: true, canArrange: false });
  });
});

describe('colonnes affichées (fonction pure)', () => {
  const cards = [item('1', 'A-1', 'a_faire', '0001'), item('2', 'A-2', 'en_cours', '0002'), item('3', 'A-3', 'annulee', '0003'), item('4', 'A-4', 'a_faire', '0004')];
  it('tableau à étapes sans colonne lue : plus de colonnes = étapes ; la colonne provisoire « Cartes » (contraire de l’ancien mode fixe)', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: { projectId: 'p', viewKey: 'kanban', mode: 'free', columns: [], placements: [], display: [] }, limited: false });
    expect(r.columns.map((c) => [c.key, c.label, c.cards.length])).toEqual([[PROVISIONAL_COLUMN_ID, 'Cartes', 4]]);
  });
  it('réglages d’affichage stockés (nom, masquage, regroupement) : ignorés (contraire de l’ancien « renommé, masqué, déplacé »)', () => {
    const board: BoardState = {
      projectId: 'p', viewKey: 'kanban', mode: 'free', columns: [{ id: 'k', label: 'Mon tableau', rank: 'G' }], placements: [],
      display: [{ stateKey: 'en_cours', label: 'Je m’en occupe', hidden: false, rank: null, mergedInto: null }, { stateKey: 'annulee', label: null, hidden: true, rank: null, mergedInto: 'terminee' }],
    };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: false });
    expect(r.columns.map((c) => c.label)).toEqual(['Mon tableau']);
    expect(r.columns[0]!.cards).toHaveLength(4);
  });
  it('lecture limitée : le repli, les colonnes de la méthode sans réglage, l’organisation lue n’est pas montrée', () => {
    const board: BoardState = { projectId: 'p', viewKey: 'kanban', mode: 'free', columns: [{ id: 'k', label: 'Secret', rank: 'G' }], placements: [], display: [{ stateKey: 'annulee', label: 'Secret', hidden: true, rank: null, mergedInto: null }] };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: true });
    expect(r.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Terminée', 'Annulée']);
  });
  it('mode libre : colonnes par rang, cartes sans placement dans la première, colonne provisoire sans colonne ni droit de lecture', () => {
    const free = (ids: string[]) => ids.map((i) => item(i, `C-${i}`, null, `00${i}`));
    const board: BoardState = {
      projectId: 'p', viewKey: 'kanban', mode: 'free',
      columns: [{ id: 'b', label: 'Fait', rank: 'W' }, { id: 'a', label: 'À faire', rank: 'G' }],
      placements: [{ itemId: '2', columnId: 'b' }],
      display: [],
    };
    const r = buildColumns({ mode: 'free', workflow: null, items: free(['1', '2', '3']), board, limited: false });
    expect(r.columns.map((c) => [c.key, c.label, c.cards.map((x) => x.id)])).toEqual([['a', 'À faire', ['1', '3']], ['b', 'Fait', ['2']]]);
    const empty = buildColumns({ mode: 'free', workflow: null, items: free(['1', '2']), board: { ...board, columns: [], placements: [] }, limited: false });
    expect(empty.columns).toHaveLength(1);
    expect(empty.columns[0]).toMatchObject({ key: PROVISIONAL_COLUMN_ID, label: 'Cartes', provisional: true });
    expect(empty.columns[0]!.cards).toHaveLength(2);
    const limited = buildColumns({ mode: 'free', workflow: null, items: free(['1', '2']), board, limited: true });
    expect(limited.columns).toHaveLength(1);
    expect(limited.columns[0]).toMatchObject({ provisional: true });
    expect(limited.columns[0]!.cards).toHaveLength(2);
  });
});

describe('ligne du tableau (ex-bandeau du mode)', () => {
  const base = { methodName: 'Méthode simple', limited: false };
  const noColumnsEntry = () => expect(boardMenuEntries({ status: 'active', copy: false, canColumns: false, canLabels: true, canClose: true, canReopen: false })).not.toContain('columns');
  it('ligne unique, « Pourquoi ? » replié ; « Colonnes… » est une entrée du menu du tableau (TL2) (contraire de « Ces colonnes sont les étapes de votre méthode »)', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true }));
    // D1 (VIS-09, audit du 18/12/2026) : la phrase des colonnes passe dans l'aide repliée ; la ligne garde « Pourquoi ? » et le menu.
    expect(html).not.toContain('Vos colonnes : à votre idée.');
    expect(renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true, defaultWhyOpen: true }))).toContain('Vos colonnes : à votre idée.');
    expect(html).not.toContain('Ces colonnes sont les étapes de votre méthode');
    expect(html).toContain('Pourquoi ?');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('kanban-columns-open'); // la porte est l'entrée « Colonnes… » du menu du tableau
    expect(boardMenuEntries({ status: 'active', copy: false, canColumns: true, canLabels: false, canClose: false, canReopen: false })).toContain('columns');
    noInternal(html);
  });
  it('« Pourquoi ? » ouvert : le tableau range, il ne change ni l’étape ni l’avancement', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true, defaultWhyOpen: true }));
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('déplacer une carte ne change ni son statut');
    expect(html).not.toContain('nouvelle version de la méthode');
    noInternal(html);
  });
  it('cartes sans étapes : ligne et explication, jamais de bouton pour passer d’un mode à l’autre', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: false, defaultWhyOpen: true }));
    expect(html).toContain('Vos colonnes : à votre idée.');
    expect(html).toContain('ne la marque ni « terminée » ni « en retard »');
    expect(html).not.toMatch(/passer en libre|mode libre|mode fixe|Tableau libre/i);
    noInternal(html);
  });
  it('sans le droit de régler (copie, projet non actif, rôle) : aucune commande de réglage, la ligne de lecture reste', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true }));
    expect(html).not.toContain('data-testid="kanban-columns-open"');
    noColumnsEntry(); // TL2 : la porte est l'entrée « Colonnes… » du menu du tableau, absente sans le droit
    expect(html).toContain('Pourquoi ?'); // D1 : la phrase de lecture est dans l'aide repliée
  });
  it('lecture limitée : la phrase de repli en lecture seule, aucune commande de réglage', () => {
    const steps = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, steps: true, limited: true }));
    expect(steps).toContain('Vous voyez ici les cartes rangées selon leurs statuts, en lecture seule');
    expect(steps).not.toContain('data-testid="kanban-columns-open"');
    noInternal(steps);
  });
});

describe('fenêtre « Colonnes » d’un projet à étapes (plus de mode fixe)', () => {
  const columns = [{ id: 'a', label: 'À faire', rank: 'G' }, { id: 'b', label: 'En cours', rank: 'P' }, { id: 'c', label: 'Annulée', rank: 'W' }];
  const render = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(KanbanColumnsPanel, {
          projectId: 'p',
          viewKey: 'kanban',
          items: [item('1', 'A-1', 'annulee'), item('2', 'A-2', 'annulee'), item('3', 'A-3', 'a_faire')],
          columns,
          placements: [{ itemId: '1', columnId: 'c' }, { itemId: '2', columnId: 'c' }],
          onArchive: async () => undefined,
          onClose: () => {},
          ...over,
        }),
      ),
    );
  it('une ligne par colonne du tableau avec Monter, Descendre, Renommer, Archiver la colonne (D-87 ; contraire de « Masquer / Afficher »)', () => {
    const html = render();
    expect(html).toContain('Colonnes du tableau');
    for (const label of ['Monter', 'Descendre', 'Renommer', 'Archiver la colonne']) expect(html).toContain(label);
    for (const gone of ['Masquer', 'Afficher', 'Regrouper', 'Défaire le regroupement']) expect(html).not.toContain(gone);
    expect(html).toContain('data-col-row="a"');
    expect(html).not.toContain('(étape « En cours » de la méthode)');
  });
  it('plus de « Revenir aux colonnes de la méthode » ni de phrase sur la colonne de départ qui ne se masque pas', () => {
    const html = render();
    expect(html).not.toContain('Revenir aux colonnes de la méthode');
    expect(html).not.toContain('ne peut pas être masquée');
  });
  it('le nombre de cartes de chaque colonne se lit sur sa ligne', () => {
    const html = render();
    const row = html.slice(html.indexOf('data-col-row="c"'));
    expect(row).toContain('2 cartes');
  });
  it('aucun mot interne', () => {
    noInternal(render());
  });
});

describe('étape 6 — mode libre : ajout de colonne', () => {
  const html = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(KanbanAddColumn, { projectId: 'p', viewKey: 'kanban', columns: [], provisional: true, stepNames: null, ...props })));
  it('tableau libre sans colonne : l’invite, « Commencer avec À faire, En cours, Fait » et « Ajouter une colonne »', () => {
    const out = html({});
    expect(out).toContain('Ce tableau n’a pas encore de colonnes.');
    expect(out).toContain('Commencer avec À faire, En cours, Fait');
    expect(out).toContain('Ajouter une colonne');
    expect(out).toContain('data-testid="kanban-add-column"');
    noInternal(out);
  });
  it('tableau libre avec des colonnes : seulement « + Ajouter une colonne », pas d’invite', () => {
    const out = html({ provisional: false, columns: [{ id: 'a', label: 'À faire', rank: 'G' }] });
    expect(out).toContain('+ Ajouter une colonne');
    expect(out).not.toContain('Commencer avec');
    expect(out).not.toContain('Ce tableau n’a pas encore de colonnes.');
  });
  it('ouvert d’emblée : le champ « Nom de la nouvelle colonne » et ses deux boutons', () => {
    const out = html({ provisional: false, columns: [{ id: 'a', label: 'À faire', rank: 'G' }], defaultOpen: true });
    expect(out).toContain('Nom de la nouvelle colonne');
    expect(out).toContain('Ajouter');
    expect(out).toContain('Annuler');
  });
});

describe('étape 6 — fenêtre « Colonnes » d’un tableau sans étapes', () => {
  const columns = [
    { id: 'a', label: 'À faire', rank: 'G' },
    { id: 'b', label: 'Je m’en occupe', rank: 'P' },
    { id: 'c', label: 'Fait', rank: 'W' },
  ];
  const render = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(KanbanColumnsPanel, {
          projectId: 'p',
          viewKey: 'kanban',
          columns,
          placements: [{ itemId: '1', columnId: 'c' }, { itemId: '2', columnId: 'c' }],
          items: [item('1', 'C-1', null), item('2', 'C-2', null), item('3', 'C-3', null)],
          onArchive: async () => undefined,
          onClose: () => {},
          ...over,
        }),
      ),
    );
  it('une ligne par colonne avec Monter, Descendre, Renommer, Archiver la colonne ; le nombre de cartes de chaque colonne', () => {
    const out = render();
    for (const id of ['a', 'b', 'c']) expect(out).toContain(`data-col-row="${id}"`);
    for (const label of ['Monter', 'Descendre', 'Renommer', 'Archiver la colonne']) expect(out).toContain(label);
    const last = out.slice(out.indexOf('data-col-row="c"'));
    expect(last).toContain('2 cartes');
    const first = out.slice(out.indexOf('data-col-row="a"'), out.indexOf('data-col-row="b"'));
    expect(first).toContain('1 carte'); // la carte sans placement est dans la première colonne
  });
  it('aucune commande de masquage ni de retour aux colonnes de la méthode', () => {
    const out = render();
    expect(out).not.toContain('Masquer');
    expect(out).not.toContain('Revenir aux colonnes de la méthode');
  });
  it('colonne provisoire (aucune colonne) : rien n’est proposé à régler', () => {
    expect(render({ columns: [], placements: [] })).not.toContain('data-col-row');
  });
  it('aucun mot interne', () => {
    noInternal(render());
  });
});

describe('étape 6 — ligne du tableau en lecture limitée, cartes sans étapes', () => {
  it('lecture limitée : colonne provisoire, phrase de repli, aucune commande', () => {
    const out = renderToStaticMarkup(
      createElement(KanbanModeNote, { steps: false, methodName: 'Tableau libre', limited: true }),
    );
    expect(out).toContain('Les colonnes de ce tableau ne vous sont pas montrées : toutes les cartes que vous pouvez lire sont rangées ici.');
    expect(out).not.toContain('data-testid="kanban-columns-open"');
  });
});

describe('étape 7 — regrouper n’existe plus (K-LIBRE)', () => {
  const cards = [item('1', 'A-1', 'terminee', '0001'), item('2', 'A-2', 'annulee', '0002'), item('3', 'A-3', 'a_faire', '0003')];
  it('un regroupement stocké d’avant n’a aucun effet : les colonnes sont celles du tableau, chaque carte dans la sienne', () => {
    const board: BoardState = {
      projectId: 'p', viewKey: 'kanban', mode: 'free',
      columns: [{ id: 'k1', label: 'À faire', rank: 'G' }, { id: 'k2', label: 'Terminée', rank: 'P' }, { id: 'k3', label: 'Annulée', rank: 'W' }],
      placements: [{ itemId: '1', columnId: 'k2' }, { itemId: '2', columnId: 'k3' }],
      display: [{ stateKey: 'annulee', label: null, hidden: false, rank: null, mergedInto: 'terminee' }],
    };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: false });
    expect(r.columns.map((c) => [c.label, c.cards.map((x) => x.ref)])).toEqual([['À faire', ['A-3']], ['Terminée', ['A-1']], ['Annulée', ['A-2']]]);
  });
  it('chaque carte garde son étape visible, en texte seul ; une carte sans étape ne porte aucune mention', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: null, limited: true });
    expect(stepMention(cards[0]!, r.stateLabels)).toBe('Statut « Terminée »');
    expect(stepMention(cards[1]!, r.stateLabels)).toBe('Statut « Annulée »');
    expect(stepMention({ state: null }, r.stateLabels)).toBeNull();
  });
});
