/**
 * CAL-l (UC-16, UC-15 ; D-183 (1), D-184 QL-1 à QL-4 ; D-185) — cadence « tous les N jours de travail » et changement de la façon de compter d'une
 * répétition, contre les vrais modules. Le **serveur** décide : une carte qui se répète en jours de travail est contrôlée à l'origine avec le calendrier
 * qu'il résout lui-même (jamais un calendrier de l'écran) ; chaque date vient N jours de travail après la dernière carte faite ; le changement implicite
 * de la façon de compter est refusé (à l'origine et au point), le changement explicite (`modeChangeOn`, `modeChange: true`) est contrôlé sans calendrier.
 *
 * Horloge injectée, dates écrites en dur, `TZ=Europe/Paris` ; calendrier lundi à vendredi (départ) sauf mention. « Au point » : rejeu de source `'point'`
 * joué par appels directs (`capture.replay`, précédent `cal-echeances-serveur.test.ts`) ; « reçu » : source `'received'`. Poste ancien : le module
 * `automations` sans sa dernière migration ; récepteur à contrat ancien : schémas d'avant (précédent `b2-champs-deux-postes.test.ts:129-160`).
 *
 * Chaque essai neuf dit s'il est un rouge attendu ou un témoin (vert avant et après). Rouge attendu = le contrat refuse `'workday'`, `modeChangeOn` ou
 * `modeChange` avant le code, ou la phrase attendue n'est pas rendue.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { SyncService } from '../../src/backend/modules/sync/service';
import { collectProject, commonStateTables } from '../../src/backend/modules/projectfile/select';
import { automationsMigrations } from '../../src/backend/modules/automations/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { nextWorkdayOccurrence } from '../../src/core/domain/automation-dates';
import { DUE_DAYS_UNREAD } from '../../src/core/domain/automation-steps';
import { DEPARTURE_DAYS } from '../../src/core/domain/workday-words';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { newId } from '../../src/core/domain/ids';
import { canonicalRows } from '../../src/core/domain/project-relay';
import { runDueRepeat, type DueRights } from '../../src/renderer/features/projects/views/automation-due';
import { dueAdvanced, dueOffNote } from '../../src/renderer/features/projects/views/automation-due-messages';
import { countedDateSaid, missedCreated } from '../../src/renderer/features/projects/views/automation-repeat-messages';
import { createMissed, planOpenings, runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { previewDueModeChange, previewRepeatModeChange } from '../../src/renderer/features/projects/views/automation-mode-change';
import { dueDaysFrom, readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { demenagementMethod, introduce, seedDemenagement, testEnv as f1aTestEnv, type TestEnv as F1aEnv } from './f1a-montage';
import { call as rawCall, clockAt, relayKit, spaceFingerprint, type RelayKit, type Station } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';
import { boards, refusedHere, settle, sync, VIEW as MVIEW, world as pairWorld } from './t11-montage';
import { callOf, context, publishWithOwner, READ, setup as execSetup, spy, VIEW } from './t11-exec-montage';
import { testEnv, type TestEnv } from '../helpers/backend';

/* ------------------------------------------------------------------------------------------------ Phrases (fiche, mot pour mot ; ’ = U+2019) */

const IMPLICIT_CARD =
  'La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. Rouvrez-la pour voir ce changement, puis refaites votre réglage (s’il n’apparaît pas, mettez l’application à jour).';
const IMPLICIT_DUE =
  'La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. Rouvrez la carte pour voir ce réglage, puis refaites le vôtre (s’il n’apparaît pas, mettez l’application à jour).';
const SAME_CARD = 'Cette répétition compte déjà ainsi : rien n’a été modifié.';
const SAME_DUE = 'Cette échéance compte déjà ainsi : rien n’a été modifié.';
const PAST = 'La prochaine date ne peut pas être passée : rouvrez la répétition et refaites le changement.';
const MOVED = 'La répétition a changé entre-temps (une carte a été faite) : rouvrez-la et refaites le changement.';
const ASIDE = 'Cette répétition est mise de côté : remettez-la en service avant de changer sa façon de compter.';
const ADVANCED = 'L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement.';
const NO_SERIES = 'Cochez d’abord « Répéter l’échéance » : il n’y a pas de façon de compter à changer.';
const BOUNDS = 'Pour compter en jours de travail, la date va du 1er janvier 2000 au 31 décembre 2999.';
const NOT_OCCURRENCE = 'Cette date n’est pas une date de la répétition : aucune carte n’est créée.';
const SUMMARY_CARD_WORK = 'Carte qui se répète : compte désormais en jours de travail';
const SUMMARY_CARD_CAL = 'Carte qui se répète : compte désormais en jours du calendrier';

/* ------------------------------------------------------------------------------------------------ Montage d'un poste */

const at = (day: string) => Date.parse(`${day}T10:00:00.000Z`);
const station = 'poste-essai';
const span = (from: string, to: string = from) => ({ from, to, part: 'day' as const });
/** Appel non typé : le contrat d'avant le code ne connaît ni `'workday'` ni les champs de la marque. */
const call = (app: BackendApp, method: string, params?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<unknown>)(method, params) as Promise<any>;
const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
const DUE_RIGHTS: DueRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, archive: true, press: true };

const contexts = new Map<string, ModuleContext>();
function withContexts(modules: readonly BackendModule[] = BACKEND_MODULES): BackendModule[] {
  return modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
}

let env: TestEnv | undefined;
let other: { cleanup(): void }[] = [];
afterEach(() => {
  env?.cleanup();
  env = undefined;
  for (const o of other) o.cleanup();
  other = [];
});

async function publish(app: BackendApp, key: string, defaultAssignee: string | null): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'responsable', label: 'Responsable', type: 'person', ...(defaultAssignee ? { defaultValue: defaultAssignee } : {}) } as never);
  action.roles = { ...(action.roles ?? {}), assignee: 'responsable' };
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

interface WorldOptions {
  /** Valeur par défaut du champ « Responsable » du type (défaut : aucune). */
  defaultAssignee?: string | null;
  /** Responsable posé dans le modèle de carte (défaut : aucun). */
  templateAssignee?: string | null;
  /** Jour de l'horloge au départ. */
  day?: string;
}

/** Un poste individuel, horloge réglable, un projet libre à tableau, un modèle « Point ». */
async function world(o: WorldOptions = {}) {
  const clock = { t: at(o.day ?? '2026-08-07') };
  env = testEnv();
  contexts.clear();
  const app: BackendApp = env.makeApp({ clock: () => new Date(clock.t), modules: withContexts() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publish(app, 'essai.defaut', o.defaultAssignee ?? null);
  const project = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.defaut' });
  const [col] = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'En cours', rank: '00000001V' }] })).columns;
  const tpl = await app.call('board.saveTemplate', { projectId: project.id, typeKey: 'action', title: 'Point', fields: o.templateAssignee ? { responsable: o.templateAssignee } : {}, labelNames: [], entries: [] });
  const w = {
    app,
    clock,
    projectId: project.id as string,
    col: col!.id as string,
    tplId: tpl.id as string,
    day: (iso: string) => {
      clock.t = at(iso);
    },
    today: () => new Date(clock.t).toISOString().slice(0, 10),
    db: () => app.requireSession().db,
    /** Valeurs d'une répétition, surchargeables (valeurs absolues). */
    values: (over: Record<string, unknown> = {}) => ({ projectId: project.id, viewKey: VIEW, templateId: tpl.id, column: col!.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null, ...over }),
    save: (over: Record<string, unknown> = {}) => call(app, 'automation.saveRepeat', { projectId: project.id, viewKey: VIEW, templateId: tpl.id, column: col!.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null, ...over }),
    begin: (id: string, on: string, over: Record<string, unknown> = {}) =>
      call(app, 'automation.beginRun', { projectId: project.id, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: new Date(clock.t).toISOString().slice(0, 10), station, ...over }),
    list: () => call(app, 'automation.list', { projectId: project.id }),
    snapshot: () =>
      JSON.stringify([
        app.requireSession().db.all('SELECT * FROM automation_card_repeats ORDER BY id'),
        app.requireSession().db.all('SELECT * FROM automation_due_repeats ORDER BY series'),
        app.requireSession().db.all('SELECT * FROM automation_runs ORDER BY id'),
        app.requireSession().db.all(`SELECT COUNT(*) AS n FROM events WHERE action LIKE 'automation.%'`),
      ]),
    events: () => app.requireSession().db.all<{ action: string; data: string | null }>(`SELECT action, data FROM events WHERE action LIKE 'automation.%' ORDER BY seq`),
    card: async (title: string, due: string | null) => {
      const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title, fields: due ? { echeance: due } : {} });
      await app.call('board.placeCard', { itemId: card!.id, viewKey: VIEW, columnId: col!.id });
      return card!;
    },
    /** Rejeu d'une opération captée, comme le fait le module de synchronisation (source `'point'` ou `'received'`). */
    replay: (method: string, params: unknown, source: 'point' | 'received', createdIds: string[] = []) =>
      contexts.get('sync')!.capture.replay({ id: newId(), method, params, createdIds, accountId: app.requireSession().actor.id, accountName: app.requireSession().actor.name, at: new Date(clock.t).toISOString(), source, scopes: [{ kind: 'project', projectId: project.id }] } as never) as Promise<{ ok: boolean; data?: any; error?: { code: string; message: string } }>,
  };
  return w;
}
type W = Awaited<ReturnType<typeof world>>;

/** Le refus d'un appel : son code, sa phrase et ses `details` (échoue si l'appel réussit). `json` : le refus entier (code, phrase, details) pour y chercher une date. */
async function refusal(p: Promise<unknown>): Promise<{ code: string; message: string; details?: unknown; json: string }> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; message?: string; details?: unknown };
    return { code: String(err.code), message: String(err.message), details: err.details, json: JSON.stringify({ code: err.code, message: err.message, details: err.details }) };
  }
  throw new Error('Un refus était attendu : l’appel a réussi.');
}
/** Le refus d'un rejeu (réponse `ok: false`). */
async function refusalAt(p: Promise<{ ok: boolean; error?: { code: string; message: string } }>): Promise<{ code: string; message: string }> {
  const res = await p;
  if (res.ok) throw new Error('Un refus était attendu : le rejeu a réussi.');
  return { code: res.error!.code, message: res.error!.message };
}

/** Une répétition « tous les 3 jours » depuis le lundi 2026-08-03, cartes du 03 et du jeudi 06 faites (horloge au vendredi 07). */
async function threeDays(w: W): Promise<string> {
  const id = (await w.save()).cardRepeats[0].id as string;
  await w.begin(id, '2026-08-03');
  await w.begin(id, '2026-08-06');
  return id;
}
/** Valeurs du changement explicite de 2.19 (le vendredi 07). */
const toWorkdays = (w: W, id: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({ ...w.values({ id, unit: 'workday', every: 2, firstOn: '2026-08-10', modeChangeOn: '2026-08-07' }), ...over });

/* ================================================================================================ 2.1 à 2.4 : stockage, contrat, changement implicite */

describe('CAL-l 2.1 à 2.4 — l’unité « jours de travail » et le changement implicite', () => {
  it('2.1 [rouge attendu : le contrat refuse l’unité] une carte « tous les 2 jours de travail » s’enregistre et se relit', async () => {
    const w = await world();
    const st = await w.save({ unit: 'workday', every: 2 });
    expect(st.cardRepeats).toEqual([expect.objectContaining({ unit: 'workday', every: 2, firstOn: '2026-08-03', readable: true, paused: false })]);
    expect((await w.list()).cardRepeats[0]).toMatchObject({ unit: 'workday', every: 2, readable: true });
    expect(w.db().all<{ unit: string }>('SELECT unit FROM automation_card_repeats')).toEqual([{ unit: 'workday' }]);
  });

  it('2.2 [témoin : vert avant et après] une répétition existante en « jours » se relit et s’exécute comme avant', async () => {
    const w = await world();
    const id = (await w.save()).cardRepeats[0].id as string;
    expect((await w.list()).cardRepeats[0]).toMatchObject({ unit: 'day', every: 3, firstOn: '2026-08-03', readable: true });
    await expect(w.begin(id, '2026-08-05')).rejects.toThrow(/pas une date de la répétition/);
    await expect(w.begin(id, '2026-08-06')).resolves.toMatchObject({ status: 'started', occurrenceOn: '2026-08-06' });
    await expect(w.begin(id, '2026-08-03')).resolves.toMatchObject({ occurrenceOn: '2026-08-03' });
  });

  it('2.3 [rouge attendu] changement implicite refusé, à l’origine et au point : « jours » → « jours de travail » et « jours de travail » → « semaines »', async () => {
    const w = await world();
    const id = await threeDays(w);
    // Sans marque, « jours » → « jours de travail » : refusé avec la phrase du changement fait ailleurs, rien n'est écrit.
    const before = w.snapshot();
    expect((await refusal(w.save({ id, unit: 'workday', every: 2, firstOn: '2026-08-10' }))).message).toContain(IMPLICIT_CARD);
    expect((await refusalAt(w.replay('automation.saveRepeat', w.values({ id, unit: 'workday', every: 2, firstOn: '2026-08-10' }), 'point'))).message).toContain(IMPLICIT_CARD);
    expect(w.snapshot()).toBe(before);
    // Une répétition « jours de travail » (changement explicite d'abord), puis « jours de travail » → « semaines » sans marque : refusé de même.
    await w.save(toWorkdays(w, id));
    const mid = w.snapshot();
    expect((await refusal(w.save({ id, unit: 'week', every: 1, firstOn: '2026-08-10' }))).message).toContain(IMPLICIT_CARD);
    expect((await refusalAt(w.replay('automation.saveRepeat', w.values({ id, unit: 'week', every: 1, firstOn: '2026-08-10' }), 'point'))).message).toContain(IMPLICIT_CARD);
    expect(w.snapshot()).toBe(mid);
  });

  it('2.3 bis [témoin : vert avant et après] « jours » → « semaines » (même mode) et « Mettre en pause » (même unité) restent acceptés sans marque', async () => {
    const w = await world();
    const id = await threeDays(w);
    expect((await w.save({ id, unit: 'week', every: 1, firstOn: '2026-08-10' })).cardRepeats[0]).toMatchObject({ unit: 'week', every: 1, firstOn: '2026-08-10' });
    expect((await w.save({ id, unit: 'week', every: 1, firstOn: '2026-08-10', paused: true })).cardRepeats[0]).toMatchObject({ unit: 'week', paused: true });
  });

  it('2.3 ter [témoin : vert avant et après ; relance 1, R12, serveur-5] le changement implicite refusé au point est appliqué tel quel au rejeu « reçu » (le point décide, le rejeu reçu applique)', async () => {
    const w = await world();
    const id = await threeDays(w);
    const implicit = w.values({ id, unit: 'workday', every: 2, firstOn: '2026-08-10' });
    expect((await refusalAt(w.replay('automation.saveRepeat', implicit, 'point'))).message).toContain(IMPLICIT_CARD); // la prémisse : le point la refuse
    expect(w.db().all('SELECT unit FROM automation_card_repeats')).toEqual([{ unit: 'day' }]);
    const received = await w.replay('automation.saveRepeat', implicit, 'received');
    expect(received.ok, JSON.stringify(received)).toBe(true);
    expect(w.db().all('SELECT unit, every, first_on FROM automation_card_repeats')).toEqual([{ unit: 'workday', every: 2, first_on: '2026-08-10' }]);
  });

  it('2.4 [rouge attendu] échéance qui se répète : changement implicite refusé en service, à l’origine et au point ; libre après « Ne plus répéter »', async () => {
    const w = await world();
    const card = await w.card('Rapport', '2026-08-07');
    // Création directement en jours de travail : accepté (aucune série en service, rien à changer).
    const st = await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 } });
    expect(st.dueRepeats[0]).toMatchObject({ unit: 'workday', every: 2 });
    const before = w.snapshot();
    expect((await refusal(call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'month', every: 1, anchorDay: 7 } }))).message).toContain(IMPLICIT_DUE);
    expect((await refusalAt(w.replay('automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'month', every: 1, anchorDay: 7 } }, 'point'))).message).toContain(IMPLICIT_DUE);
    expect(w.snapshot()).toBe(before);
    // « Ne plus répéter » puis un réglage dans l'autre mode : une création, libre de tout mode.
    await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: null });
    const again = await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'month', every: 1, anchorDay: 7 } });
    expect(again.dueRepeats[0]).toMatchObject({ unit: 'month', every: 1, paused: false, archivedAt: null });
  });
});

/* ================================================================================================ 2.5 à 2.9 : le serveur juge la date */

describe('CAL-l 2.5 à 2.9 — le serveur juge la date avec ses propres jours', () => {
  it('2.5 [rouge attendu] responsable du modèle : Claire absente le mardi 04 → 05 refusé, 06 accepté ; modèle sans responsable : 05 accepté', async () => {
    const w = await world({ templateAssignee: 'Claire' });
    await call(w.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-04')], worked: [] });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    await w.day('2026-08-10');
    const refused = await refusal(w.begin(id, '2026-08-05'));
    expect(refused.message).toBe(NOT_OCCURRENCE);
    // Relance 1, R12 (serveur-6) : le refus entier (code, phrase, details) ne porte aucune date de part et d'autre de l'absence de Claire (le mardi 04) ; ni le RunRecord du 06.
    expect(refused.json).not.toContain('2026-08-04');
    expect(refused.json).not.toContain('2026-08-06');
    const run06 = await w.begin(id, '2026-08-06');
    expect(run06).toMatchObject({ occurrenceOn: '2026-08-06' });
    expect(JSON.stringify(run06)).not.toContain('2026-08-04');
    // Modèle sans responsable : les jours de l'équipe (Claire n'y est pour rien).
    const t = await world();
    await call(t.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-04')], worked: [] });
    const tid = (await t.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    t.day('2026-08-10');
    await expect(t.begin(tid, '2026-08-05')).resolves.toMatchObject({ occurrenceOn: '2026-08-05' });
  });

  it('2.5 bis [rouge attendu] valeur par défaut du champ « Responsable » égale à Claire (modèle sans responsable) : les jours de Claire servent', async () => {
    const w = await world({ defaultAssignee: 'Claire' });
    await call(w.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-04')], worked: [] });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    w.day('2026-08-10');
    expect((await refusal(w.begin(id, '2026-08-05'))).message).toBe(NOT_OCCURRENCE);
    await expect(w.begin(id, '2026-08-06')).resolves.toMatchObject({ occurrenceOn: '2026-08-06' });
  });

  it('2.6 [rouge attendu] suite enchaînée : une fermeture saisie après coup ne déplace aucune carte (exemple du propriétaire, D-184 QL-2)', async () => {
    // N = 2 : fait le mercredi 05 ; l'équipe ferme ensuite le mardi 04 : jeudi 06 refusé, vendredi 07 accepté.
    const w = await world();
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    w.day('2026-08-05');
    await w.begin(id, '2026-08-05');
    await call(w.app, 'workcal.setTeam', { rhythm: null, closed: [span('2026-08-04')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    w.day('2026-08-06');
    expect((await refusal(w.begin(id, '2026-08-06'))).message).toBe(NOT_OCCURRENCE);
    w.day('2026-08-07');
    await expect(w.begin(id, '2026-08-07')).resolves.toMatchObject({ occurrenceOn: '2026-08-07' });
  });

  it('2.6 bis [rouge attendu] exemple du propriétaire : « tous les 5 jours de travail » depuis le lundi 03, cartes du 03 et du 10 ; fermeture ponctuelle du 05 saisie le 12 → 11 refusé, 17 accepté', async () => {
    const w = await world({ day: '2026-08-12' });
    const id = (await w.save({ unit: 'workday', every: 5 })).cardRepeats[0].id as string;
    await w.begin(id, '2026-08-03');
    await w.begin(id, '2026-08-10');
    await call(w.app, 'workcal.setTeam', { rhythm: null, closed: [span('2026-08-05')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    expect((await refusal(w.begin(id, '2026-08-11'))).message).toBe(NOT_OCCURRENCE);
    w.day('2026-08-17');
    await expect(w.begin(id, '2026-08-17')).resolves.toMatchObject({ occurrenceOn: '2026-08-17' });
  });

  it('2.6 ter [rouge attendu] même exemple avec une fermeture récurrente (rythme daté de l’équipe sans le mercredi depuis le 03) → 17 refusé, 18 accepté', async () => {
    const w = await world({ day: '2026-08-12' });
    const id = (await w.save({ unit: 'workday', every: 5 })).cardRepeats[0].id as string;
    await w.begin(id, '2026-08-03');
    await w.begin(id, '2026-08-10');
    const noWednesday = { weeks: [[1, 2, 4, 5].map((day) => ({ day, part: 'day' as const }))], anchor: null };
    await call(w.app, 'workcal.setTeam', { rhythm: null, rhythms: [{ from: '2026-08-03', rhythm: noWednesday }], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    w.day('2026-08-17');
    expect((await refusal(w.begin(id, '2026-08-17'))).message).toBe(NOT_OCCURRENCE);
    w.day('2026-08-18');
    await expect(w.begin(id, '2026-08-18')).resolves.toMatchObject({ occurrenceOn: '2026-08-18' });
  });

  it('2.7 [rouge attendu] date de référence : la plus récente créée d’abord (11), puis les manquées 03, 05 et 07 dans cet ordre', async () => {
    const w = await world({ day: '2026-08-11' });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    await expect(w.begin(id, '2026-08-11')).resolves.toMatchObject({ occurrenceOn: '2026-08-11' });
    for (const d of ['2026-08-03', '2026-08-05', '2026-08-07']) await expect(w.begin(id, d), d).resolves.toMatchObject({ occurrenceOn: d });
  });

  it('2.7 quater [témoin : vert avant et après ; relance 1, R7, cas J1] un poste en retard de DEUX gestes (jours → jours de travail → semaines) : sa modification ordinaire « jours », rejouée au point, est acceptée et réécrit la répétition avec ses valeurs (D-60 (1))', async () => {
    const w = await world({ day: '2026-08-07' });
    const id = (await w.save({ unit: 'day', every: 3 })).cardRepeats[0].id as string;
    await w.begin(id, '2026-08-03');
    await w.begin(id, '2026-08-06');
    await w.save({ id, unit: 'workday', every: 2, firstOn: '2026-08-10', paused: false, modeChangeOn: '2026-08-07' });
    w.day('2026-08-10');
    await w.begin(id, '2026-08-10');
    w.day('2026-08-12');
    await w.save({ id, unit: 'week', every: 1, firstOn: '2026-08-17', paused: false, modeChangeOn: '2026-08-12' });
    const old = await w.replay('automation.saveRepeat', w.values({ id, unit: 'day', every: 3, firstOn: '2026-08-03' }), 'point');
    expect(old.ok, JSON.stringify(old)).toBe(true);
    expect(w.db().all('SELECT unit, every, first_on FROM automation_card_repeats')).toEqual([{ unit: 'day', every: 3, first_on: '2026-08-03' }]);
    // la pause du même poste en retard est acceptée de la même façon
    expect((await w.replay('automation.saveRepeat', w.values({ id, unit: 'day', every: 3, firstOn: '2026-08-03', paused: true }), 'point')).ok).toBe(true);
  });

  it('2.7 ter [témoin : vert avant et après ; relance 1, R6] absence de l’équipe jusqu’au 31/12/2999 notée le 07 : le serveur accepte les dates déjà venues (le 07, puis les manquées), et refuse celle du 10', async () => {
    const w = await world({ day: '2026-08-10' });
    const id = (await w.save({ unit: 'workday', every: 1 })).cardRepeats[0].id as string;
    await call(w.app, 'workcal.setTeam', { rhythm: null, rhythms: [], closed: [span('2026-08-08', '2999-12-31')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await expect(w.begin(id, '2026-08-07')).resolves.toMatchObject({ occurrenceOn: '2026-08-07' });
    for (const d of ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06']) await expect(w.begin(id, d), d).resolves.toMatchObject({ occurrenceOn: d });
    expect((await refusal(w.begin(id, '2026-08-10'))).message).toBe(NOT_OCCURRENCE);
  });

  it('2.7 bis [rouge attendu] le 07 seul, sans le 03 ni le 05 faits : accepté (k = 2 depuis la première date)', async () => {
    const w = await world({ day: '2026-08-07' });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    await expect(w.begin(id, '2026-08-07')).resolves.toMatchObject({ occurrenceOn: '2026-08-07' });
    expect((await refusal(w.begin(id, '2026-08-06'))).message).toBe(NOT_OCCURRENCE);
  });

  it('2.8 [témoin : vert avant et après] une date à venir et une date d’avant la première date sont refusées', async () => {
    const w = await world();
    const id = (await w.save()).cardRepeats[0].id as string;
    await expect(w.begin(id, '2026-08-09')).rejects.toThrow(/pas encore venue/);
    await expect(w.begin(id, '2026-07-31')).rejects.toThrow(/pas une date de la répétition/);
    expect(w.db().all('SELECT id FROM automation_runs')).toEqual([]);
  });

  it('2.8 bis [rouge attendu : le contrat refuse l’unité ; relance 1, R12, serveur-14] « tous les 2 jours de travail » depuis le lundi 03, horloge au vendredi 07 : le 11 (une date de la suite, mais à venir) est refusé « pas encore venue », sans ligne d’exécution', async () => {
    const w = await world({ day: '2026-08-07' });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string; // la suite : 03, 05, 07, 11, 13
    const r = await refusal(w.begin(id, '2026-08-11'));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toBe('Cette date n’est pas encore venue : aucune carte n’est créée.');
    expect(w.db().all('SELECT id FROM automation_runs')).toEqual([]);
    expect((await refusal(w.begin(id, '2026-08-10'))).message).toBe('Cette date n’est pas encore venue : aucune carte n’est créée.'); // le 10 non plus (une date à venir n'est pas jugée comme date de la suite)
    expect(w.db().all('SELECT id FROM automation_runs')).toEqual([]);
    await expect(w.begin(id, '2026-08-07')).resolves.toMatchObject({ occurrenceOn: '2026-08-07' }); // la date du jour, elle, est faite
  });
});

/** Paul (Alsace-Moselle cochée) prête à Marie (non cochée) : jours portés par le prêt. */
async function lentRepeat(): Promise<{ kit: RelayKit; projectId: string; id: string }> {
  const kit = await relayKit({ seedProject: false, start: '2030-12-01T09:00:00.000Z' });
  other.push({ cleanup: () => kit.env.cleanup() });
  await publishWithOwner(kit.paul.app, 'essai.libre');
  const project = await rawCall(kit.paul.app, 'projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const [col] = (await rawCall(kit.paul.app, 'board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
  const tpl = await rawCall(kit.paul.app, 'board.saveTemplate', { projectId: project.id, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] });
  await rawCall(kit.paul.app, 'workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: true, holidaysOff: [] });
  await rawCall(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2030-12-30')], worked: [] });
  await rawCall(kit.paul.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
  const saved = await rawCall(kit.paul.app, 'automation.saveRepeat', { projectId: project.id, viewKey: VIEW, templateId: tpl.id, column: col.id, unit: 'workday', every: 1, firstOn: '2030-12-24', dueOffset: null });
  const gift = await rawCall(kit.paul.app, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until: '2031-03-01' });
  setDay(kit, '2030-12-28');
  await takeAt(pathIn(kit, gift), kit.marie);
  return { kit, projectId: project.id as string, id: saved.cardRepeats[0].id as string };
}
const beginAt = (s: Station, projectId: string, id: string, on: string) =>
  rawCall(s.app, 'automation.beginRun', { projectId, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: '2030-12-28', station });

describe('CAL-l 2.9 — projet emprunté : les jours portés par le prêt', () => {
  it('2.9 [rouge attendu] chez Marie, première date mardi 2030-12-24, N = 1 : le 27 accepté, le 26 refusé (férié d’Alsace-Moselle chez Paul)', async () => {
    const { kit, projectId, id } = await lentRepeat();
    await expect(rawCall(kit.marie.app, 'workcal.get', {})).resolves.toMatchObject({ carried: [expect.objectContaining({ projectId })] });
    await expect(beginAt(kit.marie, projectId, id, '2030-12-26')).rejects.toMatchObject({ message: NOT_OCCURRENCE });
    await expect(beginAt(kit.marie, projectId, id, '2030-12-27')).resolves.toMatchObject({ occurrenceOn: '2030-12-27' });
  });

  it('2.9 bis [rouge attendu] copie illisible (ligne forgée en base) : refus `carried_unreadable`, rien n’est écrit', async () => {
    const { kit, projectId, id } = await lentRepeat();
    const db = kit.marie.app.requireSession().db;
    db.exec(`UPDATE workcal_project_copies SET data = '{"motif":"congé"}' WHERE kind = 'person'`);
    const before = spaceFingerprint(db);
    await expect(beginAt(kit.marie, projectId, id, '2030-12-27')).rejects.toMatchObject({ code: 'VALIDATION', details: { reason: 'carried_unreadable' } });
    expect(spaceFingerprint(db)).toBe(before);
  });

  it('2.9 ter [rouge attendu] prêt d’avant la mise à jour (copie retirée) : les jours de l’équipe de Marie, le 26 est un jour travaillé', async () => {
    const { kit, projectId, id } = await lentRepeat();
    kit.marie.app.requireSession().db.exec('DELETE FROM workcal_project_copies');
    await expect(beginAt(kit.marie, projectId, id, '2030-12-26')).resolves.toMatchObject({ occurrenceOn: '2030-12-26' });
  });

  it('2.9 quater [rouge attendu] reprise sans accord (prêt destiné à Léa, repris par Marie avec un motif) : jours propres de Marie, le 26 est travaillé', async () => {
    const kit = await relayKit({ seedProject: false, lea: true, start: '2030-12-01T09:00:00.000Z' });
    other.push({ cleanup: () => kit.env.cleanup() });
    await publishWithOwner(kit.paul.app, 'essai.libre');
    const project = await rawCall(kit.paul.app, 'projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    const [col] = (await rawCall(kit.paul.app, 'board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
    const tpl = await rawCall(kit.paul.app, 'board.saveTemplate', { projectId: project.id, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] });
    await rawCall(kit.paul.app, 'workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: true, holidaysOff: [] });
    await rawCall(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2030-12-30')], worked: [] });
    await rawCall(kit.paul.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
    const saved = await rawCall(kit.paul.app, 'automation.saveRepeat', { projectId: project.id, viewKey: VIEW, templateId: tpl.id, column: col.id, unit: 'workday', every: 1, firstOn: '2030-12-24', dueOffset: null });
    const gift = await rawCall(kit.paul.app, 'projectfile.give', { projectId: project.id, plain: true, to: 'Léa', until: '2031-03-01' });
    setDay(kit, '2030-12-28');
    await takeAt(pathIn(kit, gift), kit.marie, 'Léa est absente');
    await expect(beginAt(kit.marie, project.id, saved.cardRepeats[0].id, '2030-12-26')).resolves.toMatchObject({ occurrenceOn: '2030-12-26' });
  });
});

/* ================================================================================================ 2.10 à 2.13 : l'écran sur le vrai module */

describe('CAL-l 2.10 à 2.13 — ouverture et avance par l’écran sur le vrai module', () => {
  it('2.10 [rouge attendu] ouverture : « tous les 2 jours de travail » depuis le lundi 03, le vendredi 07 → la carte du 07 est créée, manquées 03 et 05 ; le bandeau dit l’origine', async () => {
    const w = await execSetup(1, () => new Date('2026-08-07T10:00:00.000Z'));
    env = w.env;
    const tpl = await call(w.app, 'board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] });
    const st = await call(w.app, 'automation.saveRepeat', { projectId: w.projectId, viewKey: VIEW, templateId: tpl.id, column: w.doing, unit: 'workday', every: 2, firstOn: '2026-08-03', dueOffset: null });
    const out = await runOpening(callOf(w.app), { ctx: await context(w.app, w.projectId), repeats: st.cardRepeats, today: '2026-08-07', station, rights: RIGHTS });
    expect(out.failures).toEqual([]);
    expect(out.created).toHaveLength(1);
    expect(out.created[0]).toMatchObject({ date: '2026-08-07' });
    expect(out.missed).toEqual([expect.objectContaining({ title: 'Point', dates: ['2026-08-03', '2026-08-05'], older: 0 })]);
    // La date comptée et l'origine des jours (le départ, rien n'est réglé) sont dites par le résultat.
    // Rien n'est réglé : l'origine est exactement celle du départ (D-183 (4), D-184 QL-6), jamais « jours de l’équipe ».
    expect(out.created[0]!.counted).toEqual({ origin: DEPARTURE_DAYS, nonWorkday: false });
    expect(countedDateSaid(out.created[0]!.item.title, out.created[0]!.date, out.created[0]!.counted!.origin, out.created[0]!.counted!.nonWorkday)).toBe(
      'La date de « Point » (07/08/2026) est comptée en jours de travail (lundi à vendredi hors fériés, jours de départ).',
    );
    // Une seconde ouverture ne crée rien (une date n'est jamais refaite).
    const again = await runOpening(callOf(w.app), { ctx: await context(w.app, w.projectId), repeats: (await call(w.app, 'automation.list', { projectId: w.projectId })).cardRepeats, today: '2026-08-07', station, rights: RIGHTS });
    expect(again.created).toEqual([]);
  });

  it('2.10 quater [témoin ; relance 2, Q7, essais-10] « Créer aussi les cartes manquées » d’une répétition « tous les 2 jours de travail » : les manquées 03 et 05 sont créées, sans échec ; sans jours lus (`dueDays` absent), aucune requête `automation.beginRun` ne part', async () => {
    const w = await world();
    const rep = (await w.save({ unit: 'workday', every: 2, firstOn: '2026-08-03' })).cardRepeats;
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const ctxOf = async (withDays: boolean) =>
      readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Basile', read: READ, ...(withDays ? { dueDays: dueDaysFrom({ calendars: calendarsOf(await call(w.app, 'workcal.get')), readsPeople: false, me: 'Basile' }, w.today()) } : {}) });
    const opened = await runOpening(callOf(w.app), { ctx: await ctxOf(true), repeats: rep, today: w.today(), station, rights: RIGHTS });
    expect(opened.missed).toEqual([expect.objectContaining({ dates: ['2026-08-03', '2026-08-05'] })]);
    const none = spy(w.app);
    const blind = await createMissed(none.call, { ctx: await ctxOf(false), repeats: (await w.list()).cardRepeats, today: w.today(), station, rights: RIGHTS, missed: opened.missed });
    expect(none.count('automation.beginRun')).toBe(0);
    expect(blind.created).toEqual([]);
    const made = await createMissed(callOf(w.app), { ctx: await ctxOf(true), repeats: (await w.list()).cardRepeats, today: w.today(), station, rights: RIGHTS, missed: opened.missed });
    expect(made.failures).toEqual([]);
    expect(made.created.map((c) => c.date)).toEqual(['2026-08-03', '2026-08-05']);
  });

  it('2.10 ter [rouge attendu ; relance 2, Q2] « Créer aussi les cartes manquées » d’une répétition en jours de travail dont la suite est hors bornes (Claire absente jusqu’au 31/12/2999) : la date manquée du 06 est envoyée, la répétition relue ne la saute pas ; jamais la phrase vide « : . »', async () => {
    const w = await world({ templateAssignee: 'Claire', day: '2026-08-05' });
    const id = (await w.save({ unit: 'workday', every: 1, firstOn: '2026-08-03' })).cardRepeats[0].id as string;
    for (const on of ['2026-08-03', '2026-08-04', '2026-08-05']) await w.begin(id, on);
    await call(w.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-08', '2999-12-31')], worked: [] });
    w.day('2026-08-10');
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const ctxOf = async () => readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Claire', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(await call(w.app, 'workcal.get')), readsPeople: false, me: 'Claire' }, w.today()) });
    const opened = await runOpening(callOf(w.app), { ctx: await ctxOf(), repeats: (await w.list()).cardRepeats, today: w.today(), station, rights: RIGHTS });
    expect(opened.failures).toEqual([]);
    expect(opened.created.map((c) => c.date)).toEqual(['2026-08-07']);
    expect(opened.missed).toEqual([expect.objectContaining({ dates: ['2026-08-06'], older: 0 })]);
    // Le bandeau est cliqué : la répétition est relue (la dernière carte faite est maintenant le 07) ; plus rien n'est dû, la suite est hors bornes.
    const made = await createMissed(callOf(w.app), { ctx: await ctxOf(), repeats: (await w.list()).cardRepeats, today: w.today(), station, rights: RIGHTS, missed: opened.missed });
    expect(made.failures).toEqual([]);
    expect(made.created.map((c) => c.date)).toEqual(['2026-08-06']);
    const said = missedCreated(made.created.map((c) => c.item.title));
    expect(said).not.toMatch(/: \.$/);
    expect(said).toContain('Point');
    expect(w.db().all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' ORDER BY occurrence_on`).map((r) => r.occurrence_on)).toEqual(['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07']);
  });

  it('2.11 [rouge attendu] compte qui ne lit pas les jours de la personne : aucune date calculée, aucun `automation.beginRun`, aucune manquée, la phrase est dite ; Claire, elle, crée la carte', async () => {
    const w = await world({ templateAssignee: 'Claire' });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const ctxOf = async (me: string, readsPeople: boolean) => {
      const calendars = calendarsOf(await call(w.app, 'workcal.get'));
      return readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me, read: READ, dueDays: dueDaysFrom({ calendars, readsPeople, me }, w.today()) });
    };
    // Basile : son compte ne lit pas les jours de Claire.
    const basile = await ctxOf('Basile', false);
    const repeats = (await w.list()).cardRepeats;
    const planned = planOpenings(basile, repeats, w.today());
    expect(planned).toHaveLength(1);
    expect(planned[0]!.due).toBeNull();
    expect(planned[0]!.missed).toEqual([]);
    expect(planned[0]!.notApplicable).toContain('se compte avec les jours de travail de Claire, que votre compte ne lit pas');
    const s = spy(w.app);
    const out = await runOpening(s.call, { ctx: basile, repeats, today: w.today(), station, rights: RIGHTS });
    expect(s.count('automation.beginRun')).toBe(0);
    expect(out.created).toEqual([]);
    expect(out.missed).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/jours de l’équipe|jours de départ/); // aucun repli sur les jours de l’équipe ni sur ceux du départ
    expect(w.db().all('SELECT id FROM automation_runs')).toEqual([]);
    // Claire (son propre compte) la crée à son ouverture, avec ses jours : une personne n'a « ses » jours (origine « jours de Claire ») que si une ligne de jours est notée pour elle.
    await call(w.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-09-01')], worked: [] });
    const claire = await ctxOf('Claire', false);
    const made = await runOpening(callOf(w.app), { ctx: claire, repeats, today: w.today(), station, rights: RIGHTS });
    expect(made.created).toHaveLength(1);
    expect(JSON.stringify(made.created[0])).toContain('jours de Claire');
    expect(id).toBeTruthy();
  });

  it('2.11 ter [témoin ; relance 2, Q2, QL-4] « Créer aussi les cartes manquées » avec des jours non lus (compte qui ne lit pas ceux de Claire) : aucune requête `automation.beginRun`, aucune carte', async () => {
    const w = await world({ templateAssignee: 'Claire' });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const basile = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Basile', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(await call(w.app, 'workcal.get')), readsPeople: false, me: 'Basile' }, w.today()) });
    const s = spy(w.app);
    const out = await createMissed(s.call, { ctx: basile, repeats: (await w.list()).cardRepeats, today: w.today(), station, rights: RIGHTS, missed: [{ repeatId: id, title: 'Point', dates: ['2026-08-03', '2026-08-05'], older: 0 }] });
    expect(s.count('automation.beginRun')).toBe(0);
    expect(out.created).toEqual([]);
    expect(w.db().all('SELECT id FROM automation_runs')).toEqual([]);
  });

  it('2.11 bis [rouge attendu] modèle sans responsable : les jours de l’équipe suffisent (carte créée par Basile) ; modèle de Basile : ses jours', async () => {
    const w = await world();
    await w.save({ unit: 'workday', every: 2 });
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const calendars = calendarsOf(await call(w.app, 'workcal.get'));
    const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Basile', read: READ, dueDays: dueDaysFrom({ calendars, readsPeople: false, me: 'Basile' }, w.today()) });
    const out = await runOpening(callOf(w.app), { ctx, repeats: (await w.list()).cardRepeats, today: w.today(), station, rights: RIGHTS });
    expect(out.created).toHaveLength(1);
    expect(out.created[0]).toMatchObject({ date: '2026-08-07' });
    const b = await world({ templateAssignee: 'Basile' });
    await call(b.app, 'workcal.setPerson', { account: null, name: 'Basile', rhythms: [], off: [span('2026-09-01')], worked: [] }); // ses jours notés : origine « jours de Basile »
    await b.save({ unit: 'workday', every: 2 });
    const bdef = (await call(b.app, 'projects.get', { id: b.projectId })).method.definition as MethodDefinition;
    const bctx = await readButtonContext(callOf(b.app), { projectId: b.projectId, viewKey: VIEW, def: bdef, me: 'Basile', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(await call(b.app, 'workcal.get')), readsPeople: false, me: 'Basile' }, b.today()) });
    const bout = await runOpening(callOf(b.app), { ctx: bctx, repeats: (await b.list()).cardRepeats, today: b.today(), station, rights: RIGHTS });
    expect(bout.created).toHaveLength(1);
    expect(JSON.stringify(bout.created[0])).toContain('jours de Basile');
  });

  it('2.12 [rouge attendu] deux postes : B crée la carte du 07 ; A, qui a reçu la ligne de B, n’en crée pas de seconde', async () => {
    const clk = { t: at('2026-08-07') };
    const w = await pairWorld(BACKEND_MODULES, () => new Date(clk.t));
    other.push({ cleanup: () => env?.cleanup() });
    const b = await boards(w);
    const pid = b.one.p.id as string;
    const tpl = (await w.a.call('board.saveTemplate', { projectId: pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id;
    await settle(w);
    await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'workday', every: 2, firstOn: '2026-08-03', dueOffset: null });
    await settle(w);
    const open = async (x: BackendApp) => runOpening(callOf(x), { ctx: await context(x, pid), repeats: (await x.call('automation.list', { projectId: pid })).cardRepeats, today: '2026-08-07', station, rights: RIGHTS });
    expect((await open(w.n)).created).toHaveLength(1);
    await settle(w);
    expect((await open(w.a)).created).toEqual([]);
    await settle(w);
    const cards = (await w.a.call('items.list', { projectId: pid })).filter((i) => i.title === 'Point');
    expect(cards).toHaveLength(1);
  }, 400_000);

  it('2.13 [rouge attendu] échéance qui se répète « tous les 2 jours de travail » : vendredi 07 coché le 07 → mardi 11 ; Claire (valeur par défaut, responsable vidé) absente le 11 → mercredi 12, sans « tombe un jour non travaillé »', async () => {
    const w = await world({ defaultAssignee: 'Claire' });
    const card = await w.card('Rapport', '2026-08-07');
    // Le responsable de la carte cochée est vidé : la carte créée recevra la valeur par défaut (Claire).
    const fresh = await call(w.app, 'items.get', { id: card.id });
    await call(w.app, 'items.update', { id: card.id, rev: fresh.rev, fields: { responsable: null } });
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 } })).dueRepeats[0].series as string;
    await call(w.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-11')], worked: [] });
    const advance = async () => {
      const state = await call(w.app, 'workcal.get');
      const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
      const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(state), readsPeople: true, me: 'Moi' }, w.today()) });
      await w.app.call('board.setDone', { itemId: card.id, done: true });
      const repeat = (await w.list()).dueRepeats[0];
      const item = await w.app.call('items.get', { id: card.id });
      return { ctx, out: await runDueRepeat(callOf(w.app), { ctx, item, series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today: w.today(), station, rights: DUE_RIGHTS }) };
    };
    const { ctx, out } = await advance();
    expect(out.refusal).toBeNull();
    expect(out.nextDue).toBe('2026-08-12');
    expect(JSON.stringify(out)).not.toContain('tombe un jour non travaillé');
    // L'origine dite est celle de Claire (sa ligne de jours existe), et le message composé par l'écran la reprend ; la note de jour non travaillé est vide (assertion non vide).
    expect(out.counted).toEqual({ origin: 'jours de Claire' });
    const off = dueOffNote(ctx, out.next, out.nextDue);
    expect(off).not.toContain('tombe un jour non travaillé');
    expect(dueAdvanced(out.nextDue!, out.skipped, out.archived, off, { every: 2, origin: out.counted!.origin })).toContain('(2 jours de travail après la précédente, jours de Claire)');
  });

  it('2.13 ter [rouge attendu] échéance « tous les 2 jours de travail » sans responsable : vendredi 07 coché le 07 → mardi 11, avec l’origine du départ dans le message', async () => {
    const w = await world();
    const card = await w.card('Rapport', '2026-08-07');
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 } })).dueRepeats[0].series as string;
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(await call(w.app, 'workcal.get')), readsPeople: true, me: 'Moi' }, w.today()) });
    await w.app.call('board.setDone', { itemId: card.id, done: true });
    const repeat = (await w.list()).dueRepeats[0];
    const out = await runDueRepeat(callOf(w.app), { ctx, item: await w.app.call('items.get', { id: card.id }), series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today: w.today(), station, rights: DUE_RIGHTS });
    expect(out.refusal).toBeNull();
    expect(out.nextDue).toBe('2026-08-11');
    expect(out.counted).toEqual({ origin: DEPARTURE_DAYS });
    const said = dueAdvanced(out.nextDue!, out.skipped, out.archived, dueOffNote(ctx, out.next, out.nextDue), { every: 2, origin: out.counted!.origin });
    expect(said).toContain('(2 jours de travail après la précédente, lundi à vendredi hors fériés, jours de départ)');
    expect(said).not.toContain('tombe un jour non travaillé');
  });

  it('2.13 bis [rouge attendu] compte qui ne lit pas les jours de la personne de la carte, ou jours non lus : rien n’avance, rien n’est écrit, la raison est dite', async () => {
    const w = await world({ templateAssignee: null, defaultAssignee: 'Claire' });
    const card = await w.card('Rapport', '2026-08-07');
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 } })).dueRepeats[0].series as string;
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    await w.app.call('board.setDone', { itemId: card.id, done: true });
    const item = await w.app.call('items.get', { id: card.id });
    const rule = { unit: 'workday' as never, every: 2, anchorDay: 1 };
    const before = w.snapshot();
    // Basile ne lit pas les jours des personnes ; la carte créée est celle de Claire.
    const limited = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Basile', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(await call(w.app, 'workcal.get')), readsPeople: false, me: 'Basile' }, w.today()) });
    const refused = await runDueRepeat(callOf(w.app), { ctx: limited, item: { ...item, fields: { ...item.fields, responsable: 'Claire' } }, series, rule, today: w.today(), station, rights: DUE_RIGHTS });
    expect(refused.started).toBe(false);
    expect(refused.refusal).toMatch(/jours de travail de Claire/);
    expect(w.snapshot()).toBe(before);
    // Jours non lus du tout.
    const unread = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: READ, dueDays: () => ({ ok: false, why: 'Les jours de travail n’ont pas pu être lus.' }) });
    const none = await runDueRepeat(callOf(w.app), { ctx: unread, item, series, rule, today: w.today(), station, rights: DUE_RIGHTS });
    expect(none.started).toBe(false);
    expect(none.refusal).toMatch(/jours de travail n’ont pas pu être lus/);
    expect(w.snapshot()).toBe(before);
    // Jours non lus (aucune lecture du tout) : la phrase vient du produit (`dueDaysFrom(null, …)`), pas de l’essai ; le refus est cette phrase, terminée par un point.
    const unreadDays = dueDaysFrom(null, w.today())('Claire');
    expect(unreadDays).toEqual({ ok: false, why: DUE_DAYS_UNREAD });
    const unreadCtx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: READ, dueDays: dueDaysFrom(null, w.today()) });
    const product = await runDueRepeat(callOf(w.app), { ctx: unreadCtx, item, series, rule, today: w.today(), station, rights: DUE_RIGHTS });
    expect(product.started).toBe(false);
    expect(product.refusal).toBe(`${DUE_DAYS_UNREAD}.`);
    expect(w.snapshot()).toBe(before);
  });
});

/* ================================================================================================ 2.14 à 2.16 : bornes, lecture, aucune date */

describe('CAL-l 2.14 à 2.16 — bornes, lire n’écrit rien, aucune date d’une personne dans une réponse', () => {
  it('2.14 [rouge attendu] première date 1999-12-31 refusée en jours de travail ; échéance de carte 3000-01-01 refusée au réglage', async () => {
    const w = await world();
    expect((await refusal(w.save({ unit: 'workday', every: 2, firstOn: '1999-12-31' }))).message).toContain(BOUNDS);
    expect(w.db().all('SELECT id FROM automation_card_repeats')).toEqual([]);
    const card = await w.card('Lointaine', '3000-01-01');
    expect((await refusal(call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 1, anchorDay: 1 } }))).message).toContain(BOUNDS);
    expect(w.db().all('SELECT series FROM automation_due_repeats')).toEqual([]);
  });

  it('2.14 bis [rouge attendu] une suite qui atteint 2999 : aucune exception, un refus net (jamais une erreur interne)', async () => {
    const w = await world({ day: '2999-12-31' });
    // Le lundi 2999-12-30 : N = 2 jours de travail n'existent plus avant 3000 ; le mardi 31 n'est donc pas une date de la suite. (Le 29 est un dimanche : la première
    // date y serait gardée, et le mardi 31, 2 jours de travail après elle, serait une vraie date.)
    const id = (await w.save({ unit: 'workday', every: 2, firstOn: '2999-12-30' })).cardRepeats[0].id as string;
    const r = await refusal(w.begin(id, '2999-12-31'));
    expect(r.code).not.toBe('INTERNAL');
    expect(r.message).toBe(NOT_OCCURRENCE);
  });

  it('2.15 [témoin : vert avant et après] lire n’écrit rien : `automation.list` ne laisse ni événement ni changement', async () => {
    const w = await world();
    await threeDays(w);
    const before = w.snapshot();
    await w.list();
    await w.list();
    expect(w.snapshot()).toBe(before);
  });

  it('2.16 [témoin : vert avant et après] aucune date d’absence de Claire dans une réponse, ni dans un refus', async () => {
    const w = await world({ templateAssignee: 'Claire' });
    await call(w.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-13')], worked: [] });
    const id = (await w.save({ every: 1 })).cardRepeats[0].id as string;
    const answers: unknown[] = [];
    for (const d of ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07']) answers.push(await w.begin(id, d));
    for (const d of ['2026-08-10', '2026-08-02']) answers.push(await refusal(w.begin(id, d)));
    expect(JSON.stringify(answers)).not.toContain('2026-08-13');
    expect(JSON.stringify(await w.list())).not.toContain('2026-08-13');
    // Même garantie en jours de travail, là où le serveur lit vraiment les jours de Claire : ses jours travaillés sont acceptés, son jour d’absence est refusé (le 13), sans le dire.
    const wd = (await w.save({ unit: 'workday', every: 1 })).cardRepeats.find((r: { unit: string }) => r.unit === 'workday').id as string;
    const workdayAnswers: unknown[] = [];
    for (const d of ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07']) workdayAnswers.push(await w.begin(wd, d));
    workdayAnswers.push(await refusal(w.begin(wd, '2026-08-02')));
    // Relance 2, Q7 (essais-9) : des dates réclamées des DEUX côtés de l'absence du 13 (avant : le 12, accepté ; le jour même : refusé ; un samedi, refusé ; après : le 14, accepté).
    // Revue g30 (textes-essais-2) : le samedi est réclamé AVANT le 14. La dernière carte faite est alors le 12 pour les deux refus : la fenêtre du calcul couvre l'absence
    // du 13, et la date suivante attendue, recalculée ici avec les jours de Claire, est le vendredi 14. Aucune date ne sort d'un refus, ni dans le message ni dans les
    // `details` : ni le jour d'absence, ni la date suivante attendue, ni aucune autre (forme AAAA-MM-JJ ou JJ/MM/AAAA).
    const claire = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [span('2026-08-13')], holidays: () => [] });
    const expectedNext = '2026-08-14';
    expect(nextWorkdayOccurrence(claire, 1, '2026-08-12')).toBe(expectedNext);
    const ANY_DATE = /\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}/;
    w.day('2026-08-12');
    workdayAnswers.push(await w.begin(wd, '2026-08-12'));
    w.day('2026-08-13');
    const off = await refusal(w.begin(wd, '2026-08-13'));
    workdayAnswers.push(off);
    expect(off.message).toBe(NOT_OCCURRENCE);
    expect(off.json).not.toContain(expectedNext); // la date suivante attendue après le 12 dirait que Claire ne travaille pas le 13
    expect(off.json).not.toMatch(ANY_DATE);
    w.day('2026-08-15');
    const sat = await refusal(w.begin(wd, '2026-08-15'));
    workdayAnswers.push(sat);
    expect(sat.message).toBe(NOT_OCCURRENCE);
    expect(sat.json).not.toContain('2026-08-13'); // ni le jour d'absence...
    expect(sat.json).not.toContain(expectedNext); // ... ni la date suivante attendue (la dernière carte faite est le 12)
    expect(sat.json).not.toMatch(ANY_DATE);
    // Le 14 est bien la date suivante de la répétition : réclamé ensuite (horloge laissée au 15), il est accepté.
    const fourteen = await w.begin(wd, '2026-08-14');
    expect(fourteen).toMatchObject({ occurrenceOn: '2026-08-14' });
    workdayAnswers.push(fourteen);
    expect(JSON.stringify(workdayAnswers)).not.toContain('2026-08-13');
    expect(JSON.stringify(await w.list())).not.toContain('2026-08-13');
  });
});

/* ================================================================================================ 2.17 et 2.18 : barrière de version, opération d'un poste resté ancien */

const AVANT_0004 = BACKEND_MODULES.map((m) => (m.id === 'automations' ? { ...m, migrations: automationsMigrations.slice(0, 3) } : m));
type Version = 'avant' | 'à jour';

/** Paul et Marie dans leur version ; même dossier partagé, même horloge ; chacun reconnaît l'autre (modèle de `cal-pret-fichier.test.ts`). */
async function deuxPostes(paulVersion: Version, marieVersion: Version) {
  const e = f1aTestEnv();
  other.push({ cleanup: () => (e as F1aEnv).cleanup() });
  const kit = await relayKitAt(e, paulVersion, marieVersion);
  return kit;
}
async function relayKitAt(e: F1aEnv, paulVersion: Version, marieVersion: Version) {
  const { mkdirSync } = await import('node:fs');
  const { PROJECT_FILES_DIR } = await import('../../src/core/contracts/project-file');
  const shared = join(e.root, 'partage');
  mkdirSync(shared, { recursive: true });
  const clock = clockAt('2026-08-01T09:00:00.000Z');
  const stationOf = async (name: string, version: Version): Promise<Station> => {
    const secrets = new MemorySecretStore();
    const app = e.makeApp({ settingsDir: join(e.root, `reglages-${name}`), defaultWorkspacesDir: join(e.root, 'espaces'), defaultUserName: name, clock, secrets, ...(version === 'avant' ? { modules: AVANT_0004 } : {}) });
    const directory = join(e.root, 'espaces', name);
    await app.call('workspace.create', { directory, name: `Espace de ${name}` });
    await app.call('methods.importDefinition', { definition: demenagementMethod() });
    await rawCall(app, 'documents.setFolder', { folderPath: shared });
    return { app, directory, clock, name, secrets };
  };
  const paul = await stationOf('Paul', paulVersion);
  const seed = await seedDemenagement(paul.app, e);
  const marie = await stationOf('Marie', marieVersion);
  await introduce(paul, 'Paul', marie.app, e);
  await introduce(marie, 'Marie', paul.app, e);
  return { paul, marie, seed, file: (r: { fileName: string }) => join(shared, PROJECT_FILES_DIR, r.fileName) };
}

describe('CAL-l 2.17 et 2.18 — barrière de version et poste resté ancien', () => {
  it('2.17 [rouge attendu] la migration neuve est additive : un index, aucune colonne ni table de plus, aucune ligne changée', async () => {
    expect(automationsMigrations.map((m) => m.id)).toEqual(['automations.0001_buttons', 'automations.0002_due_repeats', 'automations.0003_card_repeats', 'automations.0004_barriere_jours_travail']);
    const columns = (a: BackendApp) => ['automation_card_repeats', 'automation_due_repeats'].map((t) => a.requireSession().db.all(`PRAGMA table_info(${t})`));
    const masters = (a: BackendApp) => a.requireSession().db.all<{ name: string; type: string }>(`SELECT name, type FROM sqlite_master ORDER BY name`); // sans filtre de nom : tout le catalogue du schéma
    const e1 = testEnv();
    const e2 = testEnv();
    other.push(e1, e2);
    const recent = e1.makeApp();
    const old = e2.makeApp({ modules: AVANT_0004 });
    await recent.call('workspace.create', { directory: join(e1.workspacesDir, 'ws'), name: 'À jour' });
    await old.call('workspace.create', { directory: join(e2.workspacesDir, 'ws'), name: 'Avant' });
    expect(columns(recent)).toEqual(columns(old));
    const added = masters(recent).filter((m) => !masters(old).some((o) => o.name === m.name));
    expect(added).toHaveLength(1);
    expect(added[0]!.type).toBe('index');
  });

  it('2.17 ter [rouge attendu] sur un espace AVEC DONNÉES créé sans `automations.0004` : la rouvrir à jour ne change aucune ligne (hors `_migrations`), ni l’état commun du projet ; seul un index s’ajoute', async () => {
    const e = testEnv();
    other.push(e);
    const clock = { t: at('2026-08-07') };
    const dir = join(e.workspacesDir, 'ws');
    const old = e.makeApp({ clock: () => new Date(clock.t), modules: AVANT_0004 });
    await old.call('workspace.create', { directory: dir, name: 'Avant' });
    await publish(old, 'essai.defaut', null);
    const project = await old.call('projects.create', { name: 'Libre', methodKey: 'essai.defaut' });
    const projectId = project.id as string;
    const [col] = (await old.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'En cours', rank: '00000001V' }] })).columns;
    // Trois répétitions de cartes (jour, semaine, mois), une exécution, une échéance qui se répète en mois.
    const repeatIds: string[] = [];
    for (const [title, unit, every, firstOn] of [['Point jour', 'day', 3, '2026-08-03'], ['Point semaine', 'week', 1, '2026-08-03'], ['Point mois', 'month', 1, '2026-07-07']] as const) {
      const tpl = await old.call('board.saveTemplate', { projectId, typeKey: 'action', title, fields: {}, labelNames: [], entries: [] });
      const st = await call(old, 'automation.saveRepeat', { projectId, viewKey: VIEW, templateId: tpl.id, column: col!.id, unit, every, firstOn, dueOffset: null });
      repeatIds.push(st.cardRepeats.find((r: { templateId: string }) => r.templateId === tpl.id).id);
    }
    await call(old, 'automation.beginRun', { projectId, sourceKind: 'repeat', sourceId: repeatIds[0], occurrenceOn: '2026-08-03', today: '2026-08-07', station });
    const card = await old.call('items.create', { projectId, typeKey: 'action', title: 'Rapport', fields: { echeance: '2026-08-07' } });
    await old.call('board.placeCard', { itemId: card!.id, viewKey: VIEW, columnId: col!.id });
    await call(old, 'automation.setDueRepeat', { projectId, itemId: card!.id, rule: { unit: 'month', every: 1, anchorDay: 7 } });
    // Relevé de tout l'espace : chaque table sauf `_migrations` (lignes dans l'ordre de rowid), le catalogue entier du schéma, l'état commun du projet.
    const dump = (a: BackendApp) => {
      const db = a.requireSession().db;
      const names = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_migrations' ORDER BY name`).map((t) => t.name);
      return {
        names,
        tables: Object.fromEntries(names.map((n) => [n, db.all(`SELECT * FROM "${n}" ORDER BY rowid`)])),
        master: db.all<{ type: string; name: string; tbl_name: string; sql: string | null }>(`SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY type, name`),
        migrations: db.all<{ id: string }>(`SELECT id FROM _migrations ORDER BY id`).map((m) => m.id),
        common: canonicalRows(commonStateTables(collectProject(db, a.modules, projectId).tables)),
      };
    };
    const before = dump(old);
    expect(before.names).toEqual(expect.arrayContaining(['automation_card_repeats', 'automation_due_repeats', 'automation_runs', 'events', 'items']));
    expect(before.tables['automation_card_repeats']).toHaveLength(3);
    expect(before.tables['automation_due_repeats']).toHaveLength(1);
    expect(before.tables['automation_runs']).toHaveLength(1);
    expect(before.migrations).not.toContain('automations.0004_barriere_jours_travail');
    expect(before.common).toContain('Point mois');
    await old.call('workspace.close', {});
    const recent = e.makeApp({ clock: () => new Date(clock.t) });
    await recent.call('workspace.open', { directory: dir });
    const after = dump(recent);
    expect(after.migrations).toEqual([...before.migrations, 'automations.0004_barriere_jours_travail'].sort());
    expect(after.names).toEqual(before.names);
    expect(after.tables).toEqual(before.tables); // aucune ligne changée, dans aucune table
    expect(after.common).toBe(before.common); // même état commun du projet
    const gained = after.master.filter((m) => !before.master.some((b) => b.type === m.type && b.name === m.name && b.sql === m.sql));
    expect(gained).toHaveLength(1);
    expect(gained[0]).toMatchObject({ type: 'index', tbl_name: 'automation_card_repeats' });
    expect(after.master.filter((m) => !gained.includes(m))).toEqual(before.master); // le reste du catalogue est identique, sans filtre de nom
  });

  it('2.17 bis [rouge attendu] un poste sans `automations.0004` refuse le fichier d’un poste à jour (`file-newer`), rien n’est rangé ; et dans l’autre sens (`here-newer`)', async () => {
    const k = await deuxPostes('à jour', 'avant');
    const lend = await rawCall(k.paul.app, 'projectfile.give', { projectId: k.seed.projectId, plain: true, to: 'Marie', until: '2026-11-20' });
    const before = spaceFingerprint(k.marie.app.requireSession().db);
    await expect(rawCall(k.marie.app, 'projectfile.inspect', { filePath: k.file(lend) })).rejects.toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
    expect(spaceFingerprint(k.marie.app.requireSession().db)).toBe(before);
    const r = await deuxPostes('avant', 'à jour');
    const lend2 = await rawCall(r.paul.app, 'projectfile.give', { projectId: r.seed.projectId, plain: true, to: 'Marie', until: '2026-11-20' });
    await expect(rawCall(r.marie.app, 'projectfile.inspect', { filePath: r.file(lend2) })).rejects.toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'here-newer' } });
  });

  it('2.18 [rouge attendu] opération d’un poste resté ancien rejouée au point : `setDueRepeat` en « mois » sur une série en service « jours de travail » → refusé `VALIDATION`, série inchangée, aucun événement', async () => {
    const w = await world();
    const card = await w.card('Rapport', '2026-08-07');
    await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 } });
    const before = w.snapshot();
    const r = await refusalAt(w.replay('automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'month', every: 1, anchorDay: 7 } }, 'point'));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toContain(IMPLICIT_DUE);
    expect(w.snapshot()).toBe(before);
  });
});

/* ================================================================================================ 2.19 à 2.22 : le changement explicite d'une carte qui se répète */

describe('CAL-l 2.19 à 2.22 — changer la façon de compter d’une carte qui se répète (D-184 QL-3)', () => {
  it('2.19 [rouge attendu] « tous les 3 jours » depuis le 03, cartes du 03 et du 06 : le vendredi 07, passage à « tous les 2 jours de travail » à partir du 10 ; le passé ne bouge pas', async () => {
    const w = await world();
    const id = await threeDays(w);
    const runsBefore = JSON.stringify(w.db().all('SELECT * FROM automation_runs ORDER BY id'));
    const eventsBefore = w.events().length;
    const st = await w.save(toWorkdays(w, id));
    expect(st.cardRepeats[0]).toMatchObject({ unit: 'workday', every: 2, firstOn: '2026-08-10', lastOn: '2026-08-06', paused: false });
    expect(JSON.stringify(w.db().all('SELECT * FROM automation_runs ORDER BY id'))).toBe(runsBefore); // les lignes d'exécution (et donc les cartes faites) ne bougent pas
    const added = w.events().slice(eventsBefore);
    expect(added.map((e) => e.action)).toEqual(['automation.repeat_saved']);
    expect(JSON.parse(added[0]!.data!).summary).toBe(SUMMARY_CARD_WORK);
    expect(added[0]!.data).not.toMatch(/\d{4}-\d{2}-\d{2}/); // aucune date dans le Journal
    expect(added[0]!.data).not.toContain('à partir du');
    // La suite : 09 refusé (avant la première date : c'était une date de l'ancienne façon), 10, 12 et 14 acceptés à leur jour, 15 refusé.
    w.day('2026-08-10');
    expect((await refusal(w.begin(id, '2026-08-09'))).message).toBe(NOT_OCCURRENCE);
    await expect(w.begin(id, '2026-08-10')).resolves.toMatchObject({ occurrenceOn: '2026-08-10' });
    w.day('2026-08-12');
    await expect(w.begin(id, '2026-08-12')).resolves.toMatchObject({ occurrenceOn: '2026-08-12' });
    w.day('2026-08-14');
    await expect(w.begin(id, '2026-08-14')).resolves.toMatchObject({ occurrenceOn: '2026-08-14' });
    w.day('2026-08-15');
    expect((await refusal(w.begin(id, '2026-08-15'))).message).toBe(NOT_OCCURRENCE);
  });

  it('2.20 [rouge attendu] vers les jours du calendrier : « tous les 2 jours de travail » depuis le 03, cartes du 03 et du 05 ; le jeudi 06, passage à « toutes les semaines » à partir du 12', async () => {
    const w = await world({ day: '2026-08-05' });
    const id = (await w.save({ unit: 'workday', every: 2 })).cardRepeats[0].id as string;
    await w.begin(id, '2026-08-03');
    await w.begin(id, '2026-08-05');
    w.day('2026-08-06');
    const eventsBefore = w.events().length;
    const st = await w.save({ id, unit: 'week', every: 1, firstOn: '2026-08-12', modeChangeOn: '2026-08-06' });
    expect(st.cardRepeats[0]).toMatchObject({ unit: 'week', every: 1, firstOn: '2026-08-12' });
    expect(JSON.parse(w.events().slice(eventsBefore)[0]!.data!).summary).toBe(SUMMARY_CARD_CAL);
    w.day('2026-08-07');
    expect((await refusal(w.begin(id, '2026-08-07'))).message).toBe(NOT_OCCURRENCE);
    w.day('2026-08-12');
    await expect(w.begin(id, '2026-08-12')).resolves.toMatchObject({ occurrenceOn: '2026-08-12' });
    w.day('2026-08-19');
    await expect(w.begin(id, '2026-08-19')).resolves.toMatchObject({ occurrenceOn: '2026-08-19' });
  });

  it('2.21 [rouge attendu] sans la marque : refusé à l’origine et au rejeu de source « point », rien n’est écrit, aucun événement ; l’opération marquée, rejouée « reçue », est appliquée telle quelle', async () => {
    const w = await world();
    const id = await threeDays(w);
    const before = w.snapshot();
    const unmarked = toWorkdays(w, id);
    delete unmarked.modeChangeOn;
    expect((await refusal(w.save(unmarked))).message).toContain(IMPLICIT_CARD);
    expect((await refusalAt(w.replay('automation.saveRepeat', unmarked, 'point'))).message).toContain(IMPLICIT_CARD);
    expect(w.snapshot()).toBe(before);
    expect(w.events().filter((e) => e.action === 'automation.repeat_saved')).toEqual([]);
    const received = await w.replay('automation.saveRepeat', toWorkdays(w, id), 'received');
    expect(received.ok, JSON.stringify(received)).toBe(true);
    expect((await w.list()).cardRepeats[0]).toMatchObject({ unit: 'workday', every: 2, firstOn: '2026-08-10' });
  });

  it('2.21 bis [rouge attendu ; relance 1, R12, serveur-3 et serveur-5] l’opération sans marque, refusée au point, et l’opération marquée que les gardes du point refuseraient (prochaine date = dernière carte) sont appliquées telles quelles au rejeu « reçu »', async () => {
    const w = await world();
    const id = await threeDays(w); // dernière carte faite : le jeudi 06
    // (1) Marquée mais refusée par les gardes : prochaine date 06 = la dernière carte, geste le 05 (proche de l'horloge) → « une carte a été faite entre-temps » au point.
    const stale = toWorkdays(w, id, { firstOn: '2026-08-06', modeChangeOn: '2026-08-05' });
    const before = w.snapshot();
    expect((await refusalAt(w.replay('automation.saveRepeat', stale, 'point'))).message).toBe(MOVED);
    expect(w.snapshot()).toBe(before);
    const applied = await w.replay('automation.saveRepeat', stale, 'received');
    expect(applied.ok, JSON.stringify(applied)).toBe(true);
    expect(w.db().all('SELECT unit, every, first_on FROM automation_card_repeats')).toEqual([{ unit: 'workday', every: 2, first_on: '2026-08-06' }]);
    // (2) Sans marque, dans l'autre mode (refusée à l'origine et au point en 2.21) : appliquée telle quelle, sur une autre répétition « jours ».
    const o = await world();
    const oid = await threeDays(o);
    const unmarked = toWorkdays(o, oid);
    delete unmarked.modeChangeOn;
    expect((await refusalAt(o.replay('automation.saveRepeat', unmarked, 'point'))).message).toContain(IMPLICIT_CARD);
    const again = await o.replay('automation.saveRepeat', unmarked, 'received');
    expect(again.ok, JSON.stringify(again)).toBe(true);
    expect(o.db().all('SELECT unit, every, first_on FROM automation_card_repeats')).toEqual([{ unit: 'workday', every: 2, first_on: '2026-08-10' }]);
  });

  it('2.22 [rouge attendu] gardes du changement : chaque refus dit sa phrase et n’écrit rien', async () => {
    const w = await world();
    const id = await threeDays(w);
    const before = w.snapshot();
    const marked = (over: Record<string, unknown>) => w.save(toWorkdays(w, id, over));
    // Même mode : la marque avec une unité de l'autre mode seulement.
    expect((await refusal(marked({ unit: 'week', every: 1 }))).message).toBe(SAME_CARD);
    expect(w.snapshot()).toBe(before);
    // Prochaine date avant le jour du geste (le 06 égale aussi la dernière carte faite : la fiche ne fixe pas l'ordre des gardes, l'une ou l'autre phrase est admise).
    expect([PAST, MOVED]).toContain((await refusal(marked({ firstOn: '2026-08-06' }))).message);
    expect(w.snapshot()).toBe(before);
    // La garde PAST seule : la prochaine date (le 07) est après la dernière carte faite (le 06) et avant le jour du geste (le 08, proche de l'horloge du 07).
    expect((await refusal(marked({ firstOn: '2026-08-07', modeChangeOn: '2026-08-08' }))).message).toBe(PAST);
    expect(w.snapshot()).toBe(before);
    // Prochaine date égale à la dernière carte faite (le 06), le geste datant du 05 (proche de l'horloge) : une carte a été faite entre-temps.
    expect((await refusal(marked({ firstOn: '2026-08-06', modeChangeOn: '2026-08-05' }))).message).toBe(MOVED);
    expect(w.snapshot()).toBe(before);
    // Hors de 2000 à 2999 en jours de travail.
    expect((await refusal(marked({ firstOn: '3000-01-01' }))).message).toContain(BOUNDS);
    expect(w.snapshot()).toBe(before);
    // Répétition mise de côté.
    await call(w.app, 'automation.archiveRepeat', { projectId: w.projectId, id });
    const aside = w.snapshot();
    expect((await refusal(marked({}))).message).toBe(ASIDE);
    expect(w.snapshot()).toBe(aside);
    await call(w.app, 'automation.restoreRepeat', { projectId: w.projectId, id });
    const restored = w.snapshot(); // la mise de côté et la remise en service écrivent deux événements que l'empreinte compte : on compare à cet état
    // Le jour du geste loin de l'horloge : refusé à l'origine (phrase du poste), accepté au rejeu de source « point » (le point juge sur le jour du geste).
    expect((await refusal(marked({ modeChangeOn: '2026-09-30', firstOn: '2026-10-02' }))).message).toMatch(/trop éloignée de l’horloge/);
    expect(w.snapshot()).toBe(restored);
    expect(w.db().all('SELECT unit FROM automation_card_repeats')).toEqual([{ unit: 'day' }]);
    const atPoint = await w.replay('automation.saveRepeat', toWorkdays(w, id, { modeChangeOn: '2026-09-30', firstOn: '2026-10-02' }), 'point');
    expect(atPoint.ok, JSON.stringify(atPoint)).toBe(true);
    expect(w.db().all('SELECT unit, first_on FROM automation_card_repeats')).toEqual([{ unit: 'workday', first_on: '2026-10-02' }]);
  });

  it('2.22 bis [rouge attendu] répétition en pause : le changement est accepté et elle reste en pause', async () => {
    const w = await world();
    const id = await threeDays(w);
    await w.save({ id, paused: true });
    const st = await w.save(toWorkdays(w, id, { paused: true }));
    expect(st.cardRepeats[0]).toMatchObject({ unit: 'workday', paused: true });
  });
});

/* ================================================================================================ 2.23 : le changement explicite d'une échéance qui se répète */

describe('CAL-l 2.23 — changer la façon de compter d’une échéance qui se répète', () => {
  it('2.23 [rouge attendu] série « tous les 2 jours » en service sur « Rapport » (vendredi 07) : le jeudi 06, passage aux jours de travail ; l’échéance ne bouge pas ; au « Terminé » du 07 → mardi 11', async () => {
    const w = await world({ day: '2026-08-06' });
    const card = await w.card('Rapport', '2026-08-07');
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'day', every: 2, anchorDay: 1 } })).dueRepeats[0].series as string;
    const eventsBefore = w.events().length;
    const st = await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 }, modeChange: true });
    expect(st.dueRepeats[0]).toMatchObject({ series, unit: 'workday', every: 2 });
    expect((await call(w.app, 'items.get', { id: card.id })).fields.echeance).toBe('2026-08-07');
    const added = w.events().slice(eventsBefore);
    expect(added.map((e) => e.action)).toEqual(['automation.due_set']);
    expect(JSON.parse(added[0]!.data!).summary).toBe(`Échéance qui se répète : compte désormais en jours de travail sur ${card.ref}`);
    // Le 07, « Terminé » par l'écran sur le vrai module.
    w.day('2026-08-07');
    const def = (await call(w.app, 'projects.get', { id: w.projectId })).method.definition as MethodDefinition;
    const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: READ, dueDays: dueDaysFrom({ calendars: calendarsOf(await call(w.app, 'workcal.get')), readsPeople: true, me: 'Moi' }, '2026-08-07') });
    await w.app.call('board.setDone', { itemId: card.id, done: true });
    const repeat = (await w.list()).dueRepeats[0];
    const out = await runDueRepeat(callOf(w.app), { ctx, item: await w.app.call('items.get', { id: card.id }), series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today: '2026-08-07', station, rights: DUE_RIGHTS });
    expect(out.nextDue).toBe('2026-08-11'); // 09 en jours du calendrier
  });

  it('2.23 bis [rouge attendu] sans marque : refusé ; marque sans série en service : « Cochez d’abord… » ; marque et même mode : « compte déjà ainsi »', async () => {
    const w = await world({ day: '2026-08-06' });
    const card = await w.card('Rapport', '2026-08-07');
    const bare = await w.card('Bilan', '2026-08-07');
    await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'day', every: 2, anchorDay: 1 } });
    const before = w.snapshot();
    const set = (itemId: string, rule: unknown, extra: Record<string, unknown> = {}) => call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId, rule, ...extra });
    expect((await refusal(set(card.id, { unit: 'workday', every: 2, anchorDay: 1 }))).message).toContain(IMPLICIT_DUE);
    expect((await refusal(set(bare.id, { unit: 'workday', every: 2, anchorDay: 1 }, { modeChange: true }))).message).toBe(NO_SERIES);
    expect((await refusal(set(card.id, { unit: 'week', every: 1, anchorDay: 1 }, { modeChange: true }))).message).toBe(SAME_DUE);
    expect(w.snapshot()).toBe(before);
  });
});

/* ================================================================================================ 2.24 : le droit d'écrire la répétition */

describe('CAL-l 2.24 — droit d’écrire la répétition', () => {
  it('2.24 [rouge attendu : le contrat refuse le champ avant le code] en équipe, seul qui écrit la répétition change sa façon de compter ; refus de droit, rien n’est écrit', async () => {
    const x = await world();
    const id = await threeDays(x);
    const card = await x.card('Rapport', '2026-08-07');
    await call(x.app, 'automation.setDueRepeat', { projectId: x.projectId, itemId: card.id, rule: { unit: 'day', every: 2, anchorDay: 1 } });
    const owner = (await x.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const accounts: Record<string, string> = {};
    for (const p of await x.app.call('access.presets')) {
      if (!['responsable-projet', 'contributeur', 'observateur'].includes(p.key)) continue;
      const acc = await x.app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await x.app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      await x.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: x.projectId } });
      accounts[p.key] = acc.id;
    }
    const as = (k: string) => x.app.call('access.selectAccount', { accountId: accounts[k]! });
    const before = x.snapshot();
    const change = () => x.save(toWorkdays(x, id));
    const changeDue = () => call(x.app, 'automation.setDueRepeat', { projectId: x.projectId, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 }, modeChange: true });
    await as('contributeur');
    await expect(change()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await as('observateur');
    await expect(change()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(changeDue()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(x.snapshot()).toBe(before);
    await as('responsable-projet');
    expect((await change()).cardRepeats[0]).toMatchObject({ unit: 'workday' });
    expect((await changeDue()).dueRepeats[0]).toMatchObject({ unit: 'workday' });
    expect(owner.id).toBeTruthy();
  });
});

/* ================================================================================================ 2.25 : deux postes et le point */

describe('CAL-l 2.25 — deux postes et le point (vrais modules)', () => {
  async function pair(day: string) {
    const clk = { t: at(day) };
    const w = await pairWorld(BACKEND_MODULES, () => new Date(clk.t));
    other.push({ cleanup: () => env?.cleanup() });
    const b = await boards(w);
    const pid = b.one.p.id as string;
    const tpl = (await w.a.call('board.saveTemplate', { projectId: pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
    await settle(w);
    const id = (await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null })).cardRepeats[0].id as string;
    await call(w.a, 'automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-03', today: day, station });
    await call(w.a, 'automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-06', today: day, station });
    await settle(w);
    const values = (over: Record<string, unknown> = {}) => ({ projectId: pid, id, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null, ...over });
    return { w, clk, pid, id, values, set: (d: string) => (clk.t = at(d)) };
  }
  const text = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT id, method, state, reason, error FROM sync_ops WHERE method LIKE 'automation.%' ORDER BY rowid`));

  it('2.25 premier tiret [rouge attendu ; relance 1, R12, serveur-4 et couverture-8] B reçoit le changement de A, ouvre le 10 par `runOpening` sur le vrai module et crée UNE carte (le 09 de l’ancienne façon n’est pas proposé) ; A n’en crée pas de seconde', async () => {
    const x = await pair('2026-08-07');
    await call(x.w.a, 'automation.saveRepeat', x.values({ unit: 'workday', every: 2, firstOn: '2026-08-10', modeChangeOn: '2026-08-07' }));
    await settle(x.w);
    const shape = (a: BackendApp) => a.requireSession().db.all('SELECT unit, every, first_on FROM automation_card_repeats');
    const expected = [{ unit: 'workday', every: 2, first_on: '2026-08-10' }];
    expect(shape(x.w.n)).toEqual(expected); // B a reçu le changement
    expect(shape(x.w.a)).toEqual(expected);
    x.set('2026-08-10'); // sans cela le serveur refuse le 10 comme date à venir
    const open = async (a: BackendApp) => runOpening(callOf(a), { ctx: await context(a, x.pid), repeats: (await a.call('automation.list', { projectId: x.pid })).cardRepeats, today: '2026-08-10', station, rights: RIGHTS });
    const onB = await open(x.w.n);
    expect(onB.failures).toEqual([]);
    expect(onB.created.map((c) => c.date)).toEqual(['2026-08-10']);
    expect(onB.missed).toEqual([]);
    await settle(x.w);
    const onA = await open(x.w.a);
    expect(onA.failures).toEqual([]);
    expect(onA.created).toEqual([]);
    await settle(x.w);
    const points = (await x.w.a.call('items.list', { projectId: x.pid })).filter((i) => i.title === 'Point');
    expect(points).toHaveLength(1);
    const runs = (a: BackendApp) => a.requireSession().db.all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' ORDER BY occurrence_on`).map((r) => r.occurrence_on);
    expect(runs(x.w.p)).toEqual(['2026-08-03', '2026-08-06', '2026-08-10']);
  }, 400_000);

  it('2.25 course 1 [rouge attendu] B, qui n’a pas reçu le changement, met la répétition en pause : refusé au point (« … changée sur un autre poste … ») ; avec la vraie requête de l’écran (`paused` compris), les trois copies convergent', async () => {
    const x = await pair('2026-08-07');
    // Le geste de A, construit par l'aperçu de l'écran sur la ligne que A lit (relance 1, R8) : `paused` y est toujours.
    const repeat = (await call(x.w.a, 'automation.list', { projectId: x.pid })).cardRepeats[0];
    const days = dueDaysFrom({ calendars: calendarsOf(await call(x.w.a, 'workcal.get')), readsPeople: true, me: 'Camille' }, '2026-08-07')('');
    const preview = previewRepeatModeChange({ repeat, newUnit: 'workday', newEvery: 2, today: '2026-08-07', who: null, days });
    if (!preview.ok) throw new Error(preview.sentence);
    expect(preview.request).toMatchObject({ unit: 'workday', every: 2, firstOn: '2026-08-10', paused: false, modeChangeOn: '2026-08-07' });
    await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, ...preview.request });
    await sync(x.w.a);
    await call(x.w.n, 'automation.saveRepeat', x.values({ paused: true })); // ancienne unité, sans marque
    await settle(x.w);
    expect(refusedHere(x.w.n).filter((r) => r.method === 'automation.saveRepeat')).toHaveLength(1);
    expect(text(x.w.n)).toContain('La façon de compter de cette répétition a été changée sur un autre poste');
    const own = (a: BackendApp) => a.requireSession().db.all('SELECT unit, every, first_on, paused FROM automation_card_repeats');
    // Le changement de A porte `paused: false` : B le reçoit en entier et sa mise en pause refusée est levée. Les trois copies sont égales (R8 : le « constat » d'une pause restée appliquée ne valait que pour un geste sans `paused`, que l'écran n'envoie jamais ; il reste pour un poste ancien, L4).
    const expected = [{ unit: 'workday', every: 2, first_on: '2026-08-10', paused: 0 }];
    expect(own(x.w.p)).toEqual(expected);
    expect(own(x.w.a)).toEqual(expected);
    expect(own(x.w.n)).toEqual(expected);
  }, 400_000);

  it('2.25 course 2 [rouge attendu] B crée la carte du 12 (ancienne façon) ; A, sans l’avoir reçue, change avec la prochaine date 12 : refusé au point (« … a changé entre-temps … »)', async () => {
    const x = await pair('2026-08-07');
    x.set('2026-08-12');
    await call(x.w.n, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: x.id, occurrenceOn: '2026-08-12', today: '2026-08-12', station });
    await call(x.w.a, 'automation.saveRepeat', x.values({ unit: 'workday', every: 2, firstOn: '2026-08-12', modeChangeOn: '2026-08-12' }));
    await sync(x.w.n);
    // Relance 1, R1 : le refus du point réaligne A (voir 2.28) ; sa copie reprend « jours » au lieu de garder l'écriture refusée.
    expect((await x.w.a.call('sync.syncNow')).realigned).toBe(true);
    await settle(x.w);
    expect(text(x.w.a)).toContain('La répétition a changé entre-temps (une carte a été faite)');
    expect(x.w.p.requireSession().db.all('SELECT unit FROM automation_card_repeats')).toEqual([{ unit: 'day' }]);
    expect(x.w.a.requireSession().db.all('SELECT unit FROM automation_card_repeats')).toEqual([{ unit: 'day' }]);
  }, 400_000);

  it('2.25 course 3 (limite L2) [rouge attendu] B a créé au point une carte du 09, antérieure au geste de A : le changement de A est accepté et la suite part de sa prochaine date', async () => {
    const x = await pair('2026-08-07');
    x.set('2026-08-09');
    await call(x.w.n, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: x.id, occurrenceOn: '2026-08-09', today: '2026-08-09', station });
    x.set('2026-08-12');
    // Relance 1, R12 (serveur-15) : la prochaine date que calcule l'écran de A. Sa dernière carte connue est le jeudi 06 ; 2 jours de travail plus loin : le 10, puis le 12 ;
    // le geste date du 12 (la date ne peut pas être passée) : D0 = le mercredi 12. Le 13 n'est pas une date de cette suite.
    await call(x.w.a, 'automation.saveRepeat', x.values({ unit: 'workday', every: 2, firstOn: '2026-08-12', modeChangeOn: '2026-08-12' }));
    await sync(x.w.n);
    await settle(x.w);
    const rows = (a: BackendApp) => a.requireSession().db.all('SELECT unit, first_on FROM automation_card_repeats');
    expect(rows(x.w.p)).toEqual([{ unit: 'workday', first_on: '2026-08-12' }]);
    expect(rows(x.w.a)).toEqual(rows(x.w.p));
    expect(rows(x.w.n)).toEqual(rows(x.w.p));
    expect(x.w.p.requireSession().db.all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' ORDER BY occurrence_on`).map((r) => r.occurrence_on)).toEqual(['2026-08-03', '2026-08-06', '2026-08-09']);
    // La suite part de la prochaine date de A (le 12), pas de la carte du 09 de B (qui donnerait le 11) : le 11 est refusé, le 12 et le 14 sont acceptés à leur jour.
    const begin = (on: string) => call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: x.id, occurrenceOn: on, today: on, station });
    x.set('2026-08-12');
    await expect(call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: x.id, occurrenceOn: '2026-08-11', today: '2026-08-12', station })).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_OCCURRENCE });
    // Relance 2, Q7 (essais-3) : le 13 serait la suite de la carte du 09 de B (le 11, puis le 13) ; il est refusé parce que la suite part de la première date, le 12 (garde « pas avant la première date » de `isWorkdayOccurrence`) ; le 11, lui, est refusé par la garde « avant la première date ».
    x.set('2026-08-13');
    await expect(call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: x.id, occurrenceOn: '2026-08-13', today: '2026-08-13', station })).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_OCCURRENCE });
    x.set('2026-08-12');
    await expect(begin('2026-08-12')).resolves.toMatchObject({ occurrenceOn: '2026-08-12' });
    x.set('2026-08-14');
    await expect(begin('2026-08-14')).resolves.toMatchObject({ occurrenceOn: '2026-08-14' });
  }, 400_000);
});

/* ================================================================================================ 2.28 : relance 1, R1 — un refus définitif du changement réaligne l'auteur */

describe('CAL-l 2.28 — R1 : le point refuse le changement de la façon de compter ; l’auteur reprend l’état du point (vrais modules, deux postes et le point)', () => {
  /** Synchronisation de l'auteur : le réalignement est attendu (contrairement à `sync` de `t11-montage`, qui l'interdit). */
  const syncRealigned = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    return run;
  };
  const cardRows = (a: BackendApp) => a.requireSession().db.all('SELECT unit, every, first_on, paused FROM automation_card_repeats');
  const dueRows = (a: BackendApp) => a.requireSession().db.all('SELECT unit, every, target_card FROM automation_due_repeats');
  // Un seul changement refusé dans chaque scénario : forme exacte au singulier. Les `not.toMatch` gardent les deux nombres.
  const REALIGN_SAID = /1 changement de la façon de compter refusé par le point : la copie reprend l’état du point/;
  const REALIGN_SAID_ANY = /changements? de la façon de compter refusés? par le point : la copie reprend l’état du point/;

  async function pair(day: string) {
    const clk = { t: at(day) };
    const w = await pairWorld(BACKEND_MODULES, () => new Date(clk.t));
    other.push({ cleanup: () => env?.cleanup() });
    const b = await boards(w);
    return { w, clk, b, pid: b.one.p.id as string, set: (d: string) => (clk.t = at(d)) };
  }
  const readDays = async (x: BackendApp, today: string) => dueDaysFrom({ calendars: calendarsOf(await call(x, 'workcal.get')), readsPeople: true, me: 'Camille' }, today)('');

  it('2.28 course 2 [rouge attendu] A change comme l’écran (aperçu, `paused` compris) ; B a créé la carte du 12 : le point refuse ; A reprend « tous les 3 jours », rien d’une seconde cadence, l’écriture refusée est au dossier de récupération et la synchronisation le dit', async () => {
    const x = await pair('2026-08-07');
    const tpl = (await call(x.w.a, 'board.saveTemplate', { projectId: x.pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
    await settle(x.w);
    const id = (await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, templateId: tpl, column: x.b.one.b.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null })).cardRepeats[0].id as string;
    for (const on of ['2026-08-03', '2026-08-06']) await call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: '2026-08-07', station });
    await settle(x.w);
    x.set('2026-08-12');
    await call(x.w.n, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-12', today: '2026-08-12', station });
    await sync(x.w.n);
    // Le geste de A, construit par l'aperçu de l'écran sur la ligne que A lit (sans la carte du 12).
    const repeat = (await call(x.w.a, 'automation.list', { projectId: x.pid })).cardRepeats[0];
    const preview = previewRepeatModeChange({ repeat, newUnit: 'workday', newEvery: 2, today: '2026-08-12', who: null, days: await readDays(x.w.a, '2026-08-12') });
    if (!preview.ok) throw new Error(preview.sentence);
    expect(preview.request).toMatchObject({ unit: 'workday', every: 2, paused: false, modeChangeOn: '2026-08-12' });
    await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, ...preview.request });
    const run = await syncRealigned(x.w.a);
    expect(refusedHere(x.w.a).filter((r) => r.method === 'automation.saveRepeat')).toHaveLength(1); // la prémisse : le point a refusé (MOVED)
    expect(run.realigned).toBe(true);
    expect(run.message).toMatch(REALIGN_SAID);
    await settle(x.w);
    const point = cardRows(x.w.p);
    expect(point).toEqual([{ unit: 'day', every: 3, first_on: '2026-08-03', paused: 0 }]);
    expect(cardRows(x.w.a)).toEqual(point);
    expect(cardRows(x.w.n)).toEqual(point);
    // A réclame une date de la cadence refusée : refusée à l'origine ; au point, aucune carte d'une seconde cadence.
    x.set('2026-08-14');
    await expect(call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-14', today: '2026-08-14', station })).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_OCCURRENCE });
    await settle(x.w);
    expect(x.w.p.requireSession().db.all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' ORDER BY occurrence_on`).map((r) => r.occurrence_on)).toEqual(['2026-08-03', '2026-08-06', '2026-08-12']);
    const kept = (await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.saveRepeat');
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ kind: 'operation', reason: 'refused' });
  }, 400_000);

  it('2.28 échéance (RC1-7) [rouge attendu] B avance la série ; A, sans l’avoir reçu, change comme l’écran : le point refuse (« … a avancé entre-temps … ») ; la série de A reprend l’unité du point', async () => {
    const x = await pair('2026-08-07');
    const card = await call(x.w.a, 'items.create', { projectId: x.pid, typeKey: 'action', title: 'Rapport', fields: { echeance: '2026-08-07' } });
    await call(x.w.a, 'board.placeCard', { itemId: card.id, viewKey: MVIEW, columnId: x.b.one.b.id });
    await call(x.w.a, 'board.setDone', { itemId: card.id, done: true });
    await settle(x.w);
    const rule = { unit: 'day', every: 2, anchorDay: 1 };
    const series = (await call(x.w.a, 'automation.setDueRepeat', { projectId: x.pid, itemId: card.id, rule })).dueRepeats[0].series as string;
    await settle(x.w);
    const run = await call(x.w.n, 'automation.beginRun', { projectId: x.pid, sourceKind: 'due', sourceId: series, cardId: card.id, occurrenceOn: '2026-08-07', today: '2026-08-07', station });
    const next = await call(x.w.n, 'items.create', { projectId: x.pid, typeKey: 'action', title: 'Rapport', fields: { echeance: '2026-08-09' } });
    await call(x.w.n, 'automation.finishRun', { projectId: x.pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: next.id, created: true, changes: [] }] }), nextCard: next.id });
    await sync(x.w.n);
    const repeat = (await call(x.w.a, 'automation.list', { projectId: x.pid })).dueRepeats[0];
    const preview = previewDueModeChange({ repeat, dueOn: '2026-08-07', newUnit: 'workday', newEvery: 2, who: null, days: await readDays(x.w.a, '2026-08-07') });
    if (!preview.ok) throw new Error(preview.sentence);
    await call(x.w.a, 'automation.setDueRepeat', { projectId: x.pid, itemId: card.id, ...preview.request });
    const synced = await syncRealigned(x.w.a);
    expect(refusedHere(x.w.a).filter((r) => r.method === 'automation.setDueRepeat')).toHaveLength(1); // la prémisse : le point a refusé (« a avancé entre-temps »)
    expect(synced.realigned).toBe(true);
    expect(synced.message).toMatch(REALIGN_SAID);
    await settle(x.w);
    const point = dueRows(x.w.p);
    expect(point).toEqual([{ unit: 'day', every: 2, target_card: next.id }]);
    expect(dueRows(x.w.a)).toEqual(point);
    expect(dueRows(x.w.n)).toEqual(point);
    const kept = (await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.setDueRepeat');
    expect(kept).toHaveLength(1);
  }, 400_000);

  /** Une répétition « tous les 3 jours » avec ses cartes du 03 et du 06, et le changement vers « 2 jours de travail » fait sur A puis reçu au point (`send` faux : fait sur A, pas encore envoyé). */
  async function changedOnA(send = true) {
    const x = await pair('2026-08-07');
    const tpl = (await call(x.w.a, 'board.saveTemplate', { projectId: x.pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
    await settle(x.w);
    const base = { projectId: x.pid, viewKey: MVIEW, templateId: tpl, column: x.b.one.b.id, dueOffset: null };
    const id = (await call(x.w.a, 'automation.saveRepeat', { ...base, unit: 'day', every: 3, firstOn: '2026-08-03' })).cardRepeats[0].id as string;
    for (const on of ['2026-08-03', '2026-08-06']) await call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: '2026-08-07', station });
    await settle(x.w);
    await call(x.w.a, 'automation.saveRepeat', { ...base, id, unit: 'workday', every: 2, firstOn: '2026-08-10', paused: false, modeChangeOn: '2026-08-07' });
    if (send) await sync(x.w.a);
    return { ...x, id, base };
  }
  const text = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT id, method, state, reason, error FROM sync_ops WHERE method LIKE 'automation.%' ORDER BY rowid`));
  const realignEvents = (a: BackendApp) => a.requireSession().db.all<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realign_required'`).filter((e) => e.data.includes('modeChangesRefused'));

  /**
   * Relance 2, Q1 (r1-3) : A fait le geste (refusé par le point, B a créé la carte du 12) ; avant la synchronisation, A fait d'autres écritures dont l'heure d'origine
   * est en avance de 10 min sur l'horloge du point : le point répond `retry` (CLOCK) et les garde « à envoyer » pendant le réalignement. Correctif d'ORCH à l'intégration
   * g30 (`q1-q3-1`, `q1-q3-2`) : après le réalignement, un réglage de répétition en attente est rejoué AVEC le juge (`reapplyAfterRealign`, sans source « reçue ») ;
   * les autres portes du même défaut (écriture pendant le cycle, réalignement en échec, autre compte, échéance passée sur une autre carte) sont dans `cal-l-integration.test.ts`.
   */
  async function gestureThenHeld(second: 'same-repeat' | 'other-repeat', aheadMs = 10 * 60_000) {
    const x = await pair('2026-08-07');
    const tpl = (await call(x.w.a, 'board.saveTemplate', { projectId: x.pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
    await settle(x.w);
    const base = { projectId: x.pid, viewKey: MVIEW, templateId: tpl, column: x.b.one.b.id, dueOffset: null };
    const make = async (unit: string, every: number) => (await call(x.w.a, 'automation.saveRepeat', { ...base, unit, every, firstOn: '2026-08-03' })).cardRepeats.at(-1).id as string;
    const id = await make('day', 3);
    const other = await make('week', 1);
    for (const on of ['2026-08-03', '2026-08-06']) await call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: '2026-08-07', station });
    await settle(x.w);
    x.set('2026-08-12');
    await call(x.w.n, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-12', today: '2026-08-12', station });
    await sync(x.w.n);
    const repeat = (await call(x.w.a, 'automation.list', { projectId: x.pid })).cardRepeats.find((r: { id: string }) => r.id === id);
    const preview = previewRepeatModeChange({ repeat, newUnit: 'workday', newEvery: 2, today: '2026-08-12', who: null, days: await readDays(x.w.a, '2026-08-12') });
    if (!preview.ok) throw new Error(preview.sentence);
    await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, ...preview.request });
    x.clk.t = at('2026-08-12') + aheadMs;
    if (second === 'same-repeat') await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, ...preview.request, paused: true, modeChangeOn: undefined });
    else await call(x.w.a, 'automation.saveRepeat', { ...base, id: other, unit: 'week', every: 1, firstOn: '2026-08-03', paused: true });
    // Horloge du point : 10:00 du jour 12 ; les écritures de 10:10 sont en avance de plus de 5 min (`aheadMs` nul : aucun écart, tout part dans le même lot et reçoit une réponse définitive).
    const spy = vi.spyOn(Date, 'now').mockReturnValue(at('2026-08-12'));
    let run: Awaited<ReturnType<typeof syncRealigned>>;
    try {
      run = await syncRealigned(x.w.a);
    } finally {
      spy.mockRestore();
    }
    return { ...x, id, other, run };
  }

  it('2.28 A3 [rouge attendu ; relance 2, Q1 ; correctif d’ORCH à l’intégration g30] une pause de la MÊME répétition gardée par `retry` CLOCK pendant l’envoi n’est pas réappliquée après le réalignement (rejeu avec le juge) : elle reste « à envoyer », puis le point la refuse ; les lignes de A, du point et de B sont égales, rien d’une seconde cadence, chaque écriture est comptée une fois', async () => {
    const x = await gestureThenHeld('same-repeat');
    // Les prémisses : le geste seul est refusé par le point (MOVED), la pause est gardée par CLOCK ; le bilan compte chaque écriture une fois.
    expect(refusedHere(x.w.a).filter((r) => r.method === 'automation.saveRepeat')).toHaveLength(1);
    expect(text(x.w.a)).toContain(MOVED.slice(0, 60));
    expect(x.run.refused).toBe(1);
    expect(x.run.waiting).toBe(1);
    expect(x.run.message).toContain('1 refusée par le point');
    expect(x.run.message).toContain('1 gardée à envoyer');
    expect(x.run.realigned).toBe(true);
    expect(x.run.message).toMatch(REALIGN_SAID);
    expect(x.run.recovered).toBe(1);
    // Dès la fin de ce cycle, avant tout autre échange : la pause n'est pas appliquée (la copie de A est celle du point) et elle n'est pas perdue (« à envoyer », avec la phrase du juge).
    const point = cardRows(x.w.p);
    expect(point.filter((r) => r.unit === 'day')).toEqual([{ unit: 'day', every: 3, first_on: '2026-08-03', paused: 0 }]);
    expect(cardRows(x.w.a)).toEqual(point);
    expect(x.run.message).not.toMatch(/écritures? en attente réappliquées?/);
    const held = x.w.a.requireSession().db.all<{ reason: string | null; error: string }>(`SELECT reason, error FROM sync_ops WHERE method = 'automation.saveRepeat' AND state = 'pending'`);
    expect(held).toHaveLength(1);
    expect(held[0]!.reason).toBe('at-return');
    expect(JSON.parse(held[0]!.error)).toEqual({ code: 'VALIDATION', message: IMPLICIT_CARD });
    expect((await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.saveRepeat')).toHaveLength(1); // le geste, versé par le réalignement
    // Synchronisation suivante : la pause part, le point la refuse (changement implicite, sans marque : aucun réalignement de plus).
    const next = await sync(x.w.a);
    expect(next.refused).toBe(1);
    expect(next.sent).toBe(0);
    const refused = x.w.a.requireSession().db.all<{ error: string }>(`SELECT error FROM sync_ops WHERE method = 'automation.saveRepeat' AND state = 'refused' ORDER BY local_seq`);
    expect(refused.map((r) => (JSON.parse(r.error) as { message: string }).message)).toEqual([MOVED, IMPLICIT_CARD]);
    expect(x.w.a.requireSession().db.all(`SELECT 1 FROM sync_ops WHERE method = 'automation.saveRepeat' AND state = 'pending'`)).toEqual([]);
    await settle(x.w);
    expect(cardRows(x.w.p)).toEqual(point);
    expect(cardRows(x.w.a)).toEqual(point);
    expect(cardRows(x.w.n)).toEqual(point);
    // A réclame une date de la cadence refusée : refusée à l'origine ; au point, aucune carte d'une seconde cadence.
    x.set('2026-08-14');
    await expect(call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: x.id, occurrenceOn: '2026-08-14', today: '2026-08-14', station })).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_OCCURRENCE });
    await settle(x.w);
    expect(x.w.p.requireSession().db.all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' AND source_id = ? ORDER BY occurrence_on`, x.id).map((r) => r.occurrence_on)).toEqual(['2026-08-03', '2026-08-06', '2026-08-12']);
  }, 400_000);

  it('2.28 même lot [rouge attendu ; revue g30, q1-q3-4] le geste et une pause de la MÊME répétition partent dans le MÊME lot, sans écart d’horloge : le point refuse les deux et le bilan compte chaque écriture UNE fois (« 2 refusées par le point ») ; lignes égales, les deux écritures au dossier de récupération', async () => {
    const x = await gestureThenHeld('same-repeat', 0);
    expect(x.run.waiting).toBe(0); // la prémisse : rien n'est gardé, les deux écritures ont reçu une réponse définitive du point
    expect(refusedHere(x.w.a).filter((r) => r.method === 'automation.saveRepeat')).toHaveLength(2);
    expect(text(x.w.a)).toContain(MOVED.slice(0, 60)); // le geste
    expect(text(x.w.a)).toContain(IMPLICIT_CARD.slice(0, 60)); // la pause, refusée par le point lui-même
    expect(x.run.refused).toBe(2);
    expect(x.run.message).toContain('2 refusées par le point');
    expect(x.run.realigned).toBe(true);
    expect(x.run.recovered).toBe(2);
    await settle(x.w);
    const point = cardRows(x.w.p);
    expect(point.filter((r) => r.unit === 'day')).toEqual([{ unit: 'day', every: 3, first_on: '2026-08-03', paused: 0 }]);
    expect(cardRows(x.w.a)).toEqual(point);
    expect(cardRows(x.w.n)).toEqual(point);
    const kept = (await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.saveRepeat');
    expect(kept).toHaveLength(2);
    for (const k of kept) expect(k).toMatchObject({ kind: 'operation', reason: 'refused' });
  }, 400_000);

  it('2.28 A3 témoin neuf : une écriture en attente sur une AUTRE répétition reste réappliquée (jamais envoyée au dossier)', async () => {
    const x = await gestureThenHeld('other-repeat');
    expect(x.run.realigned).toBe(true);
    expect(x.run.refused).toBe(1); // le geste seul
    expect(x.run.message).toContain('1 écriture en attente réappliquée');
    const row = x.w.a.requireSession().db.get<{ paused: number }>('SELECT paused FROM automation_card_repeats WHERE id = ?', x.other);
    expect(row?.paused).toBe(1);
    const kept = (await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.saveRepeat');
    expect(kept).toHaveLength(1); // le seul geste refusé
    await settle(x.w);
    expect(x.w.p.requireSession().db.get<{ paused: number }>('SELECT paused FROM automation_card_repeats WHERE id = ?', x.other)?.paused).toBe(1);
  }, 400_000);

  it('2.28 Q3 [rouge attendu ; relance 2, r1-4] le réalignement échoue (point injoignable pour l’état réduit) : la synchronisation ne promet PAS « la copie reprend l’état du point » ; elle dit que le poste garde le changement jusqu’au réalignement, essayé à chaque synchronisation, et que l’écriture refusée ira alors au dossier ; aucune phrase de portée', async () => {
    const x = await pair('2026-08-07');
    const tpl = (await call(x.w.a, 'board.saveTemplate', { projectId: x.pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
    await settle(x.w);
    const id = (await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, templateId: tpl, column: x.b.one.b.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null })).cardRepeats[0].id as string;
    for (const on of ['2026-08-03', '2026-08-06']) await call(x.w.a, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: '2026-08-07', station });
    await settle(x.w);
    x.set('2026-08-12');
    await call(x.w.n, 'automation.beginRun', { projectId: x.pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-12', today: '2026-08-12', station });
    await sync(x.w.n);
    const repeat = (await call(x.w.a, 'automation.list', { projectId: x.pid })).cardRepeats[0];
    const preview = previewRepeatModeChange({ repeat, newUnit: 'workday', newEvery: 2, today: '2026-08-12', who: null, days: await readDays(x.w.a, '2026-08-12') });
    if (!preview.ok) throw new Error(preview.sentence);
    await call(x.w.a, 'automation.saveRepeat', { projectId: x.pid, viewKey: MVIEW, ...preview.request });
    const down = vi.spyOn(SyncService.prototype, 'fetchReducedSnapshot').mockRejectedValue(new PosError('UNSUPPORTED', 'Point injoignable (essai).'));
    let run: Awaited<ReturnType<typeof syncRealigned>>;
    try {
      run = await syncRealigned(x.w.a);
    } finally {
      down.mockRestore();
    }
    expect(run.realigned).toBe(false);
    expect(refusedHere(x.w.a).filter((r) => r.method === 'automation.saveRepeat')).toHaveLength(1);
    expect(run.message).not.toMatch(REALIGN_SAID_ANY);
    expect(run.message).not.toContain('la copie reprend l’état du point');
    expect(run.message).not.toContain('portée de la copie différente');
    expect(run.message).toContain('1 changement de la façon de compter refusé par le point : ce poste garde encore le changement refusé');
    expect(run.message).toContain('essayé à chaque synchronisation');
    expect(run.message).toContain('dossier de récupération');
    expect(cardRows(x.w.a)).toEqual([{ unit: 'workday', every: 2, first_on: '2026-08-12', paused: 0 }]); // la copie garde encore le changement : c'est ce que la phrase dit
    // La synchronisation suivante, point rétabli : le réalignement aboutit et la phrase d'alors est celle d'un réalignement réussi.
    const later = await syncRealigned(x.w.a);
    expect(later.realigned).toBe(true);
    expect(cardRows(x.w.a)).toEqual(cardRows(x.w.p));
    expect((await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.saveRepeat')).toHaveLength(1);
  }, 400_000);

  it('2.28 A2 témoin : le geste (10:00) et la même pause (10:10) partent dans le MÊME envoi ; le point ACCEPTE le geste et garde la pause par `retry` (CLOCK) : aucun réalignement, rien n’est versé au dossier, la pause reste « à envoyer » puis s’applique partout', async () => {
    const x = await changedOnA(false);
    x.clk.t = at('2026-08-07') + 10 * 60_000;
    await call(x.w.a, 'automation.saveRepeat', { ...x.base, id: x.id, unit: 'workday', every: 2, firstOn: '2026-08-10', paused: true });
    const spy = vi.spyOn(Date, 'now').mockReturnValue(at('2026-08-07'));
    let run: Awaited<ReturnType<typeof syncRealigned>>;
    try {
      run = await syncRealigned(x.w.a);
    } finally {
      spy.mockRestore();
    }
    // Revue g30 (textes-essais-3) : la prémisse est assertée. Le geste est accepté dans cet envoi, et la pause y a bien été gardée par CLOCK (réponse `retry`) avant d'être appliquée.
    const ops = x.w.a.requireSession().db.all<{ state: string; error: string | null }>(`SELECT state, error FROM sync_ops WHERE method = 'automation.saveRepeat' ORDER BY local_seq`);
    expect(ops.map((o) => o.state)).toEqual(['applied', 'applied', 'pending']); // la création, le geste, la pause
    expect(JSON.parse(ops[2]!.error ?? '{}')).toMatchObject({ code: 'CLOCK' });
    expect(run.waiting).toBe(1);
    expect(run.message).toContain('1 gardée à envoyer');
    expect(run.refused).toBe(0);
    expect(run.realigned).toBeUndefined();
    expect(cardRows(x.w.p)).toEqual([{ unit: 'workday', every: 2, first_on: '2026-08-10', paused: 0 }]); // au point : le geste, pas encore la pause
    expect(cardRows(x.w.a)).toEqual([{ unit: 'workday', every: 2, first_on: '2026-08-10', paused: 1 }]); // sur A : la pause est toujours là
    x.clk.t = at('2026-08-08');
    await settle(x.w);
    expect(cardRows(x.w.a)).toEqual(cardRows(x.w.p));
    expect(cardRows(x.w.n)).toEqual(cardRows(x.w.p));
    expect(cardRows(x.w.p)[0]).toMatchObject({ unit: 'workday', paused: 1 });
    expect((await call(x.w.a, 'sync.recoveryList')).items.filter((i: { method: string | null }) => i.method === 'automation.saveRepeat')).toEqual([]);
  }, 400_000);

  it('2.28 témoin : un refus (`VALIDATION`) d’une écriture SANS marque ne réaligne pas ; la copie garde son écriture (changement implicite, B met la répétition en pause avec l’ancienne unité)', async () => {
    const x = await changedOnA();
    await call(x.w.n, 'automation.saveRepeat', { ...x.base, id: x.id, unit: 'day', every: 3, firstOn: '2026-08-03', paused: true });
    const run = await x.w.n.call('sync.syncNow');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(refusedHere(x.w.n).filter((r) => r.method === 'automation.saveRepeat')).toHaveLength(1);
    expect(text(x.w.n)).toContain(IMPLICIT_CARD.slice(0, 60));
    expect(run.message).not.toMatch(REALIGN_SAID_ANY);
    expect(realignEvents(x.w.n)).toEqual([]);
    expect(x.w.n.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = 'realign_requested'`)).toBeUndefined();
  }, 400_000);

  it('2.28 témoin : un refus `FORBIDDEN` d’un changement marqué (droit retiré au point) ne passe pas par ce réalignement', async () => {
    const x = await changedOnA();
    await settle(x.w);
    // B change à son tour (revenir aux jours) hors ligne, puis perd son droit sur le projet au point.
    const repeat = (await call(x.w.n, 'automation.list', { projectId: x.pid })).cardRepeats[0];
    const preview = previewRepeatModeChange({ repeat, newUnit: 'day', newEvery: 3, today: '2026-08-07', who: null, days: null });
    if (!preview.ok) throw new Error(preview.sentence);
    await call(x.w.n, 'automation.saveRepeat', { ...x.base, ...preview.request });
    await call(x.w.a, 'access.shareProject', { projectId: x.pid, accountId: x.w.nina.id, level: 'none' });
    await sync(x.w.a);
    const run = await x.w.n.call('sync.syncNow');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(text(x.w.n)).toContain('FORBIDDEN');
    expect(run.message).not.toMatch(REALIGN_SAID_ANY);
    expect(realignEvents(x.w.n)).toEqual([]);
  }, 400_000);
});

/* ================================================================================================ 2.26 : poste ancien (R-ANCIEN) */

/** Schémas d'avant CAL-l (recopiés ici) : ni l'unité « jours de travail », ni `modeChangeOn`, ni `modeChange`. */
const OLD_SAVE_REPEAT = z.strictObject({
  projectId: z.string(),
  id: z.string().optional(),
  viewKey: z.string(),
  templateId: z.string(),
  column: z.string(),
  unit: z.enum(['day', 'week', 'month']),
  every: z.number().int().min(1).max(365),
  firstOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueOffset: z.number().int().min(0).max(365).nullable(),
  paused: z.boolean().optional(),
});
const OLD_SET_DUE_REPEAT = z.strictObject({
  projectId: z.string(),
  itemId: z.string(),
  rule: z.strictObject({ unit: z.enum(['day', 'week', 'month']), every: z.number().int().min(1).max(365), anchorDay: z.number().int().min(1).max(31) }).nullable(),
  paused: z.boolean().optional(),
});

describe('CAL-l 2.26 — poste ancien (R-ANCIEN)', () => {
  it('2.26 [rouge attendu] récepteur à contrat ancien : les opérations marquées ou « jours de travail » sont reçues non appliquées, le rejeu continue', async () => {
    const clk = { t: at('2026-08-07') };
    const w = await pairWorld(BACKEND_MODULES, () => new Date(clk.t));
    other.push({ cleanup: () => env?.cleanup() });
    const b = await boards(w);
    const pid = b.one.p.id as string;
    const tpl = (await w.a.call('board.saveTemplate', { projectId: pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
    const card = b.cards[0]!;
    await w.a.call('items.update', { id: card.id, rev: card.rev, fields: { echeance: '2026-08-07' } });
    await w.a.call('board.placeCard', { itemId: card.id, viewKey: MVIEW, columnId: b.one.a.id });
    // Relance 1, R12 (serveur-3, couverture-7) : une seconde carte avec une échéance et sans série, pour la création « jours de travail » du `setDueRepeat`.
    const second = b.cards[1]!;
    await w.a.call('items.update', { id: second.id, rev: second.rev, fields: { echeance: '2026-08-07' } });
    await settle(w);
    const id = (await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'day', every: 3, firstOn: '2026-08-03', dueOffset: null })).cardRepeats[0].id as string;
    await call(w.a, 'automation.setDueRepeat', { projectId: pid, itemId: card.id, rule: { unit: 'day', every: 2, anchorDay: 1 } });
    await settle(w);
    // L'ancien contrat : le poste B ne sait ni l'unité, ni les marques. Les gestes de A (unité, marque de la carte, marque de l'échéance) lui arrivent.
    const mark = w.a.requireSession().db.get<{ m: number | null }>(`SELECT MAX(rowid) AS m FROM sync_ops`)?.m ?? 0; // point de départ des opérations de A suivies ci-dessous
    await call(w.a, 'automation.saveRepeat', { projectId: pid, id, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'workday', every: 2, firstOn: '2026-08-10', dueOffset: null, modeChangeOn: '2026-08-07' });
    await call(w.a, 'automation.setDueRepeat', { projectId: pid, itemId: card.id, rule: { unit: 'workday', every: 2, anchorDay: 1 }, modeChange: true });
    // Les créations « jours de travail » sans marque, une par méthode, et une création ordinaire « semaines » (acceptée par l'ancien contrat), puis une écriture ordinaire.
    await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'workday', every: 2, firstOn: '2026-08-10', dueOffset: null });
    await call(w.a, 'automation.setDueRepeat', { projectId: pid, itemId: second.id, rule: { unit: 'workday', every: 2, anchorDay: 1 } });
    await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, unit: 'week', every: 1, firstOn: '2026-08-10', dueOffset: null });
    await w.a.call('items.create', { projectId: pid, typeKey: 'action', title: 'Après les refus', fields: {} });
    await sync(w.a); // poussé sous le contrat d'aujourd'hui : le point accepte les opérations de A
    const saved = { save: API_PARAM_SCHEMAS['automation.saveRepeat'], due: API_PARAM_SCHEMAS['automation.setDueRepeat'] };
    try {
      (API_PARAM_SCHEMAS as Record<string, unknown>)['automation.saveRepeat'] = OLD_SAVE_REPEAT;
      (API_PARAM_SCHEMAS as Record<string, unknown>)['automation.setDueRepeat'] = OLD_SET_DUE_REPEAT;
      await sync(w.n); // seul le récepteur B tire sous le contrat ancien
    } finally {
      (API_PARAM_SCHEMAS as Record<string, unknown>)['automation.saveRepeat'] = saved.save;
      (API_PARAM_SCHEMAS as Record<string, unknown>)['automation.setDueRepeat'] = saved.due;
    }
    // Chaque opération de A est suivie par son id de `sync_ops` jusque dans `sync_received` de B (précédent `b2-champs-deux-postes.test.ts:150-155`) : son issue, pas « au moins une ».
    const sentOps = w.a.requireSession().db.all<{ id: string; method: string; params: string }>(`SELECT id, method, params FROM sync_ops WHERE rowid > ? AND (method LIKE 'automation.%' OR method = 'items.create') ORDER BY rowid`, mark);
    const shapeOf = (o: { method: string; params: string }) => {
      const p = JSON.parse(o.params) as { unit?: string; id?: string; modeChangeOn?: string; modeChange?: boolean; itemId?: string; rule?: { unit: string } | null; title?: string };
      return `${o.method} ${p.rule?.unit ?? p.unit ?? p.title}${p.id ? ' id' : ''}${p.modeChangeOn || p.modeChange ? ' marqué' : ''}${p.itemId === second.id ? ' autre carte' : ''}`;
    };
    expect(sentOps.map(shapeOf)).toEqual([
      'automation.saveRepeat workday id marqué',
      'automation.setDueRepeat workday marqué',
      'automation.saveRepeat workday',
      'automation.setDueRepeat workday autre carte',
      'automation.saveRepeat week',
      'items.create Après les refus',
    ]);
    const outcomeOf = new Map(w.n.requireSession().db.all<{ id: string; outcome: string }>(`SELECT id, outcome FROM sync_received`).map((r) => [r.id, r.outcome]));
    expect(sentOps.map((o) => outcomeOf.get(o.id))).toEqual(['failed', 'failed', 'failed', 'failed', 'applied', 'applied']);
    // Les répétitions de B restent en « jours » (la création « semaines » est acceptée) ; la série de l'échéance reste « jours », aucune sur l'autre carte.
    expect(w.n.requireSession().db.all('SELECT unit, every, first_on FROM automation_card_repeats ORDER BY unit')).toEqual([
      { unit: 'day', every: 3, first_on: '2026-08-03' },
      { unit: 'week', every: 1, first_on: '2026-08-10' },
    ]);
    expect(w.n.requireSession().db.all('SELECT unit, every FROM automation_due_repeats')).toEqual([{ unit: 'day', every: 2 }]);
    // Le rejeu continue : l'écriture ordinaire de A arrive sur B.
    expect((await w.n.call('items.list', { projectId: pid })).some((i) => i.title === 'Après les refus')).toBe(true);
  }, 400_000);

  it('2.26 bis [rouge attendu] opération d’un poste ancien rejouée au point : ancienne unité et ancienne première date, sans marque, sur une répétition passée en jours de travail → refusé, rien n’est écrit', async () => {
    const w = await world();
    const id = await threeDays(w);
    await w.save(toWorkdays(w, id));
    const before = w.snapshot();
    const r = await refusalAt(w.replay('automation.saveRepeat', w.values({ id, unit: 'day', every: 3, firstOn: '2026-08-03' }), 'point'));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toContain(IMPLICIT_CARD);
    expect(w.snapshot()).toBe(before);
  });

  it('2.26 ter [rouge attendu ; relance 1, R12, couverture-9] carte créée par un poste ancien à une date de l’ancienne façon (vendredi 21 = 03 + 6 × 3) : acceptée au point ; la suite « jours de travail » repart d’elle (24 refusé, 25 accepté), non de la première date (10, 12, 14, 18, 20, 24)', async () => {
    const w = await world();
    const id = await threeDays(w);
    await w.save(toWorkdays(w, id)); // « tous les 2 jours de travail » à partir du lundi 10
    w.day('2026-08-21');
    const old = await w.replay('automation.beginRun', { projectId: w.projectId, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-21', today: '2026-08-21', station }, 'point');
    expect(old.ok, JSON.stringify(old)).toBe(true);
    // Depuis la première date (10), le lundi 24 serait une date de la suite ; depuis la carte du 21, il n'en est que le premier jour de travail : refusé.
    w.day('2026-08-24');
    expect((await refusal(w.begin(id, '2026-08-24'))).message).toBe(NOT_OCCURRENCE);
    // Depuis la carte du 21, le mardi 25 est le 2e jour de travail ; depuis la première date, il ne serait pas une date de la suite.
    w.day('2026-08-25');
    await expect(w.begin(id, '2026-08-25')).resolves.toMatchObject({ occurrenceOn: '2026-08-25' });
  });
});

/* ================================================================================================ 2.27 : échéance qui se répète, deux postes et poste ancien */

describe('CAL-l 2.27 — échéance qui se répète : deux postes et poste ancien (appels directs, rejeu de source « point »)', () => {
  const rule = (unit: string, every = 2, anchorDay = 1) => ({ unit, every, anchorDay });
  /** Carte « Rapport » (vendredi 07), série S « tous les 2 jours » en service ; le jeudi 06, A passe aux jours de travail (accepté). */
  async function changed() {
    const w = await world({ day: '2026-08-06' });
    const card = await w.card('Rapport', '2026-08-07');
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: rule('day') })).dueRepeats[0].series as string;
    await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: rule('workday'), modeChange: true });
    return { w, card, series };
  }
  const setAt = (w: W, itemId: string, r: unknown, source: 'point' | 'received' = 'point', extra: Record<string, unknown> = {}) => w.replay('automation.setDueRepeat', { projectId: w.projectId, itemId, rule: r, ...extra }, source);

  it('2.27 premier tiret [rouge attendu ; relance 1, R12, couverture-8] B reçoit le changement marqué (`modeChange: true`) de A et l’applique tel quel : la série passe aux jours de travail, l’échéance de la carte ne bouge pas', async () => {
    const w = await world({ day: '2026-08-06' });
    const card = await w.card('Rapport', '2026-08-07');
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: rule('day') })).dueRepeats[0].series as string;
    const eventsBefore = w.events().length;
    const received = await setAt(w, card.id, rule('workday'), 'received', { modeChange: true });
    expect(received.ok, JSON.stringify(received)).toBe(true);
    expect((await w.list()).dueRepeats).toEqual([expect.objectContaining({ series, unit: 'workday', every: 2 })]);
    const added = w.events().slice(eventsBefore);
    expect(added.map((e) => e.action)).toEqual(['automation.due_set']);
    expect(JSON.parse(added[0]!.data!).summary).toBe(`Échéance qui se répète : compte désormais en jours de travail sur ${card.ref}`); // le Journal dit le changement de façon de compter
    expect((await call(w.app, 'items.get', { id: card.id })).fields.echeance).toBe('2026-08-07');
  });

  it('2.27 reçu [rouge attendu ; relance 1, R12, serveur-3 et serveur-5] `setDueRepeat` sans marque, dans l’autre mode, sur une série en service : refusé au point, appliqué tel quel au rejeu « reçu » (la série repasse en « mois »)', async () => {
    const { w, card } = await changed(); // la série est en jours de travail
    const before = w.snapshot();
    expect((await refusalAt(setAt(w, card.id, rule('month', 1, 7)))).message).toContain(IMPLICIT_DUE);
    expect(w.snapshot()).toBe(before);
    const received = await setAt(w, card.id, rule('month', 1, 7), 'received');
    expect(received.ok, JSON.stringify(received)).toBe(true);
    expect((await w.list()).dueRepeats).toEqual([expect.objectContaining({ unit: 'month', every: 1 })]);
  });

  it('2.27 B, sans avoir reçu le changement, met S en pause (ancienne unité, sans marque) : refusé au point, S inchangée, aucun événement', async () => {
    const { w, card } = await changed();
    const before = w.snapshot();
    const r = await refusalAt(setAt(w, card.id, rule('day')));
    expect(r.message).toContain(IMPLICIT_DUE);
    expect(w.snapshot()).toBe(before);
  });

  it('2.27 bis B, sans avoir reçu le changement, coche « Terminé » le 07 et avance à l’ancienne façon : accepté au point (constat L2 et L4) ; S, passée sur la carte du 09, reste en jours de travail', async () => {
    const { w, card, series } = await changed();
    w.day('2026-08-07');
    const run = await w.replay('automation.beginRun', { projectId: w.projectId, sourceKind: 'due', sourceId: series, cardId: card.id, occurrenceOn: '2026-08-07', today: '2026-08-07', station }, 'point');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    const nextId = newId();
    const created = await w.replay('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Rapport', fields: { echeance: '2026-08-09' } }, 'point', [nextId]);
    expect(created.ok, JSON.stringify(created)).toBe(true);
    const fin = await w.replay('automation.finishRun', { projectId: w.projectId, runId: run.data.id, status: 'done', effects: JSON.stringify({ cards: [{ id: nextId, created: true, changes: [] }] }), nextCard: nextId }, 'point');
    expect(fin.ok, JSON.stringify(fin)).toBe(true);
    const repeat = (await w.list()).dueRepeats.find((d: { series: string }) => d.series === series);
    expect(repeat).toMatchObject({ unit: 'workday', cardId: nextId });
  });

  it('2.27 ter poste ancien : « Ne plus répéter » puis un réglage en « mois », sans marque : acceptés ; S repasse en « mois » ; le Journal note une mise de côté puis un réglage (constat L4)', async () => {
    const { w, card } = await changed();
    const eventsBefore = w.events().length;
    expect((await setAt(w, card.id, null)).ok).toBe(true);
    expect((await setAt(w, card.id, rule('month', 1, 7))).ok).toBe(true);
    expect((await w.list()).dueRepeats[0]).toMatchObject({ unit: 'month', every: 1 });
    expect(w.events().slice(eventsBefore).map((e) => e.action)).toEqual(['automation.due_removed', 'automation.due_set']);
  });

  it('2.27 quater double création hors ligne sur « Bilan » : A règle « jours de travail », B « mois » ; la seconde arrivée est refusée (« … réglée ou changée sur un autre poste … »), une seule série', async () => {
    const w = await world({ day: '2026-08-06' });
    const bilan = await w.card('Bilan', '2026-08-07');
    await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: bilan.id, rule: rule('workday') });
    const r = await refusalAt(setAt(w, bilan.id, rule('month', 1, 7)));
    expect(r.message).toContain(IMPLICIT_DUE);
    expect(w.db().all('SELECT series FROM automation_due_repeats')).toHaveLength(1);
  });

  it('2.27 quinquies avance reçue au point avant le geste : le changement fait sur « Rapport » est refusé (« … a avancé entre-temps … ») ; rien n’est écrit, aucune série neuve', async () => {
    const w = await world({ day: '2026-08-06' });
    const card = await w.card('Rapport', '2026-08-07');
    const series = (await call(w.app, 'automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: rule('day') })).dueRepeats[0].series as string;
    w.day('2026-08-07');
    // B avance S depuis « Rapport » : S passe sur la carte suivante.
    const run = await w.replay('automation.beginRun', { projectId: w.projectId, sourceKind: 'due', sourceId: series, cardId: card.id, occurrenceOn: '2026-08-07', today: '2026-08-07', station }, 'point');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    const nextId = newId();
    expect((await w.replay('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Rapport', fields: { echeance: '2026-08-09' } }, 'point', [nextId])).ok).toBe(true);
    expect((await w.replay('automation.finishRun', { projectId: w.projectId, runId: run.data.id, status: 'done', effects: JSON.stringify({ cards: [{ id: nextId, created: true, changes: [] }] }), nextCard: nextId }, 'point')).ok).toBe(true);
    const before = w.snapshot();
    const change = { projectId: w.projectId, itemId: card.id, rule: rule('workday'), modeChange: true };
    expect((await refusal(call(w.app, 'automation.setDueRepeat', change))).message).toBe(ADVANCED);
    expect((await refusalAt(w.replay('automation.setDueRepeat', change, 'point'))).message).toBe(ADVANCED);
    expect(w.snapshot()).toBe(before);
    expect(w.db().all('SELECT series FROM automation_due_repeats')).toHaveLength(1);
  });
});
