/**
 * T8c — section « Répartition des cartes du tableau » : trois tableaux, nombre en chiffres, barre décorative, dix lignes puis
 * « Voir les N autres lignes », cartes à plusieurs étiquettes, matrice des droits (rien venant de ce qui n'est pas lu), câblage.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { BoardSpreadSection, SpreadBlockView, buildSpreadTables, type SpreadInput } from '../../src/renderer/features/projects/BoardSpreadSection';
import sectionSource from '../../src/renderer/features/projects/BoardSpreadSection.tsx?raw';
import cockpitSource from '../../src/renderer/features/projects/CockpitView.tsx?raw';
import cssSource from '../../src/renderer/features/projects/board-spread.css?raw';
import { assembleColumns } from '../../src/renderer/features/projects/views/board-columns-view';

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.board' && m.version === '1.2.0')!;
const card = (n: number, responsable?: string): Item => ({ id: `c${n}`, ref: `C-${n}`, typeKey: 'carte', title: `Carte ${n}`, state: 'todo', fields: responsable ? { responsable } : {} }) as unknown as Item;
const l = (id: string, name: string) => ({ id, name, color: 'bleu' });
const urgent = l('u', 'Urgent');
const finance = l('f', 'Finance');
const posed: Record<string, ReturnType<typeof l>[]> = { c1: [urgent, finance], c2: [urgent], c3: [] };
const cards = [card(1, 'Marie'), card(2, 'Zoé'), card(3, 'Marie'), card(4)];
const columns = [{ id: 'k1', label: 'À faire', cardIds: ['c1', 'c4'] }, { id: 'k2', label: 'En cours', cardIds: ['c2', 'c3'] }, { id: 'k3', label: 'Vide', cardIds: [] }];
const input = (over: Partial<SpreadInput> = {}): SpreadInput => ({
  def, typeKeys: ['carte'], cards, labels: { labels: [urgent, finance], labelsOf: (id) => posed[id] ?? [] }, columns, ...over,
});
const html = (over: Partial<SpreadInput> = {}, readsArchive = true, total = cards.length) =>
  renderToStaticMarkup(createElement(SpreadBlockView, { viewKey: 'kanban', title: 'Répartition des cartes du tableau « Kanban »', tables: buildSpreadTables(input(over)), total, readsArchive }));

describe('les trois répartitions', () => {
  const t = buildSpreadTables(input());
  it('par colonne : dans l’ordre du tableau, une colonne vide est une colonne (0 carte)', () => {
    expect(t.column!.map((x) => [x.name, x.count])).toEqual([['À faire', 2], ['En cours', 2], ['Vide', 0]]);
  });
  it('par responsable : ordre de la règle du filtre, « Sans responsable » en dernier, aucune ligne à 0', () => {
    expect(t.assignee!.map((x) => [x.name, x.count])).toEqual([['Marie', 2], ['Zoé', 1], ['Sans responsable', 1]]);
  });
  it('par étiquette : ordre alphabétique, « Sans étiquette » en dernier ; une carte à deux étiquettes compte dans chacune', () => {
    expect(t.label!.map((x) => [x.name, x.count])).toEqual([['Finance', 1], ['Urgent', 2], ['Sans étiquette', 2]]);
    expect(t.label!.reduce((n, x) => n + x.count, 0)).toBeGreaterThan(cards.length - 1);
  });
  it('une carte hors de toute colonne est dite « Dans aucune colonne »', () => {
    const r = buildSpreadTables(input({ columns: [{ id: 'k1', label: 'À faire', cardIds: ['c1'] }] }));
    expect(r.column!.map((x) => [x.name, x.count])).toEqual([['À faire', 1], ['Dans aucune colonne', 3]]);
  });
});

describe('l3-6 (D-293) : projet en « Oui », la répartition compte comme le Kanban', () => {
  it('une carte sans rangement passée « En cours » par la fiche est comptée dans « En cours », pas dans « À faire »', () => {
    const typed = [{ ...card(1), state: 'doing' }, card(2), card(3)] as Item[];
    const board = {
      projectId: 'p', viewKey: 'kanban', mode: 'free' as const, display: [], limits: [], placements: [],
      columns: [{ id: 'k1', label: 'À faire', rank: '1' }, { id: 'k2', label: 'En cours', rank: '2' }],
      statusChoice: { followsStatus: true, setAt: '2026-12-08T10:00:00.000Z', setBy: 'Claire' },
      statusColumns: [{ columnId: 'k1', stateKey: 'todo' }, { columnId: 'k2', stateKey: 'doing' }],
    };
    const assembled = assembleColumns({ mode: 'free', workflow: null, items: typed, board, limited: false, archivedColumns: new Set(), hidden: new Set(), intakeId: null });
    const t = buildSpreadTables(input({ cards: typed, columns: assembled.columns }));
    expect(t.column!.map((x) => [x.name, x.count])).toEqual([['À faire', 2], ['En cours', 1]]);
  });
});

describe('rendu', () => {
  it('le nom écrit, le nombre en chiffres, la barre décorative aria-hidden, la phrase de non-effet exacte', () => {
    const h = html();
    expect(h).toContain('Répartition des cartes du tableau « Kanban »');
    expect(h).toContain('Ces nombres sont propres au tableau : ils ne changent ni l’avancement, ni les rappels, ni les nombres du projet.');
    expect(h).toMatch(/<th scope="row">Marie<\/th><td>2 cartes<\/td>/);
    expect(h).toMatch(/<th scope="row">Vide<\/th><td>0 carte<\/td>/);
    expect(h).toContain('class="board-spread-bar" aria-hidden="true"');
    expect(h).toContain('Une carte à plusieurs étiquettes compte dans chacune : le total des lignes peut dépasser le nombre de cartes.');
    for (const caption of ['Par colonne', 'Par responsable', 'Par étiquette']) expect(h).toContain(`<caption>${caption}</caption>`);
  });
  it('au plus dix lignes visibles, le reste sous « Voir les N autres lignes » (details natif)', () => {
    const many = Array.from({ length: 13 }, (_, k) => ({ id: `k${k}`, label: `Colonne ${k}`, cardIds: [`c${k}`] }));
    const h = html({ columns: many, cards: many.map((_, k) => card(k)) }, true, 13);
    expect(h).toContain('<details class="board-spread-more">');
    expect(h).toContain('Voir les 3 autres lignes');
    expect((h.match(/Colonne \d+<\/th>/g) ?? []).length).toBe(13);
    const visible = h.slice(0, h.indexOf('<details'));
    expect((visible.match(/Colonne \d+<\/th>/g) ?? []).length).toBe(10);
  });
  it('tableau sans carte : une phrase, aucun tableau', () => {
    const h = html({ cards: [] }, true, 0);
    expect(h).toContain('Aucune carte sur ce tableau.');
    expect(h).not.toContain('<table');
  });
});

describe('matrice des droits : jamais de nom ni de nombre venant de ce qui n’est pas lu', () => {
  it('étiquettes non lues : une phrase à la place de « Par étiquette », aucun nom d’étiquette', () => {
    const h = html({ labels: null });
    expect(h).toContain('Votre compte ne lit pas les étiquettes de ce projet.');
    expect(h).not.toContain('Par étiquette');
    expect(h).not.toMatch(/Urgent|Finance/);
    expect(h).toContain('Par colonne');
  });
  it('colonnes non lues : une phrase à la place de « Par colonne », aucun nom de colonne, les autres tableaux restent', () => {
    const h = html({ columns: null });
    expect(h).toContain('Votre compte ne lit pas les colonnes du tableau.');
    expect(h).not.toMatch(/Par colonne|À faire|En cours/);
    expect(h).toContain('Par responsable');
    expect(h).toContain('Par étiquette');
  });
  it('archive non lue : les cartes archivées sont comptées et la phrase le dit ; archive lue : pas de phrase', () => {
    expect(html({}, false)).toContain('Votre compte ne lit pas l’archive : les cartes archivées sont comptées.');
    expect(html({}, true)).not.toContain('ne lit pas l’archive');
  });
  it('un type sans responsable : une phrase', () => {
    const noOwner = { ...def, objectTypes: def.objectTypes.map((t) => ({ ...t, roles: { ...t.roles, assignee: undefined } })) } as typeof def;
    const h = html({ def: noOwner as never });
    expect(h).toContain('Les cartes de ce tableau n’ont pas de responsable.');
    expect(h).not.toContain('Par responsable');
  });
  it('données hostiles : noms de 10 000 signes ou à caractères de contrôle, rangement vers une colonne absente — rien ne casse', () => {
    const hostile = `‮${'x'.repeat(10_000)}`;
    const h = html({ cards: [card(1, hostile), card(2)], columns: [{ id: 'k', label: 'A', cardIds: ['c1', 'fantome'] }] }, true, 2);
    expect(h.length).toBeLessThan(20_000);
    expect(h).toContain('Dans aucune colonne');
  });
});

describe('câblage', () => {
  it('méthode sans vue Kanban : aucune section, aucun titre, aucune phrase ; copie partielle : rien', () => {
    const noBoard = { ...def, views: def.views.filter((v) => v.kind !== 'kanban') };
    const ctx = (method: typeof def, project: object = {}) => ({ project: { id: 'p', status: 'active', ...project }, method: { definition: method }, items: [] }) as never;
    expect(renderToStaticMarkup(createElement(BoardSpreadSection, { ctx: ctx(noBoard) }))).toBe('');
    expect(renderToStaticMarkup(createElement(BoardSpreadSection, { ctx: ctx(def, { copy: true }) }))).toBe('');
  });
  it('un composant par bloc : les lectures sont dans SpreadBlock, jamais dans la boucle des blocs ; aucun appel direct', () => {
    expect(sectionSource).toMatch(/function SpreadBlock\(/);
    const main = sectionSource.slice(sectionSource.indexOf('export function BoardSpreadSection'));
    expect(main).not.toMatch(/useBoardColumnsView|useLabelsState|useArchiveState|useBoardState/);
    expect(sectionSource).not.toMatch(/(?<![.\w])call\(|label\.get|board\.get/);
  });
  it('classes propres : ni cockpit-card ni cockpit-grid ; l’enveloppe monte la section après le corps, sans toucher un encart', () => {
    expect(sectionSource + cssSource).not.toMatch(/cockpit-card|cockpit-grid/);
    expect(cockpitSource).toContain('function CockpitBody(');
    // D2 (audit du 18/12/2026) : le corps reçoit les commandes Exporter et Imprimer (une seule rangée) ; la section suit toujours.
    expect(cockpitSource).toMatch(/<CockpitBody\s+ctx=\{ctx\}[\s\S]*?\/>\s*<BoardSpreadSection ctx=\{ctx\} \/>/);
  });
  it('aucune lecture ne part pendant un changement de compte ou de droits : les lectures du bloc sont montées seulement quand tout est calme', () => {
    expect(sectionSource).toContain('function useQuietRights()');
    expect(sectionSource).toContain("n.entityKind.startsWith('access')");
    expect(sectionSource).toMatch(/return quiet \? <SpreadBlockReads ctx=\{ctx\} view=\{view\} \/> : null;/);
  });
  it('la section se replie : un bouton à aria-expanded qui reste en place (le focus ne se perd pas)', () => {
    expect(sectionSource).toContain('aria-expanded={!display.folded}');
    expect(sectionSource).toContain('hidden={display.folded}');
  });
});
