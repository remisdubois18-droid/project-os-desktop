/**
 * Section « À replanifier » de l'onglet « Temps » (BAO-4, relance D-264, étape R-d, UC-18) — lectures, droit d'appliquer, écriture, et
 * construction de la liste (pure). Les propositions sont **calculées par le produit, sans IA** (`core/timesheets/replan.ts`) ; une
 * personne les valide ou non.
 *
 * Droits (fiche BAO-4, R-d) : les éléments ne sont lus que par `callIfAllowed('items.list', …)` et la capacité par
 * `callIfAllowed('finance.workload', …)` — jamais un appel « pour voir » qui inscrirait un refus au Journal en équipe ; « Appliquer cette
 * date » n'est offert que si l'aperçu des droits rend `'yes'` pour `items.update` (`'partial'` : pas de bouton, prudent). L'écriture est la
 * modification ordinaire de l'élément (`items.update` : droits du compte, Journal et réplication d'un élément) ; un refus du service est
 * rendu tel quel et **rien n'est gardé**. Le jour de référence est celui du serveur (`summary.asOf`), jamais l'horloge de l'écran.
 *
 * Relecture m4/m5 : seuls les éléments candidats (ouverts, reste positif) sont lus (`items.list` avec `ids`), et rien n'est lu sans
 * candidat ; la personne en charge est résolue par la liste des personnes (`people.list`, autres écritures comprises) pour ses jours et
 * sa capacité ; « plusieurs affectés » vient des affectations réelles ; la charge non lue dit « capacité non lue ».
 *
 * Relance 6 (r2) : il n'existe aucune lecture des seules affectations sous les droits (`resources.project` et `resources.person` rendent
 * aussi la charge, et le coût et les taux à qui a ce droit). `resources.project` est donc lu **à part** (`loadShares`), une fois par
 * ouverture de l'onglet (et de nouveau seulement quand une affectation du projet change), jamais à chaque relecture des candidats ; seules
 * les **parts** (nom et pourcentage) en sont gardées.
 */
import type { WorkloadSummary } from '../../../core/contracts/api/finance';
import type { TimesheetSummary } from '../../../core/contracts/api/timesheets';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { workloadDateKeys, workloadDaysLabel, workloadDaysResolver } from '../../../core/finance/workload';
import { directoryOf, personResolver, type PeopleDirectory } from '../../../core/people';
import { restOf } from '../../../core/resources';
import { itemDates, lateItems, lateItemsText, proposeEnd, type DateProposal } from '../../../core/timesheets';
import { call, toApiError, type ApiError } from '../../api/client';
import { callIfAllowed, permissionFor } from '../../components/permissions';

export interface ReplanData {
  /** Éléments candidats lus ; `null` : lecture non permise sans condition (aucun appel fait). */
  items: Item[] | null;
  /** Charge du projet (capacités) ; `null` : non lue (droit, erreur) — la capacité est dite « non lue ». */
  workload: WorkloadSummary | null;
  /** Liste des personnes (autres écritures comprises) ; `null` : non lue, les noms sont pris tels qu'écrits. */
  people: PeopleDirectory | null;
  /** « Appliquer cette date » est offert (droit `items.update` sans condition dans ce projet). */
  canApply: boolean;
}

/** Taille d'un lot de `items.list` (`ids`, contrat : 5 000 au plus). */
const IDS_MAX = 5000;

/**
 * Éléments qui peuvent être à replanifier d'après le seul tableau : ouverts, reste positif (les dates viennent des éléments). Clé de
 * relecture de la section : tant qu'elle ne change pas, un enregistrement de temps ne relit rien.
 */
export function replanCandidates(summary: Pick<TimesheetSummary, 'configured' | 'rows'>): string[] {
  if (!summary.configured) return [];
  return summary.rows.filter((r) => r.status === 'open' && r.remaining !== null && r.remaining > 0).map((r) => r.itemId);
}

/** Lectures de la section, sans aucun appel refusé : rien n'est lu sans le droit des éléments, ni sans candidat. */
export async function loadReplan(projectId: string, ids: readonly string[]): Promise<ReplanData> {
  const none: ReplanData = { items: [], workload: null, people: null, canApply: false };
  if (ids.length === 0) return none;
  const items: Item[] = [];
  for (let i = 0; i < ids.length; i += IDS_MAX) {
    const part = await callIfAllowed('items.list', { projectId, ids: ids.slice(i, i + IDS_MAX) }, projectId);
    if (part === null) return { ...none, items: null };
    items.push(...part);
  }
  if (items.length === 0) return none;
  const workload = await callIfAllowed('finance.workload', { projectId }, projectId).catch(() => null);
  const list = await callIfAllowed('people.list', undefined).catch(() => null);
  const canApply = (await permissionFor('items.update', projectId)) === 'yes';
  return {
    items,
    workload,
    people: list ? directoryOf(list) : null,
    canApply,
  };
}

/** Parts des affectations d'un élément (BAO-5), seules gardées de `resources.project` : nom de la personne (`null` : retirée) et pourcentage. */
export type ReplanShares = ReadonlyMap<string, readonly { name: string | null; percent: number }[]>;

/**
 * Relance 6 (r2) — parts des affectations du projet, lues par `callIfAllowed('resources.project', …)` (aucun appel sans le droit) ; seules
 * les parts sont gardées (ni charge, ni coût, ni taux, ni titre). `null` : non lues. Appelée une fois par ouverture de l'onglet.
 */
export async function loadShares(projectId: string): Promise<ReplanShares | null> {
  const r = await callIfAllowed('resources.project', { projectId }, projectId).catch(() => null);
  if (!r) return null;
  return new Map(r.items.filter((x) => x.parts.length > 0).map((x) => [x.itemId, x.parts.map((p) => ({ name: p.name, percent: p.percent }))]));
}

/** Écrit la nouvelle fin par la modification ordinaire de l'élément ; rend le refus du service tel quel, sinon `null`. */
export async function applyEnd(item: Pick<Item, 'id' | 'rev'>, endKey: string, date: string): Promise<ApiError | null> {
  try {
    await call('items.update', { id: item.id, rev: item.rev, fields: { [endKey]: date } });
    return null;
  } catch (e) {
    return toApiError(e);
  }
}

export interface ReplanEntry {
  itemId: string;
  ref: string;
  title: string;
  /** Version de l'élément lue (jointe à l'écriture : une version périmée est refusée par le service). */
  rev: number;
  /** Champ de fin de la charge (`workloadDateKeys`) ; `undefined` : aucune date ne s'écrit (pas de bouton). */
  endKey: string | undefined;
  remaining: number;
  end: string | null;
  start: string | null;
  pace: DateProposal;
  capacity: DateProposal;
  note: string | null;
}

/**
 * Plus d'une personne dans l'affectation réelle (BAO-5) : parts non nulles, et la personne en charge si un reste lui revient. Les personnes
 * sont comparées par leur nom résolu (une part et la personne en charge peuvent être la même personne) ; une part sans nom (personne
 * retirée de la liste) compte pour « sans personne ».
 */
function sharedOf(parts: readonly { name: string | null; percent: number }[] | undefined, owner: string | null, canonical: (name: string) => string): boolean {
  if (!parts) return false;
  const who = new Set<string | null>();
  for (const p of parts) if (p.percent > 0) who.add(p.name ? canonical(p.name) : null);
  if (restOf(parts) > 0) who.add(owner);
  return who.size > 1;
}
/** Liste « À replanifier » : éléments lus, ouverts, fin avant `summary.asOf`, reste positif ; et leurs propositions. Pure. */
export function buildReplan(input: {
  def: MethodDefinition;
  summary: TimesheetSummary;
  items: readonly Item[] | null;
  workload: WorkloadSummary | null;
  calendars: WorkcalCalendars | null;
  people?: PeopleDirectory | null;
  /** Parts des affectations (`loadShares`) ; `null` ou absent : non lues, aucune note « plusieurs affectés ». */
  assignments?: ReplanShares | null;
}): {
  text: string | null;
  entries: ReplanEntry[];
} {
  const { def, summary, items, workload, calendars } = input;
  const cfg = resolveFinanceConfig(def).config?.workload;
  if (!cfg || items === null || !summary.configured) return { text: null, entries: [] };
  const byId = new Map(items.map((i) => [i.id, i]));
  const keys = workloadDateKeys(def, cfg);
  const candidates = summary.rows.flatMap((r) => {
    const it = byId.get(r.itemId);
    return it ? [{ ...r, ...itemDates(def, cfg, it), item: it }] : [];
  });
  const late = lateItems(candidates, summary.asOf);
  const resolver = personResolver(input.people ?? null);
  const daysOf = workloadDaysResolver(calendars === null ? null : { calendars }, resolver);
  // Capacité : seulement celle de la même unité que le tableau (unité de la méthode), pour la période de la méthode.
  const sameUnit = workload !== null && workload.configured && workload.unit === summary.unit;
  const entries = late.map((r): ReplanEntry => {
    const t = cfg.types.find((x) => x.typeKey === r.item.typeKey);
    const resourceKey = t?.resourceField ?? findType(def, r.item.typeKey)?.roles?.assignee;
    const raw = resourceKey ? r.item.fields[resourceKey] : null;
    // La personne en charge, résolue par la liste (une autre écriture de son nom désigne la même personne) : jours, capacité, phrase.
    const owner = typeof raw === 'string' && raw.trim() ? resolver.canonical(raw.trim()) : null;
    const days = daysOf(owner);
    const cap = workload === null ? 'unread' : sameUnit && owner !== null ? workload.resources.find((x) => x.resource === owner)?.capacity ?? null : null;
    const proposals = proposeEnd({
      remaining: r.remaining!,
      planned: r.plannedCounted === false ? null : r.planned,
      start: r.start,
      end: r.end,
      asOf: summary.asOf,
      unit: summary.unit ?? '',
      calendar: days.calendar,
      daysLabel: workloadDaysLabel(days.days),
      owner,
      shared: sharedOf(input.assignments?.get(r.itemId), owner, (n) => resolver.canonical(n)),
      capacity: cap === 'unread' ? 'unread' : cap !== null && workload!.period !== null ? { value: cap, period: workload!.period } : null,
    });
    return { itemId: r.itemId, ref: r.ref, title: r.title, rev: r.item.rev, endKey: keys.get(r.item.typeKey)?.end, remaining: r.remaining!, end: r.end, start: r.start, ...proposals };
  });
  return { text: lateItemsText(entries.length), entries };
}
