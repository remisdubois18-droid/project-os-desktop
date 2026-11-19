/**
 * GANTT-LIENS (D-258), point 4 — suites de la relecture de BAO-3, chacune rouge d'abord sur le code d'avant :
 * - doublons CH-12 : `workdaysBack` (recopie de `shiftWorkdays`) et `teamOrigin` (recopie de `originOf`) remplacés par les aides existantes ;
 * - la souris lisait un `row.start` périmé ;
 * - Alt + → (et la souris, et `run`) ignorés sans message ;
 * - les jours des personnes (`dueDays`) n'étaient pas relus quand les droits ou le compte changent ;
 * - un échec de `readScreenScope` n'était pas dit à l'écran.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import rowDaysSource from '../../src/renderer/features/projects/gantt/gantt-row-days.ts?raw';
import criticalSource from '../../src/core/domain/critical-path.ts?raw';
import type { ChangeNotice, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { shiftWorkdays as coreShift } from '../../src/core/domain/link-timing';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { DEPARTURE_DAYS } from '../../src/core/domain/workday-words';
import { shiftWorkdays as viewShift } from '../../src/renderer/features/projects/gantt/gantt-dates';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { rowDaysOf } from '../../src/renderer/features/projects/gantt/gantt-row-days';
import { accountUnreadSentence, dueDaysRefresh, gestureBlocked, mouseSpan } from '../../src/renderer/features/projects/gantt/gantt-shift';
import { originWords } from '../../src/renderer/features/projects/views/automation-run';
import { planRefresh } from '../../src/renderer/features/projects/views/use-plan-days';

const notice = (over: Partial<ChangeNotice>): ChangeNotice => ({ projectId: null, entityKind: 'item', entityId: 'x', action: 'updated', ...over }) as ChangeNotice;

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe('doublons CH-12', () => {
  it('shiftWorkdays : une seule définition (le noyau), la vue la réexporte ; workdaysBack supprimé', () => {
    expect(viewShift).toBe(coreShift);
    const defs = sources('src').filter((p) => /function shiftWorkdays\b|const shiftWorkdays\b/.test(readFileSync(p, 'utf8')));
    expect(defs).toEqual([join('src', 'core', 'domain', 'link-timing.ts')]);
    expect(criticalSource).not.toContain('workdaysBack');
    // Même valeur que l'ancien `workdaysBack(cal, iso, k)` : k jours de travail en arrière, fermeture sautée ; k = 0 rend le jour.
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2031-10-22', to: '2031-10-22' }] });
    expect(coreShift(cal, '2031-10-24', -3)).toBe('2031-10-20');
    expect(coreShift(cal, '2031-10-24', 0)).toBe('2031-10-24');
    expect(coreShift(cal, '2000-01-03', -5)).toBeNull();
  });

  it('teamOrigin remplacé par originWords : même texte pour les quatre origines', () => {
    expect(originWords('person', 'Paule')).toBe('jours de Paule');
    expect(originWords('project', null)).toBe('jours du projet');
    expect(originWords('team', null)).toBe('jours de l’équipe');
    expect(originWords('default', null)).toBe(DEPARTURE_DAYS);
    expect(rowDaysSource).not.toContain('teamOrigin');
    const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
    expect(rowDaysOf(null, null, { calendar: week, origin: 'project' }).origin).toBe('jours du projet');
    expect(rowDaysOf(null, null, { calendar: week, origin: 'default' }).origin).toBe(DEPARTURE_DAYS);
    expect(rowDaysOf(null, null, { calendar: week, origin: 'team' }).origin).toBe('jours de l’équipe');
  });
});

describe('souris : la période part de l’élément le plus récent', () => {
  const def = { objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' } }], workflows: [], phases: [] } as unknown as MethodDefinition;
  it('deux gestes rapides : le second (souris) part des dates écrites par le premier, pas de la ligne du modèle', () => {
    // Ligne du modèle (périmée) : 13 au 17. Élément rendu par le premier geste (rev 4) : 14 au 20.
    const fresh = { id: 'a', typeKey: 'carte', fields: { debut: '2031-10-14', echeance: '2031-10-20' }, rev: 4 } as unknown as Item;
    expect(mouseSpan(def, fresh, false)).toEqual({ start: '2031-10-14', end: '2031-10-20' });
    expect(mouseSpan(def, fresh, true)).toEqual({ start: '2031-10-20', end: '2031-10-20' });
    expect(viewSource).toContain('const span = mouseSpan(def, item, row.milestone) ?? { start: row.start, end: row.end };');
    expect(viewSource).not.toContain('dropShift(cal, row.start, diff)');
    expect(viewSource).not.toContain('dropShift(cal, row.end, diff)');
  });
});

describe('geste ignoré : toujours dit', () => {
  it('écriture en cours → « Un changement est en cours… » ; élément introuvable → phrase ; clavier, souris et run', () => {
    expect(gestureBlocked(true, true)).toBe(M.BUSY);
    expect(gestureBlocked(false, false)).toBe(M.ITEM_GONE);
    expect(gestureBlocked(false, true)).toBeNull();
    expect(M.BUSY).toBe('Un changement est en cours : réessayez dans un instant.');
    // Clavier (keyMove), `run` et souris : plus aucun `return` silencieux.
    expect(viewSource).toContain('if (busyRef.current) return say(M.BUSY);');
    expect(viewSource).toContain('if (!item) return say(M.ITEM_GONE);');
    expect(viewSource).toContain('const blocked = gestureBlocked(L.busy(), !!item);');
    expect(viewSource).not.toMatch(/if \(busyRef\.current\) return;/);
    expect(viewSource).not.toMatch(/if \(!item\) return;/);
    expect(viewSource).not.toMatch(/if \(!item\) return false;/);
  });
});

describe('jours des personnes relus quand les droits changent', () => {
  it('un changement de compte ou de droit (passage en équipe, droit workcal.people) relit dueDays', () => {
    const team = notice({ entityKind: 'workspace', action: 'access.team_enabled' });
    const right = notice({ entityKind: 'access_role', action: 'updated' });
    // Avant : `planRefresh` seul ne relisait pas sur le passage en équipe.
    expect(planRefresh('p')([team])).toBe(false);
    expect(dueDaysRefresh('p')([team])).toBe(true);
    expect(dueDaysRefresh('p')([right])).toBe(true);
    expect(dueDaysRefresh('p')([notice({ projectId: 'p' })])).toBe(true);
    expect(dueDaysRefresh('p')([notice({ projectId: 'autre' })])).toBe(false);
    expect(viewSource).toContain('dueDaysRefresh(projectId),');
  });
});

describe('compte de l’écran non lu', () => {
  it('readScreenScope rend accountKey nul : une phrase sous le diagramme ; rien tant que la lecture n’est pas revenue', () => {
    expect(accountUnreadSentence({ accountKey: null })).toBe('Le compte de cet écran n’a pas pu être lu : jours de l’équipe.');
    expect(accountUnreadSentence({ accountKey: 'local' })).toBeNull();
    expect(accountUnreadSentence(undefined)).toBeNull();
    expect(viewSource).toContain('accountKey: scope.accountKey');
    expect(viewSource).toContain('data-testid="gantt-account-unread"');
  });
});
