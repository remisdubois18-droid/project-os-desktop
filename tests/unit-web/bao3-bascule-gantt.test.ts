/**
 * BAO-3 — bascule « Frise | Gantt » : la frise reste la vue par défaut et est rendue telle quelle ; le choix est gardé pour la session, par projet et
 * par vue ; la page projet ne change que la branche `case 'timeline'` et son import. Libellés en français (aucun texte anglais de SVAR).
 */
import { describe, expect, it } from 'vitest';
import pageSource from '../../src/renderer/features/projects/ProjectPage.tsx?raw';
import switchSource from '../../src/renderer/features/projects/gantt/PlanningSwitch.tsx?raw';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { planningMode, rememberPlanningMode } from '../../src/renderer/features/projects/gantt/planning-mode';

describe('bascule Frise | Gantt', () => {
  it('la frise par défaut ; le choix est gardé par projet et par vue', () => {
    expect(planningMode('p1', 'planning')).toBe('timeline');
    rememberPlanningMode('p1', 'planning', 'gantt');
    expect(planningMode('p1', 'planning')).toBe('gantt');
    expect(planningMode('p1', 'autre')).toBe('timeline');
    expect(planningMode('p2', 'planning')).toBe('timeline');
    rememberPlanningMode('p1', 'planning', 'timeline');
    expect(planningMode('p1', 'planning')).toBe('timeline');
  });

  it('la page projet rend la bascule pour un Planning ; la bascule rend TimelineView telle quelle', () => {
    expect(pageSource).toContain("case 'timeline':\n      return <PlanningSwitch view={view} ctx={ctx} />;");
    expect(pageSource).toContain("import { PlanningSwitch } from './gantt/PlanningSwitch';");
    expect(pageSource).not.toContain('TimelineView');
    expect(switchSource).toContain('<TimelineView view={view} ctx={ctx} />');
    expect(switchSource).toMatch(/useState<PlanningMode>\(\(\) => planningMode\(ctx\.project\.id, view\.key\)\)/);
    expect(switchSource).toContain('role="radiogroup"');
    // Relance 1 : l'état est remis à zéro quand la page passe à un autre Planning (clé projet + vue).
    expect(switchSource).toContain('<PlanningSwitchFor key={`${ctx.project.id}\\u0000${view.key}`} view={view} ctx={ctx} />');
  });

  it('accessibilité : zone aria-live, raccourcis déclarés, liste à en-têtes non vides, Annuler est un bouton', () => {
    expect(viewSource).toContain('aria-live="polite"');
    expect(viewSource).toContain('aria-keyshortcuts={can.items ? M.KEYSHORTCUTS : undefined}');
    expect(viewSource).toContain('<caption');
    expect(viewSource).toMatch(/<button type="button"[^>]*onClick=\{\(\) => void undo\(\)\}/);
    for (const h of [M.COL_ITEM, M.COL_START, M.COL_END, M.COL_DURATION, M.COL_TOTAL, M.COL_FREE, M.COL_CRITICAL, M.COL_PREDECESSORS]) expect(h.trim().length).toBeGreaterThan(2);
    // GANTT-LIENS (D-258) : les flèches de SVAR prennent leur vrai type (table `TYPE_TO_SVAR`, avant : « 'e2s' » seul). C1 (PIL-08) : la grille de
    // SVAR ne montre qu'une colonne, « Tâche », à en-tête écrit (les en-têtes vides relevés par BAO-0 ne reviennent pas).
    expect(viewSource).toContain('columns={NAME_COLUMNS}');
    expect(viewSource).toContain("[{ id: 'text', header: M.NAME_COLUMN, width: 240, sort: false, cell: GanttNameCell }]");
    expect(M.NAME_COLUMN).toBe('Tâche');
    expect(viewSource).toContain("type: TYPE_TO_SVAR[l.type ?? 'fs']");
  });

  it('libellés en français, dates par formatDateFr', () => {
    const texts = (Object.values(M) as unknown[]).filter((v): v is string => typeof v === 'string');
    expect(texts.length).toBeGreaterThan(30);
    for (const t of texts) expect(t, t).not.toMatch(/\b(Task|Milestone|Start|End|Link|Delete|Undo|Today|Save|Cancel)\b/);
    expect(M.announceMoved('C-1', '2031-10-14', '2031-10-20')).toBe('C-1 déplacé : du 14/10/2031 au 20/10/2031.');
    expect(M.floatText(-2)).toBe('-2 jours (retard)');
    expect(M.floatText(1)).toBe('1 jour');
    expect(M.floatText(null)).toBe('non calculée');
    expect(M.MONTHS).toHaveLength(12);
  });
});
