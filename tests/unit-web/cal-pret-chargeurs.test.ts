/**
 * CAL-i (D-177) — les chargeurs de l'écran nomment le projet : rappels (un seul `workcal.get`, jamais la liste des relais ; calendrier par projet tenu par un prêt ;
 * copie illisible = lignes de ce projet en jours du calendrier, avec la note), règles d'échéance (repli de `rules-due.ts`), `loadDueDays`, crochet unique.
 * `call` simulé, jour du poste figé au jeudi 6 août 2026.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import { simpleMethod } from '../../src/core/methods/builtin';
import { buildLentCopy, parseLentCopy } from '../../src/core/domain/workcal-lent';
import { isWorkday } from '../../src/core/domain/workdays';
import { skippedMessages } from '../../src/renderer/features/reminders/reminders-model';

type Fn = (method: string, params?: Record<string, unknown>) => unknown;
let impl: Fn = () => null;
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string, params?: Record<string, unknown>) => {
    calls.push(method);
    return impl(method, params);
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

const team = (over: Partial<WorkcalTeam> = {}): WorkcalTeam => ({ source: 'team', rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null, ...over });
const item = (id: string, typeKey: string, fields: Record<string, unknown>) => ({
  id, projectId: 'a', typeKey, ref: `A-${id}`, title: `Titre ${id}`, state: typeKey === 'action' ? 'a_faire' : null, fields, phase: null,
  origin: 'manual', createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null,
});
// Paul (le prêteur) a fermé le vendredi 7 août 2026 ; Marie, chez elle, travaille du lundi au vendredi sans fermeture.
const carriedCopy = () => parseLentCopy(buildLentCopy({ team: team({ closed: [{ from: '2026-08-07', to: '2026-08-07', part: 'day' }] }), people: [] }, []));
const state = (carried: WorkcalState['carried']): WorkcalState => ({ team: team({ source: 'default' }), people: [], self: { accountId: null, name: 'Marie', team: false, admin: true }, project: null, ...(carried ? { carried } : {}), withdrawn: [], holidaysConfirmed: true });

function world(workcal: WorkcalState, due = '2026-08-10'): Fn {
  return (method) => {
    switch (method) {
      case 'access.status':
        return { team: false };
      case 'projects.list':
        return [{ id: 'a', name: 'Déménagement' }];
      case 'projects.get':
        return { project: { id: 'a' }, method: { definition: simpleMethod } };
      case 'items.list':
        return [item('1', 'action', { echeance: due })];
      case 'board.getDone':
        return { projectId: 'a', done: [] };
      case 'workcal.get':
        return workcal;
      default:
        return null;
    }
  };
}

beforeEach(() => {
  calls.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 7, 6, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());
const loadR = async () => (await import('../../src/renderer/features/reminders/data')).loadReminders();
const lineOf = (r: Awaited<ReturnType<typeof loadR>>) => r.reminders.groups.flatMap((g) => g.lines).find((l) => l.itemId === '1')!;

describe('CAL-i : le chargeur des rappels', () => {
  it('un seul `workcal.get`, jamais la liste des relais ; un projet tenu par un prêt se compte avec les jours portés, avec sa note', async () => {
    impl = world(state([{ projectId: 'a', calendar: carriedCopy() }]));
    const r = await loadR();
    expect(calls.filter((m) => m === 'workcal.get')).toHaveLength(1);
    expect(calls.some((m) => m.startsWith('projectfile.'))).toBe(false);
    // Jeudi 6 → lundi 10 : le vendredi 7 est fermé chez Paul (jours portés) → 2 jours de travail (jeudi, lundi) ; avec les jours de Marie, 3.
    expect(lineOf(r).work?.count).toBe(2);
    expect(skippedMessages(r.skipped)).toContain('Projet « Déménagement » : compté avec les jours de travail portés par le prêt.');
  });
  it('sans prêt, les jours communs servent et aucune note n’est ajoutée', async () => {
    impl = world(state(undefined));
    const r = await loadR();
    expect(lineOf(r).work?.count).toBe(3);
    expect(skippedMessages(r.skipped).some((m) => m.includes('portés par le prêt'))).toBe(false);
  });
  it('copie illisible : les lignes de ce projet restent en jours du calendrier, avec la note, jamais un repli sur les jours de l’emprunteur', async () => {
    impl = world(state([{ projectId: 'a', calendar: null }]), '2026-08-08'); // samedi 8 : 2 jours du calendrier, donc proche
    const r = await loadR();
    expect(lineOf(r)).toBeDefined();
    expect(lineOf(r).work).toBeUndefined();
    expect(skippedMessages(r.skipped)).toContain('Projet « Déménagement » : ses jours de travail portés ne se lisent pas ; ses rappels restent en jours du calendrier.');
  });
});

describe('CAL-i : le crochet unique et les autres chargeurs', () => {
  it('`loadCalendarsFor(compte, projet)` : un appel, calendrier porté ; sans projet, rien ne change ; copie illisible lève', async () => {
    impl = world(state([{ projectId: 'a', calendar: carriedCopy() }, { projectId: 'b', calendar: null }]));
    const { loadCalendarsFor, loadCalendarsByProject } = await import('../../src/renderer/api/workcal');
    expect((await loadCalendarsFor(undefined, 'a')).project).not.toBeNull();
    expect((await loadCalendarsFor(undefined)).project).toBeNull();
    await expect(loadCalendarsFor(undefined, 'b')).rejects.toThrow();
    expect(calls.filter((m) => m === 'workcal.get')).toHaveLength(3);
    calls.length = 0;
    const all = await loadCalendarsByProject(undefined);
    expect(calls.filter((m) => m === 'workcal.get')).toHaveLength(1);
    expect(all.byProject.get('a')).not.toBeNull();
    expect(all.byProject.get('b')).toBeNull();
  });
  it('`loadDueDays(moi, jour, projet)` compte avec le calendrier du projet ; copie illisible : jours non lus (échéance non posée)', async () => {
    impl = (m) => (m === 'access.status' ? { team: false } : m === 'access.myPermissions' ? { capabilities: [] } : world(state([{ projectId: 'a', calendar: carriedCopy() }, { projectId: 'b', calendar: null }]))(m));
    const { loadDueDays } = await import('../../src/renderer/features/projects/views/use-automations');
    const ok = await loadDueDays('Marie', '2026-08-06', 'a');
    const unread = await loadDueDays('Marie', '2026-08-06', 'b');
    // Fermé le vendredi 7 chez Paul : « dans 1 jour de travail » depuis le jeudi 6 donne le lundi 10 (jours portés) ; avec les jours de Marie, le vendredi 7.
    const good = ok(null);
    expect(good).toMatchObject({ ok: true });
    expect(unread(null)).toMatchObject({ ok: false });
    if (good.ok) expect(isWorkday(good.calendar, '2026-08-07')).toBe(false);
  });
});

describe('CAL-i : chaque consommateur nomme le projet (balayage des sources)', () => {
  const SOURCES = import.meta.glob('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const src = (f: string): string => SOURCES[`../../${f}`] ?? '';
  it('règles d’échéance (lecture et repli), messages, boutons et répétitions passent le projet', () => {
    expect(src('src/renderer/features/projects/views/use-due-rules.ts')).toContain('loadCalendarsFor(rights.account, o.projectId)');
    expect(src('src/renderer/features/projects/views/rules-due.ts')).toContain('calendarsForProject(');
    expect(src('src/renderer/features/communications/data.ts')).toContain('loadCalendarsFor(d.account, projectId)');
    expect(src('src/renderer/features/projects/views/use-automations.ts')).toContain('loadDueDays(me, toIsoDate(new Date()), projectId)');
    const repeats = src('src/renderer/features/projects/views/use-open-repeats.ts');
    expect(repeats.match(/loadDueDays\(scope\.me \?\? '', today, cur\.projectId\)/g)).toHaveLength(2);
  });
  it('le chargeur des rappels ne lit jamais la liste des relais', () => {
    expect(src('src/renderer/features/reminders/data.ts')).not.toMatch(/projectfile\./);
  });
});
