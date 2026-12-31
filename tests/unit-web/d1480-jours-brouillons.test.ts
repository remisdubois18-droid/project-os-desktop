/** D-1480, D-1482 : une saisie commencée garde ce qu'elle a changé quand les jours changent ailleurs ; les jours d'un autre se lisent, sans se modifier ; l'avis dit qui. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { WorkcalInTeam, WorkcalPerson, WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import { NO_PROJECT_DAYS } from '../../src/core/domain/workcal-project';
import type { Reminders } from '../../src/core/reminders/compute';
import { MyWorkDaysView, type MyWorkDaysViewProps } from '../../src/renderer/features/workdays/MyWorkDaysPage';
import { draftOf, emptySpan, JOINED_NOTE, rebaseDraft } from '../../src/renderer/features/workdays/people-workdays-messages';
import { targetOptions } from '../../src/renderer/features/workdays/people-targets';
import { draftOfProject, rebaseProjectDraft } from '../../src/renderer/features/workdays/project-days-model';
import { rebaseTeamDraft } from '../../src/renderer/features/workdays/team-rhythm-messages';
import { draftOfTeam, teamDirty } from '../../src/renderer/features/workdays/workdays-messages';
import { newsWords, WorkdaysNews } from '../../src/renderer/features/reminders/WorkdaysNews';
import { buttonTotal, totalBreakdown } from '../../src/renderer/features/reminders/reminders-model';

vi.mock('../../src/renderer/api/client', () => ({ call: vi.fn(async () => []), onAppEvent: () => () => undefined, toApiError: (e: unknown) => e }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({}) }));

const jour = (d: string) => ({ from: d, to: d, part: 'day' as const });
const personne = (name: string, ...off: string[]): WorkcalPerson => ({ name, account: null, rhythm: null, rhythms: [], off: off.map(jour), worked: [] });
const equipe = (over: Partial<WorkcalTeam> = {}): WorkcalTeam => ({ source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null, ...over });

describe('une saisie en cours, et des jours changés ailleurs', () => {
  it('une personne : les deux absences sont là, une ligne à moitié remplie aussi, un jour retiré par l’autre ne revient pas', () => {
    const lu = personne('Bo', '2031-03-10', '2031-03-11');
    const draft = { ...draftOf(lu), off: [...draftOf(lu).off, jour('2031-03-20'), { ...emptySpan(), from: '2031-04-01' }] };
    const apres = rebaseDraft(draft, lu, personne('Bo', '2031-03-11', '2031-03-12'));
    expect(apres.off.map((s) => s.from).sort()).toEqual(['2031-03-11', '2031-03-12', '2031-03-20', '2031-04-01']);
    // Rien de commencé : la page montre simplement ce qui est enregistré.
    expect(rebaseDraft(draftOf(lu), lu, personne('Bo', '2031-05-02'))).toEqual(draftOf(personne('Bo', '2031-05-02')));
  });
  it('l’équipe : une fermeture saisie ici et une autre ajoutée ailleurs', () => {
    const lu = equipe({ closed: [jour('2031-05-02')] });
    const draft = { ...draftOfTeam(lu), closed: [jour('2031-05-02'), jour('2031-05-09')] };
    const now = equipe({ closed: [jour('2031-05-02'), jour('2031-08-14')], alsaceMoselle: true });
    const apres = rebaseTeamDraft(draft, lu, now);
    expect(apres.closed.map((s) => s.from).sort()).toEqual(['2031-05-02', '2031-05-09', '2031-08-14']);
    expect(apres.alsaceMoselle).toBe(true);
    expect(teamDirty(rebaseTeamDraft(draftOfTeam(lu), lu, now), now)).toBe(false);
  });
  it('un projet : de même, réglage par réglage', () => {
    const lu = { ...NO_PROJECT_DAYS, closed: [jour('2031-05-02')] };
    const draft = { ...draftOfProject(lu), openOnHolidays: true };
    const apres = rebaseProjectDraft(draft, lu, { ...lu, closed: [], openOnClosures: true });
    expect(apres).toMatchObject({ closed: [], openOnClosures: true, openOnHolidays: true });
  });
});

describe('page « Jours de travail »', () => {
  const state: WorkcalState = { team: equipe(), people: [personne('Ana'), personne('Bo', '2031-03-10')], self: { name: 'Ana' }, project: null, withdrawn: [], holidaysConfirmed: true } as never;
  const [moi, bo] = [targetOptions(state.self, state.people)[0]!.value, targetOptions(state.self, state.people)[1]!.value];
  const inTeam: WorkcalInTeam = { news: [], to: '', last: [{ name: 'Bo', by: 'Dan', at: '2031-01-05T10:00:00.000Z', late: false }] as never, mayWriteOthers: false, admins: ['Dan'] };
  const page = (over: Partial<MyWorkDaysViewProps>) =>
    renderToStaticMarkup(createElement(MyWorkDaysView, { view: { state, calendarOf: () => { throw new Error('non lu'); } }, picked: moi, otherName: '', draft: draftOf(state.people[0]), busy: false, error: null, problem: null, saved: false, onPick: () => undefined, onOtherName: () => undefined, onDraft: () => undefined, onSave: () => undefined, onRestore: () => undefined, ...over }));

  it('les siens se notent ; ceux d’un autre se lisent, et la page dit à qui demander', () => {
    expect(page({ inTeam })).not.toContain('workdays-theirs');
    const autre = page({ inTeam, picked: bo, draft: draftOf(state.people[1]) });
    expect(autre).toContain('workdays-theirs');
    expect(autre).toContain('Dan');
    expect(page({ inTeam: { ...inTeam, mayWriteOthers: true }, picked: bo, draft: draftOf(state.people[1]) })).not.toContain('workdays-theirs');
    // Sans équipe, rien n'est limité.
    expect(page({ picked: bo, draft: draftOf(state.people[1]) })).not.toContain('workdays-theirs');
  });
  it('des jours réunis pendant la saisie se disent', () => {
    expect(page({ joined: true })).toContain(JOINED_NOTE.replace(/’/g, '’'));
    expect(page({})).not.toContain('workdays-joined');
  });
});

describe('avis dans « Rappels »', () => {
  const lecture = (news: WorkcalInTeam['news']) => ({ data: { news, to: 'x', last: [], mayWriteOthers: false, admins: [] }, error: null, loading: false, failed: false, reload: () => undefined }) as never;
  it('dit qui, et quoi ; rien quand il n’y a rien', () => {
    const texte = renderToStaticMarkup(createElement(WorkdaysNews, { read: lecture([{ by: 'Dan', at: '2031-01-05T10:00:00.000Z', late: false, added: ['absence du 10/03/2031'], removed: ['absence du 11/03/2031'] }]), onOpen: () => undefined }));
    expect(texte).toContain('Ajouté : absence du 10/03/2031. Retiré : absence du 11/03/2031.');
    expect(texte).toContain('Par Dan');
    expect(renderToStaticMarkup(createElement(WorkdaysNews, { read: lecture([]), onOpen: () => undefined }))).toBe('');
    expect(newsWords('Ajouté', ['1', '2', '3', '4', '5', '6', '7'])).toBe('Ajouté : 1, 2, 3, 4, 5 et 2 de plus.');
  });
  it('compte dans le nombre du bouton, et le détail le dit', () => {
    const vides = { groups: [], counts: {}, total: 0 } as unknown as Reminders;
    expect(buttonTotal(vides, 0, 0, 0, 0, 0, 0, 1)).toBe(1);
    expect(totalBreakdown(vides, 0, 0, false, 0, 0, 0, 0, 0, 1)).toContain('avis sur vos jours de travail');
  });
});
