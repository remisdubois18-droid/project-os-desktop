/**
 * D1B, étapes 5 à 7 : écrans du tableau, rendu statique (modèle : `a1-menu-plus.test.ts`). Étape 5 : le mode fixe réglable
 * (bandeau, « Pourquoi ? », fenêtre « Colonnes », colonnes masquées) ; étape 6 : le mode libre ; étape 7 : le regroupement.
 * Les droits (copie partielle, projet non actif, compte sans le droit de régler, lecture limitée) sont des fonctions pures
 * essayées ici ; les écrans ne montrent aucune commande de réglage sans le droit.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { WorkflowDef } from '../../src/core/contracts/method';
import type { BoardState } from '../../src/core/contracts/api/boards';
import { PROVISIONAL_COLUMN_ID, fixedBoardColumns, type DisplaySetting } from '../../src/core/domain/board';
import { ToastProvider } from '../../src/renderer/components/toast';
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
const s = (stateKey: string, o: Partial<DisplaySetting> = {}): DisplaySetting => ({ stateKey, label: null, hidden: false, rank: null, mergedInto: null, ...o });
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
  it('mode fixe sans réglage : les étapes de la méthode, leurs cartes par rang ; data-state = clé d’étape', () => {
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board: null, limited: false });
    expect(r.columns.map((c) => [c.key, c.label, c.cards.map((x) => x.ref)])).toEqual([
      ['a_faire', 'À faire', ['A-1', 'A-4']],
      ['en_cours', 'En cours', ['A-2']],
      ['terminee', 'Terminée', []],
      ['annulee', 'Annulée', ['A-3']],
    ]);
    expect(r.hidden).toEqual({ columns: 0, cards: 0 });
  });
  it('mode fixe renommé, masqué, déplacé : la clé d’étape ne change pas', () => {
    const board: BoardState = { projectId: 'p', viewKey: 'kanban', mode: 'fixed', columns: [], placements: [], display: [{ stateKey: 'en_cours', label: 'Je m’en occupe', hidden: false, rank: null, mergedInto: null }, { stateKey: 'annulee', label: null, hidden: true, rank: null, mergedInto: null }] };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: false });
    expect(r.columns.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'terminee']);
    expect(r.columns[1]).toMatchObject({ key: 'en_cours', label: 'Je m’en occupe', methodLabel: 'En cours', renamed: true });
    expect(r.hidden).toEqual({ columns: 1, cards: 1 });
  });
  it('lecture limitée en mode fixe : les colonnes de la méthode, sans réglage ni masquage', () => {
    const board: BoardState = { projectId: 'p', viewKey: 'kanban', mode: 'fixed', columns: [], placements: [], display: [{ stateKey: 'annulee', label: 'Secret', hidden: true, rank: null, mergedInto: null }] };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: true });
    expect(r.columns.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Terminée', 'Annulée']);
    expect(r.hidden).toEqual({ columns: 0, cards: 0 });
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

describe('bandeau du mode', () => {
  const base = { methodName: 'Méthode simple', limited: false, hidden: { columns: 0, cards: 0 }, canArrange: true, onOpenColumns: () => {}, onShowHidden: () => {} };
  it('mode fixe : ligne du mode, « Pourquoi ? » replié, bouton « Colonnes »', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'fixed' }));
    expect(html).toContain('data-board-mode="fixed"');
    expect(html).toContain('Ces colonnes sont les étapes de votre méthode (« Méthode simple »).');
    expect(html).toContain('Pourquoi ?');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('Pour ce projet seulement');
    expect(html).toContain('Colonnes');
    noInternal(html);
  });
  it('« Pourquoi ? » ouvert : l’explication complète', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'fixed', defaultWhyOpen: true }));
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('Pour ce projet seulement');
    expect(html).toContain('nouvelle version de la méthode');
    noInternal(html);
  });
  it('mode libre : ligne du mode et explication, jamais de bouton pour passer d’un mode à l’autre', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'free', defaultWhyOpen: true }));
    expect(html).toContain('data-board-mode="free"');
    expect(html).toContain('Tableau libre : vos colonnes, à votre idée.');
    expect(html).toContain('ne la marque ni « terminée » ni « en retard »');
    expect(html).not.toMatch(/passer en libre|mode libre|mode fixe/i);
    noInternal(html);
  });
  it('colonnes masquées : « N colonnes masquées (M cartes) » et « Afficher » toujours visibles', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'fixed', hidden: { columns: 2, cards: 5 } }));
    expect(html).toContain('2 colonnes masquées (5 cartes)');
    expect(html).toContain('Afficher');
    expect(renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'fixed' }))).not.toContain('masquée');
  });
  it('sans le droit de régler (copie, projet non actif, rôle) : aucune commande de réglage, la ligne de lecture reste', () => {
    const html = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'fixed', canArrange: false, hidden: { columns: 1, cards: 0 } }));
    expect(html).not.toContain('data-testid="kanban-columns-open"');
    expect(html).toContain('1 colonne masquée (0 carte)');
    expect(html).toContain('Ces colonnes sont les étapes de votre méthode');
  });
  it('lecture limitée : la phrase de repli, aucune commande de réglage', () => {
    const fixed = renderToStaticMarkup(createElement(KanbanModeNote, { ...base, mode: 'fixed', limited: true, canArrange: false }));
    expect(fixed).toContain('Vous voyez ici les colonnes de la méthode ; les réglages de ce tableau ne vous sont pas montrés.');
    expect(fixed).not.toContain('data-testid="kanban-columns-open"');
    noInternal(fixed);
  });
});

describe('fenêtre « Colonnes » du mode fixe', () => {
  const settings = [s('en_cours', { label: 'Je m’en occupe' }), s('annulee', { hidden: true })];
  const render = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(KanbanColumnsPanel, {
          mode: 'fixed',
          projectId: 'p',
          viewKey: 'kanban',
          workflow,
          settings,
          items: [item('1', 'A-1', 'annulee'), item('2', 'A-2', 'annulee'), item('3', 'A-3', 'a_faire')],
          columns: [],
          placements: [],
          onClose: () => {},
          ...over,
        }),
      ),
    );
  it('liste toutes les colonnes de la méthode avec leurs commandes : Monter, Descendre, Renommer, Masquer / Afficher', () => {
    const html = render();
    expect(html).toContain('Colonnes du tableau');
    for (const label of ['Monter', 'Descendre', 'Renommer', 'Masquer', 'Afficher']) expect(html).toContain(label);
    expect(html).toContain('data-col-row="en_cours"');
    expect(html).toContain('data-col-row="annulee"');
    expect(html).toContain('(étape « En cours » de la méthode)');
  });
  it('aucune commande « Ajouter une colonne » en mode fixe', () => {
    const html = render();
    expect(html).not.toContain('Ajouter une colonne');
    expect(html).not.toContain('Retirer');
  });
  it('la colonne de départ sans « Masquer », avec sa phrase', () => {
    const html = render();
    const row = html.slice(html.indexOf('data-col-row="a_faire"'), html.indexOf('data-col-row="en_cours"'));
    expect(row).not.toContain('Masquer');
    expect(row).toContain('La colonne « À faire » reçoit les cartes nouvelles : elle ne peut pas être masquée.');
  });
  it('« Revenir aux colonnes de la méthode » présent', () => {
    expect(render()).toContain('Revenir aux colonnes de la méthode');
  });
  it('une colonne masquée montre « Afficher » et son nombre de cartes', () => {
    const html = render();
    const row = html.slice(html.indexOf('data-col-row="annulee"'));
    expect(row).toContain('Afficher');
    expect(row).toContain('2 cartes');
  });
  it('aucun mot interne', () => {
    noInternal(render());
  });
  it('l’ordre suit les réglages : une étape remontée en première position est la première de la liste', () => {
    const html = render({ settings: [s('en_cours', { rank: '00000000V' })] });
    expect(html.indexOf('data-col-row="en_cours"')).toBeLessThan(html.indexOf('data-col-row="a_faire"'));
    expect(fixedBoardColumns(workflow, [s('en_cours', { rank: '00000000V' })]).shown[0]!.key).toBe('en_cours');
  });
});

describe('étape 6 — mode libre : ajout de colonne', () => {
  const html = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(KanbanAddColumn, { projectId: 'p', viewKey: 'kanban', columns: [], provisional: true, ...props })));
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

describe('étape 6 — mode libre : fenêtre « Colonnes »', () => {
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
          mode: 'free',
          projectId: 'p',
          viewKey: 'kanban',
          columns,
          placements: [{ itemId: '1', columnId: 'c' }, { itemId: '2', columnId: 'c' }],
          items: [item('1', 'C-1', null), item('2', 'C-2', null), item('3', 'C-3', null)],
          onClose: () => {},
          ...over,
        }),
      ),
    );
  it('une ligne par colonne avec Monter, Descendre, Renommer, Retirer ; le nombre de cartes de chaque colonne', () => {
    const out = render();
    for (const id of ['a', 'b', 'c']) expect(out).toContain(`data-col-row="${id}"`);
    for (const label of ['Monter', 'Descendre', 'Renommer', 'Retirer']) expect(out).toContain(label);
    const last = out.slice(out.indexOf('data-col-row="c"'));
    expect(last).toContain('2 cartes');
    const first = out.slice(out.indexOf('data-col-row="a"'), out.indexOf('data-col-row="b"'));
    expect(first).toContain('1 carte'); // la carte sans placement est dans la première colonne
  });
  it('aucune commande de masquage ni de retour aux colonnes de la méthode en mode libre', () => {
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

describe('étape 6 — bandeau du mode libre sans droit', () => {
  it('lecture limitée : colonne provisoire, phrase de repli, aucune commande', () => {
    const out = renderToStaticMarkup(
      createElement(KanbanModeNote, { mode: 'free', methodName: 'Tableau libre', limited: true, hidden: { columns: 0, cards: 0 }, canArrange: false, onOpenColumns: () => {} }),
    );
    expect(out).toContain('Les colonnes de ce tableau ne vous sont pas montrées : toutes les cartes que vous pouvez lire sont rangées ici.');
    expect(out).not.toContain('data-testid="kanban-columns-open"');
  });
});

describe('étape 7 — regrouper', () => {
  const settings = [s('annulee', { mergedInto: 'terminee' })];
  const cards = [item('1', 'A-1', 'terminee', '0001'), item('2', 'A-2', 'annulee', '0002'), item('3', 'A-3', 'a_faire', '0003')];
  it('colonne regroupée : une seule colonne affichée, les cartes des deux étapes ; l’étape de dépôt est celle de l’hôte', () => {
    const board: BoardState = { projectId: 'p', viewKey: 'kanban', mode: 'fixed', columns: [], placements: [], display: settings };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: false });
    expect(r.columns.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'terminee']);
    const host = r.columns.find((c) => c.key === 'terminee')!;
    expect(host.stateKeys).toEqual(['terminee', 'annulee']);
    expect(host.cards.map((c) => c.ref)).toEqual(['A-1', 'A-2']);
  });
  it('chaque carte garde son étape visible : la mention est celle de sa propre étape, jamais celle de l’hôte', () => {
    const board: BoardState = { projectId: 'p', viewKey: 'kanban', mode: 'fixed', columns: [], placements: [], display: [...settings, { stateKey: 'annulee', label: 'Abandonnée', hidden: false, rank: null, mergedInto: 'terminee' }] };
    const r = buildColumns({ mode: 'fixed', workflow, items: cards, board, limited: false });
    const host = r.columns.find((c) => c.key === 'terminee')!;
    expect(stepMention(host, cards[0]!, r.stateLabels)).toBe('Étape « Terminée »');
    expect(stepMention(host, cards[1]!, r.stateLabels)).toBe('Étape « Abandonnée »');
    // Une colonne qui n'accueille personne ne porte aucune mention.
    expect(stepMention(r.columns.find((c) => c.key === 'a_faire')!, cards[2]!, r.stateLabels)).toBeNull();
  });
  const panel = (settingsIn: DisplaySetting[]) =>
    renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(KanbanColumnsPanel, { mode: 'fixed', projectId: 'p', viewKey: 'kanban', workflow, settings: settingsIn, items: cards, columns: [], placements: [], onClose: () => {} }),
      ),
    );
  it('fenêtre « Colonnes » : « Regrouper avec… » sur les colonnes qui peuvent l’être, « Défaire le regroupement » sur la colonne regroupée', () => {
    const none = panel([]);
    expect(none).toContain('Regrouper avec…');
    expect(none).not.toContain('Défaire le regroupement');
    const startRow = none.slice(none.indexOf('data-col-row="a_faire"'), none.indexOf('data-col-row="en_cours"'));
    expect(startRow).not.toContain('Regrouper avec…'); // la colonne de départ ne peut pas être accueillie
    const merged = panel(settings);
    const guestRow = merged.slice(merged.indexOf('data-col-row="annulee"'));
    expect(guestRow).toContain('Défaire le regroupement');
    expect(guestRow).toContain('regroupée avec « Terminée »');
    const hostRow = merged.slice(merged.indexOf('data-col-row="terminee"'), merged.indexOf('data-col-row="annulee"'));
    expect(hostRow).not.toContain('Regrouper avec…'); // une colonne qui accueille ne se regroupe pas : ni chaîne, ni cycle
    expect(hostRow).toContain('accueille « Annulée »');
    noInternal(merged);
  });
});
