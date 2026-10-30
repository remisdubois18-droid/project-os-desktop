/** TL1 : textes et rendu statique de la mention « Échéance dépassée » (étape 2) et du champ « Nouveau tableau » (étape 3). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { boardMethod_1_2_0 } from '../../src/core/methods/builtin';
import { KanbanCard } from '../../src/renderer/features/projects/views/KanbanCard';
import { DATE_PASSED, DATE_PASSED_FILTER_NOTE } from '../../src/renderer/features/projects/views/kanban-dates-messages';

const JARGON = /\b(rôle|flux|clé|identifiant)\b|\(s\)/i;
const card = { id: 'c1', ref: 'C-1', title: 'Acheter', typeKey: 'carte', state: '', fields: { echeance: '2026-10-01', responsable: 'Camille' }, deletedAt: null } as unknown as Item;
const base = {
  item: card, def: boardMethod_1_2_0, stateLabels: {}, dragging: false, overdue: false, dropSpot: undefined, readOnly: false, computedKeys: [], computed: undefined,
  onOpen: () => undefined, onDragStart: () => undefined, onDragEnd: () => undefined, onKeyDown: () => undefined,
};
const html = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(KanbanCard, { ...base, ...props } as never));

describe('mention « Échéance dépassée »', () => {
  it('écrit les mots en toutes lettres avec data-date-passed, jamais la couleur seule', () => {
    const h = html({ datePassed: true });
    expect(h).toContain('Échéance dépassée');
    expect(h).toContain('data-date-passed="true"');
    expect(h).not.toContain('data-overdue');
    expect(h).not.toContain('En retard');
  });
  it('rien sur une carte sans le signal (carte cochée, à étapes, sans date)', () => {
    expect(html({ datePassed: false })).not.toContain('Échéance dépassée');
    expect(html({})).not.toContain('data-date-passed');
  });
  it('le responsable et l’échéance restent écrits, comme avant', () => {
    const h = html({ datePassed: true });
    expect(h).toContain('Camille');
    expect(h).toContain('Échéance ');
  });
  it('les textes sont en français clair, sans jargon', () => {
    expect(DATE_PASSED).toBe('Échéance dépassée');
    expect(DATE_PASSED_FILTER_NOTE).toMatch(/échéance dépassée/i);
    for (const t of [DATE_PASSED, DATE_PASSED_FILTER_NOTE]) expect(t).not.toMatch(JARGON);
  });
});
