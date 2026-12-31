/** D-1505 : dans « Ma journée », de vieux retards ne cachent ni le travail du jour ni la suite de la semaine ; les nombres se répondent. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import type { CockpitEntry } from '../../src/core/domain/cockpit';
import type { MyWorkRow, ProjectWork } from '../../src/renderer/features/my-work/data';
import { TodaySection } from '../../src/renderer/features/my-work/MyWorkToday';

const TODAY = '2026-12-22';
const p = { project: { id: 'p', name: 'Paie', code: 'SIRH' } as unknown as ProjectSummary } as ProjectWork;
const rows = (n: number, prefix: string, date: (i: number) => string): MyWorkRow[] =>
  Array.from({ length: n }, (_, i) => ({ p, e: { id: `${prefix}${i}`, ref: `${prefix}${i}`, title: `Titre ${prefix}${i}`, date: date(i), assignee: null } as unknown as CockpitEntry }));
const html = (overdue: MyWorkRow[], week: MyWorkRow[]) => renderToStaticMarkup(createElement(TodaySection, { today: TODAY, overdue, week, mineTail: '', onOpen: () => undefined, onFull: () => undefined }));
const shown = (out: string) => [...out.matchAll(/data-item-ref="([^"]+)"/g)].map((m) => m[1]!);
const text = (out: string) => [...out.matchAll(/(?:^|>)([^<]*)/g)].map((m) => m[1]).join('');

describe('D-1505 : le jour d’abord', () => {
  // Trente retards, du 1er au 21 décembre, deux éléments du jour, dix pour la suite.
  const late = rows(30, 'R', (i) => `2026-11-${String(30 - i).padStart(2, '0')}`);
  const out = html(late, [...rows(2, 'J', () => TODAY), ...rows(10, 'S', () => '2026-12-24')]);

  it('l’élément du jour en tête, puis les retards les plus récents, et quatre lignes pour la semaine', () => {
    expect(shown(out)).toEqual(['J0', 'J1', 'R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'S0', 'S1', 'S2', 'S3']);
  });

  it('le titre et les liens donnent des nombres qui se répondent', () => {
    expect(text(out)).toContain('À faire aujourd’hui32dont 30 en retard');
    expect(text(out)).toContain('Voir les 30 éléments en retard');
    expect(text(out)).toContain('Voir les 12 éléments de la semaine, aujourd’hui compris');
  });

  it('la suite de la semaine reprend toute la place que la première liste laisse', () => {
    expect(shown(html([], rows(10, 'S', () => '2026-12-24')))).toHaveLength(10);
    expect(shown(html(rows(3, 'R', () => '2026-12-21'), rows(20, 'S', () => '2026-12-24')))).toHaveLength(12);
  });

  it('une journée très chargée : les retards et le jour gardent chacun leur lien', () => {
    const full = text(html(late, rows(20, 'J', () => TODAY)));
    expect(full).toContain('Voir les 30 éléments en retard');
    expect(full).toContain('Voir les 20 éléments de la semaine');
  });

  it('sans retard, ou sans rien aujourd’hui, le titre reste seul', () => {
    expect(html([], rows(2, 'J', () => TODAY))).not.toContain('dont');
    expect(html(late, [])).not.toContain('dont');
  });
});
