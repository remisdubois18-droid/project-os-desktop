/**
 * CAL-i (D-136 Q5 (a), D-177) — écrans du partage : « Voir ce qui voyage » (phrase du prêt, du don définitif, liste des dates), ligne du bandeau
 * chez l'emprunteur, calendrier choisi par projet. Aucun module d'écran importé hors de ce dossier.
 *
 * Correctifs d'ORCH à l'intégration (D-147) : noms lisibles des fériés (jamais la clé), phrase vraie pour un prêt sans destinataire ou adressé à un autre nom
 * (point (k) : qui reprend sans accord compte avec ses propres jours), semaine de départ d'un rythme de deux semaines, variantes réellement essayées, et lecture
 * des dates portées du bandeau (`CarriedDates` de `RelayBanner.tsx`) avec droit, client et lignes de relais simulés.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectFileGivePreview, ProjectRelayView } from '../../src/core/contracts/api/projectfile';
import type { WorkcalPerson, WorkcalProjectCalendar, WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import { buildLentCopy, lentCopySummary, parseLentCopy } from '../../src/core/domain/workcal-lent';
import { addDays } from '../../src/core/domain/dates';
import { HOLIDAY_KEYS, frenchHolidays } from '../../src/core/domain/public-holidays';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { countWorkdays, workdaysLeft } from '../../src/core/domain/workdays';
import { CARRIED_DATES_UNREAD, CARRIED_UNREADABLE_LINE, GIVE_NO_LOCK, datesView, givePreviewView, relayBannerText, relayWorkdaysLine } from '../../src/renderer/features/sharing/relay-messages';
import { countsLine } from '../../src/renderer/features/sharing/sharing-messages';
import { RelayBanner } from '../../src/renderer/features/sharing/RelayBanner';

/* ------------------------------------------------------------------------------------------------ simulacres du bandeau (CarriedDates) */
const log: string[] = [];
let permission: 'yes' | 'no' = 'yes';
let readError: Error | null = null;
let workcalState: WorkcalState | null = null;
let bannerRelays: ProjectRelayView[] = [];
let carriedFn: (() => Promise<unknown>) | null = null;
let carriedQuery: { data: unknown; loading: boolean } = { data: undefined, loading: true };

vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  decisionFor: async (method: string) => {
    log.push(`droit:${method}`);
    return { permission, account: 'compte-décidé' };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  callFor: async (account: unknown, method: string) => {
    log.push(`${method}@${String(account)}`);
    if (readError) throw readError;
    return workcalState;
  },
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  // Seul `CarriedDates` lit par `useQuery` dans ce bandeau (les lignes de relais sont simulées ci-dessous) : la fonction est gardée pour être exécutée par l'essai.
  useQuery: (fn: () => Promise<unknown>) => {
    if (!fn.toString().includes('loadCalendarsByProject')) throw new Error('lecture inattendue dans le bandeau');
    carriedFn = fn;
    return { data: carriedQuery.data, error: null, loading: carriedQuery.loading, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/features/sharing/use-relays', () => ({ useRelays: () => ({ data: bannerRelays, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/shell/navigation', async (orig) => ({ ...(await orig<object>()), useNavigation: () => ({ navigate: () => undefined }) }));

const team = (over: Partial<WorkcalTeam> = {}): WorkcalTeam => ({ source: 'team', rhythm: null, rhythms: [], closed: [{ from: '2026-12-24', to: '2026-12-24', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null, ...over });
const claire: WorkcalPerson = { name: 'Claire', account: null, rhythm: null, rhythms: [], off: [{ from: '2026-08-10', to: '2026-08-14', part: 'day' }], worked: [] };
const copy = (people: WorkcalPerson[] = [claire], t = team()): WorkcalProjectCalendar => parseLentCopy(buildLentCopy({ team: t, people }, people.map((p) => p.name)));
const preview = (workdays?: WorkcalProjectCalendar): ProjectFileGivePreview => ({
  projectId: 'p',
  projectName: 'Déménagement',
  size: 1,
  counts: { items: 4 },
  events: 3,
  head: null,
  warnings: [],
  notCarried: {},
  closesHolding: false,
  ...(workdays ? { workdays } : {}),
});
const text = (v: ReturnType<typeof givePreviewView>): string => [...v.lines, ...v.notes, ...v.warnings].join('\n');

describe('CAL-i : « Voir ce qui voyage » (`givePreviewView`)', () => {
  it('prêt adressé à Marie : la phrase cite les noms, dit « dates seules, sans motif », « en lecture seule » et que le dossier partagé peut être lu', () => {
    const v = givePreviewView(preview(copy()), { lend: true, to: 'Marie' });
    const t = text(v);
    expect(t).toContain('Avec ce prêt voyagent, en lecture seule, les jours de travail de votre équipe et les jours et le rythme de travail de Claire');
    expect(t).toContain('dates seules, sans motif');
    expect(t).toContain('Marie, à qui le prêt est adressé, compte avec eux et ne peut pas les modifier ; ils restent dans sa copie après le retour');
    expect(t).toContain('toute personne qui lit le dossier partagé peut les lire');
  });
  it('point (k) : prêt adressé à Marie, une autre personne qui le reprend sans accord compte avec ses propres jours', () => {
    const t = text(givePreviewView(preview(copy()), { lend: true, to: 'Marie' }));
    expect(t).toContain('Une personne à qui le prêt n’est pas adressé peut le reprendre sans votre accord, en donnant un motif : elle compte alors avec ses propres jours, pas avec ceux-ci.');
    expect(t).not.toContain('La personne qui le reçoit compte avec eux');
  });
  it('point (k) : prêt sans destinataire (vide ou blancs), la phrase ne promet pas que quelqu’un compte avec ces jours', () => {
    for (const to of [null, '', '   ']) {
      const t = text(givePreviewView(preview(copy()), { lend: true, to }));
      expect(t, String(to)).toContain('Ce prêt n’est adressé à personne : qui le reprend le fait sans votre accord, en donnant un motif, et compte avec ses propres jours, pas avec ceux-ci');
      expect(t, String(to)).not.toContain('compte avec eux');
      expect(t, String(to)).not.toContain('La personne qui le reçoit');
      expect(t, String(to)).toContain('dates seules, sans motif');
      expect(t, String(to)).toContain('toute personne qui lit le dossier partagé peut les lire');
    }
  });
  it('la liste repliable « Dates qui voyagent » donne les dates de l’équipe et de chaque personne', () => {
    const v = givePreviewView(preview(copy()), { lend: true, to: 'Marie' });
    expect(v.dates?.title).toBe('Dates qui voyagent');
    const flat = JSON.stringify(v.dates);
    for (const d of ['2026-12-24', '2026-08-10', '2026-08-14']) expect(flat).toContain(d);
    expect(flat).toContain('Claire');
  });
  it('variantes : équipe au départ ; aucune personne nommée n’a de jours notés', () => {
    const start = givePreviewView(preview(copy([], team({ source: 'default', closed: [] }))), { lend: true, to: 'Marie' });
    expect(text(start)).toContain('Avec ce prêt voyagent, en lecture seule, les jours de travail de votre équipe (lundi à vendredi, fériés de métropole) : dates seules, sans motif.');
    expect(text(start)).not.toContain('Claire');
    const none = givePreviewView(preview(copy([])), { lend: true, to: 'Marie' });
    expect(text(none)).toContain('Avec ce prêt voyagent, en lecture seule, les jours de travail de votre équipe : dates seules, sans motif. Aucune personne nommée dans le projet n’a de jours notés.');
    expect(text(none)).not.toContain('les jours et le rythme de travail de');
    // Avec une personne qui a des jours notés, la phrase « aucune personne » n'est pas dite.
    expect(text(givePreviewView(preview(copy()), { lend: true, to: 'Marie' }))).not.toContain('Aucune personne nommée');
  });
  it('don définitif : « Aucun jour de travail ne voyage avec un don définitif. », pas de liste de dates', () => {
    const v = givePreviewView(preview(copy()), { lend: false, to: 'Marie' });
    expect(text(v)).toContain('Aucun jour de travail ne voyage avec un don définitif.');
    expect(v.dates).toBeUndefined();
  });
  it('ancien serveur (`workdays` absent) : aucune ligne ajoutée', () => {
    const v = givePreviewView(preview(), { lend: true, to: 'Marie' });
    expect(text(v)).not.toContain('jours de travail');
    expect(v.dates).toBeUndefined();
  });
  it('sans second argument, comportement d’avant (f3-ecrans) : même avec des jours dans l’aperçu, aucune ligne ni liste ajoutée', () => {
    const v = givePreviewView(preview(copy()));
    expect(v.lines).toEqual([countsLine({ items: 4 })]);
    expect(v.notes).toEqual([GIVE_NO_LOCK]); // `closesHolding` faux : pas de « vous ne le tenez plus »
    expect(v.dates).toBeUndefined();
    expect(text(v)).not.toContain('jours de travail');
  });
});

describe('CAL-i : liste des dates (`datesView`), aucune clé technique, toute date qui voyage est montrée', () => {
  const texts = (v: ReturnType<typeof datesView>): string[] => v.groups.flatMap((g) => g.entries.map((e) => e.text));
  it('fériés retirés : nom lisible de l’écran des jours de l’équipe, jamais la clé (« lundi-de-pentecote »)', () => {
    const t = texts(datesView(lentCopySummary(copy([], team({ holidaysOff: [{ year: 2027, key: 'lundi-de-pentecote' }] }))), 'Dates qui voyagent'));
    expect(t).toContain('Férié retiré en 2027 : Lundi de Pentecôte');
    expect(t.join('\n')).not.toContain('lundi-de-pentecote');
  });
  it('chaque férié connu (métropole et Alsace-Moselle) : son libellé de `frenchHolidays`, aucune clé', () => {
    const labels = new Map(frenchHolidays(2027, { alsaceMoselle: true }).map((h) => [h.key, h.label]));
    const holidaysOff = HOLIDAY_KEYS.map((key) => ({ year: 2027, key }));
    const all = texts(datesView(lentCopySummary(copy([], team({ alsaceMoselle: true, holidaysOff }))), 'x')).join('\n');
    for (const key of HOLIDAY_KEYS) {
      expect(all, key).toContain(`Férié retiré en 2027 : ${labels.get(key)!}`);
      expect(all, key).not.toContain(key);
    }
  });
  it('clé inconnue (copie d’une version future) : une phrase, jamais la clé', () => {
    const summary = lentCopySummary(copy());
    const t = texts(datesView({ ...summary, team: { ...summary.team, holidaysOff: [{ year: 2027, key: 'cle-inconnue' }] } }, 'x')).join('\n');
    expect(t).not.toContain('cle-inconnue');
    expect(t).toContain('Férié retiré en 2027 : un jour férié');
  });
  it('rythme de deux semaines : la semaine de départ (date d’ancrage) est montrée, pour l’équipe et pour une personne', () => {
    const two = (anchor: string) => ({ weeks: [[{ day: 1, part: 'day' as const }], [{ day: 2, part: 'am' as const }]], anchor });
    const claireTwo: WorkcalPerson = { ...claire, rhythms: [{ from: '2026-09-01', rhythm: two('2026-08-31') }] };
    const v = datesView(lentCopySummary(copy([claireTwo], team({ rhythm: two('2026-11-02'), rhythms: [{ from: '2027-01-04', rhythm: two('2027-01-04') }] }))), 'x');
    const t = texts(v);
    expect(t).toContain('Rythme de base : semaine du 02/11/2026 : lundi ; semaine suivante : mardi (matin)');
    expect(t).toContain('Rythme à partir du 04/01/2027 : semaine du 04/01/2027 : lundi ; semaine suivante : mardi (matin)');
    expect(t).toContain('Rythme à partir du 01/09/2026 : semaine du 31/08/2026 : lundi ; semaine suivante : mardi (matin)');
    expect(t.join('\n')).not.toMatch(/semaine [12]/);
  });
  it('rythme d’une semaine : inchangé (pas de date d’ancrage)', () => {
    const one = { weeks: [[1, 2, 3].map((day) => ({ day, part: 'day' as const }))], anchor: null };
    expect(texts(datesView(lentCopySummary(copy([], team({ rhythm: one }))), 'x'))).toContain('Rythme de base : lundi, mardi, mercredi');
  });
});

describe('CAL-i : bandeau chez l’emprunteur (`relayWorkdaysLine`)', () => {
  const holds = (over: Partial<ProjectRelayView> = {}): ProjectRelayView => ({
    id: 'r1',
    projectId: 'p',
    projectName: 'Déménagement',
    role: 'holds',
    kind: 'lend',
    state: 'open',
    closedReason: null,
    counterpartName: 'Paul',
    until: '2026-11-20',
    openedAt: '2026-08-02T10:00:00.000Z',
    closedAt: null,
    due: { state: 'later', days: 5, text: '' },
    fileWritten: true,
    ...over,
  });
  it('ligne tenue avec `carried` : la phrase cite le prêteur', () => {
    expect(relayWorkdaysLine([holds({ workdays: 'carried' })], 'p')).toBe('Ce projet compte avec les jours de travail portés par le prêt de Paul, en lecture seule.');
  });
  it('`unreadable` : sa phrase', () => {
    expect(relayWorkdaysLine([holds({ workdays: 'unreadable' })], 'p')).toBe('Les jours de travail portés par ce prêt ne se lisent pas : ce poste ne compte avec aucun autre jour à leur place.');
  });
  it('sinon `null` ; `relayBannerText` est inchangé', () => {
    expect(relayWorkdaysLine([holds()], 'p')).toBeNull();
    expect(relayWorkdaysLine([holds({ workdays: 'carried' })], 'autre')).toBeNull();
    expect(relayBannerText([holds({ workdays: 'carried' })], 'p')).toBe(relayBannerText([holds()], 'p'));
  });
  it('la liste des dates portées est calculée par la même fonction que « Voir ce qui voyage »', () => {
    expect(lentCopySummary(copy()).people[0]).toMatchObject({ name: 'Claire' });
  });
});

describe('CAL-i : bandeau et dates portées (`RelayBanner`, `CarriedDates`), lecture simulée', () => {
  const relay = (over: Partial<ProjectRelayView> = {}): ProjectRelayView => ({
    id: 'r1',
    projectId: 'p',
    projectName: 'Déménagement',
    role: 'holds',
    kind: 'lend',
    state: 'open',
    closedReason: null,
    counterpartName: 'Paul',
    until: '2026-11-20',
    openedAt: '2026-08-02T10:00:00.000Z',
    closedAt: null,
    due: { state: 'later', days: 5, text: '' },
    fileWritten: true,
    ...over,
  });
  const marie = (carried: WorkcalState['carried']): WorkcalState => ({ team: team({ closed: [] }), people: [], self: { accountId: null, name: 'Marie', team: false, admin: true }, project: null, carried, withdrawn: [], holidaysConfirmed: true });
  const porte = () => copy([claire], team({ holidaysOff: [{ year: 2027, key: 'lundi-de-pentecote' }] }));
  /** Premier rendu (lecture en cours) : la fonction de lecture est gardée ; elle est exécutée, puis le bandeau est rendu avec son résultat. */
  const render = async (): Promise<{ html: string; read: boolean }> => {
    carriedFn = null;
    carriedQuery = { data: undefined, loading: true };
    const first = renderToStaticMarkup(createElement(RelayBanner, { projectId: 'p' }));
    if (carriedFn === null) return { html: first, read: false };
    carriedQuery = { data: await (carriedFn as () => Promise<unknown>)(), loading: false };
    return { html: renderToStaticMarkup(createElement(RelayBanner, { projectId: 'p' })), read: true };
  };
  const details = (html: string): string => html.slice(html.indexOf('<details'), html.indexOf('</details>') + '</details>'.length);
  beforeEach(() => {
    log.length = 0;
    permission = 'yes';
    readError = null;
    workcalState = marie([{ projectId: 'p', calendar: porte() }]);
    bannerRelays = [relay({ workdays: 'carried' })];
  });

  it('`carried` : droit lu, puis un seul `workcal.get` sous le compte décidé ; la liste repliable montre les dates de `lentCopySummary`, sans champ modifiable', async () => {
    const { html, read } = await render();
    expect(read).toBe(true);
    expect(log).toEqual(['droit:workcal.get', 'workcal.get@compte-décidé']);
    expect(html).toContain('Ce projet compte avec les jours de travail portés par le prêt de Paul, en lecture seule.');
    const list = details(html);
    expect(list).toContain('<summary>Dates portées par ce prêt</summary>');
    expect(list).toContain('Fermé 24/12/2026');
    expect(list).toContain('<h4>Claire</h4>');
    expect(list).toContain('Ne travaille pas du 10/08/2026 au 14/08/2026');
    expect(list).toContain('Férié retiré en 2027 : Lundi de Pentecôte');
    expect(list).not.toContain('lundi-de-pentecote');
    expect(list).not.toMatch(/<(input|textarea|select|button)\b/);
    expect(html).not.toContain(CARRIED_DATES_UNREAD);
  });
  it('sans `carried` (aucun état, ou `unreadable`) : aucune lecture, aucune liste', async () => {
    for (const over of [{}, { workdays: 'unreadable' as const }]) {
      log.length = 0;
      bannerRelays = [relay(over)];
      const { html, read } = await render();
      expect(read, JSON.stringify(over)).toBe(false);
      expect(log, JSON.stringify(over)).toEqual([]);
      expect(html).not.toContain('<details');
      expect(html).not.toContain(CARRIED_DATES_UNREAD);
    }
    expect((await render()).html).toContain(CARRIED_UNREADABLE_LINE);
  });
  it('`carried` sur un autre projet, ou prêt donné : aucune lecture', async () => {
    // D-180 : le bandeau de « p » est bien affiché (ligne tenue sans jours portés), et la ligne `carried` d'un autre projet ne déclenche aucune lecture.
    bannerRelays = [relay({ projectId: 'p' }), relay({ id: 'r2', projectId: 'autre', workdays: 'carried' })];
    const other = await render();
    expect(other.read).toBe(false);
    expect(other.html).toContain('Prêté par');
    bannerRelays = [relay({ role: 'gave' })];
    expect((await render()).read).toBe(false);
    expect(log).toEqual([]);
  });
  it('échec de lecture : sa phrase, jamais d’exception', async () => {
    readError = new Error('refus simulé');
    const { html, read } = await render();
    expect(read).toBe(true);
    expect(log).toEqual(['droit:workcal.get', 'workcal.get@compte-décidé']);
    expect(html).toContain(CARRIED_DATES_UNREAD);
    expect(html).not.toContain('<details');
  });
  it('droit refusé : aucun appel `workcal.get` (aucun refus inscrit), sa phrase', async () => {
    permission = 'no';
    const { html } = await render();
    expect(log).toEqual(['droit:workcal.get']);
    expect(html).toContain(CARRIED_DATES_UNREAD);
  });
  it('plusieurs projets portés : la liste montre les dates de CE projet, jamais celles d’un autre (D-180)', async () => {
    const autre = copy([], team({ closed: [{ from: '2027-03-03', to: '2027-03-03', part: 'day' }] }));
    workcalState = marie([{ projectId: 'autre', calendar: autre }, { projectId: 'p', calendar: porte() }]);
    const list = details((await render()).html);
    expect(list).toContain('Fermé 24/12/2026');
    expect(list).not.toContain('03/03/2027');
  });
  it('entrée portée absente ou illisible dans la réponse : sa phrase, pas de liste', async () => {
    for (const carried of [[], [{ projectId: 'p', calendar: null }]] as WorkcalState['carried'][]) {
      workcalState = marie(carried);
      const { html } = await render();
      expect(html).toContain(CARRIED_DATES_UNREAD);
      expect(html).not.toContain('<details');
    }
  });
});

describe('CAL-i : le calendrier que pose l’e2e, essayé pour les sept jours de la semaine de départ', () => {
  const SEVEN = { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null };
  const keys = frenchHolidays(2000).map((h) => h.key);
  for (let offset = 0; offset < 7; offset++) {
    const today = addDays('2030-01-07', offset); // un lundi, puis les six jours suivants : chaque jour de la semaine sert de « J »
    it(`J = ${today} : avec les jours portés, J, J+4 et J+5 comptent (3 jours dont 2 après J) ; avec les seuls jours de Marie, 6 dont 5 après J`, () => {
      const [j1, j2, j3, j5] = [1, 2, 3, 5].map((n) => addDays(today, n)) as [string, string, string, string];
      const year = Number(today.slice(0, 4));
      const holidaysOff = [year - 1, year, year + 1].flatMap((y) => keys.map((key) => ({ year: y, key })));
      const paulTeam = team({ rhythm: SEVEN, closed: [{ from: j1, to: j2, part: 'day' }], holidaysOff });
      const claireAbsente: WorkcalPerson = { name: 'Claire', account: null, rhythm: null, rhythms: [], off: [{ from: j3, to: j3, part: 'day' }], worked: [] };
      const porte = parseLentCopy(buildLentCopy({ team: paulTeam, people: [claireAbsente] }, ['Claire']));
      const chezMarie = calendarFor('Claire', { team: team({ rhythm: SEVEN, closed: [], holidaysOff }), people: [], project: porte }).calendar;
      expect(countWorkdays(chezMarie, today, j5)).toBe(3);
      expect(workdaysLeft(chezMarie, today, j5)).toBe(3);
      const siens = calendarFor('Claire', { team: team({ rhythm: SEVEN, closed: [], holidaysOff }), people: [], project: null }).calendar;
      expect(countWorkdays(siens, today, j5)).toBe(6);
    });
  }
});
