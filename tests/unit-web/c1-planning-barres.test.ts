/**
 * C1 de l'audit du 18/12/2026 (planning en barres) : rouge réservé au retard, critique entouré de gris sur demande (PIL-04) ; colonne « Tâche »,
 * hauteur du diagramme, tableau sur ses colonnes de base (PIL-08) ; frise repliée et un seul « Exporter… » (PIL-07) ; un seul formulaire
 * « Lier deux tâches » (PIL-09) ; échéance un jour non travaillé signalée à la saisie (PIL-04).
 */
import { describe, expect, it } from 'vitest';
import type { ScheduledTask } from '../../src/core/domain/critical-path';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { ganttTasks } from '../../src/renderer/features/projects/gantt/gantt-tasks';
import { chartHeight } from '../../src/renderer/features/projects/gantt/GanttView';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { offDaySentence } from '../../src/renderer/features/projects/OffDayNote';
import { GAP_INVALID, WAIT_LABELS, linkedSentence, parseGap } from '../../src/renderer/features/portfolio/LinkTasksForm';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import timelineSource from '../../src/renderer/features/projects/views/TimelineView.tsx?raw';
import exportSource from '../../src/renderer/features/documents/ExportViewAction.tsx?raw';
import depsSource from '../../src/renderer/features/portfolio/DependenciesTab.tsx?raw';
import editorSource from '../../src/renderer/features/projects/ItemEditor.tsx?raw';

// Feuille lue telle quelle (un import `?raw` d'une feuille CSS rend une chaîne vide sous Vitest) ; import dynamique : convention du dépôt.
const nodeFs = 'node:fs';
const css = ((await import(nodeFs)) as { readFileSync(p: string, e: string): string }).readFileSync('src/renderer/features/projects/gantt/gantt.css', 'utf8');
const row = (id: string, over: Record<string, unknown> = {}) => ({ id, ref: id.toUpperCase(), title: `Titre ${id}`, start: '2031-10-13', end: '2031-10-14', milestone: false, phase: false, category: 'todo', assignee: null, ...over });
const sched = (id: string, critical: boolean) => [id, { id, critical } as unknown as ScheduledTask] as const;

describe('PIL-04 : rouge pour le retard, critique en gris sur demande', () => {
  const model = { rows: [row('a'), row('b'), row('p', { phase: true }), row('c')], cancelled: new Set(['c']) } as never;
  const tasks = ganttTasks(model, new Map([sched('a', true), sched('b', false)]), null, null, new Set(['b', 'p', 'c']));
  it('aucun « ! » devant un élément critique ; `posLate` sur l’élément en retard seul (jamais une étape ni un élément annulé)', () => {
    expect(tasks.map((t) => t.text)).toEqual(['A Titre a', 'B Titre b', 'P', 'C Titre c']);
    expect(tasks.map((t) => t.posLate === true)).toEqual([false, true, false, false]);
    expect(tasks[0]!.posCritical).toBe(true);
  });
  it('sans ensemble des retards : rien n’est marqué (appel d’avant inchangé)', () => {
    expect(ganttTasks(model, new Map()).some((t) => 'posLate' in t)).toBe(false);
  });
  it('feuille : le rouge (`--danger`) n’est plus attaché au critique, seulement au retard ; critique en tirets gris, case cochée seulement', () => {
    expect(css).not.toMatch(/critical[^{]*\{[^}]*--danger/);
    expect(css).not.toMatch(/--wx-gantt-[a-z-]*critical[a-z-]*: var\(--danger\)/);
    expect(css).toMatch(/\.is-late\) \{\s*background: var\(--danger\)/);
    expect(css).toMatch(/\.pos-gantt\.shows-critical \.wx-bar:has\(\.pos-gantt-bar\.is-critical\) \{\s*outline: 2px dashed var\(--text-2\)/);
    expect(viewSource).toContain("criticalOnly ? ' shows-critical' : ''");
    expect(M.CRITICAL_LEGEND).toContain('Barre rouge : élément en retard');
  });
  it('le retard suit la règle du noyau (`overdueIds`, comme la frise) et le mot « En retard » est écrit (colonne et tableau)', () => {
    expect(viewSource).toContain('overdueIds(def, ctx.items)');
    expect((viewSource.match(/<OverdueTag compact \/>/g) ?? []).length).toBe(2);
  });
  it('échéance un jour non travaillé : phrase avec le jour de la semaine, rien pour un jour travaillé ou sans calendrier', () => {
    const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] });
    expect(offDaySentence(team, '2026-12-27')).toBe('dimanche 27/12/2026 : jour non travaillé de l’équipe. Gardez cette date si c’est voulu.');
    expect(offDaySentence(team, '2026-12-28')).toBeNull();
    expect(offDaySentence(null, '2026-12-27')).toBeNull();
    expect(offDaySentence(team, null)).toBeNull();
    expect(editorSource).toContain('<OffDayNote projectId={projectId}');
  });
});

describe('PIL-08 : noms lisibles, pas de lignes vides', () => {
  it('hauteur à la mesure des lignes (au moins trois), échelle comprise', () => {
    expect(chartHeight(2, 2)).toBe(3 * 36 + 60 + 20);
    expect(chartHeight(10, 1)).toBe(10 * 36 + 30 + 20);
  });
  it('colonnes de base, les autres derrière « Toutes les colonnes »', () => {
    expect(M.ALL_COLUMNS).toBe('Toutes les colonnes');
    expect(viewSource).toContain('{allColumns && <th scope="col">{M.COL_DAYS}</th>}');
    expect(viewSource).toContain('data-testid="gantt-all-columns"');
  });
});

describe('PIL-07 : frise', () => {
  it('phrase des jours non travaillés repliée ; un seul « Exporter… » qui propose la frise dessinée', () => {
    expect(timelineSource).toContain('<MoreHelp label={DAYS_HELP} testId="timeline-days-help">');
    expect(timelineSource).not.toContain('timeline-print-open');
    expect(timelineSource).toContain('drawing: { label: TIMELINE_PRINT_FORMAT');
    expect(exportSource).toContain('{drawing && <option value={DRAWING}>{drawing.label}</option>}');
    expect(exportSource).toContain('drawing.open();');
  });
});

describe('PIL-09 : un seul formulaire « Lier deux tâches »', () => {
  it('mots simples, écart contrôlé', () => {
    expect(WAIT_LABELS.fs).toBe('attend la fin de');
    expect(parseGap('')).toBe(0);
    expect(parseGap('−2')).toBe(-2);
    expect(parseGap('366')).toBeNull();
    expect(GAP_INVALID).toContain('−365 à 365');
    expect(linkedSentence('A-3', 'A-1', 'fs', 0)).toBe('Tâches liées : A-3 attend la fin de A-1.');
    expect(linkedSentence('A-3', 'A-1', 'ss', 2)).toBe('Tâches liées : A-3 attend le début de A-1, 2 jours d’attente.');
    expect(linkedSentence('A-3', 'A-1', 'fs', -1)).toBe('Tâches liées : A-3 attend la fin de A-1, 1 jour de chevauchement.');
  });
  it('la rubrique Dépendances porte le formulaire ; le Gantt n’en a plus et y renvoie', () => {
    expect(depsSource).toContain('<LinkTasksForm ctx={ctx} />');
    expect(depsSource).not.toContain('amont)');
    expect(viewSource).not.toContain('gantt-link-succ');
    expect(viewSource).toContain('{M.LINK_TASKS}');
  });
});
