/**
 * Relecture des réunions, reunions-9 : « Planifier une réunion » avec une invitation `.ics`. Les deux heures sont remplies au fuseau
 * du poste ; ce qui manque est dit ; l'heure n'est plus répétée dans la description. Dialogue réel joué sans navigateur
 * (`helpers/ecran-joue.ts`), appels simulés, données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import teamsIcs from '../fixtures/mandat-ti-invitation/teams.ics?raw';
import { INVITATION_HOURS_NOTES, readInvitation } from '../../src/core/meetings/invitation';
import { elements } from '../fixtures/tableau-blanc/crochets';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({ asked: '', sent: [] as Record<string, unknown>[] }));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact(await orig<typeof import('react')>()));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: Record<string, unknown>) => {
    S.asked = method;
    if (method !== 'meetings.schedule') return undefined;
    S.sent.push(params);
    return { meeting: { id: 'r1', ref: 'R-1' } };
  },
}));
vi.mock('../../src/renderer/components/people-context', async (orig) => ({ ...(await orig<object>()), usePeople: () => [] }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    void fetcher();
    const data = S.asked === 'meetings.list' ? [] : { config: { meetingTypes: [{ key: 'point', label: 'Point' }] }, issues: [] };
    return { data, failed: false, error: null, loading: false, reload: () => undefined };
  },
}));
// Les jours de travail ne servent qu'à la répétition, hors de cet essai : pas encore lus.
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', async (orig) => ({ ...(await orig<object>()), useProjectCalendars: () => ({ calendars: null, failed: false }) }));

const { MeetingsTab } = await import('../../src/renderer/features/meetings/MeetingsTab');

const STATION = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const objectType = (over: Record<string, unknown> = {}) => ({
  key: 'reunion',
  label: 'Réunion',
  traits: ['meeting'],
  roles: { date: 'jour', description: 'description' },
  fields: [
    { key: 'jour', label: 'Date', type: 'date' },
    { key: 'description', label: 'Description', type: 'richtext' },
  ],
  ...over,
});
const ics = (...lines: string[]) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:h', 'SUMMARY:Point commun', ...lines, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
/** Heures flottantes : celles du poste, quel que soit le fuseau de la machine d'essai. */
const COMPLETE = ics('DTSTART:20270107T140000', 'DTEND:20270107T150000');
const NO_END = ics('DTSTART:20270108T090000');

async function dialog(def: object = { objectTypes: [objectType()] }) {
  const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: { phases: [], workflows: [], ...def } }, items: [] };
  const s = playScreen(MeetingsTab, { ctx }, ['MeetingsScreen', 'ScheduleDialog', 'InvitationImport', 'HoursFields']);
  await s.click('Planifier une réunion');
  const footer = () => elements(s.render().find((e) => e.props.title === 'Planifier une réunion')!.props.footer);
  return {
    ...s,
    choose: async (text: string) => {
      const file = { size: new TextEncoder().encode(text).length, text: async () => text };
      const input = s.render().find((e) => 'data-invitation-file' in e.props)!;
      (input.props.onChange as (e: unknown) => void)({ target: { files: [file], value: 'x' } });
      await s.settle();
    },
    hours: () => [s.value('meetings-date'), s.value('meetings-schedule-start'), s.value('meetings-schedule-end')],
    blocked: () => footer().find((e) => e.props.type === 'submit')!.props.disabled === true,
    plan: async () => {
      const form = s.render().find((e) => e.props.id === 'meetings-schedule')!;
      await (form.props.onSubmit as (e: unknown) => Promise<void>)({ preventDefault: () => undefined });
      return S.sent.at(-1);
    },
  };
}

beforeEach(() => {
  S.sent.length = 0;
});

describe('« Planifier une réunion » : heures d’une invitation .ics', () => {
  it('début et fin remplis ; la réunion part avec ses heures, sans les répéter dans la description', async () => {
    const d = await dialog();
    await d.choose(COMPLETE);
    expect(d.hours()).toEqual(['2027-01-07', '14:00', '15:00']);
    expect(d.said('data-invitation-hours')).toBe('Horaire repris, à l’heure de ce poste : le 07/01/2027, de 14:00 à 15:00.');
    expect(d.blocked()).toBe(false);
    const sent = await d.plan();
    expect(sent).toMatchObject({ title: 'Point commun', date: '2027-01-07', hours: { start: '14:00', end: '15:00', timeZone: STATION } });
    expect(sent).not.toHaveProperty('fields');
  });

  it('fuseau d’Outlook : les champs reçoivent les heures ramenées au poste', async () => {
    const r = readInvitation(teamsIcs);
    if (!r.ok) throw new Error(r.refusal);
    const d = await dialog();
    await d.choose(teamsIcs);
    expect(d.hours()).toEqual([r.invitation.hours!.date, r.invitation.hours!.start, r.invitation.hours!.end]);
  });

  it('sans heure de fin : le début seul, la phrase dit ce qui manque ; « Planifier » attend le choix de la personne', async () => {
    const d = await dialog();
    await d.choose(NO_END);
    expect(d.hours()).toEqual(['2027-01-08', '09:00', '']);
    expect(d.said('data-invitation-hours')).toBe(INVITATION_HOURS_NOTES.noEnd);
    expect(d.blocked()).toBe(true);
    // Début effacé : journée entière, l'heure de l'invitation reste dans la description.
    d.write('meetings-schedule-start', '');
    expect(d.blocked()).toBe(false);
    const sent = await d.plan();
    expect(sent).not.toHaveProperty('hours');
    expect(sent).toMatchObject({ fields: { description: 'Heure de l’invitation : 09:00.' } });
  });

  it('une seconde invitation ne garde pas les heures de la première', async () => {
    const d = await dialog();
    await d.choose(COMPLETE);
    await d.choose(NO_END);
    expect(d.hours()).toEqual(['2027-01-08', '09:00', '']);
    await d.choose(ics('DTSTART;VALUE=DATE:20270125'));
    expect(d.hours()).toEqual(['2027-01-25', '', '']);
    expect(d.said('data-invitation-hours')).toBeNull();
    expect(await d.plan()).not.toHaveProperty('hours');
  });

  it('réunion prévue par la méthode choisie ensuite : aucune heure cachée ne bloque « Planifier »', async () => {
    const d = await dialog({ objectTypes: [objectType()], modules: { starter: { items: [{ key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement' }] } } });
    await d.choose(NO_END);
    expect(d.blocked()).toBe(true);
    d.write('meetings-starter', 'lancement');
    expect(d.value('meetings-title')).toBe('Réunion de lancement');
    expect(d.blocked()).toBe(false);
  });

  it('type de réunion sans date, donc sans champs d’heure : rien de caché ne part, l’heure reste dans la description', async () => {
    const d = await dialog({ objectTypes: [objectType({ roles: { description: 'description' } })] });
    await d.choose(COMPLETE);
    expect(d.said('data-invitation-hours')).toBeNull();
    const sent = await d.plan();
    expect(sent).not.toHaveProperty('hours');
    expect(sent).toMatchObject({ fields: { description: 'Heure de l’invitation : 14:00.' } });
  });
});
