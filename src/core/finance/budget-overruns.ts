/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — espace des dépassements : chaque dépassement du payé au-delà du
 * commandé, passé ou présent, d'une ligne du budget, relu dans l'historique de la ligne. Fonctions pures ; rien n'est stocké.
 *
 * Règle des fuites (D-267) : ces aides ne lisent rien elles-mêmes. Elles reçoivent les lignes de `finance.budget` (celles que
 * le compte lit) et les événements que `history.list` a rendus à ce compte ; un événement d'une autre ligne est écarté, une
 * ligne absente du budget reçu n'entre ni dans la liste ni dans un nombre. Sans historique (`null`) : l'état présent seulement.
 *
 * Reconstruction (`budgetOverrunReplay`) : les événements de la ligne sont rejoués dans l'ordre (`seq`) à partir des valeurs
 * de `created` ; après chacun, le dépassement est celui de `linePaidOverrun` sur les valeurs rejouées (aucun second calcul).
 * - Un dépassement **apparaît** quand payé > commandé (vide compté 0) d'une ligne ni annulée ni supprimée.
 * - Il ne prend fin, et le suivant n'est **nouveau**, que par la marque « dépassement disparu » (relance 2 ; réponse 16).
 * - Annulation, suppression, disparition sans marque : **étapes** du même dépassement.
 * - Marque retirée sans geste (retrait par l'outil au retour exact aux montants du geste, relance 3) : le dépassement d'avant
 *   **reprend**, avec l'étape « disparu du … au …, revenu aux montants du geste » ; un dépassement nouveau ouvert entre-temps
 *   sous la marque se clôt « revenu aux montants du geste précédent ». Marque retirée par un geste : le dépassement d'avant
 *   reste clos, le geste va au dépassement nouveau.
 * - Un **geste** est un événement qui change une clé de geste de l'outil (cause, coût, « vu », somme gardée, commandé au
 *   geste) ; il porte la date et l'auteur de **son** événement. Tous restent listés (réponse 12).
 * Relance 1 de 4d :
 * - marque retirée **à la main** (sans geste ni changement du payé ou du commandé ; m2, D25 a) : le dépassement d'avant
 *   reprend, et le retrait est listé comme un geste (`mark_removed`), avec la date et l'auteur de son événement ;
 * - geste écrit alors qu'**aucun dépassement n'est ouvert** (m3) : rattaché au dépassement qui suit (`beforeOverrun`) ; s'il
 *   n'en suit aucun, rendu à part (`loose`, « geste sans dépassement ») ; rien n'est perdu ;
 * - lecture **ligne par ligne, sans `projectId`** (réponse 20 ; `readOverrunHistory`) : le refus (`FORBIDDEN`) d'une ligne
 *   lue dont le compte ne lit pas l'historique est attrapé pour cette ligne seule (entrée `null` : état présent et la phrase
 *   de la ligne) ; toute autre erreur remonte.
 * Les champs du commandé et du payé sont ceux de la version actuelle de la méthode (limite dite sur la section).
 */
import { BUDGET_LINE_TOOL_FIELDS, type BudgetLine, type BudgetSummary, type BudgetTypeConfig } from '../contracts/api/finance';
import type { FieldValues, HistoryEvent } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, toIsoDate } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { linePaidOverrun, type BudgetPaidOverrun } from './budget-outlook';
import { resolveFinanceConfig } from './config';

const TOOL = BUDGET_LINE_TOOL_FIELDS;
/** Clés dont le changement est un geste (la marque « dépassement disparu » n'en est pas une). */
const GESTURE_KEYS: readonly string[] = [TOOL.cause, TOOL.cost, TOOL.seen, TOOL.treated, TOOL.committed];

/** Phrase dite à un compte qui lit le budget sans lire l'historique. */
export const BUDGET_OVERRUN_NO_HISTORY = 'L’historique des dépassements n’est pas montré : votre compte ne lit pas l’historique de ce projet.';
/** Phrase d'une ligne lue dont le compte ne lit pas l'historique (réponse 20) : son propre droit, rien d'une autre ligne. */
export const BUDGET_OVERRUN_LINE_NO_HISTORY = 'Historique de cette ligne non lu par votre compte.';
/** Phrase du fichier exporté sans l'historique par un compte qui le lit (D25 c). */
export const BUDGET_OVERRUN_NOT_IN_FILE = 'L’historique des dépassements n’est pas dans ce fichier.';
/** Geste écrit alors qu'aucun dépassement n'est ouvert et qu'aucun ne suit (m3). */
export const BUDGET_OVERRUN_LOOSE = 'geste sans dépassement';

/** Limite dite sur la section ouverte. */
export const BUDGET_OVERRUN_METHOD_NOTE =
  'Les dépassements passés sont relus dans l’historique de chaque ligne, avec les champs « commandé » et « payé » de la version actuelle de la méthode : après un changement de version qui a changé ces champs, les dépassements d’avant sont moins sûrs.';

/** Geste de l'outil sur un dépassement : valeurs **après** l'événement, date et auteur de cet événement. */
export interface BudgetOverrunGesture {
  at: string;
  by: string | null;
  /**
   * `cause` : cause écrite ; `seen` : « vu » posé ; `cost` : coût saisi seul ; `sum` : somme gardée seule ; `removed` : cause ou
   * « vu » remis à vide ; `mark_removed` : marque « dépassement disparu » retirée à la main (m2).
   */
  kind: 'cause' | 'seen' | 'cost' | 'sum' | 'removed' | 'mark_removed';
  cause: string | null;
  cost: number | null;
  treatedFor: number | null;
  /** Vrai : geste écrit avant l'apparition du dépassement auquel il est rattaché (m3). Absent sinon. */
  beforeOverrun?: true;
}

/** Étape d'un même dépassement ; `to` vide : étape encore en cours. */
export interface BudgetOverrunStep {
  kind: 'cancelled' | 'deleted' | 'no_overrun' | 'gone_returned' | 'mark_removed';
  from: string;
  to: string | null;
}

export type BudgetOverrunEnd = 'committed_raised' | 'paid_lowered' | 'both' | 'mark' | 'returned_to_previous' | 'mark_removed';

/** Type du noyau (pas du contrat d'API) : un dépassement d'une ligne, passé ou présent. */
export interface BudgetOverrunEpisode {
  lineId: string;
  ref: string;
  title: string;
  /** Faux : état présent seulement (historique non lu) ; ni date, ni geste, ni étape. */
  historyRead: boolean;
  /** Horodatage de l'événement d'apparition ; `null` : non connu (début de l'historique lu, ou historique non lu). */
  appearedAt: string | null;
  paidAtAppearance: number | null;
  committedAtAppearance: number | null;
  highest: number | null;
  gestures: BudgetOverrunGesture[];
  steps: BudgetOverrunStep[];
  /** Pose de la marque « dépassement disparu » (ou retour aux montants du geste précédent) ; `null` : pas clos. */
  endedAt: string | null;
  endReason: BudgetOverrunEnd | null;
  /** Dépassement d'aujourd'hui sur la ligne (son état se lit sur la ligne, par `paidOverrunLabel`). */
  present: boolean;
}

export interface BudgetOverrunReplay {
  episodes: BudgetOverrunEpisode[];
  /** Dépassement de la fin du rejeu (`linePaidOverrun` sur les valeurs rejouées) ; égal à celui de la ligne si l'historique est entier. */
  final: BudgetPaidOverrun | null;
  /** Faux : aucun événement `created` lisible, valeurs de départ déduites. */
  startKnown: boolean;
  /** Gestes écrits hors dépassement qu'aucun dépassement n'a suivis (m3) : listés à part, jamais perdus. */
  loose: BudgetOverrunGesture[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (fields: Record<string, unknown>, key: string): number | null => {
  const v = fields[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};
const fieldKey = (field: string): string | null => (field.startsWith('fields.') ? field.slice('fields.'.length) : null);

function blank(line: BudgetLine, historyRead: boolean): BudgetOverrunEpisode {
  return { lineId: line.id, ref: line.ref, title: line.title, historyRead, appearedAt: null, paidAtAppearance: null, committedAtAppearance: null, highest: null, gestures: [], steps: [], endedAt: null, endReason: null, present: false };
}

/** État présent seulement (historique non lu) : le dépassement d'aujourd'hui de la ligne, s'il y en a un. */
export function budgetOverrunPresent(line: BudgetLine): BudgetOverrunEpisode[] {
  return !line.excluded && line.paidOverrun ? [{ ...blank(line, false), present: true }] : [];
}

/** Rejeu des événements d'une ligne (voir l'en-tête). Ne lève jamais ; un événement d'une autre ligne est écarté. */
export function budgetOverrunReplay(def: MethodDefinition, cfgs: readonly BudgetTypeConfig[], line: BudgetLine, events: readonly HistoryEvent[]): BudgetOverrunReplay {
  const cfg = cfgs.find((c) => c.typeKey === line.typeKey);
  if (!cfg?.committedField || !cfg.actualField) return { episodes: [], final: null, startKnown: false, loose: [] };
  const { committedField, actualField } = cfg;
  const type = findType(def, line.typeKey);
  const workflow = findWorkflow(def, line.typeKey);
  const mine = events.filter((e) => e.entityKind === 'item' && e.entityId === line.id).sort((a, b) => a.seq - b.seq);
  const first = mine.find((e) => e.action === 'created');
  const startKnown = !!first && isRecord(first.data) && isRecord(first.data.fields);

  let fields: Record<string, unknown> = {};
  let state: string | null = line.state;
  let deleted = false;
  let rest = mine;
  if (startKnown) {
    const data = first!.data as { fields: Record<string, unknown>; state?: unknown };
    fields = { ...data.fields };
    state = typeof data.state === 'string' ? data.state : null;
    rest = mine.filter((e) => e.seq > first!.seq);
  } else {
    /* Départ non connu : valeur d'avant le premier changement de chaque champ ; payé, commandé et état jamais changés : ceux de la ligne. */
    rest = mine.filter((e) => e.action !== 'created');
    fields = { [committedField]: line.committed, [actualField]: line.actual };
    const seen = new Set<string>();
    let stateSeen = false;
    for (const e of rest) {
      for (const c of e.changes) {
        const k = fieldKey(c.field);
        if (k !== null && !seen.has(k)) {
          seen.add(k);
          fields[k] = c.before;
        } else if (c.field === 'state' && !stateSeen) {
          stateSeen = true;
          state = typeof c.before === 'string' ? c.before : null;
        }
      }
    }
    deleted = rest.find((e) => e.action === 'deleted' || e.action === 'restored')?.action === 'restored';
  }

  const cancelled = () => findState(workflow, state)?.category === 'cancelled';
  const paidNow = (): BudgetPaidOverrun | null => (deleted || cancelled() ? null : linePaidOverrun(cfg, fields as FieldValues, num(fields, committedField), num(fields, actualField), type));

  let order = 0;
  const rank = new Map<BudgetOverrunEpisode, number>();
  const all: BudgetOverrunEpisode[] = [];
  /** Dépassement en cours ; clos par la marque (`endedAt`), il reste ici tant que la marque est posée (il peut reprendre). */
  let cur: BudgetOverrunEpisode | null = null;
  /** Dépassement nouveau ouvert sous la marque. */
  let under: BudgetOverrunEpisode | null = null;

  /** Gestes écrits alors qu'aucun dépassement n'est ouvert (m3) : rattachés au dépassement qui suit, sinon rendus à part. */
  let pending: BudgetOverrunGesture[] = [];

  const open = (at: string | null, paid: BudgetPaidOverrun): BudgetOverrunEpisode => {
    const ep = { ...blank(line, true), appearedAt: at, paidAtAppearance: num(fields, actualField), committedAtAppearance: paid.committedCounted, highest: paid.computed };
    ep.gestures.push(...pending.map((g) => ({ ...g, beforeOverrun: true as const })));
    pending = [];
    rank.set(ep, order++);
    all.push(ep);
    return ep;
  };
  /** Geste d'un événement : au dépassement visé ; sans dépassement ouvert, gardé pour le suivant. */
  const attach = (ep: BudgetOverrunEpisode | null | undefined, g: BudgetOverrunGesture) => {
    if (ep) ep.gestures.push(g);
    else pending.push(g);
  };
  const openStep = (ep: BudgetOverrunEpisode) => ep.steps.find((s) => s.to === null);
  const closeStep = (ep: BudgetOverrunEpisode, at: string) => {
    const s = openStep(ep);
    if (s) s.to = at;
  };
  /** État d'un dépassement après un événement : ouvert s'il apparaît, étape ouverte s'il n'y a plus de dépassement sans marque. */
  const settle = (ep: BudgetOverrunEpisode | null, at: string | null, paid: BudgetPaidOverrun | null): BudgetOverrunEpisode | null => {
    if (paid) {
      if (!ep) return open(at, paid);
      if (at !== null) closeStep(ep, at);
      ep.highest = Math.max(ep.highest ?? 0, paid.computed);
      return ep;
    }
    if (ep && at !== null) {
      const kind = deleted ? 'deleted' : cancelled() ? 'cancelled' : 'no_overrun';
      const s = openStep(ep);
      if (s && s.kind !== kind) s.to = at;
      if (!s || s.kind !== kind) ep.steps.push({ kind, from: at, to: null });
    }
    return ep;
  };
  const gestureOf = (e: HistoryEvent): BudgetOverrunGesture => {
    const changed = (k: string) => e.changes.some((c) => c.field === `fields.${k}`);
    const cause = typeof fields[TOOL.cause] === 'string' && (fields[TOOL.cause] as string).trim() !== '' ? (fields[TOOL.cause] as string) : null;
    const cost = num(fields, TOOL.cost);
    const kind: BudgetOverrunGesture['kind'] =
      changed(TOOL.cause) && cause !== null ? 'cause' : changed(TOOL.seen) && fields[TOOL.seen] === true ? 'seen' : changed(TOOL.cost) && cost !== null ? 'cost' : changed(TOOL.cause) || changed(TOOL.seen) || changed(TOOL.cost) ? 'removed' : 'sum';
    return { at: e.at, by: e.actorName, kind, cause, cost, treatedFor: num(fields, TOOL.treated) };
  };

  /* État de départ. */
  {
    const paid = paidNow();
    const at = startKnown ? first!.at : null;
    if (fields[TOOL.gone] === true) under = settle(null, at, paid);
    else cur = settle(null, at, paid);
    if (startKnown && GESTURE_KEYS.some((k) => fields[k] !== undefined && fields[k] !== null)) {
      attach(under ?? cur, gestureOf({ ...first!, changes: GESTURE_KEYS.filter((k) => fields[k] !== undefined && fields[k] !== null).map((k) => ({ field: `fields.${k}`, before: null, after: fields[k] })) } as HistoryEvent));
    }
  }

  for (const e of rest) {
    const markBefore = fields[TOOL.gone] === true;
    const before = { committed: num(fields, committedField), actual: num(fields, actualField) };
    for (const c of e.changes) {
      const k = fieldKey(c.field);
      if (k !== null) {
        if (c.after === null || c.after === undefined) delete fields[k];
        else fields[k] = c.after;
      } else if (c.field === 'state') state = typeof c.after === 'string' ? c.after : null;
    }
    if (e.action === 'deleted') deleted = true;
    if (e.action === 'restored') deleted = false;
    const markAfter = fields[TOOL.gone] === true;
    const after = { committed: num(fields, committedField), actual: num(fields, actualField) };
    const amountsChanged = after.committed !== before.committed || after.actual !== before.actual;
    const gesture = e.changes.some((c) => GESTURE_KEYS.some((k) => c.field === `fields.${k}`));

    if (markBefore && !markAfter) {
      if (gesture) {
        /* Geste qui retire la marque : le dépassement d'avant reste clos, le geste va au dépassement nouveau. */
        cur = under;
        under = null;
      } else {
        /* Retrait sans geste (par l'outil au retour exact, ou marque retirée à la main) : le dépassement d'avant reprend. */
        if (under) {
          closeStep(under, e.at);
          under.endedAt = e.at;
          under.endReason = amountsChanged ? 'returned_to_previous' : 'mark_removed';
          under = null;
        }
        if (cur?.endedAt) {
          cur.steps.push({ kind: amountsChanged ? 'gone_returned' : 'mark_removed', from: cur.endedAt, to: e.at });
          cur.endedAt = null;
          cur.endReason = null;
        }
        /* Retrait à la main (m2, D25 a) : listé comme un geste du dépassement qui reprend, avec la date et l'auteur de son événement. */
        if (!amountsChanged) attach(cur, { at: e.at, by: e.actorName, kind: 'mark_removed', cause: null, cost: null, treatedFor: null });
      }
    }
    /* Un geste écrit dans l'événement même qui pose la marque appartient au dépassement qui disparaît. */
    const target = markAfter ? (markBefore ? under : cur) : null;
    if (!markBefore && markAfter && cur) {
      closeStep(cur, e.at);
      const raised = (after.committed ?? 0) > (before.committed ?? 0);
      const lowered = (after.actual ?? 0) < (before.actual ?? 0);
      cur.endedAt = e.at;
      cur.endReason = raised && lowered ? 'both' : raised ? 'committed_raised' : lowered ? 'paid_lowered' : 'mark';
    }
    const paid = paidNow();
    if (markAfter) under = settle(under, e.at, paid);
    else cur = settle(cur, e.at, paid);
    /* Un geste écrit dans l'événement même qui ouvre un dépassement lui appartient ; sans dépassement ouvert, il est gardé pour le suivant (m3). */
    if (gesture) attach(markAfter ? (target ?? under) : cur, gestureOf(e));
  }

  /* État présent : celui de la ligne lue fait foi ; un rejeu qui s'en écarte (historique incomplet) ne l'invente ni ne le cache. */
  const final = paidNow();
  const active = fields[TOOL.gone] === true ? under : cur;
  const linePresent = !line.excluded && !!line.paidOverrun;
  if (active && final && !active.endedAt) active.present = linePresent;
  if (linePresent && !all.some((e) => e.present)) {
    const ep = { ...blank(line, true), present: true };
    rank.set(ep, order++);
    all.push(ep);
  }
  return { episodes: all.sort((a, b) => rank.get(a)! - rank.get(b)!), final, startKnown, loose: pending };
}

/** Dépassements passés et présents d'une ligne, relus dans ses événements (voir `budgetOverrunReplay`). */
export function budgetOverrunEpisodes(def: MethodDefinition, cfgs: readonly BudgetTypeConfig[], line: BudgetLine, events: readonly HistoryEvent[]): BudgetOverrunEpisode[] {
  return budgetOverrunReplay(def, cfgs, line, events).episodes;
}

/** Ligne du budget désignée dans la section (une ligne que le compte lit). */
export interface BudgetOverrunLineRef {
  lineId: string;
  ref: string;
  title: string;
}

/** Données de la section « Dépassements » (écran et export). */
export interface BudgetOverrunSection {
  /** Vrai : historique demandé et lu (au moins tenté, ligne par ligne) ; faux : état présent seulement, avec `notice`. */
  history: boolean;
  notice: string | null;
  /** Par référence de ligne, puis par date. */
  episodes: BudgetOverrunEpisode[];
  /** Lignes lues dont l'historique a été refusé au compte (réponse 20) : état présent seulement et la phrase de la ligne. */
  refused: BudgetOverrunLineRef[];
  /** Gestes sans dépassement (m3), par ligne. */
  loose: (BudgetOverrunLineRef & { gestures: BudgetOverrunGesture[] })[];
}

/** Historique reçu, par ligne : événements rendus au compte ; `null` : lecture refusée pour cette ligne ; absente : pas lue. */
export type BudgetOverrunHistory = ReadonlyMap<string, readonly HistoryEvent[] | null>;

/**
 * Section pour les **seules** lignes de `summary` (celles que le compte lit) ; `history` : événements rendus au compte par
 * `history.list`, par identifiant de ligne, ou `null` si l'historique n'est pas lu (état présent seulement, et la phrase :
 * `options.notice`, par défaut celle du compte qui ne lit pas l'historique). Une entrée de `history` pour une ligne absente
 * de `summary` n'est jamais lue ; une ligne refusée (`null`) ou pas encore lue (absente) reste à l'état présent.
 */
export function budgetOverrunSection(def: MethodDefinition, summary: BudgetSummary, history: BudgetOverrunHistory | null, options: { notice?: string } = {}): BudgetOverrunSection {
  let cfgs: readonly BudgetTypeConfig[] = [];
  try {
    cfgs = resolveFinanceConfig(def).config?.budget?.types ?? [];
  } catch {
    cfgs = [];
  }
  const lines = summary.configured ? [...summary.lines].sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true })) : [];
  const out: BudgetOverrunSection = { history: history !== null, notice: history ? null : (options.notice ?? BUDGET_OVERRUN_NO_HISTORY), episodes: [], refused: [], loose: [] };
  for (const l of lines) {
    const events = history?.get(l.id);
    const at = { lineId: l.id, ref: l.ref, title: l.title };
    if (!events) {
      out.episodes.push(...budgetOverrunPresent(l));
      if (history && events === null) out.refused.push(at);
      continue;
    }
    const replay = budgetOverrunReplay(def, cfgs, l, events);
    out.episodes.push(...replay.episodes);
    if (replay.loose.length > 0) out.loose.push({ ...at, gestures: replay.loose });
  }
  return out;
}

/** Taille d'une page de `history.list` (borne du contrat). */
export const BUDGET_OVERRUN_PAGE = 1000;

/** Paramètres de `history.list` pour une ligne : **jamais** de `projectId` (lecture ligne par ligne, réponse 20). */
export interface OverrunHistoryQuery {
  entityId: string;
  kinds: ['item'];
  limit: number;
  beforeSeq?: number;
}

/** Refus d'accès du noyau (`FORBIDDEN`) : le seul refus attrapé ligne par ligne ; toute autre erreur remonte. */
const isForbidden = (e: unknown): boolean => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'FORBIDDEN';

/**
 * Historique d'une ligne par la fonction donnée (`history.list`, appelée par l'écran ou le serveur **sous les droits du
 * compte**), genre `item`, page après page par `beforeSeq` tant qu'une page est pleine. `null` : le noyau a refusé la lecture
 * de l'historique de cette ligne (le refus est inscrit par le noyau, au plus un par ligne et par minute).
 */
export async function readOverrunLine(list: (params: OverrunHistoryQuery) => Promise<HistoryEvent[]>, lineId: string): Promise<HistoryEvent[] | null> {
  const events: HistoryEvent[] = [];
  let beforeSeq: number | undefined;
  for (;;) {
    let page: HistoryEvent[];
    try {
      page = await list({ entityId: lineId, kinds: ['item'], limit: BUDGET_OVERRUN_PAGE, ...(beforeSeq !== undefined ? { beforeSeq } : {}) });
    } catch (e) {
      if (isForbidden(e)) return null;
      throw e;
    }
    events.push(...page);
    if (page.length < BUDGET_OVERRUN_PAGE) return events;
    beforeSeq = Math.min(...page.map((e) => e.seq));
  }
}

/**
 * Lit l'historique de chaque ligne donnée (les lignes de `finance.budget`, jamais une autre) : un appel par ligne, **sans
 * `projectId`** ; le filtre d'accès existant décide ligne par ligne. Rien d'autre n'est lu.
 */
export async function readOverrunHistory(list: (params: OverrunHistoryQuery) => Promise<HistoryEvent[]>, lines: readonly { id: string }[]): Promise<Map<string, HistoryEvent[] | null>> {
  const out = new Map<string, HistoryEvent[] | null>();
  for (const l of lines) out.set(l.id, await readOverrunLine(list, l.id));
  return out;
}

/**
 * Lecture de l'historique par l'écran, sous l'aperçu des droits : section fermée, **aucun appel** (pas même l'aperçu) ; section
 * ouverte, l'aperçu du droit de lire l'historique d'abord (`decide`, lu sans trace) : `'no'` → aucun appel (`null` : état
 * présent seulement) ; `'yes'` **ou `'partial'`** → lecture ligne par ligne pour le compte de cet aperçu (réponse 20 : l'aperçu
 * n'existe que pour le projet ; une ligne lue dont le compte ne lit pas l'historique est refusée par le noyau, refus attrapé).
 */
export async function gatedOverrunHistory<A>(
  open: boolean,
  decide: () => Promise<{ permission: 'yes' | 'no' | 'partial'; account: A }>,
  list: (account: A, params: OverrunHistoryQuery) => Promise<HistoryEvent[]>,
  lines: readonly { id: string }[],
): Promise<Map<string, HistoryEvent[] | null> | null> {
  if (!open) return null;
  const decision = await decide();
  if (decision.permission === 'no') return null;
  return readOverrunHistory((q) => list(decision.account, q), lines);
}

/* ------------------------------------------------------------------ Textes (écran et export) */

/** Jour local (AAAA-MM-JJ) d'un horodatage d'événement ; `null` s'il ne se relit pas. */
export function overrunDay(at: string | null): string | null {
  if (!at) return null;
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? null : toIsoDate(d);
}
const fr = (at: string | null): string => formatDateFr(overrunDay(at)) || 'date non connue';

export const BUDGET_OVERRUN_END_LABEL: Record<BudgetOverrunEnd, string> = {
  committed_raised: 'commande relevée',
  paid_lowered: 'payé baissé',
  both: 'commande relevée et payé baissé',
  mark: 'marque « dépassement disparu » posée',
  returned_to_previous: 'revenu aux montants du geste précédent',
  mark_removed: 'marque « dépassement disparu » retirée',
};

export const BUDGET_OVERRUN_GESTURE_LABEL: Record<BudgetOverrunGesture['kind'], string> = {
  cause: 'Cause écrite',
  seen: 'Vu',
  cost: 'Coût saisi',
  sum: 'Somme gardée',
  removed: 'Geste retiré',
  mark_removed: 'Marque retirée',
};

/** Libellé de la colonne « Geste » de l'export. */
export const overrunGestureLabel = (g: BudgetOverrunGesture): string => `${BUDGET_OVERRUN_GESTURE_LABEL[g.kind]}${g.beforeOverrun ? ' (avant le dépassement)' : ''}`;

/** Auteur d'un geste (nom porté par l'événement). */
export const overrunActor = (by: string | null): string => by ?? 'un compte non connu';

/** Étape d'un dépassement, en clair. */
export function overrunStepText(s: BudgetOverrunStep): string {
  const span = s.to === null ? `depuis le ${fr(s.from)}` : `du ${fr(s.from)} au ${fr(s.to)}`;
  if (s.kind === 'cancelled') return `ligne annulée ${span}`;
  if (s.kind === 'deleted') return `supprimée ${span}`;
  if (s.kind === 'no_overrun') return `sans dépassement ${span}`;
  /* Marque retirée à la main : l'étape garde « disparu du … au … » ; le retrait est dit par son geste, avec son auteur (m2). */
  return s.kind === 'gone_returned' ? `disparu ${span}, revenu aux montants du geste` : `disparu ${span}`;
}

/** Geste, en clair : « « vu » pour 500 € le 03/03/2026 par le compte A », « cause « Frais de port » le … par … ». */
export function overrunGestureText(g: BudgetOverrunGesture, money: (n: number) => string): string {
  const tail = g.beforeOverrun ? `le ${fr(g.at)} avant le dépassement, par ${overrunActor(g.by)}` : `le ${fr(g.at)} par ${overrunActor(g.by)}`;
  const written = (word: string) => (g.beforeOverrun ? `${word} ` : '');
  if (g.kind === 'cause') return `cause « ${g.cause ?? ''} »${g.cost !== null ? ` (coût ${money(g.cost)})` : ''} ${written('écrite')}${tail}`;
  if (g.kind === 'seen') return `« vu »${g.treatedFor !== null ? ` pour ${money(g.treatedFor)}` : ''} ${written('écrit')}${tail}`;
  if (g.kind === 'cost') return `coût saisi ${money(g.cost ?? 0)} ${tail}`;
  if (g.kind === 'sum') return `somme gardée${g.treatedFor !== null ? ` ${money(g.treatedFor)}` : ' remise à vide'} ${tail}`;
  if (g.kind === 'mark_removed') return `marque « dépassement disparu » retirée ${tail}`;
  return `geste retiré ${tail}`;
}

/** État présent d'un dépassement, d'après le libellé de la ligne (`paidOverrunLabel`) : « expliqué », « vu », « de 300 € », « à expliquer (300 €) ». */
export function overrunPresentText(label: string | null): string {
  return `présent : ${(label ?? 'Dépassement').replace(/^Dépassement /, '')}`;
}

/**
 * Un dépassement en une phrase (exemple de la réponse 14) ; `presentLabel` : libellé de la ligne d'aujourd'hui
 * (`paidOverrunLabel`), pour un dépassement présent.
 */
export function budgetOverrunEpisodeText(ep: BudgetOverrunEpisode, money: (n: number) => string, presentLabel: string | null): string {
  if (!ep.historyRead) return `dépassement ${overrunPresentText(presentLabel)}`;
  const amounts = ep.paidAtAppearance !== null && ep.committedAtAppearance !== null ? `payé ${money(ep.paidAtAppearance)}, commandé ${money(ep.committedAtAppearance)}` : null;
  const head =
    ep.appearedAt !== null
      ? `dépassement apparu le ${fr(ep.appearedAt)}${amounts ? ` (${amounts})` : ''}`
      : `dépassement présent au début de l’historique lu (date d’apparition non connue${amounts ? ` ; ${amounts}` : ''})`;
  /* Gestes et étapes dans l'ordre du temps. */
  const parts = [...ep.gestures.map((g) => ({ at: g.at, text: overrunGestureText(g, money) })), ...ep.steps.map((s) => ({ at: s.from, text: overrunStepText(s) }))]
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i))
    .map((p) => p.text);
  const end = ep.endedAt !== null ? [`disparu le ${fr(ep.endedAt)} (${BUDGET_OVERRUN_END_LABEL[ep.endReason ?? 'mark']})`] : ep.present ? [overrunPresentText(presentLabel)] : [];
  return [head, ...parts, ...end].join(', ');
}
