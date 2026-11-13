/**
 * CAL-l, essais d'intégration d'ORCH (g30, après la revue adverse de la relance 2) — vrais modules, deux postes (A : Camille, B : Nina) et le point.
 *
 * Cause première des constats `q1-q3-1` et `q1-q3-2` : une écriture « en attente » n'a jamais été acceptée par le point. La rejouer après un réalignement comme une
 * opération « reçue » saute le juge de la façon de compter (`automations/service.ts`, `decides`) : la cadence que le point vient de refuser revient chez son auteur.
 * Attendu : après le réalignement, `automation.saveRepeat` et `automation.setDueRepeat` en attente sont rejouées AVEC le juge (rejeu local). Refusée par le juge,
 * l'écriture n'est pas appliquée, reste « à envoyer », et le point la refuse à l'envoi suivant ; valable sur l'état du point, elle est réappliquée comme avant.
 *
 * Horloge injectée (les trois applications), dates écrites en dur, `TZ=Europe/Paris`. L'horloge du point qui date une réponse `retry` (CLOCK) est `Date.now`,
 * espionnée le temps d'une synchronisation. Chaque essai dit s'il est un rouge attendu (rouge avant le correctif d'ORCH) ou un témoin (vert avant et après).
 * Le cas d'origine (pause gardée par CLOCK dans le cycle du refus) et le compte du bilan quand le geste et la pause partent dans le même lot (`q1-q3-4`) sont dans
 * `cal-cadence-serveur.test.ts` (2.28 A3, « 2.28 même lot »).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { SyncService } from '../../src/backend/modules/sync/service';
import { PosError } from '../../src/core/contracts/errors';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { previewDueModeChange, previewRepeatModeChange } from '../../src/renderer/features/projects/views/automation-mode-change';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { boards, settle, sync, VIEW as MVIEW, world as pairWorld } from './t11-montage';

/* ------------------------------------------------------------------------------------------------ Phrases (mot pour mot ; ’ = U+2019) */

const IMPLICIT_CARD =
  'La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. Rouvrez-la pour voir ce changement, puis refaites votre réglage (s’il n’apparaît pas, mettez l’application à jour).';
const IMPLICIT_DUE =
  'La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. Rouvrez la carte pour voir ce réglage, puis refaites le vôtre (s’il n’apparaît pas, mettez l’application à jour).';
const MOVED = 'La répétition a changé entre-temps (une carte a été faite) : rouvrez-la et refaites le changement.';
const ADVANCED = 'L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement.';
const NOT_OCCURRENCE = 'Cette date n’est pas une date de la répétition : aucune carte n’est créée.';
const REALIGN_SAID = 'la copie reprend l’état du point';
const KEPT_SAID = 'ce poste garde encore le changement refusé';
const REAPPLIED = /écritures? en attente réappliquées?/;

/* ------------------------------------------------------------------------------------------------ Montage */

const at = (day: string) => Date.parse(`${day}T10:00:00.000Z`);
const MIN = 60_000;
/** Jeton d'amorçage du point monté par `t11-montage` (constante non exportée, recopiée) : sert à émettre le jeton de Nina pour le poste A. */
const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const station = 'poste-essai';
/** Appel non typé (les requêtes viennent de l'aperçu de l'écran). */
const call = (app: BackendApp, method: string, params?: unknown): Promise<any> => (app.call as (m: string, p?: unknown) => Promise<unknown>)(method, params) as Promise<any>;
const readDays = async (x: BackendApp, today: string) => dueDaysFrom({ calendars: calendarsOf(await call(x, 'workcal.get')), readsPeople: true, me: 'Camille' }, today)('');

interface CardRow {
  unit: string;
  every: number;
  first_on: string;
  paused: number;
}
const cardRow = (x: BackendApp, id: string) => x.requireSession().db.get<CardRow>('SELECT unit, every, first_on, paused FROM automation_card_repeats WHERE id = ?', id);
const dueRows = (x: BackendApp) => x.requireSession().db.all('SELECT series, unit, every, target_card, paused FROM automation_due_repeats ORDER BY series');
/** L'état du point pour la répétition du scénario : « tous les 3 jours » depuis le lundi 3 août, en service. */
const POINT: CardRow = { unit: 'day', every: 3, first_on: '2026-08-03', paused: 0 };

interface OpView {
  state: string;
  reason: string | null;
  by: string;
  marked: boolean;
  paused: boolean;
  code: string | null;
  message: string | null;
}
/** Écritures de répétition du journal de ce poste qui visent `target` (`params.id` d'un `saveRepeat`, `params.itemId` d'un `setDueRepeat`), dans l'ordre des saisies. */
function opsOn(x: BackendApp, method: 'automation.saveRepeat' | 'automation.setDueRepeat', target: string): OpView[] {
  return x
    .requireSession()
    .db.all<{ state: string; reason: string | null; account_name: string; params: string | null; error: string | null }>('SELECT state, reason, account_name, params, error FROM sync_ops WHERE method = ? ORDER BY local_seq', method)
    .flatMap((o) => {
      const p = JSON.parse(o.params ?? '{}') as { id?: string; itemId?: string; modeChangeOn?: string; modeChange?: boolean; paused?: boolean };
      if ((method === 'automation.saveRepeat' ? p.id : p.itemId) !== target) return [];
      const error = o.error ? (JSON.parse(o.error) as { code: string; message: string }) : null;
      return [{ state: o.state, reason: o.reason, by: o.account_name, marked: p.modeChangeOn !== undefined || p.modeChange === true, paused: p.paused === true, code: error?.code ?? null, message: error?.message ?? null }];
    });
}
const recoveryOf = async (x: BackendApp, method: string) => ((await call(x, 'sync.recoveryList')).items as { kind: string; reason: string; method: string | null }[]).filter((i) => i.method === method);

/** Une synchronisation pendant laquelle l'horloge du point (`Date.now`) vaut `pointNow` : une écriture du poste datée plus de 5 min après reçoit `retry` (CLOCK). */
async function syncAtPointTime(x: BackendApp, pointNow: number) {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(pointNow);
  try {
    return await x.call('sync.syncNow');
  } finally {
    spy.mockRestore();
  }
}
/** Une synchronisation dont le réalignement échoue AVANT la fermeture de l'espace : le point ne sert pas l'état réduit. */
async function syncWithSnapshotDown(x: BackendApp, pointNow?: number) {
  const down = vi.spyOn(SyncService.prototype, 'fetchReducedSnapshot').mockRejectedValue(new PosError('UNSUPPORTED', 'Point injoignable (essai).'));
  try {
    return pointNow === undefined ? await x.call('sync.syncNow') : await syncAtPointTime(x, pointNow);
  } finally {
    down.mockRestore();
  }
}
/** Une synchronisation dont le réalignement est refusé APRÈS la fermeture de l'espace : le point rend le vrai numéro d'ordre, mais un corps qui n'est pas une sauvegarde. */
async function syncWithUnreadableSnapshot(x: BackendApp) {
  const real = SyncService.prototype.fetchReducedSnapshot;
  const bad = vi.spyOn(SyncService.prototype, 'fetchReducedSnapshot').mockImplementation(async function (this: SyncService, token: string) {
    const snapshot = await real.call(this, token);
    return { body: new TextEncoder().encode('ceci n’est pas une sauvegarde'), seq: snapshot.seq };
  });
  try {
    return await x.call('sync.syncNow');
  } finally {
    bad.mockRestore();
  }
}
/**
 * Une synchronisation pendant laquelle la personne fait une écriture à l'écran, à l'instant où le poste demande l'état réduit : après le traitement des réponses de
 * l'envoi, avant la fermeture de l'espace par le réalignement. L'écriture est préparée HORS du contexte de l'appel `sync.syncNow` (c'est un autre appel de l'écran) :
 * lancée dans ce contexte, elle ne serait pas une opération du journal et l'essai serait vert à tort.
 */
async function syncWithWriteDuringRealign(x: BackendApp, write: () => Promise<unknown>) {
  const real = SyncService.prototype.fetchReducedSnapshot;
  let trigger!: () => void;
  const gate = new Promise<void>((r) => (trigger = r));
  const written = gate.then(write).then(
    () => 'enregistrée',
    (e: unknown) => `refusée : ${e instanceof Error ? e.message : String(e)}`,
  );
  // Garde de l'essai : si l'appel de l'écran était mis en file derrière la synchronisation, le cycle continue après 10 s et la prémisse (« enregistrée ») rougit, sans blocage.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string>((r) => (timer = setTimeout(() => r('bloquée plus de 10 s pendant le cycle'), 10_000)));
  const outcome = Promise.race([written, late]).finally(() => clearTimeout(timer));
  const hook = vi.spyOn(SyncService.prototype, 'fetchReducedSnapshot').mockImplementation(async function (this: SyncService, token: string) {
    trigger();
    await outcome;
    return real.call(this, token);
  });
  try {
    const run = await x.call('sync.syncNow');
    return { run, written: await outcome };
  } finally {
    hook.mockRestore();
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Scénario de 2.28 (`cal-cadence-serveur.test.ts`) : sur A, une répétition « tous les 3 jours » (cartes du 03 et du 06) et une autre « toutes les semaines », reçues
 * partout. Le mercredi 12, B crée la carte du 12 et synchronise ; A ne l'a pas encore reçue.
 */
async function scenario() {
  const clk = { t: at('2026-08-07') };
  const w = await pairWorld(BACKEND_MODULES, () => new Date(clk.t));
  const b = await boards(w);
  const pid = b.one.p.id as string;
  const tpl = (await call(w.a, 'board.saveTemplate', { projectId: pid, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] })).id as string;
  await settle(w);
  const base = { projectId: pid, viewKey: MVIEW, templateId: tpl, column: b.one.b.id, dueOffset: null };
  const known = new Set<string>();
  const make = async (unit: string, every: number) => {
    const made = ((await call(w.a, 'automation.saveRepeat', { ...base, unit, every, firstOn: '2026-08-03' })).cardRepeats as { id: string }[]).find((r) => !known.has(r.id))!.id;
    known.add(made);
    return made;
  };
  const id = await make('day', 3);
  const other = await make('week', 1);
  for (const on of ['2026-08-03', '2026-08-06']) await call(w.a, 'automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: on, today: '2026-08-07', station });
  await settle(w);
  clk.t = at('2026-08-12');
  await call(w.n, 'automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-12', today: '2026-08-12', station });
  await sync(w.n);
  const listed = async (x: BackendApp, which: string) => ((await call(x, 'automation.list', { projectId: pid })).cardRepeats as Record<string, unknown>[]).find((r) => r.id === which)!;
  /** Le geste de l'écran sur A (aperçu, puis UN `saveRepeat` marqué) : vers « tous les 2 jours de travail », sur la ligne que A lit. */
  const gesture = async (which: string = id) => {
    const preview = previewRepeatModeChange({ repeat: (await listed(w.a, which)) as never, newUnit: 'workday', newEvery: 2, today: '2026-08-12', who: null, days: await readDays(w.a, '2026-08-12') });
    if (!preview.ok) throw new Error(preview.sentence);
    expect(preview.request).toMatchObject({ unit: 'workday', every: 2, modeChangeOn: '2026-08-12' });
    await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, ...preview.request });
  };
  /** La pause de l'écran : la ligne que le poste lit à cet instant, avec `paused: true`, sans marque. */
  const pause = async (which: string = id) => {
    const r = await listed(w.a, which);
    await call(w.a, 'automation.saveRepeat', { projectId: pid, viewKey: MVIEW, id: r.id, templateId: r.templateId, column: r.column, unit: r.unit, every: r.every, firstOn: r.firstOn, dueOffset: r.dueOffset, paused: true });
  };
  const pointDates = () => w.p.requireSession().db.all<{ occurrence_on: string }>(`SELECT occurrence_on FROM automation_runs WHERE source_kind = 'repeat' AND source_id = ? ORDER BY occurrence_on`, id).map((r) => r.occurrence_on);
  /** Rien d'une seconde cadence : A réclame le vendredi 14 (date de « 2 jours de travail » après le 12), refusée à l'origine ; au point, les seules cartes du 03, du 06 et du 12. */
  const noSecondCadence = async () => {
    const before = clk.t;
    clk.t = at('2026-08-14');
    await expect(call(w.a, 'automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: id, occurrenceOn: '2026-08-14', today: '2026-08-14', station })).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_OCCURRENCE });
    clk.t = before;
    expect(pointDates()).toEqual(['2026-08-03', '2026-08-06', '2026-08-12']);
  };
  return { w, clk, pid, id, other, gesture, pause, noSecondCadence };
}

/* ================================================================================================ q1-q3-1 : une écriture en attente au réalignement */

describe('CAL-l (g30, q1-q3-1) — un réglage de la répétition encore en attente au réalignement n’y ramène pas la façon de compter refusée', () => {
  it('T10 [rouge attendu] la pause de la même répétition est enregistrée PENDANT le cycle, après le refus du geste et avant le réalignement : elle n’est pas appliquée après le réalignement ; au cycle suivant le point la refuse (changement implicite) ; lignes de A, du point et de B égales', async () => {
    const x = await scenario();
    await x.gesture();
    const { run, written } = await syncWithWriteDuringRealign(x.w.a, () => x.pause());
    // Les prémisses : la pause a bien été enregistrée pendant le cycle, comme une opération du journal ; le geste est refusé (MOVED) ; le réalignement a abouti.
    expect(written).toBe('enregistrée');
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(run.realigned).toBe(true);
    expect(run.message).toContain(REALIGN_SAID);
    let ops = opsOn(x.w.a, 'automation.saveRepeat', x.id);
    expect(ops.map((o) => [o.state, o.marked, o.paused])).toEqual([
      ['refused', true, false],
      ['pending', false, true],
    ]);
    expect(ops[0]).toMatchObject({ code: 'VALIDATION', message: MOVED });
    // La pause n'est pas appliquée : la copie de A est celle du point, comme le message le dit.
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(run.message).not.toMatch(REAPPLIED);
    // Jamais une perte silencieuse : elle reste « à envoyer », avec la phrase du juge.
    expect(ops[1]).toMatchObject({ state: 'pending', reason: 'at-return', code: 'VALIDATION', message: IMPLICIT_CARD });
    expect(run.refused).toBe(1); // une seule écriture refusée par le point dans ce cycle : le geste
    expect(run.recovered).toBe(1);
    // Cycle suivant : le point refuse la pause (changement implicite, sans marque) ; aucun réalignement de plus.
    const next = await sync(x.w.a);
    expect(next.refused).toBe(1);
    expect(next.sent).toBe(0);
    ops = opsOn(x.w.a, 'automation.saveRepeat', x.id);
    expect(ops[1]).toMatchObject({ state: 'refused', code: 'VALIDATION', message: IMPLICIT_CARD });
    await settle(x.w);
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(cardRow(x.w.n, x.id)).toEqual(POINT);
    await x.noSecondCadence();
    // Le geste refusé est au dossier de récupération (versé par le réalignement) ; la pause refusée ensuite est au journal.
    expect((await recoveryOf(x.w.a, 'automation.saveRepeat')).filter((i) => i.kind === 'operation' && i.reason === 'refused').length).toBeGreaterThanOrEqual(1);
    expect(x.w.a.requireSession().db.all(`SELECT 1 FROM sync_ops WHERE method = 'automation.saveRepeat' AND state = 'pending'`)).toEqual([]);
  }, 400_000);

  it('T2 [rouge attendu] le réalignement échoue au cycle du refus ; la pause faite ensuite est gardée par CLOCK au cycle suivant, où le réalignement aboutit : elle n’est pas appliquée ; le point la refuse ensuite ; lignes égales', async () => {
    const x = await scenario();
    await x.gesture();
    const first = await syncWithSnapshotDown(x.w.a);
    expect(first.ok, JSON.stringify(first)).toBe(true);
    expect(first.realigned).toBe(false);
    expect(first.message).toContain(KEPT_SAID);
    expect(cardRow(x.w.a, x.id)).toEqual({ unit: 'workday', every: 2, first_on: '2026-08-12', paused: 0 }); // le poste garde encore le changement refusé : la phrase le dit
    // La personne met la répétition en pause ; l'horloge du poste avance de 10 min sur celle du point.
    x.clk.t = at('2026-08-12') + 10 * MIN;
    await x.pause();
    const second = await syncAtPointTime(x.w.a, at('2026-08-12'));
    expect(second.ok, JSON.stringify(second)).toBe(true);
    expect(second.waiting).toBe(1); // la prémisse : la pause est gardée par la réponse `retry` (CLOCK)
    expect(second.message).toContain('1 gardée à envoyer');
    expect(second.realigned).toBe(true);
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(second.message).not.toMatch(REAPPLIED);
    expect(opsOn(x.w.a, 'automation.saveRepeat', x.id)[1]).toMatchObject({ state: 'pending', reason: 'at-return', paused: true, code: 'VALIDATION', message: IMPLICIT_CARD });
    // Horloge corrigée : le point refuse la pause.
    x.clk.t = at('2026-08-12') + 60 * MIN;
    const third = await sync(x.w.a);
    expect(third.refused).toBe(1);
    expect(opsOn(x.w.a, 'automation.saveRepeat', x.id)[1]).toMatchObject({ state: 'refused', code: 'VALIDATION', message: IMPLICIT_CARD });
    await settle(x.w);
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(cardRow(x.w.n, x.id)).toEqual(POINT);
    await x.noSecondCadence();
    expect(x.w.a.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = 'realign_requested'`)).toBeUndefined();
  }, 400_000);

  it('T2b [rouge attendu] le réalignement échoue au cycle du refus ; la pause est faite par un AUTRE compte du poste (Nina) ; le réalignement aboutit au cycle suivant : la pause n’est pas appliquée et reste « à envoyer » sous son compte ; envoyée sous le jeton de Nina, le point la refuse (changement implicite) ; lignes égales', async () => {
    const x = await scenario();
    await x.gesture();
    const first = await syncWithSnapshotDown(x.w.a);
    expect(first.realigned).toBe(false);
    const camille = (await call(x.w.a, 'access.status')).currentAccount.id as string;
    await call(x.w.a, 'access.selectAccount', { accountId: x.w.nina.id });
    await x.pause();
    await call(x.w.a, 'access.selectAccount', { accountId: camille });
    const second = await x.w.a.call('sync.syncNow');
    expect(second.ok, JSON.stringify(second)).toBe(true);
    expect(second.realigned).toBe(true);
    expect(second.message).toContain('1 en attente (autre compte ou ancien nœud)'); // la prémisse : l'écriture de Nina n'est pas envoyée sous le jeton de Camille
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(second.message).not.toMatch(REAPPLIED);
    const ops = opsOn(x.w.a, 'automation.saveRepeat', x.id);
    expect(ops[1]).toMatchObject({ state: 'pending', reason: 'at-return', by: 'Nina', paused: true, code: 'VALIDATION', message: IMPLICIT_CARD });
    await settle(x.w);
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(cardRow(x.w.n, x.id)).toEqual(POINT);
    await x.noSecondCadence();
    // Le poste passe sous le jeton de Nina (réinscription : nouveau nœud). Son écriture, passée « ancien nœud », est renvoyée sur demande depuis le journal : le point la refuse.
    const pauseId = x.w.a.requireSession().db.get<{ id: string }>(`SELECT id FROM sync_ops WHERE method = 'automation.saveRepeat' AND state = 'pending' AND account_id = ?`, x.w.nina.id)!.id;
    const ninaToken = (await call(x.w.a, 'sync.issueAccountToken', { accountId: x.w.nina.id, bootstrapToken: BOOT })).token as string; // émis par l'administratrice
    await call(x.w.a, 'access.selectAccount', { accountId: x.w.nina.id });
    await call(x.w.a, 'sync.setToken', { token: ninaToken });
    await call(x.w.a, 'sync.register', { confirm: true });
    await sync(x.w.a);
    const resent = await call(x.w.a, 'sync.syncNow', { resend: [pauseId] });
    expect(resent.ok, JSON.stringify(resent)).toBe(true);
    expect(resent.refused).toBe(1);
    expect(resent.realigned).toBeUndefined();
    expect(opsOn(x.w.a, 'automation.saveRepeat', x.id)[1]).toMatchObject({ state: 'refused', by: 'Nina', code: 'VALIDATION', message: IMPLICIT_CARD });
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(cardRow(x.w.n, x.id)).toEqual(POINT);
  }, 400_000);

  it('témoin (5) : en attente au réalignement, la pause d’une AUTRE répétition (même façon de compter que le point) et une écriture d’une AUTRE méthode (une carte créée) restent réappliquées, puis sont acceptées par le point', async () => {
    const x = await scenario();
    await x.gesture();
    x.clk.t = at('2026-08-12') + 10 * MIN;
    await x.pause(x.other);
    const card = await call(x.w.a, 'items.create', { projectId: x.pid, typeKey: 'action', title: 'Carte faite pendant l’attente', fields: {} });
    const run = await syncAtPointTime(x.w.a, at('2026-08-12'));
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(run.waiting).toBe(2); // la prémisse : les deux écritures sont gardées par CLOCK
    expect(run.realigned).toBe(true);
    expect(run.message).toContain("2 écritures en attente réappliquées");
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.a, x.other)).toMatchObject({ unit: 'week', paused: 1 });
    expect(x.w.a.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', card.id)?.title).toBe('Carte faite pendant l’attente');
    expect(x.w.a.requireSession().db.all(`SELECT 1 FROM sync_ops WHERE state = 'pending' AND reason = 'at-return'`)).toEqual([]);
    x.clk.t = at('2026-08-12') + 60 * MIN;
    const next = await sync(x.w.a);
    expect(next.sent).toBe(2);
    expect(next.refused).toBe(0);
    await settle(x.w);
    for (const app of [x.w.p, x.w.n]) {
      expect(cardRow(app, x.other)).toMatchObject({ unit: 'week', paused: 1 });
      expect(app.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', card.id)?.title).toBe('Carte faite pendant l’attente');
      expect(cardRow(app, x.id)).toEqual(POINT);
    }
    expect(await recoveryOf(x.w.a, 'automation.saveRepeat')).toHaveLength(1); // le seul geste refusé
  }, 400_000);

  it('témoin (6) : un geste MARQUÉ en attente au réalignement, valable sur l’état du point (une autre répétition, que personne n’a touchée), est réappliqué, puis accepté par le point', async () => {
    const x = await scenario();
    await x.gesture();
    x.clk.t = at('2026-08-12') + 10 * MIN;
    await x.gesture(x.other);
    const mine = cardRow(x.w.a, x.other)!;
    expect(mine.unit).toBe('workday');
    const run = await syncAtPointTime(x.w.a, at('2026-08-12'));
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(run.waiting).toBe(1); // la prémisse : le second geste est gardé par CLOCK
    expect(run.realigned).toBe(true);
    expect(run.message).toContain("1 écriture en attente réappliquée");
    expect(cardRow(x.w.a, x.id)).toEqual(POINT); // le geste refusé n'est pas revenu
    expect(cardRow(x.w.a, x.other)).toEqual(mine); // le geste valable est réappliqué
    expect(opsOn(x.w.a, 'automation.saveRepeat', x.other)).toMatchObject([{ state: 'pending', reason: null, marked: true }]);
    x.clk.t = at('2026-08-12') + 60 * MIN;
    const next = await sync(x.w.a);
    expect(next.sent).toBe(1);
    expect(next.refused).toBe(0);
    await settle(x.w);
    expect(cardRow(x.w.p, x.other)).toEqual(mine);
    expect(cardRow(x.w.n, x.other)).toEqual(mine);
    expect(cardRow(x.w.a, x.other)).toEqual(mine);
  }, 400_000);
});

/* ================================================================================================ q1-q3-2 : échéance qui se répète, série passée sur une autre carte */

describe('CAL-l (g30, q1-q3-2) — échéance qui se répète : la série a changé de carte entre le geste refusé et le réglage suivant', () => {
  it('T3 [rouge attendu] B et A avancent la même échéance ; le geste de A sur l’ancienne carte est refusé (« … a avancé entre-temps … ») ; la pause de A sur la carte SUIVANTE, sans marque et dans l’autre unité, est gardée par CLOCK : après le réalignement la série de A a l’unité du point ; le point refuse ensuite la pause', async () => {
    const clk = { t: at('2026-08-07') };
    const w = await pairWorld(BACKEND_MODULES, () => new Date(clk.t));
    const b = await boards(w);
    const pid = b.one.p.id as string;
    const card = await call(w.a, 'items.create', { projectId: pid, typeKey: 'action', title: 'Rapport', fields: { echeance: '2026-08-07' } });
    await call(w.a, 'board.placeCard', { itemId: card.id, viewKey: MVIEW, columnId: b.one.b.id });
    await call(w.a, 'board.setDone', { itemId: card.id, done: true });
    await settle(w);
    const series = (await call(w.a, 'automation.setDueRepeat', { projectId: pid, itemId: card.id, rule: { unit: 'day', every: 2, anchorDay: 1 } })).dueRepeats[0].series as string;
    await settle(w);
    /** L'échéance avance sur ce poste : exécution, carte suivante, fin (ordre de l'écran). */
    const advance = async (x: BackendApp, due: string) => {
      const run = await call(x, 'automation.beginRun', { projectId: pid, sourceKind: 'due', sourceId: series, cardId: card.id, occurrenceOn: '2026-08-07', today: '2026-08-07', station });
      const next = await call(x, 'items.create', { projectId: pid, typeKey: 'action', title: 'Rapport', fields: { echeance: due } });
      await call(x, 'automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: next.id, created: true, changes: [] }] }), nextCard: next.id });
      return next.id as string;
    };
    await advance(w.n, '2026-08-09');
    await sync(w.n);
    // A, sans l'avoir reçu : le geste de l'écran sur la carte d'origine, puis A avance la série à son tour.
    const repeat = (await call(w.a, 'automation.list', { projectId: pid })).dueRepeats[0];
    const preview = previewDueModeChange({ repeat, dueOn: '2026-08-07', newUnit: 'workday', newEvery: 2, who: null, days: await readDays(w.a, '2026-08-07') });
    if (!preview.ok) throw new Error(preview.sentence);
    await call(w.a, 'automation.setDueRepeat', { projectId: pid, itemId: card.id, ...preview.request });
    const nextA = await advance(w.a, '2026-08-11');
    expect(dueRows(w.a)).toEqual([{ series, unit: 'workday', every: 2, target_card: nextA, paused: 0 }]);
    // 10 min plus tard : la pause de l'écran, sur la carte qui porte maintenant la série (un autre `itemId` que celui du geste).
    clk.t = at('2026-08-07') + 10 * MIN;
    const current = ((await call(w.a, 'automation.list', { projectId: pid })).dueRepeats as { cardId: string; unit: string; every: number; anchorDay: number }[]).find((r) => r.cardId === nextA)!;
    await call(w.a, 'automation.setDueRepeat', { projectId: pid, itemId: nextA, rule: { unit: current.unit, every: current.every, anchorDay: current.anchorDay }, paused: true });
    const run = await syncAtPointTime(w.a, at('2026-08-07'));
    expect(run.ok, JSON.stringify(run)).toBe(true);
    // Les prémisses : le geste sur l'ancienne carte est refusé par le point, la pause est gardée par CLOCK, le réalignement a abouti.
    expect(opsOn(w.a, 'automation.setDueRepeat', card.id).at(-1)).toMatchObject({ state: 'refused', marked: true, code: 'VALIDATION', message: ADVANCED });
    expect(run.waiting).toBe(1);
    expect(run.realigned).toBe(true);
    expect(run.message).toContain(REALIGN_SAID);
    // Après le réalignement, la série de A a l'unité du point ; la pause n'est pas appliquée.
    const point = dueRows(w.p);
    expect(point).toEqual([{ series, unit: 'day', every: 2, target_card: nextA, paused: 0 }]);
    expect(dueRows(w.a)).toEqual(point);
    expect(run.message).not.toMatch(REAPPLIED);
    expect(opsOn(w.a, 'automation.setDueRepeat', nextA)).toMatchObject([{ state: 'pending', reason: 'at-return', marked: false, paused: true, code: 'VALIDATION', message: IMPLICIT_DUE }]);
    // Horloge corrigée : le point refuse la pause ; les trois copies sont égales.
    clk.t = at('2026-08-07') + 60 * MIN;
    const next = await sync(w.a);
    expect(next.refused).toBe(1);
    expect(opsOn(w.a, 'automation.setDueRepeat', nextA)).toMatchObject([{ state: 'refused', code: 'VALIDATION', message: IMPLICIT_DUE }]);
    await settle(w);
    expect(dueRows(w.p)).toEqual(point);
    expect(dueRows(w.a)).toEqual(point);
    expect(dueRows(w.n)).toEqual(point);
  }, 400_000);
});

/* ================================================================================================ q1-q3-3 et q1-q3-5 : le bilan et le journal quand le réalignement n'aboutit pas */

describe('CAL-l (g30, q1-q3-3 et q1-q3-5) — le réalignement du refus n’aboutit pas : le bilan est rendu, et rien ne promet un dossier encore vide', () => {
  it('q1-q3-3 [rouge attendu] le réalignement est refusé APRÈS la fermeture de l’espace (l’état réduit reçu n’est pas une sauvegarde) : la synchronisation rend son bilan (jamais « Erreur interne ») ; elle dit que le poste garde encore le changement et pourquoi le réalignement est refusé ; aucune phrase de portée', async () => {
    const x = await scenario();
    await x.gesture();
    const before = x.w.a.requireSession();
    const run = await syncWithUnreadableSnapshot(x.w.a);
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(run.realigned).toBe(false);
    expect(x.w.a.requireSession()).not.toBe(before); // la prémisse : l'espace a été fermé puis rouvert (échec après la fermeture)
    expect(run.refused).toBe(1);
    expect(run.message).toContain(`1 changement de la façon de compter refusé par le point : ${KEPT_SAID}`);
    expect(run.message).toContain('réalignement refusé');
    expect(run.message).not.toContain(REALIGN_SAID);
    expect(run.message).not.toContain('portée de la copie différente');
    expect(cardRow(x.w.a, x.id)).toEqual({ unit: 'workday', every: 2, first_on: '2026-08-12', paused: 0 });
    // Synchronisation suivante, point rétabli : le réalignement aboutit, l'écriture refusée va au dossier.
    const later = await x.w.a.call('sync.syncNow');
    expect(later.ok, JSON.stringify(later)).toBe(true);
    expect(later.realigned).toBe(true);
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(await recoveryOf(x.w.a, 'automation.saveRepeat')).toHaveLength(1);
  }, 400_000);

  it('q1-q3-5 [rouge attendu] la pause de la même répétition est gardée par CLOCK et le réalignement échoue : tant que le dossier de récupération est vide, aucun motif du journal ne dit « gardé dans le dossier de récupération » ; la pause reste « à envoyer » ; au cycle suivant le point la refuse et le réalignement verse les deux écritures', async () => {
    const x = await scenario();
    await x.gesture();
    x.clk.t = at('2026-08-12') + 10 * MIN;
    await x.pause();
    const first = await syncWithSnapshotDown(x.w.a, at('2026-08-12'));
    expect(first.ok, JSON.stringify(first)).toBe(true);
    expect(first.realigned).toBe(false);
    expect(first.message).toContain(KEPT_SAID);
    expect((await call(x.w.a, 'sync.recoveryList')).items).toEqual([]);
    const journal = (await call(x.w.a, 'sync.journal', {})).entries as { method: string; state: string; error: { message: string } | null }[];
    const said = journal.filter((e) => e.method === 'automation.saveRepeat');
    expect(said).toHaveLength(2); // le geste et la pause
    for (const e of said) expect(e.error?.message ?? '').not.toContain('dossier de récupération');
    expect(said.map((e) => e.state).sort()).toEqual(['pending', 'refused']);
    expect(first.refused).toBe(1); // le geste seul : la pause est gardée, pas refusée
    expect(first.waiting).toBe(1);
    // Horloge corrigée, point rétabli : la pause part, le point la refuse (changement implicite) ; le réalignement, encore demandé, verse les deux écritures refusées.
    x.clk.t = at('2026-08-12') + 60 * MIN;
    const second = await x.w.a.call('sync.syncNow');
    expect(second.ok, JSON.stringify(second)).toBe(true);
    expect(second.refused).toBe(1);
    expect(second.realigned).toBe(true);
    expect(opsOn(x.w.a, 'automation.saveRepeat', x.id)).toMatchObject([
      { state: 'refused', marked: true, message: MOVED },
      { state: 'refused', paused: true, message: IMPLICIT_CARD },
    ]);
    expect(await recoveryOf(x.w.a, 'automation.saveRepeat')).toHaveLength(2);
    await settle(x.w);
    expect(cardRow(x.w.a, x.id)).toEqual(POINT);
    expect(cardRow(x.w.p, x.id)).toEqual(POINT);
    expect(cardRow(x.w.n, x.id)).toEqual(POINT);
    await x.noSecondCadence();
  }, 400_000);
});
