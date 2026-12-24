/** PLAN-PDF (UC-16) — textes de la fenêtre « Exporter la frise en PDF » : les phrases suivent les bornes du noyau ; le cliché bloque ce que le serveur refuserait. */
import { describe, expect, it } from 'vitest';
import { TIMELINE_PRINT_MAX_GROUPS, TIMELINE_PRINT_MAX_IDS_PER_GROUP, TIMELINE_PRINT_MAX_UNITS } from '../../src/core/documents/timeline-print';
import { TIMELINE_PRINT_ENTRY, TIMELINE_PRINT_NONE, printBlock, timelinePrintDone, timelinePrintHeadline, timelinePrintTooBig, type TimelinePrintSnapshot } from '../../src/renderer/features/projects/views/timeline-print-messages';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id${i}`);
const snap = (over: Partial<TimelinePrintSnapshot> = {}): TimelinePrintSnapshot => ({ level: 'day', groupBy: 'none', groups: [{ label: null, ids: ids(2) }], unplannedIds: [], notDrawn: 0, units: 10, ...over });

describe('libellés', () => {
  it('le bouton dit « frise » et « PDF » (l’export de la vue en tableau reste « Exporter… »)', () => {
    expect(TIMELINE_PRINT_ENTRY).toBe('Exporter la frise en PDF…');
  });
  it('phrase de ce qui sera imprimé : nombres, échelle, regroupement, non planifiés', () => {
    expect(timelinePrintHeadline(3, 1, 'week', 'assignee')).toBe('Seront imprimés : 3 éléments datés et 1 élément non planifié — frise par semaine, regroupée par responsable.');
    expect(timelinePrintHeadline(1, 0, 'day', 'field:equipe', 'Participants')).toBe('Seront imprimés : 1 élément daté — frise par jour, regroupée par « Participants ».');
    expect(timelinePrintHeadline(1, 0, 'day', 'none')).toBe('Seront imprimés : 1 élément daté — frise par jour.');
  });
  it('résultat', () => {
    expect(timelinePrintDone({ path: '/x/p.pdf', items: 2, unplanned: 0, tables: 1, replaced: true })).toBe('Le PDF est écrit : /x/p.pdf — 2 éléments datés, 1 tableau imprimé ; fichier existant remplacé.');
  });
});

describe('blocage avant le clic', () => {
  it('rien à imprimer ; bornes de groupes, d’identifiants et d’unités (les mêmes que le serveur)', () => {
    expect(printBlock(snap())).toBeNull();
    expect(printBlock(snap({ groups: [], unplannedIds: [] }))).toBe(TIMELINE_PRINT_NONE);
    expect(printBlock(snap({ groups: [], unplannedIds: ['x'] }))).toBeNull();
    expect(printBlock(snap({ groups: Array.from({ length: TIMELINE_PRINT_MAX_GROUPS + 1 }, (_, i) => ({ label: `g${i}`, ids: ['a'] })) }))).toContain(String(TIMELINE_PRINT_MAX_GROUPS));
    expect(printBlock(snap({ groups: [{ label: null, ids: ids(TIMELINE_PRINT_MAX_IDS_PER_GROUP + 1) }] }))).toBe(timelinePrintTooBig(1, TIMELINE_PRINT_MAX_IDS_PER_GROUP + 1, TIMELINE_PRINT_MAX_IDS_PER_GROUP + 1));
    expect(printBlock(snap({ units: TIMELINE_PRINT_MAX_UNITS }))).toBeNull();
    expect(printBlock(snap({ units: TIMELINE_PRINT_MAX_UNITS + 1 }))).toContain(String(TIMELINE_PRINT_MAX_UNITS));
  });
});
