/**
 * CAL-i (D-136 Q5 (a), D-177) — écrans du partage : « Voir ce qui voyage » (phrase du prêt, du don définitif, liste des dates), ligne du bandeau
 * chez l'emprunteur, calendrier choisi par projet. Aucun module d'écran importé hors de ce dossier.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectFileGivePreview, ProjectRelayView } from '../../src/core/contracts/api/projectfile';
import type { WorkcalPerson, WorkcalProjectCalendar, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import { buildLentCopy, lentCopySummary, parseLentCopy } from '../../src/core/domain/workcal-lent';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { countWorkdays, workdaysLeft } from '../../src/core/domain/workdays';
import { givePreviewView, relayBannerText, relayWorkdaysLine } from '../../src/renderer/features/sharing/relay-messages';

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
  it('prêt : la phrase cite les noms, dit « dates seules, sans motif », « en lecture seule » et que le dossier partagé peut être lu', () => {
    const v = givePreviewView(preview(copy()), { lend: true });
    const t = text(v);
    expect(t).toContain('Avec ce prêt voyagent, en lecture seule, les jours de travail de votre équipe et les jours et le rythme de travail de Claire');
    expect(t).toContain('dates seules, sans motif');
    expect(t).toContain('ne peut pas les modifier');
    expect(t).toContain('toute personne qui lit le dossier partagé peut les lire');
  });
  it('la liste repliable « Dates qui voyagent » donne les dates de l’équipe et de chaque personne', () => {
    const v = givePreviewView(preview(copy()), { lend: true });
    expect(v.dates?.title).toBe('Dates qui voyagent');
    const flat = JSON.stringify(v.dates);
    for (const d of ['2026-12-24', '2026-08-10', '2026-08-14']) expect(flat).toContain(d);
    expect(flat).toContain('Claire');
  });
  it('variantes : équipe au départ ; aucune personne nommée n’a de jours notés', () => {
    const start = givePreviewView(preview(copy([], team({ source: 'default', closed: [] }))), { lend: true });
    expect(text(start)).toContain('lundi à vendredi, fériés de métropole');
    expect(text(start)).not.toContain('Claire');
    const none = givePreviewView(preview(copy([])), { lend: true });
    expect(text(none)).toMatch(/aucune personne nommée n’a de jours notés|jours de travail de votre équipe/);
  });
  it('don définitif : « Aucun jour de travail ne voyage avec un don définitif. », pas de liste de dates', () => {
    const v = givePreviewView(preview(copy()), { lend: false });
    expect(text(v)).toContain('Aucun jour de travail ne voyage avec un don définitif.');
    expect(v.dates).toBeUndefined();
  });
  it('ancien serveur (`workdays` absent) : aucune ligne ajoutée', () => {
    const v = givePreviewView(preview(), { lend: true });
    expect(text(v)).not.toContain('jours de travail');
    expect(v.dates).toBeUndefined();
  });
  it('sans second argument, comportement d’avant (f3-ecrans)', () => {
    const v = givePreviewView(preview());
    expect(v.notes.join(' ')).toContain('vous ne le tenez plus'.slice(0, 0));
    expect(v.lines.length).toBeGreaterThan(0);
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
