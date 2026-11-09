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
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { context, setup, VIEW } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
let now = new Date('2026-11-18T10:00:00.000Z');

async function world(fields: Record<string, string> = {}) {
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
    expect(first.out.created[0]).toMatchObject({ date: '2026-11-16', due: '2026-11-19', incomplete: null, dueDays: { origin: 'lundi à vendredi hors fériés, jours de départ', nonWorkday: false } });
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
    expect(r.notes).toEqual(['Échéance comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).', `${card.ref} : l’échéance du 21/11/2026 tombe un jour non travaillé.`]);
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
    expect(ra.notes).toEqual(['Échéance comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).']);
    const rb = await press(w, [{ kind: 'due', days: 1 }], b.id, '2026-11-18', days);
    expect((await w.app.call('items.get', { id: b.id })).fields.echeance ?? null).toBeNull();
    // L'échéance est le seul geste : rien n'est écrit, aucune exécution, la raison est dite.
    expect(rb.started).toBe(false);
    expect(rb.refusal).toBe('Rien à faire : échéance non posée : les jours de travail de Paul ne se lisent pas depuis ce compte.');
  }, 300_000);
});

/* ------------------------------------------------------------------------------------------------ Relance 1 (D-166) */

describe('CAL-f relance 1 — point (a) : « responsable puis échéance » à l’exécution, contre le vrai module', () => {
  const callAny = (w: World) => (m: string, p: unknown) => (w.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  async function pressSpec(w: World, scope: 'card' | 'board', spec: unknown, pressedId: string | null, today: string, dueDays: DueDaysOf) {
    const { readButtonContext, runButton } = await import('../../src/renderer/features/projects/views/automation-run');
    const { ALL, READ, defOf } = await import('./t11-exec-montage');
    const { newId } = await import('../../src/core/domain/ids');
    const btn = (await w.app.call('automation.saveButton', { projectId: w.projectId, viewKey: VIEW, scope, title: `Bouton ${newId().slice(0, 6)}`, spec: spec as never })).buttons.at(-1)!;
    const ctx = await readButtonContext(callAny(w), { projectId: w.projectId, viewKey: VIEW, def: await defOf(w.app, w.projectId), me: 'Moi', read: READ, dueDays });
    now = new Date(`${today}T10:00:00.000Z`);
    return runButton(callAny(w), ctx, { buttonId: btn.id, scope, spec: spec as never, pressedId, today, station: 'poste-essai', pressId: (await import('../../src/core/domain/ids')).newId(), rights: ALL });
  }
  const absentPaul = (w: World) => w.app.call('workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: '2026-11-19', to: '2026-11-19', part: 'day' }], worked: [] });

  it('carte sans responsable, Paul absent le lendemain : l’échéance se compte avec les jours de Paul, la note le dit', async () => {
    const w = await world();
    await absentPaul(w);
    const card = w.items[0]!;
    const r = await pressSpec(w, 'card', { target: { kind: 'card' }, steps: [{ kind: 'assignee', who: 'person', name: 'Paul' }, { kind: 'due', days: 2 }] }, card.id, '2026-11-18', await daysOf(w, '2026-11-18'));
    expect(r.failures).toEqual([]);
    const fresh = await w.app.call('items.get', { id: card.id });
    expect(fresh.fields.responsable).toBe('Paul');
    expect(fresh.fields.echeance).toBe('2026-11-23'); // jeudi 19 absent : vendredi 20, lundi 23 (l'équipe aurait donné vendredi 20)
    expect(r.notes).toEqual(['Échéance comptée avec les jours de Paul.']);
  }, 300_000);

  it('carte neuve au nom de Paul (modèle) : mêmes jours', async () => {
    const w = await world({ responsable: 'Paul' });
    await absentPaul(w);
    const spec = { target: { kind: 'new', template: w.tpl.id, column: w.doing }, steps: [{ kind: 'due', days: 2 }] };
    const r = await pressSpec(w, 'board', spec, null, '2026-11-18', await daysOf(w, '2026-11-18'));
    expect(r.failures).toEqual([]);
    expect(r.created).toBe(1);
    const made = (await cards(w)).find((c) => c.id !== undefined && c.fields.responsable === 'Paul' && c.fields.echeance !== undefined)!;
    expect(made.fields.echeance).toBe('2026-11-23');
    expect(r.notes).toEqual(['Échéance comptée avec les jours de Paul.']);
  }, 300_000);
});

/** Un espace avec un projet d'une autre méthode : tableau libre (`builtin.board`, rôle `date`), type sans responsable, type sans échéance ni responsable. */
async function otherWorld(kind: 'board' | 'sans-responsable' | 'sans-rien' | 'defaut-responsable') {
  const { join } = await import('node:path');
  const { testEnv } = await import('../helpers/backend');
  const e = testEnv();
  env = e;
  now = new Date('2026-11-18T10:00:00.000Z');
  const app = e.makeApp({ clock: () => now });
  await app.call('workspace.create', { directory: join(e.workspacesDir, 'ws'), name: 'Équipe' });
  let methodKey = 'builtin.board';
  let typeKey = 'carte';
  if (kind !== 'board') {
    methodKey = kind === 'sans-rien' ? 'essai.sansrien' : kind === 'defaut-responsable' ? 'essai.defresp' : 'essai.sansresp';
    typeKey = 'action';
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: methodKey, name: methodKey });
    const def = structuredClone(draft.definition) as import('../../src/core/contracts/method').MethodDefinition;
    delete (def.objectTypes[0] as { workflow?: string }).workflow;
    def.workflows = [];
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.roles = kind === 'sans-rien' ? { description: 'description' } : { due: 'echeance', description: 'description' };
    // Un champ « Responsable » dont la valeur par défaut est Paul : toute carte neuve du type est au nom de Paul, sans que le modèle le dise.
    if (kind === 'defaut-responsable') {
      action.fields.push({ key: 'responsable', label: 'Responsable', type: 'person', defaultValue: 'Paul' } as never);
      action.roles = { ...action.roles, assignee: 'responsable' };
    }
    // Une vue calendrier ou planning exige un rôle date ou échéance : sans aucun des deux, la méthode n'en a pas.
    if (kind === 'sans-rien') def.views = def.views.filter((v) => v.kind !== 'calendar' && v.kind !== 'timeline');
    await app.call('methods.updateDraft', { key: methodKey, version: draft.version, definition: def });
    await app.call('methods.publish', { key: methodKey, version: draft.version });
  }
  const project = await app.call('projects.create', { name: 'Autre', methodKey });
  const [col] = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  const cardItem = (await app.call('items.create', { projectId: project.id, typeKey, title: 'Carte 1', fields: {} }))!;
  return { app, projectId: project.id, col: col!.id, typeKey, card: cardItem };
}
type Other = Awaited<ReturnType<typeof otherWorld>>;

async function pressOther(o: Other, scope: 'card' | 'board', spec: unknown, pressedId: string | null, today = '2026-11-18', people: Record<string, string[]> = {}) {
  const { readButtonContext, runButton, previewOf, dueDaysFrom: from } = await import('../../src/renderer/features/projects/views/automation-run');
  const { ALL, READ, defOf, callOf } = await import('./t11-exec-montage');
  const { newId } = await import('../../src/core/domain/ids');
  const { calendarsOf } = await import('../../src/core/domain/workcal-resolve');
  for (const [name, off] of Object.entries(people)) await o.app.call('workcal.setPerson', { account: null, name, rhythms: [], off: off.map((d) => ({ from: d, to: d, part: 'day' as const })), worked: [] });
  const dueDays = from({ calendars: calendarsOf(await o.app.call('workcal.get')), readsPeople: true, me: 'Moi' }, today);
  const btn = (await o.app.call('automation.saveButton', { projectId: o.projectId, viewKey: VIEW, scope, title: `B ${newId().slice(0, 6)}`, spec: spec as never })).buttons.at(-1)!;
  const ctx = await readButtonContext(callOf(o.app), { projectId: o.projectId, viewKey: VIEW, def: await defOf(o.app, o.projectId), me: 'Moi', read: READ, dueDays });
  const preview = previewOf(ctx, spec as never, pressedId, ALL, today);
  const result = await runButton(callOf(o.app), ctx, { buttonId: btn.id, scope, spec: spec as never, pressedId, today, station: 'poste-essai', pressId: newId(), rights: ALL });
  return { preview, result, ctx };
}

describe('CAL-f relance 1 — constat 2 : « Tableau libre » (rôle `date`, pas `due`) — le bouton écrit la date de la carte', () => {
  it('bouton de colonne : l’aperçu annonce la date, l’appui l’écrit (lue par `dueKeyOf`)', async () => {
    const o = await otherWorld('board');
    const spec = { target: { kind: 'column', column: o.col, doneOnly: false }, steps: [{ kind: 'due', days: 3 }] };
    const { preview, result } = await pressOther(o, 'board', spec, null);
    expect(preview.willDo[0]!.lines).toEqual(['a pour échéance le 2026-11-23 (lundi à vendredi hors fériés, jours de départ)']);
    expect(result.failures).toEqual([]);
    expect((await o.app.call('items.get', { id: o.card.id })).fields.echeance).toBe('2026-11-23');
  }, 300_000);

  it('bouton de carte : la date de la carte déjà posée est lue (« déjà au »), jamais deux fois', async () => {
    const o = await otherWorld('board');
    await o.app.call('items.update', { id: o.card.id, rev: (await o.app.call('items.get', { id: o.card.id })).rev, fields: { echeance: '2026-11-23' } });
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'due', days: 3 }] };
    const { preview, result } = await pressOther(o, 'card', spec, o.card.id);
    expect(preview.willDo).toEqual([]);
    expect(preview.notTouched[0]!.why).toBe('échéance : déjà au 2026-11-23');
    expect(result.started).toBe(false);
  }, 300_000);

  it('carte neuve d’un modèle de « Tableau libre » : la date est écrite', async () => {
    const o = await otherWorld('board');
    const tpl = await o.app.call('board.saveTemplate', { projectId: o.projectId, typeKey: o.typeKey, title: 'Modèle', fields: {}, labelNames: [], entries: [] });
    const spec = { target: { kind: 'new', template: tpl.id, column: o.col }, steps: [{ kind: 'due', days: 2 }] };
    const { preview, result } = await pressOther(o, 'board', spec, null);
    expect(preview.willDo[0]!.lines.at(-1)).toBe('elle a pour échéance le 2026-11-20 (lundi à vendredi hors fériés, jours de départ)');
    expect(result.created).toBe(1);
    const made = (await o.app.call('items.list', { projectId: o.projectId })).find((i) => i.title === 'Modèle')!;
    expect(made.fields.echeance).toBe('2026-11-20');
  }, 300_000);
});

describe('CAL-f relance 1 — constat 2 : un type sans champ d’échéance — jamais annoncée, jamais écrite, dite', () => {
  const NO_DUE = 'ce type de carte n’a pas d’échéance';
  it('aperçu et appui d’accord : le reste du bouton se fait, la raison est dite', async () => {
    const o = await otherWorld('sans-rien');
    const spec = { target: { kind: 'column', column: o.col, doneOnly: false }, steps: [{ kind: 'done', done: true }, { kind: 'due', days: 3 }] };
    const { preview, result } = await pressOther(o, 'board', spec, null);
    expect(preview.willDo[0]!.lines).toEqual(['est cochée « Terminé »']);
    expect(preview.willDo[0]!.skippedSteps).toEqual([`échéance non posée : ${NO_DUE}`]);
    expect(result.failures).toEqual([]);
    expect(result.notes).toEqual([`${o.card.ref} : échéance non posée (${NO_DUE}).`]);
  }, 300_000);

  it('l’échéance est le seul geste : rien à faire, la raison est dite', async () => {
    const o = await otherWorld('sans-rien');
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'due', days: 3 }] };
    const { preview, result } = await pressOther(o, 'card', spec, o.card.id);
    expect(preview.notTouched[0]!.why).toBe(`échéance non posée : ${NO_DUE}`);
    expect(result.started).toBe(false);
    expect(result.refusal).toBe(`Rien à faire : échéance non posée : ${NO_DUE}.`);
  }, 300_000);
});

describe('CAL-f relance 1 — constat 3 : la raison perdue (autre geste déjà sans effet) — aperçu et appui', () => {
  it('[déplacer (déjà), échéance dans 3 jours] sur la carte de Paul, compte limité : les deux raisons sont dites', async () => {
    const w = await world();
    const card = (await w.app.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Carte Paul', fields: { responsable: 'Paul' } }))!;
    await w.app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: w.doing });
    const { readButtonContext, runButton, previewOf } = await import('../../src/renderer/features/projects/views/automation-run');
    const { ALL, READ, defOf } = await import('./t11-exec-montage');
    const { newId } = await import('../../src/core/domain/ids');
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'move', column: w.doing }, { kind: 'due', days: 3 }] } as never;
    const btn = (await w.app.call('automation.saveButton', { projectId: w.projectId, viewKey: VIEW, scope: 'card', title: 'Mixte', spec })).buttons.at(-1)!;
    const call = (m: string, p: unknown) => (w.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
    const dueDays = await daysOf(w, '2026-11-18', { readsPeople: false, people: false });
    const ctx = await readButtonContext(call, { projectId: w.projectId, viewKey: VIEW, def: await defOf(w.app, w.projectId), me: 'Moi', read: READ, dueDays });
    const why = 'déplacer : déjà dans « En cours » ; échéance non posée : les jours de travail de Paul ne se lisent pas depuis ce compte';
    expect(previewOf(ctx, spec, card.id, ALL, '2026-11-18').notTouched[0]!.why).toBe(why);
    const r = await runButton(call, ctx, { buttonId: btn.id, scope: 'card', spec, pressedId: card.id, today: '2026-11-18', station: 'poste-essai', pressId: newId(), rights: ALL });
    expect(r.started).toBe(false);
    expect(r.refusal).toBe(`Rien à faire : ${why}.`);
  }, 300_000);
});

describe('CAL-f relance 1 — constat 4 : un type sans rôle « responsable » — aperçu et écriture d’accord', () => {
  it('[responsable : Paul ; échéance dans 2 jours ; archiver] : pas de responsable écrit, la date de l’équipe, le saut est dit', async () => {
    const o = await otherWorld('sans-responsable');
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'assignee', who: 'person', name: 'Paul' }, { kind: 'due', days: 2 }, { kind: 'archive' }] };
    const { preview, result } = await pressOther(o, 'card', spec, o.card.id, '2026-11-18', { Paul: ['2026-11-19'] });
    expect(preview.willDo[0]!.lines).toEqual(['a pour échéance le 2026-11-20 (lundi à vendredi hors fériés, jours de départ)', 'est archivée (restaurable)']);
    expect(preview.willDo[0]!.skippedSteps).toEqual(['responsable : ce type de carte n’en a pas']);
    expect(result.failures).toEqual([]);
    const fresh = await o.app.call('items.get', { id: o.card.id });
    expect(fresh.fields.echeance).toBe('2026-11-20'); // la date de l'équipe (Paul, absent le 19, aurait donné le 23)
    expect(fresh.fields.responsable ?? null).toBeNull();
    expect(result.notes).toContain('Échéance comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).');
    expect(result.notes).toContain(`${o.card.ref} : responsable non posé (ce type de carte n’a pas de responsable).`);
  }, 300_000);
});

/* ------------------------------------------------------------------------------------------------ Relance 2 (D-169) */

describe('CAL-f relance 2 — constat 1 : « Annuler » sur « Tableau libre » remet la date posée par le bouton', () => {
  it('bouton de carte [échéance dans 3 jours] puis « Annuler » : statut `undone`, date revenue, aucune phrase « changée à la main »', async () => {
    const { undoRun } = await import('../../src/renderer/features/projects/views/automation-undo');
    const { ALL, READ, callOf } = await import('./t11-exec-montage');
    const o = await otherWorld('board');
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'due', days: 3 }] };
    const { result, ctx } = await pressOther(o, 'card', spec, o.card.id);
    expect((await o.app.call('items.get', { id: o.card.id })).fields.echeance).toBe('2026-11-23');
    const out = await undoRun(callOf(o.app), { ctx, runId: result.run!.id, effects: result.effects, rights: ALL, read: READ });
    expect(out.kept).toEqual([]);
    expect(out).toMatchObject({ restored: 1, status: 'undone', failure: null });
    expect((await o.app.call('items.get', { id: o.card.id })).fields.echeance ?? null).toBeNull();
  }, 300_000);
});

describe('CAL-f relance 2 — constat 2 : responsable mis par défaut par le type — aperçu, écriture et répétition d’accord', () => {
  const PAUL_OFF = { Paul: ['2026-11-17', '2026-11-19'] };
  it('carte neuve d’un modèle sans responsable, type à responsable par défaut : l’aperçu dit les jours de Paul, l’écriture aussi', async () => {
    const o = await otherWorld('defaut-responsable');
    const tpl = await o.app.call('board.saveTemplate', { projectId: o.projectId, typeKey: o.typeKey, title: 'Modèle', fields: {}, labelNames: [], entries: [] });
    const spec = { target: { kind: 'new', template: tpl.id, column: o.col }, steps: [{ kind: 'due', days: 2 }] };
    const { preview, result } = await pressOther(o, 'board', spec, null, '2026-11-18', PAUL_OFF);
    expect(preview.willDo[0]!.lines.at(-1)).toBe('elle a pour échéance le 2026-11-23 (jours de Paul)'); // le 19 est absent : 20, puis lundi 23 (l'équipe donnerait le 20)
    expect(result.failures).toEqual([]);
    const made = (await o.app.call('items.list', { projectId: o.projectId })).find((i) => i.title === 'Modèle')!;
    expect(made.fields.responsable).toBe('Paul');
    expect(made.fields.echeance).toBe('2026-11-23');
    expect(result.notes).toEqual(['Échéance comptée avec les jours de Paul.']);
  }, 300_000);

  it('carte qui se répète : la personne est lue sur la carte créée (Paul par défaut), l’échéance compte ses jours', async () => {
    const { readButtonContext, dueDaysFrom: from } = await import('../../src/renderer/features/projects/views/automation-run');
    const { READ, defOf, callOf } = await import('./t11-exec-montage');
    const { calendarsOf } = await import('../../src/core/domain/workcal-resolve');
    const o = await otherWorld('defaut-responsable');
    for (const [name, off] of Object.entries(PAUL_OFF)) await o.app.call('workcal.setPerson', { account: null, name, rhythms: [], off: off.map((d) => ({ from: d, to: d, part: 'day' as const })), worked: [] });
    const tpl = await o.app.call('board.saveTemplate', { projectId: o.projectId, typeKey: o.typeKey, title: 'Point hebdo', fields: {}, labelNames: [], entries: [] });
    await o.app.call('automation.saveRepeat', { projectId: o.projectId, viewKey: VIEW, templateId: tpl.id, column: o.col, unit: 'week', every: 1, firstOn: '2026-11-16', dueOffset: 2 });
    const dueDays = from({ calendars: calendarsOf(await o.app.call('workcal.get')), readsPeople: true, me: 'Moi' }, '2026-11-18');
    const ctx = await readButtonContext(callOf(o.app), { projectId: o.projectId, viewKey: VIEW, def: await defOf(o.app, o.projectId), me: 'Moi', read: READ, dueDays });
    const st = await o.app.call('automation.list', { projectId: o.projectId });
    const out = await runOpening(callOf(o.app), { ctx, repeats: st.cardRepeats, today: '2026-11-18', station: 'poste-essai', rights: RIGHTS });
    expect(out.created).toHaveLength(1);
    expect(out.created[0]).toMatchObject({ date: '2026-11-16', due: '2026-11-20', incomplete: null, dueDays: { origin: 'jours de Paul', nonWorkday: false } });
    const made = (await o.app.call('items.list', { projectId: o.projectId })).find((i) => i.title === 'Point hebdo')!;
    expect(made.fields.responsable).toBe('Paul');
    expect(made.fields.echeance).toBe('2026-11-20');
  }, 300_000);
});

describe('CAL-f relance 2 — constat 4 : champs de modèle de `planState` pour la carte neuve (aperçu = écriture)', () => {
  it('carte neuve au nom de Paul (modèle) : l’aperçu dit les jours de Paul', async () => {
    const w = await world({ responsable: 'Paul' });
    await w.app.call('workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: '2026-11-19', to: '2026-11-19', part: 'day' }], worked: [] });
    const { previewOf, readButtonContext } = await import('../../src/renderer/features/projects/views/automation-run');
    const { ALL, READ, defOf, callOf } = await import('./t11-exec-montage');
    const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def: await defOf(w.app, w.projectId), me: 'Moi', read: READ, dueDays: await daysOf(w, '2026-11-18') });
    const spec = { target: { kind: 'new', template: w.tpl.id, column: w.doing }, steps: [{ kind: 'due', days: 2 }] };
    expect(previewOf(ctx, spec as never, null, ALL, '2026-11-18').willDo[0]!.lines.at(-1)).toBe('elle a pour échéance le 2026-11-23 (jours de Paul)');
  }, 300_000);

  it('type sans responsable : [responsable Paul ; échéance dans 2 jours] sur une carte neuve, jours de l’équipe, le saut est dit', async () => {
    const o = await otherWorld('sans-responsable');
    const tpl = await o.app.call('board.saveTemplate', { projectId: o.projectId, typeKey: o.typeKey, title: 'Modèle', fields: {}, labelNames: [], entries: [] });
    const spec = { target: { kind: 'new', template: tpl.id, column: o.col }, steps: [{ kind: 'assignee', who: 'person', name: 'Paul' }, { kind: 'due', days: 2 }] };
    const { preview, result } = await pressOther(o, 'board', spec, null, '2026-11-18', { Paul: ['2026-11-19'] });
    expect(preview.willDo[0]!.lines.at(-1)).toBe('elle a pour échéance le 2026-11-20 (lundi à vendredi hors fériés, jours de départ)');
    expect(preview.willDo[0]!.skippedSteps).toEqual(['responsable : ce type de carte n’en a pas']);
    expect(result.failures).toEqual([]);
    expect((await o.app.call('items.list', { projectId: o.projectId })).find((i) => i.title === 'Modèle')!.fields.echeance).toBe('2026-11-20');
  }, 300_000);

  it('type sans échéance : l’aperçu de la carte neuve ne l’annonce pas et le dit', async () => {
    const o = await otherWorld('sans-rien');
    const tpl = await o.app.call('board.saveTemplate', { projectId: o.projectId, typeKey: o.typeKey, title: 'Modèle', fields: {}, labelNames: [], entries: [] });
    const spec = { target: { kind: 'new', template: tpl.id, column: o.col }, steps: [{ kind: 'due', days: 2 }] };
    const { preview, result } = await pressOther(o, 'board', spec, null);
    expect(preview.willDo[0]!.lines.at(-1)).toBe('son échéance n’est pas posée : ce type de carte n’a pas d’échéance');
    expect(result.failures).toEqual([]);
  }, 300_000);
});
