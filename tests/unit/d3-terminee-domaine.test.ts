/**
 * D3 (UC-16, UC-37, UC-42) : fonctions pures de la case « Terminé » (`src/core/domain/board-done.ts`). La marque est un
 * repère du tableau (D-66) : ces fonctions ne lisent ni étape, ni échéance, ni avancement. Aucune troncature, aucun jargon.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { limitHeader, limitState } from '../../src/core/domain/board-limits';
import type { MethodDefinition } from '../../src/core/contracts/method';
import {
  boardDoneSentence,
  cardHasDoneBox,
  columnDoneNote,
  countedCards,
  doneAnnouncement,
  doneDateSentence,
  doneSummary,
  isStrictIsoInstant,
  markedOnBoard,
  DONE_NOT_ON_BOARD,
  DONE_ON_STEPS,
} from '../../src/core/domain/board-done';

const def = (over: Partial<MethodDefinition> = {}): MethodDefinition =>
  ({
    objectTypes: [
      { key: 'libre', label: 'Carte', pluralLabel: 'Cartes', traits: [], fields: [] },
      { key: 'etape', label: 'Action', pluralLabel: 'Actions', traits: [], fields: [], workflow: 'wf' },
      { key: 'hors', label: 'Note', pluralLabel: 'Notes', traits: [], fields: [] },
    ],
    workflows: [{ key: 'wf', states: [{ key: 'a', label: 'A', category: 'todo' }], initial: 'a', transitions: [] }],
    views: [{ key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['libre', 'etape'] }],
    ...over,
  }) as unknown as MethodDefinition;

describe('cardHasDoneBox : une marque n’existe que sur un tableau, pour un type sans étapes', () => {
  it('type sans étapes présent dans une vue Kanban : oui', () => expect(cardHasDoneBox(def(), 'libre')).toBe(true));
  it('type à étapes : non, même dans la vue Kanban', () => expect(cardHasDoneBox(def(), 'etape')).toBe(false));
  it('type sans étapes absent de toute vue Kanban : non', () => expect(cardHasDoneBox(def(), 'hors')).toBe(false));
  it('type inconnu : non', () => expect(cardHasDoneBox(def(), 'zzz')).toBe(false));
  it('méthode sans vue Kanban : non', () => expect(cardHasDoneBox(def({ views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['libre'] }] as MethodDefinition['views'] }), 'libre')).toBe(false));
  it('un type cité par une seconde vue Kanban suffit', () =>
    expect(
      cardHasDoneBox(def({ views: [{ key: 'k1', label: 'K1', kind: 'kanban', typeKeys: ['etape'] }, { key: 'k2', label: 'K2', kind: 'kanban', typeKeys: ['hors'] }] as MethodDefinition['views'] }), 'hors'),
    ).toBe(true));
});

describe('phrases', () => {
  it('Journal : la référence seule, l’ancien et le nouvel état, aucune troncature', () => {
    expect(doneSummary('A-3', true)).toBe('A-3 : case « Terminé » cochée (non → oui)');
    expect(doneSummary('A-3', false)).toBe('A-3 : case « Terminé » décochée (oui → non)');
  });
  it('annonce de la zone d’état', () => {
    expect(doneAnnouncement('A-3', true)).toBe('A-3 : marquée terminée.');
    expect(doneAnnouncement('A-3', false)).toBe('A-3 : n’est plus marquée terminée.');
  });
  it('refus en français', () => {
    expect(DONE_NOT_ON_BOARD).toBe('Cette carte n’est sur aucun tableau de ce projet.');
    expect(DONE_ON_STEPS).toBe('Cette carte suit les statuts de la méthode : elle se termine en changeant de statut.');
  });
  it('« dont N terminées » et « N cartes terminées sur M », accordés', () => {
    expect(columnDoneNote(0)).toBe('');
    expect(columnDoneNote(1)).toBe('dont 1 terminée');
    expect(columnDoneNote(2)).toBe('dont 2 terminées');
    expect(boardDoneSentence(1, 5)).toBe('1 carte terminée sur 5');
    expect(boardDoneSentence(2, 5)).toBe('2 cartes terminées sur 5');
  });
  it('aucun mot interne dans les phrases neuves (mots entiers, Unicode)', () => {
    const texts = [DONE_NOT_ON_BOARD, DONE_ON_STEPS, doneSummary('A-1', true), doneSummary('A-1', false), doneAnnouncement('A-1', true), doneAnnouncement('A-1', false), columnDoneNote(2), boardDoneSentence(2, 5), doneDateSentence('2026-10-12T12:00:00Z')];
    for (const t of texts) for (const w of ['workflow', 'transition', 'rang', 'rev', 'clé', 'identifiant', 'done', 'tag', 'badge', 'label']) expect(new RegExp(`(?<![\\p{L}\\p{N}_])${w}(?![\\p{L}\\p{N}_])`, 'iu').test(t), `${w} dans « ${t} »`).toBe(false);
  });
});

describe('décomptes : seules comptent les marques des cartes réellement affichées dans ce tableau', () => {
  const rows = [
    { itemId: 'a', doneAt: '2026-10-12T10:00:00.000Z' },
    { itemId: 'b', doneAt: '2026-10-12T10:00:00.000Z' },
    { itemId: 'supprimee', doneAt: '2026-10-12T10:00:00.000Z' },
  ];
  it('intersection avec les cartes affichées : une carte supprimée ou d’un autre tableau n’est jamais terminée ici', () => {
    expect([...markedOnBoard(rows, ['a', 'c', 'b', 'd'])].sort()).toEqual(['a', 'b']);
    expect([...markedOnBoard(rows, [])]).toEqual([]);
    expect([...markedOnBoard([], ['a'])]).toEqual([]);
  });
  it('cartes comptées pour la limite : les terminées sont exclues', () => {
    const done = markedOnBoard(rows, ['a', 'b', 'c']);
    expect(countedCards(['a', 'b', 'c', 'd'], done)).toBe(2);
    expect(countedCards([], done)).toBe(0);
    expect(countedCards(['a', 'b'], done)).toBe(0);
    expect(countedCards(['c'], new Set())).toBe(1);
  });
});

describe('date de la carte : forme ISO stricte, sinon le mot seul', () => {
  it('forme ISO stricte acceptée', () => {
    for (const s of ['2026-10-12T12:00:00Z', '2026-10-12T12:00:00.123Z', '2026-10-12T12:00:00+02:00', '2026-10-12T12:00:00.5-05:30']) expect(isStrictIsoInstant(s), s).toBe(true);
  });
  it('formes que Date.parse accepte mais que l’écran refuse', () => {
    for (const s of ['Jan 1 2000', '12', '2026-10-12', '2026-10-12 12:00:00', '', '   ', 'x'.repeat(40), '2026-13-45T99:99:99Z', '2026-02-31T12:00:00Z']) expect(isStrictIsoInstant(s), s).toBe(false);
  });
  it('« Terminée le 12/10/2026 » ; instant illisible ou forgé : « Terminée » seul', () => {
    expect(doneDateSentence('2026-10-12T12:00:00Z')).toBe('Terminée le 12/10/2026');
    for (const s of ['Jan 1 2000', '12', '', 'x'.repeat(40), '2026-13-45T99:99:99Z']) expect(doneDateSentence(s), s).toBe('Terminée');
    expect(doneDateSentence(null)).toBe('Terminée');
    expect(doneDateSentence(undefined)).toBe('Terminée');
  });
});

describe('feuille de style de la case (le sens n’est jamais porté par la couleur seule)', () => {
  const css = readFileSync(join(process.cwd(), 'src/renderer/features/projects/views/kanban-done.css'), 'utf8');
  it('titre barré d’une carte terminée', () => expect(css).toMatch(/\[data-done='true'\][^{]*kanban-card-title[^{]*\{[^}]*line-through/));
  it('cible de la case d’au moins 24 × 24 px', () => {
    expect(css).toMatch(/\.kanban-done-box\s*\{[^}]*min-height:\s*24px/);
    expect(css).toMatch(/\.kanban-done-box input\[type='checkbox'\]\s*\{[^}]*width:\s*24px[^}]*height:\s*24px/);
  });
  it('couleurs par les jetons, jamais en dur', () => expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/));
});

describe('limite de cartes : les cartes terminées ne comptent pas (phrases du noyau)', () => {
  it('« 3 cartes sur 5 (2 terminées non comptées) », avec l’état écrit quand la limite est atteinte ou dépassée', () => {
    expect(limitHeader(3, 5, 2)).toBe('3 cartes sur 5 (2 terminées non comptées)');
    expect(limitHeader(1, 5, 1)).toBe('1 carte sur 5 (1 terminée non comptée)');
    expect(limitHeader(5, 5, 1)).toBe('5 cartes sur 5 : limite atteinte (1 terminée non comptée)');
    expect(limitHeader(6, 5, 3)).toBe('6 cartes sur 5 : limite dépassée (3 terminées non comptées)');
  });
  it('sans carte terminée : la phrase d’avant, à l’identique', () => {
    expect(limitHeader(3, 5)).toBe('3 cartes sur 5');
    expect(limitHeader(3, 5, 0)).toBe('3 cartes sur 5');
    expect(limitHeader(5, 5)).toBe('5 cartes sur 5 : limite atteinte');
  });
  it('cocher libère de la place : une colonne de 2 cartes à la limite de 2 repasse sous la limite', () => {
    expect(limitState(2, 2)).toBe('reached');
    expect(limitState(countedCards(['a', 'b'], new Set(['a'])), 2)).toBe('below');
    expect(limitState(countedCards(['a', 'b'], new Set()), 2)).toBe('reached');
  });
});
