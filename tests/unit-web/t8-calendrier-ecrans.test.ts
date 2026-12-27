/**
 * T8a — écrans du Calendrier (rendu statique des pièces, lecture des sources pour le câblage) : fenêtre « +N autres », mode,
 * mémoire d'affichage (règle du choix 1 : compte, projet, vue). La grille du mois reste celle d'avant.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import type { Item } from '../../src/core/contracts/entities';
import { CalendarDayDialog } from '../../src/renderer/features/projects/views/CalendarDayDialog';
import { CALENDAR_DEFAULT, readDisplay, resetDisplayMemory, writeDisplay } from '../../src/renderer/features/projects/views/view-display-memory';
import viewSource from '../../src/renderer/features/projects/views/CalendarView.tsx?raw';
import gridSource from '../../src/renderer/features/projects/views/CalendarGrid.tsx?raw';
import memorySource from '../../src/renderer/features/projects/views/view-display-memory.ts?raw';
import dialogSource from '../../src/renderer/features/projects/views/CalendarDayDialog.tsx?raw';

// La grille est partagée avec le calendrier de tous les projets (D-615).
const calendarSource = viewSource + gridSource;

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
const typeKey = def.objectTypes[0]!.key;
const item = (n: number, title: string): Item => ({ id: `i${n}`, ref: `A-${n}`, typeKey, title, state: 'todo', fields: {} }) as unknown as Item;

afterEach(() => resetDisplayMemory());

describe('fenêtre « +N autres »', () => {
  const render = (items: Item[], late: string[] = []) =>
    renderToStaticMarkup(createElement(CalendarDayDialog, { iso: '2026-11-05', items, defOf: () => def, blocked: new Map<string, string>(), late: new Set(late), onClose: () => undefined, onOpenItem: () => undefined }));
  it('un titre « Jeudi 5 novembre : 3 éléments » et tous les éléments, chacun un bouton', () => {
    const html = render([item(1, 'Un'), item(2, 'Deux'), item(3, 'Trois')]);
    expect(html).toContain('Jeudi 5 novembre : 3 éléments');
    expect(html).toContain('role="dialog"');
    expect((html.match(/<button type="button"(?![^>]*modal-close)/g) ?? []).length).toBe(3);
    for (const t of ['Un', 'Deux', 'Trois']) expect(html).toContain(t);
  });
  it('« En retard » écrit en toutes lettres avant le titre d’un élément en retard, et seulement pour lui', () => {
    const html = render([item(1, 'Un'), item(2, 'Deux')], ['i2']);
    expect(html.match(/En retard/g)).toHaveLength(1);
    expect(html.indexOf('En retard')).toBeLessThan(html.indexOf('Deux'));
  });
  it('un seul élément : singulier ; aucun « (s) »', () => {
    expect(render([item(1, 'Un')])).toContain('Jeudi 5 novembre : 1 élément<');
    expect(dialogSource + calendarSource).not.toMatch(/\(s\)/);
  });
  it('le repli du focus (bouton du mode courant) est codé dans la fenêtre, pas dans Modal', () => {
    expect(dialogSource).toMatch(/useDayDialogFocus/);
    expect(dialogSource).toMatch(/fallback\.current\?\.focus\(\)/);
  });
});

describe('câblage du Calendrier (sources)', () => {
  it('la grille du mois est celle d’avant : 42 jours rognés, 4 pastilles, lundi en premier, mêmes attributs', () => {
    expect(calendarSource).toContain('const MAX_PER_DAY = 4;');
    expect(calendarSource).toContain('const offset = (first.getDay() + 6) % 7;');
    expect(calendarSource).toContain('Array.from({ length: 42 }');
    expect(calendarSource).toContain('data-date={iso}');
    expect(calendarSource).toContain("<LateWords due={iso} who={assigneeOf(def, i)} today={today} short />");
  });
  it('« +N autres » est un bouton dont le nom accessible contient le texte visible', () => {
    expect(calendarSource).toMatch(/<button type="button" className="calendar-more" aria-label=\{moreName\(/);
    expect(calendarSource).toMatch(/\{moreText\(unseen\)\}/);
  });
  it('mode Mois / Semaine : boutons à aria-pressed ; la portée d’export ne dépend ni du mode ni de la fenêtre', () => {
    expect(calendarSource).toContain('aria-pressed={mode === key}');
    for (const m of ['month', 'week', 'list']) expect(calendarSource).toContain(`{button('${m}', `);
    const scope = /const exportScope = useMemo<ViewExportScope>\(([\s\S]*?)\n  \);/.exec(calendarSource)![1]!;
    expect(scope).not.toMatch(/mode|anchor|openDay|week/);
    expect(scope).toContain('shownIds: filter.kept.map');
    expect(calendarSource).toContain('<ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />');
  });
  it('rien n’est écrit : ni appel, ni stockage', () => {
    expect(memorySource + calendarSource + dialogSource).not.toMatch(/(?<![.\w])call\(|localStorage|sessionStorage|indexedDB/);
  });
});

describe('mémoire d’affichage : compte, projet, vue (choix 1)', () => {
  const week = { mode: 'week' as const, anchor: '2026-11-05' };
  it('changer de vue puis revenir dans le même projet retrouve les réglages', () => {
    writeDisplay('calendar', 'p1', 'local', 'cal', week);
    expect(readDisplay('calendar', 'p1', 'local', 'cal')).toEqual(week);
    expect(readDisplay('calendar', 'p1', 'local', 'autre')).toBeUndefined();
    expect(readDisplay('calendar', 'p1', 'local', 'cal')).toEqual(week);
  });
  it('aller au projet B puis revenir à A donne les réglages de départ', () => {
    writeDisplay('calendar', 'p1', 'local', 'cal', week);
    expect(readDisplay('calendar', 'p2', 'local', 'cal')).toBeUndefined();
    expect(readDisplay('calendar', 'p1', 'local', 'cal')).toBeUndefined();
    expect(CALENDAR_DEFAULT).toEqual({ mode: 'month', anchor: null });
  });
  it('changer de compte efface tout', () => {
    writeDisplay('calendar', 'p1', 'account:a', 'cal', week);
    expect(readDisplay('calendar', 'p1', 'account:b', 'cal')).toBeUndefined();
    expect(readDisplay('calendar', 'p1', 'account:a', 'cal')).toBeUndefined();
  });
  it('compte pas encore lu : rien n’est gardé ni lu', () => {
    writeDisplay('calendar', 'p1', null, 'cal', week);
    expect(readDisplay('calendar', 'p1', 'local', 'cal')).toBeUndefined();
    writeDisplay('calendar', 'p1', 'local', 'cal', week);
    expect(readDisplay('calendar', 'p1', null, 'cal')).toBeUndefined();
    expect(readDisplay('calendar', 'p1', 'local', 'cal')).toEqual(week);
  });
});
