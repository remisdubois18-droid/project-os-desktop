/** D-789 : heures attendues, retard et mots d'un déroulé. L'heure est donnée, jamais lue. */
import { describe, expect, it } from 'vitest';
import { delayText, durationText, launchProblem, runsheetTiming, stepWord } from '../../src/core/runsheets/forecast';
import { instantOf, toDay, toTime } from '../../src/renderer/features/runsheets/moment';
import { nextOffset, runsheetsAvailable, runsheetState, validateRunsheetsBlock, type Runsheet, type RunsheetStep } from '../../src/core/runsheets/model';

const START = Date.parse('2026-12-28T21:00:00.000Z');
const at = (min: number) => new Date(START + min * 60_000).toISOString();
let n = 0;
const step = (offsetMin: number, durationMin: number, more: Partial<RunsheetStep> = {}): RunsheetStep => ({
  id: `s${(n += 1)}`, track: 'main', kind: 'step', title: `Étape ${n}`, details: '', assignee: null, offsetMin, durationMin, startedAt: null, endedAt: null,
  skipped: false, decision: null, decidedBy: null, note: '', createdAt: at(-1000), rev: 1, ...more,
});
const sheet = (steps: RunsheetStep[], more: Partial<Runsheet> = {}): Runsheet => ({
  id: 'r', projectId: 'p', itemId: null, itemLabel: null, itemStopped: null, title: 'Bascule', notes: '', startAt: at(0), startedAt: at(0), backAt: null, endedAt: null, steps,
  createdAt: at(-1000), createdBy: 'A', updatedAt: at(-1000), updatedBy: 'A', rev: 1, ...more,
});
const minutes = (v: number | null) => (v === null ? null : (v - START) / 60_000);

describe('heures attendues', () => {
  it('en préparation, l’heure attendue est l’heure prévue, même passée', () => {
    const t = runsheetTiming(sheet([step(0, 30), step(30, 15)], { startedAt: null }), START + 90 * 60_000);
    expect(t.main.map((x) => minutes(x.start))).toEqual([0, 30]);
    expect([minutes(t.expectedEnd), t.delayMin, t.settled, t.total]).toEqual([45, 0, 0, 2]);
  });

  it('le retard d’une étape repousse les suivantes, et un temps libre l’absorbe', () => {
    const t = runsheetTiming(sheet([step(0, 30, { startedAt: at(0), endedAt: at(50) }), step(30, 15), step(100, 10)]), START + 50 * 60_000);
    expect(t.main.map((x) => [minutes(x.start), minutes(x.end), x.delayMin])).toEqual([[0, 50, 0], [50, 65, 20], [100, 110, 0]]);
    expect(t.delayMin).toBe(0);
    expect(t.next?.offsetMin).toBe(30);
  });

  it('deux étapes menées en même temps ne se repoussent pas', () => {
    const t = runsheetTiming(sheet([step(0, 60, { startedAt: at(0) }), step(10, 10), step(60, 10)]), START + 5 * 60_000);
    expect(t.main.map((x) => minutes(x.start))).toEqual([0, 10, 60]);
    const late = runsheetTiming(sheet([step(0, 60, { startedAt: at(0) }), step(10, 10, { startedAt: at(10), endedAt: at(20) }), step(60, 10)]), START + 75 * 60_000);
    expect(late.main.map((x) => minutes(x.start))).toEqual([0, 10, 75]);
    expect(late.delayMin).toBe(15);
  });

  it('une étape passée ne compte plus ; la suite attend sans elle', () => {
    const t = runsheetTiming(sheet([step(0, 30, { startedAt: at(0), endedAt: at(30) }), step(30, 60, { endedAt: at(30), skipped: true }), step(90, 10)]), START + 30 * 60_000);
    expect(t.main.map((x) => x.state)).toEqual(['done', 'skipped', 'todo']);
    expect([minutes(t.main[1]!.start), t.settled]).toEqual([null, 2]);
  });

  it('le retour en arrière compte depuis la décision ; ce qui restait n’est pas fait', () => {
    const steps = [step(0, 30, { startedAt: at(0), endedAt: at(30) }), step(30, 10, { startedAt: at(30) }), step(0, 20, { track: 'back' }), step(20, 10, { track: 'back' })];
    const before = runsheetTiming(sheet(steps), START + 35 * 60_000);
    expect(before.back.map((x) => x.plannedStart)).toEqual([null, null]);
    const t = runsheetTiming(sheet(steps, { backAt: at(40) }), START + 45 * 60_000);
    expect(t.main.map((x) => x.state)).toEqual(['done', 'dropped']);
    expect(t.back.map((x) => [minutes(x.plannedStart), minutes(x.start)])).toEqual([[40, 45], [60, 65]]);
    expect([minutes(t.expectedEnd), t.delayMin, t.total]).toEqual([75, 5, 2]);
  });

  it('terminé : l’écart se mesure sur ce qui a été fait, et plus rien n’est à commencer', () => {
    const t = runsheetTiming(sheet([step(0, 30, { startedAt: at(0), endedAt: at(20) }), step(30, 10)], { endedAt: at(25) }), START + 500 * 60_000);
    expect([t.delayMin, t.next, t.running.length]).toEqual([-10, null, 0]);
  });

  it('le retard suit les heures affichées, sans les secondes', () => {
    const t = runsheetTiming(sheet([step(0, 10, { startedAt: at(30.9) })], { startAt: at(0.95) }), START + 31 * 60_000);
    expect(t.main[0]!.delayMin).toBe(30);
  });

  it('un déroulé sans étape ne casse rien', () => {
    expect(runsheetTiming(sheet([]), START)).toMatchObject({ expectedEnd: null, delayMin: 0, next: null, total: 0 });
  });
});

describe('états et mots', () => {
  it('au passage à l’heure d’hiver, une heure laissée telle quelle garde son instant', () => {
    const zone = process.env.TZ;
    process.env.TZ = 'Europe/Paris';
    try {
      // Le second 02:30 de la nuit.
      const kept = '2026-10-25T01:30:00.000Z';
      expect([toDay(kept), toTime(kept)]).toEqual(['2026-10-25', '02:30']);
      expect(instantOf(kept, { day: '2026-10-25', time: '02:30' })).toBe(kept);
      expect(instantOf(kept, { day: '2026-10-25', time: '04:00' })).toBe('2026-10-25T03:00:00.000Z');
      expect(instantOf(kept, { day: '', time: '04:00' })).toBeNull();
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
  it('une étape en cours quand on revient en arrière est interrompue', () => {
    const t = runsheetTiming(sheet([step(0, 30, { startedAt: at(0) }), step(30, 10)], { backAt: at(10) }), START + 12 * 60_000);
    expect(t.main.map(stepWord)).toEqual(['Interrompue', 'Non faite']);
  });
  it('l’état se lit des heures', () => {
    expect([{ startedAt: null }, {}, { backAt: at(1) }, { endedAt: at(2) }, { backAt: at(1), endedAt: at(2) }].map((x) => runsheetState(sheet([], x)))).toEqual(['preparation', 'running', 'back', 'done', 'rolled_back']);
  });
  it('durées et retards en mots', () => {
    expect([0, 45, 60, 65, 1440, 1620, 1505].map(durationText)).toEqual(['0 min', '45 min', '1 h', '1 h 05', '1 j', '1 j 3 h', '1 j 1 h 05']);
    expect([0, 10, -65].map(delayText)).toEqual(['à l’heure', '10 min de retard', '1 h 05 d’avance']);
  });
  it('place proposée, lancement et bloc de la méthode', () => {
    expect(nextOffset([step(0, 30), step(10, 5), step(0, 90, { track: 'back' })], 'main')).toBe(30);
    expect(launchProblem(sheet([], { startedAt: null }))).toBe('Ajoutez d’abord une étape.');
    expect(launchProblem(sheet([step(0, 1)], { startedAt: null }))).toBeNull();
    expect(validateRunsheetsBlock({})).toEqual([]);
    expect(validateRunsheetsBlock({ x: 1 })).toHaveLength(1);
    expect([runsheetsAvailable(undefined, false), runsheetsAvailable({ runsheets: {} }, false), runsheetsAvailable({}, true)]).toEqual([false, true, true]);
  });
});
