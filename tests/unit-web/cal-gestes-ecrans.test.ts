/**
 * CAL-f (UC-16, UC-15 ; D-136 Q1, Q4 (a) ; D-164) — côté écran : le choix des jours (`dueDaysFrom`), ce que les phrases disent (origine des jours,
 * « tombe un jour non travaillé », échéance non posée et sa raison) à chacun des quatre endroits (aperçu, message après l'appui, bandeau d'ouverture,
 * ligne de la carte neuve), les mots (« jours de travail ») et la phrase de transition. Le comportement réel est prouvé par
 * `tests/e2e/cal-gestes-jours.spec.ts` et `tests/integration/cal-gestes-repetitions.test.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import type { WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { DUE_DAYS_UNREAD, STEP_KINDS } from '../../src/core/domain/automation-steps';
import { REPEAT_OFFSET_MESSAGE } from '../../src/core/domain/automation-repeat';
import * as M from '../../src/renderer/features/projects/views/automation-messages';
import * as R from '../../src/renderer/features/projects/views/automation-repeat-messages';
import * as OpenRepeats from '../../src/renderer/features/projects/views/use-open-repeats';
import { linesOf } from '../../src/renderer/features/projects/views/use-open-repeats';
import { loadDueDays } from '../../src/renderer/features/projects/views/use-automations';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { TEAM_PHRASE } from '../../src/renderer/features/workdays/workdays-messages';
import { ONLY_RECORDED_NOTE } from '../../src/renderer/features/workdays/people-workdays-messages';

// Lecture des jours (relance 1, point b) : le droit et les calendriers sont simulés, le reste est le vrai module.
const decisions = vi.hoisted(() => ({ get: 'yes' as string, people: 'yes' as string, readFails: false, calendars: null as unknown }));
vi.mock('../../src/renderer/components/permissions', () => ({
  decisionFor: async (method: string) => ({ permission: method === 'workcal.get' ? decisions.get : decisions.people, account: null }),
}));
vi.mock('../../src/renderer/api/workcal', () => ({
  loadCalendarsFor: async () => {
    if (decisions.readFails) throw new Error('lecture en échec');
    return decisions.calendars;
  },
}));

const TODAY = '2026-08-05'; // mercredi
const off = (from: string, to: string = from) => [{ from, to, part: 'day' as const }];
const person = (name: string, account: string | null, over: Record<string, unknown> = {}) => ({ name, account, rhythm: null, off: [], worked: [], ...over });
const calendars = (people: ReturnType<typeof person>[], team: WorkcalCalendars['team'] = null): WorkcalCalendars => ({ team, people, project: null }) as never;

describe('CAL-f — choix des jours d’une carte (Q1 : la personne, sinon l’équipe ; PD-4 : jamais deviner)', () => {
  const full = (people: ReturnType<typeof person>[], team: WorkcalCalendars['team'] = null) => dueDaysFrom({ calendars: calendars(people, team), readsPeople: true, me: 'Camille' }, TODAY);
  it('compte qui lit tout l’espace : les jours de la personne nommée, sinon ceux de l’équipe, l’origine dite', () => {
    const days = full([person('Paul', null, { off: off('2026-08-06') })]);
    const paul = days('Paul');
    expect(paul.ok && paul.origin).toBe('jours de Paul');
    expect(paul.ok && paul.calendar.weeks.length).toBeGreaterThan(0);
    for (const who of [null, '', '  ', 'Léa']) {
      const r = days(who);
      expect(r.ok && r.origin, String(who)).toBe('lundi à vendredi hors fériés, jours de départ');
    }
  });
  it('le nom se compare comme partout (espaces de bord retirés) ; la personne à compte l’emporte', () => {
    const r = full([person('Paul', null)])(' Paul ');
    expect(r.ok && r.origin).toBe('jours de Paul');
  });
  it('compte limité (ne lit pas workcal.people) : ses propres jours et ceux de l’équipe ; la carte d’une autre personne : jours non lus', () => {
    const days = dueDaysFrom({ calendars: calendars([person('Camille', 'a1')]), readsPeople: false, me: 'Camille' }, TODAY);
    const own = days('Camille');
    expect(own.ok && own.origin).toBe('jours de Camille');
    const team = days(null);
    expect(team.ok && team.origin).toBe('lundi à vendredi hors fériés, jours de départ');
    expect(days('Paul')).toEqual({ ok: false, why: 'les jours de travail de Paul ne se lisent pas depuis ce compte' });
  });
  it('compte limité sans jours notés pour lui-même : ses jours sont ceux de l’équipe (il se lit lui-même), pas « non lus »', () => {
    const days = dueDaysFrom({ calendars: calendars([]), readsPeople: false, me: 'Camille' }, TODAY);
    const r = days('Camille');
    expect(r.ok && r.origin).toBe('lundi à vendredi hors fériés, jours de départ');
    expect(days('Paul').ok).toBe(false);
  });
  it('jours non lus (refus, échec) : rien n’est deviné, aucune exception', () => {
    const days = dueDaysFrom(null, TODAY);
    for (const who of [null, 'Paul']) expect(days(who)).toEqual({ ok: false, why: DUE_DAYS_UNREAD });
  });
  it('fermetures de l’équipe : comptées pour tous, la personne gardant son rythme', () => {
    const team = { source: 'team', rhythm: null, closed: off('2026-08-06', '2026-08-07'), worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null } as never;
    const r = full([person('Paul', null)], team)('Paul');
    expect(r.ok && r.calendar.closed.length).toBeGreaterThan(0);
  });
});

describe('CAL-f — où l’écran dit l’origine des jours, « tombe un jour non travaillé » et l’échéance non posée', () => {
  const result = (over: Record<string, unknown> = {}) => ({ started: true, run: null, status: 'done', effects: { cards: [] }, failures: [], refusal: null, touched: 1, created: 0, ...over }) as never;
  it('message après l’appui : les phrases du geste suivent le bilan', () => {
    const text = M.runDone('Dans trois jours', result({ notes: ['Échéance comptée avec les jours de Paul.', 'Le 2026-08-08 tombe un jour non travaillé.'] }));
    expect(text).toBe('Dans trois jours : 1 carte modifiée. Échéance comptée avec les jours de Paul. Le 2026-08-08 tombe un jour non travaillé.');
    expect(M.runDone('Dans trois jours', result())).toBe('Dans trois jours : 1 carte modifiée.');
    expect(M.runDone('B', result({ notes: ['C-1 : échéance non posée (les jours de travail n’ont pas pu être lus).'] }))).toContain('échéance non posée');
  });
  it('bandeau d’ouverture : l’origine des jours de l’échéance posée, « tombe un jour non travaillé », et la carte créée sans échéance', () => {
    const item = (title: string) => ({ title }) as never;
    const base = { repeatId: 'r', run: null, incomplete: null };
    const lines = linesOf(
      {
        created: [
          { ...base, date: '2026-08-05', item: item('Point'), due: '2026-08-10', dueDays: { origin: 'jours de Paul', nonWorkday: false } },
          { ...base, date: '2026-08-08', item: item('Bilan'), due: '2026-08-08', dueDays: { origin: 'jours de l’équipe', nonWorkday: true } },
          { ...base, date: '2026-08-12', item: item('Revue'), due: null, incomplete: `l’échéance n’est pas posée (${DUE_DAYS_UNREAD})` },
        ],
        missed: [], notApplicable: [], over: 0, failures: [], stopped: false,
      },
      () => '',
    );
    expect(lines).toContain('L’échéance de « Point » est le 10/08/2026 (jours de Paul).');
    expect(lines).toContain('L’échéance de « Bilan » est le 08/08/2026 (jours de l’équipe) : elle tombe un jour non travaillé.');
    expect(lines.some((l) => l.includes('« Revue »') && l.includes('l’échéance n’est pas posée') && l.includes(DUE_DAYS_UNREAD))).toBe(true);
  });
});

describe('CAL-f — les mots (jours de travail) et la phrase de transition', () => {
  it('les libellés disent « jours de travail », bornes inchangées', () => {
    expect(M.STEP_DAYS).toBe('Nombre de jours de travail (0 à 365)');
    expect(M.STEP_NAMES.due).toBe('Mettre l’échéance à « dans N jours de travail »');
    expect(Object.keys(M.STEP_NAMES).sort()).toEqual([...STEP_KINDS].sort());
    expect(R.REPEAT_DUE_AFTER).toBe('jours de travail après');
    expect(R.dueText(3)).toBe('Échéance de la carte créée : 3 jours de travail après');
    expect(R.dueText(0)).toContain('le jour même');
    expect(R.dueText(1)).toBe('Échéance de la carte créée : 1 jour de travail après');
    expect(REPEAT_OFFSET_MESSAGE).toBe('L’échéance de la carte créée va de 0 à 365 jours de travail après la date, ou aucune.');
  });
  it('la fenêtre des répétitions dit la cadence en jours de travail, ce qui reste en jours du calendrier, et que l’échéance « N jours après » compte les jours de travail (CAL-l)', () => {
    expect(R.REPEATS_HELP).toContain('« tous les N jours, semaines ou mois » reste en jours du calendrier.');
    expect(R.REPEATS_HELP).toContain('L’échéance « N jours après » compte les jours de travail.');
    expect(R.REPEATS_HELP).not.toContain('Les dates des répétitions restent comptées en jours du calendrier');
  });
  it('les écrans des jours de travail ajoutent les boutons d’échéance', () => {
    // CAL-l (D-183 (1), D-184 QL-3) : les répétitions « tous les N jours de travail » comptent ces jours ; les autres (dont les existantes, tant qu'on ne change pas leur façon de compter) restent en jours du calendrier.
    expect(TEAM_PHRASE).toBe(
      'Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.',
    );
    expect(ONLY_RECORDED_NOTE).toContain('seules les règles d’échéance du tableau comptent ces jours, avec les rappels du projet, les rappels du tableau, les messages, les boutons d’échéance et les répétitions « tous les N jours de travail » (pour les cartes et les éléments dont vous êtes le responsable)');
    // CAL-h, à l'intégration : le planning compte ces jours (les barres dont la personne est responsable).
    expect(ONLY_RECORDED_NOTE).toContain('la charge (dont vous êtes la ressource) et le planning (les barres dont vous êtes le responsable)');
    expect(ONLY_RECORDED_NOTE).not.toContain('le planning et les autres alertes ne les utilisent pas encore');
    // CAL-j, Demande J2 : plus aucun lot prévu (seule F2 reste ouverte) ; l'échéance d'un prêt ne compte jamais les jours d'une personne (Q1 (1)) : elle n'est pas citée.
    expect(ONLY_RECORDED_NOTE).not.toContain('Les prochaines livraisons');
    expect(ONLY_RECORDED_NOTE).toContain('les autres alertes ne les utilisent pas, et les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois » restent comptées en jours du calendrier.');
    expect(ONLY_RECORDED_NOTE).not.toContain('en attendant une décision');
    expect(ONLY_RECORDED_NOTE).not.toMatch(/prêt/);
  });
});

describe('CAL-f relance 1 — constat 1 : « Créer aussi les cartes manquées » dit autant que le bandeau d’ouverture', () => {
  const item = (title: string) => ({ title }) as never;
  const base = { repeatId: 'r', run: null, incomplete: null };
  const made = [
    { ...base, date: '2026-08-03', item: item('Point'), due: '2026-08-06', dueDays: { origin: 'jours de Paul', nonWorkday: false } },
    { ...base, date: '2026-08-08', item: item('Bilan'), due: '2026-08-08', dueDays: { origin: 'jours de l’équipe', nonWorkday: true } },
    { ...base, date: '2026-08-10', item: item('Revue'), due: null, incomplete: 'l’échéance n’est pas posée (les jours de travail de Paul ne se lisent pas depuis ce compte)' },
  ];
  it('createdDetails : l’origine des jours, « tombe un jour non travaillé », puis l’échéance non posée et sa raison', () => {
    const create = (OpenRepeats as unknown as { createdDetails?: (c: unknown[]) => string[] }).createdDetails;
    expect(typeof create).toBe('function');
    const lines = create!(made);
    expect(lines).toEqual([
      'L’échéance de « Point » est le 06/08/2026 (jours de Paul).',
      'L’échéance de « Bilan » est le 08/08/2026 (jours de l’équipe) : elle tombe un jour non travaillé.',
      'La carte « Revue » a été créée mais incomplète : l’échéance n’est pas posée (les jours de travail de Paul ne se lisent pas depuis ce compte)',
    ]);
  });
  it('le bandeau d’ouverture (linesOf) emploie la même fonction : mêmes lignes derrière la phrase des cartes créées', () => {
    const create = (OpenRepeats as unknown as { createdDetails?: (c: unknown[]) => string[] }).createdDetails;
    const out = linesOf({ created: made as never, missed: [], notApplicable: [], over: 0, failures: [], stopped: false }, () => '');
    expect(out.slice(1, 4)).toEqual(create!(made));
  });
  it('« Créer aussi les cartes manquées » : la phrase des cartes manquées, puis les mêmes détails', () => {
    const lines = (OpenRepeats as unknown as { missedLinesOf?: (o: unknown) => string[] }).missedLinesOf;
    expect(typeof lines).toBe('function');
    const out = lines!({ created: made, missed: [], notApplicable: [], over: 0, failures: [], stopped: false });
    expect(out[0]).toBe('3 cartes manquées ont été créées : Point, Bilan, Revue.');
    expect(out).toContain('L’échéance de « Bilan » est le 08/08/2026 (jours de l’équipe) : elle tombe un jour non travaillé.');
    expect(out.some((l) => l.includes('« Revue »') && l.includes('incomplète') && l.includes('Paul'))).toBe(true);
    expect(out.some((l) => l.includes('« Point »') && l.includes('(jours de Paul)'))).toBe(true);
  });
});

describe('CAL-f relance 1 — point (b) : lecture des jours de travail (`loadDueDays`) avec un client simulé', () => {
  const read = (over: { get?: string; people?: string; readFails?: boolean } = {}) => {
    decisions.get = over.get ?? 'yes';
    decisions.people = over.people ?? 'yes';
    decisions.readFails = over.readFails ?? false;
    // Un compte qui ne lit pas `workcal.people` ne reçoit que sa propre ligne (D-136 Q2) : ici aucune, Paul n'est pas dans ce qu'il lit.
    decisions.calendars = calendars(over.people === 'no' ? [] : [person('Paul', null, { off: off('2026-08-06') })]);
    return loadDueDays('Camille', TODAY);
  };
  it('décision « workcal.people » = non : les jours de Paul ne se lisent pas depuis ce compte, ceux de l’équipe oui', async () => {
    const days = await read({ people: 'no' });
    expect(days('Paul')).toEqual({ ok: false, why: 'les jours de travail de Paul ne se lisent pas depuis ce compte' });
    const team = days(null);
    expect(team.ok && team.origin).toBe('lundi à vendredi hors fériés, jours de départ');
  });
  it('décision « workcal.people » = oui : les jours de Paul', async () => {
    const paul = (await read({ people: 'yes' }))('Paul');
    expect(paul.ok && paul.origin).toBe('jours de Paul');
  });
  it('lecture en échec ou droit de lire refusé : jours non lus, aucune exception', async () => {
    expect((await read({ readFails: true }))('Paul')).toEqual({ ok: false, why: DUE_DAYS_UNREAD });
    expect((await read({ get: 'no' }))(null)).toEqual({ ok: false, why: DUE_DAYS_UNREAD });
  });
});
