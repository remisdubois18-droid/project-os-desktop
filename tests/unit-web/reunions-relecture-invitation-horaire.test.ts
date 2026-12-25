/**
 * Relecture des réunions, reunions-5 : les deux panneaux d'invitation (messagerie du projet, Outlook) reprennent la date, les
 * heures, le fuseau, le lieu et le lien de la réunion. Composants réels joués sans navigateur (`helpers/ecran-joue.ts`) ;
 * lectures et appels simulés, données fictives, aucun envoi.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

type Props = Record<string, unknown>;
/** `data` : ce que rend chaque lecture ; `failed` : lectures en échec ; `calls` : aperçus et envois demandés. */
const S = vi.hoisted(() => ({ data: {} as Record<string, unknown>, failed: new Set<string>(), asked: '', calls: [] as { method: string; params: Record<string, unknown> }[] }));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact(await orig<typeof import('react')>()));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/send-by-mail/routes', () => ({ loadSendRoutes: () => void (S.asked = 'routes'), routesNotice: () => false }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    void fetcher();
    const failed = S.failed.has(S.asked);
    return { data: failed ? undefined : S.data[S.asked], failed, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string, params: Props) => {
    S.asked = method;
    if (!/(?:preview|send)$/i.test(method)) return new Promise(() => undefined);
    S.calls.push({ method, params });
    const when = (params.invitation ?? params) as { start: string; end: string; timeZone: string };
    return Promise.resolve({
      fingerprint: `e${S.calls.length}`,
      from: 'moi@exemple.test',
      destination: 'essai',
      to: params.to,
      attendees: params.attendees,
      subject: params.subject,
      size: 1,
      request: '',
      message: '',
      joinUrl: null,
      teams: false,
      start: when.start,
      end: when.end,
      timeZone: when.timeZone,
    });
  },
}));

const { InvitationMailPanel } = await import('../../src/renderer/features/mailsend/InvitationMailPanel');
const { MicrosoftMeetingPanel } = await import('../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel');

const LINK = 'https://visio.exemple.test/salle/42';
const STATION = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const OTHER = STATION === 'America/New_York' ? 'Asia/Tokyo' : 'America/New_York';
const TYPE = {
  key: 'reunion',
  label: 'Réunion',
  traits: ['meeting'],
  roles: { date: 'jour' },
  fields: [
    { key: 'jour', label: 'Date', type: 'date' },
    { key: 'lieu', label: 'Lieu', type: 'text' },
  ],
};
const itemOf = (fields: Props) => ({ id: 'r1', typeKey: 'reunion', title: 'Comité de suivi', fields: { jour: '2027-01-12', ...fields } });
/** Ce que rend `meetings.get`. */
const setMeeting = (over: Props = {}, fields: Props = {}) => {
  S.data['meetings.get'] = { meeting: itemOf(fields), date: String(fields.jour ?? '2027-01-12'), hours: { start: '10:00', end: '11:15', timeZone: STATION }, accessLink: null, minutesVersions: [], ...over };
};

beforeEach(() => {
  S.failed.clear();
  S.calls.length = 0;
  S.data = {
    routes: { routes: [{ kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet' }] },
    'connectors.m365Accounts': [{ id: 'a1', label: 'Compte', username: 'moi@exemple.test', mine: true, state: 'connected', uses: { invitation: true, mail: false } }],
  };
  setMeeting();
});

describe.each([
  { name: 'messagerie du projet', root: InvitationMailPanel, guests: 'u-to', send: 'Envoyer', consent: 'J’accepte que ce message' },
  { name: 'Outlook', root: MicrosoftMeetingPanel, guests: 'u-attendees', send: 'Envoyer l’invitation', consent: 'J’accepte que cette invitation' },
])('inviter par $name', ({ root, guests, send, consent }) => {
  const open = () => {
    const ctx = {
      project: { project: { id: 'p1', name: 'Essai', code: 'P-1', status: 'active' }, items: [itemOf({})], method: { definition: { objectTypes: [TYPE] } } },
      meetingId: 'r1',
      category: null,
      editable: true,
    };
    const s = playScreen(root, { ctx }, ['InvitationMailForm', 'Invite', 'InvitationGap', 'ExactPreview']);
    const hint = () => String(s.render().find((e) => e.props.label === 'Début')!.props.hint);
    const values = () => ['date', 'start', 'end', 'location', 'body'].map((f) => s.value(`u-${f}`));
    return { ...s, hint, values };
  };
  /** Ce que porte le dernier aperçu demandé, quelle que soit la voie. */
  const asked = () => {
    const p = S.calls.at(-1)!.params;
    return { body: p.body, ...((p.invitation ?? { start: p.start, end: p.end, timeZone: p.timeZone, location: p.location }) as object) };
  };

  it('réunion de 10:00 à 11:15 avec un lien : tout est déjà rempli, et part tel quel', async () => {
    setMeeting({ accessLink: LINK });
    const s = open();
    expect(s.values().slice(0, 4)).toEqual(['2027-01-12', '10:00', '11:15', LINK]);
    expect(s.value('u-body')).toBe(`Invitation à la réunion « Comité de suivi ».\nQuand : le 12/01/2027, 10 h 00 – 11 h 15 (fuseau ${STATION})\nLieu : ${LINK}`);
    expect(s.hint()).toBe(`Heures de ce poste (${STATION}).`);
    s.write(guests, 'alice@exemple.test');
    await s.click('Voir l’invitation exacte');
    expect(asked()).toMatchObject({ start: '2027-01-12T10:00', end: '2027-01-12T11:15', timeZone: STATION, location: LINK });
  });

  it('avec un lieu, le lien le suit et part aussi dans le texte, qui reste modifiable', () => {
    setMeeting({ accessLink: LINK }, { lieu: 'Salle 2' });
    const s = open();
    expect(s.value('u-location')).toBe(`Salle 2 — ${LINK}`);
    expect(s.value('u-body')).toContain(`Lieu : Salle 2 — ${LINK}`);
    s.write('u-body', 'À bientôt.');
    expect(s.value('u-body')).toBe('À bientôt.');
  });

  it('heures posées dans un autre fuseau : l’invitation part dans celui de la réunion, et l’écran le nomme', async () => {
    setMeeting({ hours: { start: '10:00', end: '11:15', timeZone: OTHER } });
    const s = open();
    expect(s.hint()).toContain(OTHER);
    s.write(guests, 'alice@exemple.test');
    await s.click('Voir l’invitation exacte');
    expect(asked()).toMatchObject({ start: '2027-01-12T10:00', end: '2027-01-12T11:15', timeZone: OTHER });
  });

  it('« La réunion n’a pas d’heure » : seulement quand c’est vrai', () => {
    const none = 'La réunion n’a pas d’heure dans Project OS : saisissez-la.';
    setMeeting({ hours: null });
    expect(open().hint()).toContain(none);
    expect(open().values().slice(0, 3)).toEqual(['2027-01-12', '', '']);
    delete S.data['meetings.get'];
    expect(open().hint()).not.toContain(none);
    S.failed.add('meetings.get');
    expect(open().hint()).toContain('n’a pas pu être lu');
    expect(open().hint()).not.toContain(none);
  });

  it('heures lues après une saisie : l’horaire saisi reste, l’écart est dit, le lien arrive dans le texte', () => {
    delete S.data['meetings.get'];
    const s = open();
    expect(s.value('u-start')).toBe('');
    s.write('u-start', '09:30');
    s.write('u-end', '10:30');
    s.write('u-location', 'Salle 7');
    setMeeting({ accessLink: LINK });
    expect(s.values().slice(0, 4)).toEqual(['2027-01-12', '09:30', '10:30', 'Salle 7']);
    expect(s.value('u-body')).toContain(`Lien pour rejoindre la réunion : ${LINK}`);
    expect(s.button('Reprendre l’horaire de la réunion')).toBeDefined();
  });

  it('la réunion change d’horaire pendant l’aperçu : le non touché suit, l’aperçu et l’accord sont vidés pour de bon', async () => {
    const s = open();
    s.write(guests, 'alice@exemple.test');
    await s.click('Voir l’invitation exacte');
    (s.box(consent)!.props.onChange as (e: unknown) => void)({ target: { checked: true } });
    expect(s.button(send)!.props.disabled).toBe(false);

    setMeeting({ hours: { start: '14:00', end: '15:00', timeZone: STATION } }, { jour: '2027-01-19' });
    expect(s.values().slice(0, 3)).toEqual(['2027-01-19', '14:00', '15:00']);
    expect(s.button(send)).toBeUndefined();

    // Retour à l'horaire d'avant : ni l'aperçu ni l'accord ne reviennent.
    setMeeting();
    expect(s.values().slice(0, 3)).toEqual(['2027-01-12', '10:00', '11:15']);
    expect(s.button(send)).toBeUndefined();

    // Nouvel aperçu : la case est à cocher de nouveau.
    await s.click('Voir l’invitation exacte');
    expect(s.box(consent)!.props.checked).toBe(false);
    expect(s.button(send)!.props.disabled).toBe(true);
    expect(S.calls.every((c) => /preview/i.test(c.method))).toBe(true);
  });

  it('horaire changé pendant que l’aperçu se prépare : l’aperçu de l’ancien horaire n’est pas montré', async () => {
    const s = open();
    s.write(guests, 'alice@exemple.test');
    const click = s.click('Voir l’invitation exacte');
    setMeeting({ hours: { start: '14:00', end: '15:00', timeZone: STATION } });
    s.render();
    await click;
    expect(s.value('u-start')).toBe('14:00');
    expect(s.button(send)).toBeUndefined();
  });

  it('accord donné : l’envoi porte exactement ce qui a été montré', async () => {
    const s = open();
    s.write(guests, 'alice@exemple.test');
    await s.click('Voir l’invitation exacte');
    (s.box(consent)!.props.onChange as (e: unknown) => void)({ target: { checked: true } });
    await s.click(send);
    const [preview, sent] = S.calls;
    expect(S.calls).toHaveLength(2);
    expect(sent!.params).toEqual({ ...preview!.params, fingerprint: 'e1', consent: true });
  });
});
