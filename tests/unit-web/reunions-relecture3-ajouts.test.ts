/**
 * Relecture des réunions : ajouts tapés à la suite sur un poste lent (coupuv-2), seuls les champs touchés d'un point sont envoyés
 * (coupuv-7), Échap referme un point sans perdre la saisie (acces-6), réunion choisie amenée à l'écran (acces-8), réunion du jour finie
 * qui n'est plus la prochaine (reunions-4). Données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeetingSummary } from '../../src/core/contracts/api/meetings';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({ calls: [] as { method: string; p: Record<string, unknown>; done: (r: unknown) => void; fail: (e: unknown) => void }[], asked: 0 }));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: async () => {
    S.asked += 1;
    return false;
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string, p: Record<string, unknown>) => new Promise((done, fail) => S.calls.push({ method, p, done, fail })),
}));

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined };
(globalThis as unknown as { document: object }).document = { activeElement: null, body: null, addEventListener: () => undefined, querySelector: () => null };
const { AgendaEditor } = await import('../../src/renderer/features/meetings/AgendaEditor');
const { Participants } = await import('../../src/renderer/features/meetings/Participants');
const { openUpcoming, showBelow } = await import('../../src/renderer/features/meetings/MeetingsTab');

const point = { id: 'a', meetingId: 'm1', position: 1, title: 'Suites', itemId: null, notes: '', uncertain: false, durationMin: 10 };
const detail = {
  meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', state: 'prevue', fields: {}, rev: 1 },
  date: '2099-01-12',
  hours: null,
  editable: { agenda: true, content: true },
  participants: [],
  agenda: [point],
  proposals: [],
};
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [], workflows: [] } }, openItem: () => undefined };
const agenda = () => playScreen(AgendaEditor, { detail, ctx, carry: null }, ['PointForm']);
type Screen = ReturnType<typeof playScreen>;
const submit = (s: Screen, marker: string) => {
  const form = s.render().find((e) => e.type === 'form' && (marker in e.props || e.props.className === marker))!;
  void (form.props.onSubmit as (e: object) => void)({ preventDefault: () => undefined });
};
const said = (s: Screen) =>
  s
    .render()
    .filter((e) => e.props.role === 'alert')
    .map((e) => String(e.props.children))
    .join(' ');

beforeEach(async () => {
  // Ajouts laissés sans réponse par l'essai précédent : la sortie d'un écran les attendrait.
  for (const c of S.calls.splice(0)) c.done({});
  await new Promise((r) => setTimeout(r, 0));
  S.calls.length = 0;
  S.asked = 0;
});

describe('ajouts à la suite (coupuv-2)', () => {
  it('trois points tapés avant la première réponse : trois points justes, dans l’ordre', async () => {
    const s = agenda();
    for (const title of ['Alpha', 'Bravo', 'Charlie']) {
      s.write('meetings-new-point', `${String(s.value('meetings-new-point'))}${title}`);
      submit(s, 'agenda-add');
    }
    await s.settle();
    expect(S.calls.map((c) => c.p.title)).toEqual(['Alpha']);
    S.calls[0]!.done({});
    await s.settle();
    S.calls[1]!.done({});
    await s.settle();
    expect(S.calls.map((c) => c.p.title)).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('un point refusé revient dans le champ libre ; si la suite est déjà tapée, l’écran nomme ce qui manque', async () => {
    const s = agenda();
    s.write('meetings-new-point', 'Alpha');
    submit(s, 'agenda-add');
    await s.settle();
    s.render();
    S.calls[0]!.fail({ code: 'VALIDATION', message: 'Refusé.' });
    await s.settle();
    expect(s.value('meetings-new-point')).toBe('Alpha');
    submit(s, 'agenda-add');
    await s.settle();
    s.write('meetings-new-point', 'Bra');
    s.render();
    S.calls[1]!.fail({ code: 'VALIDATION', message: 'Refusé.' });
    await s.settle();
    expect(s.value('meetings-new-point')).toBe('Bra');
    expect(said(s)).toContain('Alpha');
  });

  it('participants : le suivant se tape sans attendre', async () => {
    const s = playScreen(Participants, { detail, ctx }, []);
    for (const name of ['Nadia Benali', 'Paul Durand']) {
      s.write('meetings-part-name', `${String(s.value('meetings-part-name'))}${name}`);
      submit(s, 'data-add-participant');
    }
    await s.settle();
    S.calls[0]!.done({ name: 'Nadia Benali' });
    await s.settle();
    expect(S.calls.map((c) => c.p.name)).toEqual(['Nadia Benali', 'Paul Durand']);
  });
});

describe('modifier un point', () => {
  const opened = async () => {
    const s = agenda();
    (s.render().find((e) => e.props['aria-label'] === 'Modifier le point « Suites »')!.props.onClick as () => void)();
    await s.settle();
    s.render();
    return s;
  };
  const escape = async (s: Screen) => {
    const form = s.render().find((e) => 'data-agenda-form' in e.props)!;
    (form.props.onKeyDown as (e: object) => void)({ key: 'Escape', preventDefault: () => undefined, stopPropagation: () => undefined });
    await s.settle();
    return s.render().some((e) => 'data-agenda-form' in e.props);
  };

  it('n’envoie que les champs touchés : un intervenant posé ailleurs reste (coupuv-7)', async () => {
    const s = await opened();
    s.write('agenda-a-title', 'Suites à donner');
    submit(s, 'data-agenda-form');
    await s.settle();
    expect(S.calls.map((c) => c.p)).toEqual([{ id: 'a', title: 'Suites à donner' }]);
  });

  it('Échap referme un point intact, et pose la question s’il a changé (acces-6)', async () => {
    expect(await escape(await opened())).toBe(false);
    const s = await opened();
    s.write('agenda-a-title', 'Autre');
    expect(await escape(s)).toBe(true);
    expect(S.asked).toBe(1);
  });
});

it('réunion choisie dans une fenêtre étroite : l’écran y mène ; côte à côte, rien ne bouge (acces-8)', () => {
  const gestures: string[] = [];
  const box = (top: number, bottom: number) => ({ getBoundingClientRect: () => ({ top, bottom }) as DOMRect, focus: () => gestures.push('focus'), scrollIntoView: () => gestures.push('scroll') });
  showBelow(box(100, 900), box(100, 700));
  expect(gestures).toEqual([]);
  showBelow(box(100, 900), box(920, 1500));
  expect(gestures).toEqual(['focus', 'scroll']);
});

it('la prochaine réunion n’est jamais une réunion du jour déjà finie, et suit l’heure (reunions-4)', () => {
  const m = (ref: string, date: string, start?: string, end?: string) => ({ item: { ref }, date, category: 'todo', hours: start ? { start, end, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } : null }) as unknown as MeetingSummary;
  const rows = [m('R-1', '2026-12-24', '08:00', '08:30'), m('R-3', '2026-12-25', '16:00', '17:00'), m('R-4', '2026-12-25', '09:00', '10:00')];
  expect(openUpcoming(rows, '2026-12-24', new Date(2026, 11, 24, 13, 14)).map((x) => x.item.ref)).toEqual(['R-4', 'R-3']);
  expect(openUpcoming(rows, '2026-12-24', new Date(2026, 11, 24, 7, 0)).map((x) => x.item.ref)).toEqual(['R-1', 'R-4', 'R-3']);
});
