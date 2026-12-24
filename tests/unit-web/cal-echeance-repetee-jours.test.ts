/**
 * CAL-h, F3 de CAL-f (D-136 Q4 (a), D-164, D-175) — l'échéance qui se répète dit « tombe un jour non travaillé » quand la date suivante tombe un jour non travaillé
 * de la personne responsable de la **carte créée** (sinon de l'équipe). La date n'est jamais déplacée, la cadence ne change pas. Rien n'est ajouté quand les jours
 * ne se lisent pas (D-164 : l'écran ne devine jamais), hors de 2000 à 2999, ni après un refus. Modules simulés ; le vrai module est essayé en intégration.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import type { DueDaysOf } from '../../src/core/domain/automation-steps';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

const log: string[] = [];
let readArgs: { dueDays?: DueDaysOf } | null = null;
let loadArgs: unknown[] = [];
let days: DueDaysOf = () => ({ ok: false, why: 'x' });
let outcome: Record<string, unknown> = {};

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  // Le lot de l'écran, sans la partie locale : l'appel simulé tel quel.
  withBatch: async (fn: (c: unknown) => Promise<unknown>) => fn((await import('../../src/renderer/api/client')).call),
  call: async (m: string) => {
    log.push(`call:${m}`);
    if (m === 'access.status') return { team: false, currentAccount: null };
    if (m === 'automation.list') return { paused: false, dueRepeats: [{ cardId: 'c1', archivedAt: null, paused: false, series: 's1', viewKey: 'kanban', unit: 'week', every: 1, anchorDay: 1 }], runs: [] };
    if (m === 'items.get') return { id: 'c1', typeKey: 'action', fields: {} };
    return {};
  },
}));
vi.mock('../../src/renderer/features/projects/views/use-automations', () => ({
  STATION: 'poste-essai',
  loadDueDays: async (...args: unknown[]) => {
    log.push('jours');
    loadArgs = args;
    return days;
  },
}));
vi.mock('../../src/renderer/features/projects/views/use-current-person', () => ({ readScreenScope: async () => ({ me: 'Moi' }) }));
vi.mock('../../src/renderer/features/projects/views/automation-events', () => ({ subscribeCardEvents: () => () => undefined }));
vi.mock('../../src/renderer/features/projects/views/automation-run', async (orig) => ({
  ...(await orig<object>()),
  readButtonContext: async (_call: unknown, a: { dueDays?: DueDaysOf }) => {
    log.push('contexte');
    readArgs = a;
    return { def: simpleMethod, dueDays: a.dueDays };
  },
}));
vi.mock('../../src/renderer/features/projects/views/automation-due', async (orig) => ({
  ...(await orig<object>()),
  runDueRepeat: async () => {
    log.push('runDueRepeat');
    return outcome;
  },
}));

const { advanceDue } = await import('../../src/renderer/features/projects/views/use-due-repeat');
const { dueAdvanced, duePartial, dueRefused, dueLentRefused, dueOffNote } = await import('../../src/renderer/features/projects/views/automation-due-messages');

const weekdays = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const claireOff = createWorkCalendar({ weekdays: [1, 2, 3, 4], closed: [{ from: '2026-08-14', to: '2026-08-14' }] }); // Claire ne travaille pas le vendredi 14
const SEVEN = (who: string | null) => (who === 'Claire' ? { ok: true as const, calendar: claireOff, origin: 'jours de Claire' } : { ok: true as const, calendar: weekdays, origin: 'jours de l’équipe' });
const card = (who: string | null): Item => ({ id: 'n1', typeKey: 'action', ref: 'A-2', title: 'Point', fields: who ? { responsable: who } : {} }) as unknown as Item;
const ctxOf = (daysOf: DueDaysOf | undefined) => ({ def: simpleMethod, dueDays: daysOf }) as never;

beforeEach(() => {
  log.length = 0;
  readArgs = null;
  loadArgs = [];
  days = SEVEN;
});

describe('F3 — dueOffNote', () => {
  it('la date suivante tombe un jour non travaillé de la personne responsable de la carte créée : « jours de Claire »', () => {
    expect(dueOffNote(ctxOf(SEVEN), card('Claire'), '2026-08-14')).toBe('Cette date tombe un jour non travaillé (jours de Claire) : elle n’est pas déplacée.');
  });
  it('sans responsable (ou jours de l’équipe) : « jours de l’équipe »', () => {
    expect(dueOffNote(ctxOf(SEVEN), card(null), '2026-08-15')).toBe('Cette date tombe un jour non travaillé (jours de l’équipe) : elle n’est pas déplacée.');
  });
  it('la personne est lue sur la carte créée, pas sur l’ancienne : Claire sur la carte créée, l’équipe ne compte pas', () => {
    expect(dueOffNote(ctxOf(SEVEN), card('Claire'), '2026-08-15')).toContain('jours de Claire');
  });
  it('rien quand la date tombe un jour travaillé', () => {
    expect(dueOffNote(ctxOf(SEVEN), card('Claire'), '2026-08-13')).toBe('');
    expect(dueOffNote(ctxOf(SEVEN), card(null), '2026-08-14')).toBe('');
  });
  it('rien quand les jours ne se lisent pas (refus, échec, carte d’une autre personne pour un compte sans workcal.people), jamais deviné', () => {
    expect(dueOffNote(ctxOf(() => ({ ok: false, why: 'les jours de travail de Claire ne se lisent pas depuis ce compte' })), card('Claire'), '2026-08-14')).toBe('');
    expect(dueOffNote(ctxOf(undefined), card('Claire'), '2026-08-14')).toBe('');
    expect(dueOffNote(ctxOf(() => { throw new Error('boum'); }), card('Claire'), '2026-08-14')).toBe('');
  });
  it('rien hors de 2000 à 2999, sans exception ; rien sans carte suivante ni date', () => {
    expect(dueOffNote(ctxOf(SEVEN), card(null), '3000-01-04')).toBe('');
    expect(dueOffNote(ctxOf(SEVEN), card(null), '1999-12-31')).toBe('');
    expect(dueOffNote(ctxOf(SEVEN), null, '2026-08-15')).toBe('');
    expect(dueOffNote(ctxOf(SEVEN), card(null), null)).toBe('');
  });
});

describe('F3 — les messages', () => {
  it('sans rien à dire, le message reste mot pour mot', () => {
    expect(dueAdvanced('2026-08-24', 0, true)).toBe('Occurrence rangée telle quelle. Échéance avancée au 24/08/2026.');
    expect(dueAdvanced('2026-08-24', 2, false)).toBe('Échéance avancée au 24/08/2026. 2 périodes passées ont été sautées (la carte était en retard).');
    expect(duePartial('2026-08-24', 'une étape a échoué.', true)).toBe('La carte suivante est prête pour le 24/08/2026, mais une étape a échoué.');
    expect(duePartial(null, 'une étape a échoué.', false)).toBe('L’échéance n’a pas avancé : une étape a échoué. L’occurrence terminée reste sur le tableau : rangez-la à la main.');
  });
  it('la phrase est ajoutée à dueAdvanced et à duePartial (quand la carte suivante existe)', () => {
    const note = 'Cette date tombe un jour non travaillé (jours de Claire) : elle n’est pas déplacée.';
    expect(dueAdvanced('2026-08-14', 0, true, note)).toBe(`Occurrence rangée telle quelle. Échéance avancée au 14/08/2026. ${note}`);
    expect(duePartial('2026-08-14', 'une étape a échoué.', true, note)).toBe(`La carte suivante est prête pour le 14/08/2026, mais une étape a échoué. ${note}`);
    expect(duePartial(null, 'une étape a échoué.', true, note)).toBe('L’échéance n’a pas avancé : une étape a échoué.');
  });
  it('rien n’est ajouté à dueRefused ni à dueLentRefused', () => {
    expect(dueRefused('Le projet est en pause.')).toBe('L’échéance n’a pas avancé : le projet est en pause.');
    expect(dueLentRefused).toBe('Le projet est prêté et n’a pas été confirmé : l’échéance n’a pas avancé, la carte reste cochée « Terminé ».');
  });
});

describe('F3 — advanceDue : la lecture des jours précède l’avance', () => {
  const cur = { projectId: 'p1', def: simpleMethod };
  const done = { started: true, status: 'done', next: card('Claire'), nextDue: '2026-08-14', skipped: 0, archived: true, failures: [], run: { id: 'r1' } };
  it('loadDueDays (dernière lecture avant d’écrire) puis readButtonContext avec dueDays, puis runDueRepeat — jamais après automation.beginRun', async () => {
    outcome = done;
    const note = await advanceDue(cur, 'c1', () => true);
    expect(log.indexOf('jours')).toBeGreaterThan(-1);
    expect(log.indexOf('jours')).toBeLessThan(log.indexOf('contexte'));
    expect(log.indexOf('contexte')).toBeLessThan(log.indexOf('runDueRepeat'));
    expect(readArgs!.dueDays).toBe(days);
    expect(loadArgs[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(loadArgs[1]).toBe('p1'); // le projet : reprise du projet emprunté (Demande H1, faite par ORCH, D-180)
    expect(note!.text).toBe('Occurrence rangée telle quelle. Échéance avancée au 14/08/2026. Cette date tombe un jour non travaillé (jours de Claire) : elle n’est pas déplacée.');
  });
  it('avance partielle avec une carte suivante : la phrase est ajoutée', async () => {
    outcome = { ...done, status: 'partial', failures: [{ stage: 'copy', message: 'Une étiquette n’a pas pu être posée.', reason: null }], archived: false };
    const note = await advanceDue(cur, 'c1', () => true);
    expect(note!.text).toContain('La carte suivante est prête pour le 14/08/2026');
    expect(note!.text).toContain('tombe un jour non travaillé (jours de Claire)');
  });
  it('avance partielle sans carte suivante : rien n’est ajouté', async () => {
    outcome = { ...done, status: 'partial', next: null, failures: [{ stage: 'create', message: 'La carte n’a pas pu être créée.', reason: null }], archived: false };
    expect((await advanceDue(cur, 'c1', () => true))!.text).not.toContain('non travaillé');
  });
  it('refus de l’avance : rien n’est ajouté ; projet prêté non confirmé : phrase inchangée', async () => {
    outcome = { started: false, refusal: 'La carte est déjà avancée.' };
    expect((await advanceDue(cur, 'c1', () => true))!.text).toBe('L’échéance n’a pas avancé : la carte est déjà avancée.');
    outcome = { ...done, status: 'partial', next: null, failures: [{ stage: 'create', message: 'x', reason: 'lent_confirmation_required' }] };
    expect((await advanceDue(cur, 'c1', () => true))!.text).toBe(dueLentRefused);
  });
  it('jours non lus (loadDueDays n’a rien lu) : la phrase n’est pas ajoutée, l’avance se fait', async () => {
    days = () => ({ ok: false, why: 'les jours de travail n’ont pas pu être lus' });
    outcome = done;
    expect((await advanceDue(cur, 'c1', () => true))!.text).toBe('Occurrence rangée telle quelle. Échéance avancée au 14/08/2026.');
  });
  it('date suivante hors de 2000 à 2999 : aucune exception, le message d’avance reste', async () => {
    outcome = { ...done, nextDue: '3000-01-04' };
    expect((await advanceDue(cur, 'c1', () => true))!.text).toBe('Occurrence rangée telle quelle. Échéance avancée au 04/01/3000.');
  });
});
