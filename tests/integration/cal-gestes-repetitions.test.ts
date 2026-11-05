/**
 * CAL-f (UC-16, UC-37 ; D-136 Q3, Q4 (a) ; D-164) — cartes qui se répètent, contre le vrai module : l'échéance « N jours après » compte des jours de
 * travail, **la cadence reste en dates du calendrier**. Preuve voulue par le lancement : aucune carte créée deux fois ni manquée quand le calendrier
 * de l'équipe change entre deux ouvertures ; compte limité (qui ne lit pas les jours de la personne responsable) : la carte est créée sans échéance et la
 * phrase le dit. Horloge du poste injectée et réglable (2026-11-18), dates écrites en dur, calendrier de l'équipe posé par `workcal.setTeam`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { DUE_DAYS_UNREAD, type DueDaysOf } from '../../src/core/domain/automation-steps';
import { createMissed, planOpenings, runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { linesOf } from '../../src/renderer/features/projects/views/use-open-repeats';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/use-automations';
import { context, setup, VIEW } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
let now = new Date('2026-11-18T10:00:00.000Z');

async function world(fields: Record<string, unknown> = {}) {
  now = new Date('2026-11-18T10:00:00.000Z');
  const w = await setup(1, () => now);
  env = w.env;
  const tpl = await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point hebdo', fields, labelNames: [], entries: [] });
  const st = await w.app.call('automation.saveRepeat', { projectId: w.projectId, viewKey: VIEW, templateId: tpl.id, column: w.doing, unit: 'week', every: 1, firstOn: '2026-11-02', dueOffset: 3 });
  const closed = (ranges: [string, string][]) =>
    w.app.call('workcal.setTeam', { rhythm: null, closed: ranges.map(([from, to]) => ({ from, to, part: 'day' as const })), worked: [], alsaceMoselle: false, holidaysOff: [] });
  return { ...w, tpl, repeatId: st.cardRepeats[0]!.id, closed };
}
type World = Awaited<ReturnType<typeof world>>;

/** Ce que fait l'écran : les jours lus du vrai module, puis le tour d'ouverture. */
async function daysOf(w: World, today: string, over: { readsPeople?: boolean; me?: string; people?: boolean } = {}): Promise<DueDaysOf> {
  const state = await w.app.call('workcal.get');
  const calendars = calendarsOf(state);
  return dueDaysFrom({ calendars: over.people === false ? { ...calendars, people: [] } : calendars, readsPeople: over.readsPeople ?? true, me: over.me ?? 'Moi' }, today);
}
async function open(w: World, today: string, dueDays?: DueDaysOf) {
  now = new Date(`${today}T10:00:00.000Z`);
  const ctx = await context(w.app, w.projectId);
  if (dueDays) ctx.dueDays = dueDays;
  else delete ctx.dueDays; // le montage de T11 lit les jours de départ : ici, aucun jour lu
  const st = await w.app.call('automation.list', { projectId: w.projectId });
  return { ctx, st, out: await runOpening((m, p) => (w.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p), { ctx, repeats: st.cardRepeats, today, station: 'poste-essai', rights: RIGHTS }) };
}
const cards = async (w: World) => (await w.app.call('items.list', { projectId: w.projectId })).filter((i) => i.title === 'Point hebdo');
const runDates = (w: World) => w.app.requireSession().db.all<{ occurrence_on: string }>("SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' ORDER BY occurrence_on").map((r) => r.occurrence_on);

describe('CAL-f — le calendrier change entre deux ouvertures', () => {
  it('aucune carte n’est créée deux fois ni manquée : la cadence reste en dates du calendrier, seule l’échéance suit les jours de travail', async () => {
    const w = await world();
    // 1re ouverture, mercredi 18 : jours de départ (lundi à vendredi). Lundi 16 + 3 jours de travail = jeudi 19.
    const first = await open(w, '2026-11-18', await daysOf(w, '2026-11-18'));
    expect(first.out.created).toHaveLength(1);
    expect(first.out.created[0]).toMatchObject({ date: '2026-11-16', due: '2026-11-19', incomplete: null, dueDays: { origin: 'jours de l’équipe', nonWorkday: false } });
    expect(first.out.missed[0]!.dates).toEqual(['2026-11-02', '2026-11-09']);
    // Le calendrier change : jeudi 19 et vendredi 20 fermés, puis la semaine suivante aussi (jeudi 26).
    await w.closed([['2026-11-19', '2026-11-20'], ['2026-11-26', '2026-11-26']]);
    // Rouverte le même jour : la date 16 est faite, aucune seconde carte, aucune autre date n'apparaît.
    const again = await open(w, '2026-11-18', await daysOf(w, '2026-11-18'));
    expect(again.out.created).toEqual([]);
    expect(await cards(w)).toHaveLength(1);
    // Lundi 23 : la date 23 est créée (la cadence ne regarde pas les fermetures), échéance : mardi 24, mercredi 25, (jeudi 26 fermé) vendredi 27.
    const next = await open(w, '2026-11-23', await daysOf(w, '2026-11-23'));
    expect(next.out.created).toHaveLength(1);
    expect(next.out.created[0]).toMatchObject({ date: '2026-11-23', due: '2026-11-27', incomplete: null });
    expect(next.out.missed).toEqual([]); // aucune date manquée : 16 est faite, 23 vient d'être créée
    expect(runDates(w)).toEqual(['2026-11-16', '2026-11-23']); // une exécution par date, jamais deux
    expect(await cards(w)).toHaveLength(2);
  }, 300_000);

  it('une date de répétition qui tombe un jour fermé est créée quand même, et l’échéance se compte à partir d’elle', async () => {
    const w = await world();
    await w.closed([['2026-11-16', '2026-11-16']]); // lundi 16 fermé : la répétition y tombe
    const r = await open(w, '2026-11-18', await daysOf(w, '2026-11-18'));
    expect(r.out.created[0]).toMatchObject({ date: '2026-11-16', due: '2026-11-19' }); // mardi 17, mercredi 18, jeudi 19
  }, 300_000);

  it('la cadence ne dépend pas du calendrier : mêmes dates à créer et manquées avec trois calendriers', async () => {
    const w = await world();
    const ctx = await context(w.app, w.projectId);
    const repeats = (await w.app.call('automation.list', { projectId: w.projectId })).cardRepeats;
    const a = planOpenings(ctx, repeats, '2026-11-25');
    await w.closed([['2026-11-02', '2026-12-31']]);
    const b = planOpenings(ctx, repeats, '2026-11-25');
    await w.app.call('workcal.setTeam', { rhythm: { weeks: [[{ day: 6, part: 'day' }]], anchor: null }, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const c = planOpenings(ctx, repeats, '2026-11-25');
    const key = (p: ReturnType<typeof planOpenings>) => JSON.stringify(p.map((x) => [x.due, x.missed, x.older]));
    expect(key(b)).toBe(key(a));
    expect(key(c)).toBe(key(a));
    expect(a[0]!.due).toBe('2026-11-23');
  }, 300_000);

  it('« Créer aussi les cartes manquées » : chaque date manquée a son échéance en jours de travail', async () => {
    const w = await world();
    const days = await daysOf(w, '2026-11-18');
    const { ctx, st, out } = await open(w, '2026-11-18', days);
    const made = await createMissed((m, p) => (w.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p), { ctx, repeats: st.cardRepeats, today: '2026-11-18', station: 'poste-essai', rights: RIGHTS, missed: out.missed });
    expect(made.created.map((c) => [c.date, c.due])).toEqual([
      ['2026-11-02', '2026-11-05'], // lundi 2 + 3
      ['2026-11-09', '2026-11-13'], // lundi 9 + 3 : mardi 10, (mercredi 11 férié) jeudi 12, vendredi 13
    ]);
    expect(runDates(w)).toEqual(['2026-11-02', '2026-11-09', '2026-11-16']);
  }, 300_000);
});

describe('CAL-f — compte qui ne lit pas les jours de la personne responsable', () => {
  it('modèle au nom de Paul, compte limité : la carte est créée sans échéance, la phrase le dit, aucune exception', async () => {
    const w = await world({ responsable: 'Paul' });
    const days = await daysOf(w, '2026-11-18', { readsPeople: false, people: false, me: 'Moi' });
    const { out } = await open(w, '2026-11-18', days);
    expect(out.created).toHaveLength(1);
    const made = out.created[0]!;
    expect(made.due).toBeNull();
    expect(made.incomplete).toBe('l’échéance n’est pas posée (les jours de travail de Paul ne se lisent pas depuis ce compte)');
    const item = await w.app.call('items.get', { id: made.item.id });
    expect(item.fields.echeance ?? null).toBeNull();
    expect(item.fields.responsable).toBe('Paul'); // le reste de la carte est fait
    const lines = linesOf(out, () => '');
    expect(lines.some((l) => l.includes('« Point hebdo »') && l.includes('les jours de travail de Paul ne se lisent pas depuis ce compte'))).toBe(true);
    expect(runDates(w)).toEqual(['2026-11-16']); // l'occurrence est prise : pas de seconde carte plus tard
    const later = await open(w, '2026-11-18', days);
    expect(later.out.created).toEqual([]);
    expect(await cards(w)).toHaveLength(1);
  }, 300_000);

  it('le même compte limité, modèle sans responsable : les jours de l’équipe suffisent, l’échéance est posée', async () => {
    const w = await world();
    const { out } = await open(w, '2026-11-18', await daysOf(w, '2026-11-18', { readsPeople: false, people: false }));
    expect(out.created[0]).toMatchObject({ due: '2026-11-19', incomplete: null });
  }, 300_000);

  it('jours non lus du tout (aucun calendrier passé) : carte créée sans échéance, phrase « jours de travail … lus »', async () => {
    const w = await world();
    const { out } = await open(w, '2026-11-18');
    expect(out.created).toHaveLength(1);
    expect(out.created[0]).toMatchObject({ due: null, incomplete: `l’échéance n’est pas posée (${DUE_DAYS_UNREAD})` });
  }, 300_000);
});

describe('CAL-f — bouton « échéance dans N jours » contre le vrai module', () => {
  const callAny = (w: World) => (m: string, p: unknown) => (w.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  async function press(w: World, steps: unknown[], pressedId: string, today: string, dueDays?: DueDaysOf) {
    const { readButtonContext, runButton } = await import('../../src/renderer/features/projects/views/automation-run');
    const { ALL, READ, defOf } = await import('./t11-exec-montage');
    const { newId } = await import('../../src/core/domain/ids');
    const spec = { target: { kind: 'card' }, steps } as never;
    const btn = (await w.app.call('automation.saveButton', { projectId: w.projectId, viewKey: VIEW, scope: 'card', title: `Bouton ${newId().slice(0, 6)}`, spec })).buttons.at(-1)!;
    const ctx = await readButtonContext(callAny(w), { projectId: w.projectId, viewKey: VIEW, def: await defOf(w.app, w.projectId), me: 'Moi', read: READ, ...(dueDays ? { dueDays } : {}) });
    now = new Date(`${today}T10:00:00.000Z`);
    return runButton(callAny(w), ctx, { buttonId: btn.id, scope: 'card', spec, pressedId, today, station: 'poste-essai', pressId: newId(), rights: ALL });
  }

  it('jours de la personne responsable : l’absence de Paul est comptée, l’origine des jours est dite', async () => {
    const w = await world();
    await w.app.call('workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: '2026-11-19', to: '2026-11-19', part: 'day' }], worked: [] });
    const card = w.items[0]!;
    await w.app.call('items.update', { id: card.id, rev: (await w.app.call('items.get', { id: card.id })).rev, fields: { responsable: 'Paul' } });
    const r = await press(w, [{ kind: 'due', days: 2 }], card.id, '2026-11-18', await daysOf(w, '2026-11-18'));
    expect(r.failures).toEqual([]);
    expect((await w.app.call('items.get', { id: card.id })).fields.echeance).toBe('2026-11-23'); // jeudi 19 absent : vendredi 20, lundi 23
    expect(r.notes).toEqual(['Échéance comptée avec les jours de Paul.']);
  }, 300_000);

  it('N = 0 un samedi : la date est posée telle quelle et « tombe un jour non travaillé » est dit', async () => {
    const w = await world();
    const card = w.items[0]!;
    const r = await press(w, [{ kind: 'due', days: 0 }], card.id, '2026-11-21', await daysOf(w, '2026-11-21'));
    expect((await w.app.call('items.get', { id: card.id })).fields.echeance).toBe('2026-11-21');
    expect(r.notes).toEqual(['Échéance comptée avec les jours de l’équipe.', `${card.ref} : l’échéance du 21/11/2026 tombe un jour non travaillé.`]);
  }, 300_000);

  it('jours non lus : l’échéance n’est pas posée, les autres gestes se font, le bouton ne lève rien, la phrase le dit', async () => {
    const w = await world();
    const card = w.items[0]!;
    const r = await press(w, [{ kind: 'done', done: true }, { kind: 'due', days: 3 }], card.id, '2026-11-18');
    expect(r.failures).toEqual([]);
    expect(r.touched).toBe(1);
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done.map((d) => d.itemId)).toContain(card.id);
    expect((await w.app.call('items.get', { id: card.id })).fields.echeance ?? null).toBeNull();
    expect(r.notes).toEqual([`${card.ref} : échéance non posée (${DUE_DAYS_UNREAD}).`]);
  }, 300_000);

  it('compte limité, carte de Paul : échéance non posée, raison dite ; la carte d’un compte sans responsable prend les jours de l’équipe', async () => {
    const w = await world();
    const [a, b] = [w.items[0]!, (await w.app.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Carte 2', fields: { responsable: 'Paul' } }))!];
    const days = await daysOf(w, '2026-11-18', { readsPeople: false, people: false });
    const ra = await press(w, [{ kind: 'due', days: 1 }], a.id, '2026-11-18', days);
    expect((await w.app.call('items.get', { id: a.id })).fields.echeance).toBe('2026-11-19');
    expect(ra.notes).toEqual(['Échéance comptée avec les jours de l’équipe.']);
    const rb = await press(w, [{ kind: 'due', days: 1 }], b.id, '2026-11-18', days);
    expect((await w.app.call('items.get', { id: b.id })).fields.echeance ?? null).toBeNull();
    // L'échéance est le seul geste : rien n'est écrit, aucune exécution, la raison est dite.
    expect(rb.started).toBe(false);
    expect(rb.refusal).toBe('Rien à faire : échéance non posée : les jours de travail de Paul ne se lisent pas depuis ce compte.');
  }, 300_000);
});
