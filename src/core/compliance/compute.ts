/**
 * Exigences et preuves (D-799, D-800) : ce qui est couvert aujourd'hui, jusqu'à quand, et ce qu'il faut renouveler ou contrôler. Calcul pur sur
 * les éléments du projet ; l'écran, l'export, l'encart et les rappels lisent tous ce résultat.
 *
 * Une preuve compte quand son statut est terminé (« Acceptée »), ou quand son type n'a pas de statuts. Sa fin est comprise. Sans fin, elle est
 * valable sans limite. Le logiciel ne dit jamais qu'une exigence est respectée : il dit si une preuve acceptée la couvre.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { fileLinks, linkedIds } from '../domain/link-fields';
import { findState, findType, findWorkflow, roleDate, stateCategory } from '../domain/method-model';
import { dayAfter, monthsAfter } from '../domain/validity';
import { assigneeOf } from '../reminders/work';
import { DEFAULT_NOTICE_DAYS, type ComplianceConfig, type ProofTypeConfig } from './config';

/** `awaited` : pas encore acceptée ; `later` : acceptée, sa validité n'a pas commencé ; `dropped` : annulée, refusée, ou plus rien à prouver. */
export type ProofStatus = 'valid' | 'soon' | 'expired' | 'awaited' | 'later' | 'replaced' | 'dropped';
/** `partial` : des preuves valables, mais moins que demandé (D-1116) ; `none` : aucune preuve acceptée ne l'a couverte ; `dropped` : l'exigence est annulée. */
export type CoverStatus = 'covered' | 'soon' | 'partial' | 'expired' | 'none' | 'dropped';
export type CheckStatus = 'none' | 'ok' | 'soon' | 'late';

export interface ProofRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  stateLabel: string | null;
  status: ProofStatus;
  start: string | null;
  end: string | null;
  noticeDays: number;
  /** Jours du calendrier jusqu'à la fin ; négatif : passée. */
  daysLeft: number | null;
  /** Échéance de l'élément : date où la preuve est attendue. */
  due: string | null;
  owner: string | null;
  requirementIds: string[];
  files: number;
  /** Preuve qui la remplace déjà, ou qui prendra la suite sans interruption. */
  successor: { id: string; ref: string } | null;
  /** Renouvellement en préparation, pas encore accepté. */
  renewal: { id: string; ref: string } | null;
  /** Première preuve de sa suite de remplacements : une preuve et ses renouvellements comptent pour une seule. */
  chain: string;
}

export interface RequirementRow {
  id: string;
  ref: string;
  title: string;
  stateLabel: string | null;
  owner: string | null;
  cover: CoverStatus;
  /** Dernier jour couvert, preuves suivantes comprises ; `null` : pas couverte, ou sans limite. */
  until: string | null;
  /** Preuves valables qu'il faut en même temps, et combien le sont aujourd'hui (D-1116). */
  needed: number;
  held: number;
  proofs: ProofRow[];
  check: CheckStatus;
  nextCheck: string | null;
  lastCheck: string | null;
  everyMonths: number | null;
}

export interface ComplianceOverview {
  requirements: RequirementRow[];
  proofs: ProofRow[];
  counts: { requirements: number; covered: number; uncovered: number; soon: number; expired: number; checksDue: number };
}

const dateOf = (v: unknown): string | null => (typeof v === 'string' && isIsoDate(v) ? v : null);
const countOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });

/** Date du prochain contrôle : celle écrite, sinon le dernier contrôle et le nombre de mois. */
export function nextCheckOf(next: string | null, last: string | null, everyMonths: number | null): string | null {
  return next ?? (last && everyMonths ? monthsAfter(last, everyMonths) : null);
}

interface Raw {
  item: Item;
  cfg: ProofTypeConfig;
  accepted: boolean;
  dropped: boolean;
  start: string | null;
  end: string | null;
  replaces: string | null;
}

/** Remplacements qui tournent en rond : aucun des deux n'efface l'autre. */
function loops(from: Raw, byId: ReadonlyMap<string, Raw>): boolean {
  const seen = new Set<string>();
  for (let at = from.replaces; at && !seen.has(at); at = byId.get(at)?.replaces ?? null) {
    if (at === from.item.id) return true;
    seen.add(at);
  }
  return false;
}

/** Début de la suite de remplacements ; un tour en rond donne le même début à tous ses membres. */
function chainOf(from: Raw, byId: ReadonlyMap<string, Raw>): string {
  const seen: string[] = [from.item.id];
  for (let r = byId.get(from.replaces ?? ''); r; r = byId.get(r.replaces ?? '')) {
    const at = seen.indexOf(r.item.id);
    if (at >= 0) return seen.slice(at).sort()[0]!;
    seen.push(r.item.id);
  }
  return seen.at(-1)!;
}

function proofRows(def: MethodDefinition, config: ComplianceConfig, items: readonly Item[], today: string): ProofRow[] {
  const raws = items.flatMap((item): Raw[] => {
    const cfg = config.proofs.find((p) => p.typeKey === item.typeKey);
    if (!cfg || item.deletedAt) return [];
    const category = stateCategory(def, item.typeKey, item.state);
    return [
      {
        item,
        cfg,
        accepted: category === 'done' || !findWorkflow(def, item.typeKey),
        dropped: category === 'cancelled',
        start: cfg.startField ? dateOf(item.fields[cfg.startField]) : null,
        end: dateOf(item.fields[cfg.endField]),
        replaces: (cfg.replacesField && linkedIds(item.fields[cfg.replacesField])[0]) || null,
      },
    ];
  });
  const byId = new Map(raws.map((r) => [r.item.id, r]));
  const requirement = new Map(items.filter((i) => i.typeKey === config.requirements?.typeKey && !i.deletedAt).map((i) => [i.id, i]));
  /** Toutes ses exigences sont annulées : plus rien à prouver. */
  const pointless = (r: Raw): boolean => {
    const known = (r.cfg.requirementField ? linkedIds(r.item.fields[r.cfg.requirementField]) : []).flatMap((id) => requirement.get(id) ?? []);
    return known.length > 0 && known.every((i) => stateCategory(def, i.typeKey, i.state) === 'cancelled');
  };
  const after = new Map<string, Raw[]>();
  for (const r of raws) if (r.replaces && !r.dropped && !loops(r, byId)) after.set(r.replaces, [...(after.get(r.replaces) ?? []), r]);
  const name = (r: Raw | undefined) => (r ? { id: r.item.id, ref: r.item.ref } : null);

  return raws
    .map((r): ProofRow => {
      const { item, cfg, start, end } = r;
      const noticeDays = (cfg.noticeDaysField ? countOf(item.fields[cfg.noticeDaysField]) : null) ?? config.noticeDays ?? DEFAULT_NOTICE_DAYS;
      const next = after.get(item.id) ?? [];
      const inForce = next.find((n) => n.accepted && (!n.start || n.start <= today));
      const follows = inForce ?? next.find((n) => n.accepted && (end === null || dayNumber(n.start!) <= dayNumber(end) + 1));
      const daysLeft = end ? dayNumber(end) - dayNumber(today) : null;
      const toRenew = !follows && daysLeft !== null && daysLeft <= noticeDays;
      let status: ProofStatus;
      if (r.dropped || pointless(r)) status = 'dropped';
      else if (!r.accepted) status = 'awaited';
      else if (inForce) status = 'replaced';
      // Une suite trop courte se renouvelle avant même de commencer.
      else if (start && start > today && !toRenew) status = 'later';
      else if (daysLeft === null) status = 'valid';
      else if (daysLeft < 0) status = 'expired';
      else status = toRenew ? 'soon' : 'valid';
      return {
        id: item.id,
        ref: item.ref,
        title: item.title,
        typeKey: item.typeKey,
        stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? null,
        status,
        start,
        end,
        noticeDays,
        daysLeft,
        due: roleDate(findType(def, item.typeKey), item.fields, 'due'),
        owner: assigneeOf(def, item),
        requirementIds: cfg.requirementField ? linkedIds(item.fields[cfg.requirementField]) : [],
        files: cfg.fileField ? fileLinks(item.fields[cfg.fileField]).length : 0,
        successor: name(follows),
        renewal: follows ? null : name(next.find((n) => !n.accepted)),
        chain: chainOf(r, byId),
      };
    })
    .sort(byRef);
}

const COUNTED: ReadonlySet<ProofStatus> = new Set(['valid', 'soon', 'expired', 'later']);

/** Preuves valables un jour donné, une par suite de remplacements (la plus longue), de la plus longue à la plus courte. */
function heldOn(counted: readonly ProofRow[], day: string): ProofRow[] {
  const longer = (a: ProofRow, b: ProofRow) => a.end !== null && (b.end === null || b.end > a.end);
  const best = new Map<string, ProofRow>();
  for (const p of counted) {
    if ((p.start && p.start > day) || (p.end && p.end < day)) continue;
    const had = best.get(p.chain);
    if (!had || longer(had, p)) best.set(p.chain, p);
  }
  return [...best.values()].sort((a, b) => (longer(a, b) ? 1 : longer(b, a) ? -1 : 0));
}

/**
 * Couverture d'une exigence, sans les preuves remplacées : à partir d'aujourd'hui, les jours qui se suivent où assez de preuves acceptées sont
 * valables ensemble. Avec N preuves demandées, la N-ième plus longue dit jusqu'à quand (D-1116).
 */
function coverOf(proofs: readonly ProofRow[], today: string, needed: number): { cover: Exclude<CoverStatus, 'dropped'>; until: string | null; held: number } {
  const counted = proofs.filter((p) => COUNTED.has(p.status));
  const held = heldOn(counted, today).length;
  let last: ProofRow | null = null;
  let from: string | null = today;
  while (from) {
    const limit: ProofRow | undefined = heldOn(counted, from)[needed - 1];
    if (!limit) break;
    last = limit;
    from = limit.end && dayAfter(limit.end);
    if (!from) return { cover: 'covered', until: null, held };
  }
  if (last?.end) return { cover: dayNumber(last.end) - dayNumber(today) <= last.noticeDays ? 'soon' : 'covered', until: last.end, held };
  if (held > 0) return { cover: 'partial', until: null, held };
  return { cover: proofs.some((p) => (p.status === 'replaced' || COUNTED.has(p.status)) && p.end && p.end < today) ? 'expired' : 'none', until: null, held };
}

export function complianceOverview(def: MethodDefinition, config: ComplianceConfig, items: readonly Item[], today: string): ComplianceOverview {
  const proofs = proofRows(def, config, items, today);
  const req = config.requirements;
  const notice = config.noticeDays ?? DEFAULT_NOTICE_DAYS;
  const byRequirement = new Map<string, ProofRow[]>();
  for (const p of proofs) for (const id of p.requirementIds) byRequirement.set(id, [...(byRequirement.get(id) ?? []), p]);
  const requirements = (req ? items.filter((i) => i.typeKey === req.typeKey && !i.deletedAt) : [])
    .map((item): RequirementRow => {
      const own = byRequirement.get(item.id) ?? [];
      const dropped = stateCategory(def, item.typeKey, item.state) === 'cancelled';
      const lastCheck = req!.lastCheckField ? dateOf(item.fields[req!.lastCheckField]) : null;
      const everyMonths = (req!.everyMonthsField && countOf(item.fields[req!.everyMonthsField])) || null;
      const needed = Math.max(1, (req!.proofsNeededField && countOf(item.fields[req!.proofsNeededField])) || 1);
      const nextCheck = nextCheckOf(req!.nextCheckField ? dateOf(item.fields[req!.nextCheckField]) : null, lastCheck, everyMonths);
      const left = nextCheck ? dayNumber(nextCheck) - dayNumber(today) : null;
      return {
        id: item.id,
        ref: item.ref,
        title: item.title,
        stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? null,
        owner: assigneeOf(def, item),
        ...(dropped ? { cover: 'dropped' as const, until: null, held: 0 } : coverOf(own, today, needed)),
        needed,
        proofs: own,
        check: dropped || left === null ? 'none' : left < 0 ? 'late' : left <= notice ? 'soon' : 'ok',
        nextCheck,
        lastCheck,
        everyMonths,
      };
    })
    .sort(byRef);
  const live = requirements.filter((r) => r.cover !== 'dropped');
  return {
    requirements,
    proofs,
    counts: {
      requirements: live.length,
      covered: live.filter((r) => r.cover === 'covered' || r.cover === 'soon').length,
      uncovered: live.filter((r) => r.cover === 'none' || r.cover === 'expired' || r.cover === 'partial').length,
      soon: proofs.filter((p) => p.status === 'soon').length,
      expired: proofs.filter((p) => p.status === 'expired').length,
      checksDue: live.filter((r) => r.check === 'late' || r.check === 'soon').length,
    },
  };
}

/* ------------------------------------------------------------------ Mots communs à l'écran, au fichier et à l'encart */

export const PROOF_STATUS_LABELS: Record<ProofStatus, string> = {
  valid: 'Valable',
  soon: 'À renouveler',
  expired: 'Échue',
  awaited: 'Attendue',
  later: 'Pas encore valable',
  replaced: 'Remplacée',
  dropped: 'Sans objet',
};
export const COVER_LABELS: Record<CoverStatus, string> = { covered: 'Couverte', soon: 'Bientôt sans preuve', partial: 'Preuves incomplètes', expired: 'Preuve échue', none: 'Sans preuve', dropped: 'Sans objet' };
/** « 1 sur 2 » quand plusieurs preuves sont demandées, sinon rien. */
export const heldText = (r: Pick<RequirementRow, 'needed' | 'held' | 'cover'>): string => (r.needed > 1 && r.cover !== 'dropped' ? `${Math.min(r.held, r.needed)} sur ${r.needed}` : '');
export const CHECK_LABELS: Record<Exclude<CheckStatus, 'none'>, string> = { ok: 'À jour', soon: 'Bientôt', late: 'En retard' };

/* ------------------------------------------------------------------ Gestes */

/** Nouvelle preuve qui prend la suite d'une autre : mêmes exigences, début le lendemain de la fin (ou aujourd'hui si elle est passée).
 *  `present` : l'élément désigné existe encore ; une exigence supprimée n'est pas reprise. */
export function renewalPreset(def: MethodDefinition, config: ComplianceConfig, item: Item, today: string, present: (id: string) => boolean = () => true): { title: string; fields: Record<string, unknown> } | null {
  const cfg = config.proofs.find((p) => p.typeKey === item.typeKey);
  if (!cfg?.replacesField) return null;
  const fields: Record<string, unknown> = { [cfg.replacesField]: item.id };
  const copy = (key: string | undefined) => {
    if (key && item.fields[key] !== null && item.fields[key] !== undefined) fields[key] = item.fields[key];
  };
  const written = (key: string | undefined) => !!key && !findType(def, item.typeKey)?.fields.find((f) => f.key === key)?.formula;
  if (cfg.requirementField) {
    const value = item.fields[cfg.requirementField];
    const kept = linkedIds(value).filter(present);
    if (kept.length > 0) fields[cfg.requirementField] = Array.isArray(value) ? kept : kept[0];
  }
  if (written(cfg.noticeDaysField)) copy(cfg.noticeDaysField);
  const roles = findType(def, item.typeKey)?.roles;
  copy(roles?.assignee);
  const end = dateOf(item.fields[cfg.endField]);
  const next = (end && dayAfter(end)) || today;
  if (cfg.startField && written(cfg.startField)) fields[cfg.startField] = next > today ? next : today;
  // Attendue avant la fin de l'ancienne ; déjà échue : aujourd'hui.
  if (roles?.due && roles.due !== cfg.endField && roles.due !== cfg.startField) fields[roles.due] = end && end > today ? end : today;
  return { title: item.title, fields };
}

/** Nouvelle preuve d'une exigence. Une seule preuve de ce type y est échue ou presque, et ne sert qu'à elle : la nouvelle la remplace, sauf si
 *  l'exigence en demande plusieurs (`needed`) : la nouvelle peut être celle qui manque, « Renouveler… » dit le remplacement (D-1116). */
export function proofPreset(def: MethodDefinition, cfg: ProofTypeConfig, requirementId: string, proofs: readonly ProofRow[] = [], needed = 1): { fields: Record<string, unknown> } | null {
  const field = findType(def, cfg.typeKey)?.fields.find((f) => f.key === cfg.requirementField);
  if (!field) return null;
  const old = proofs.filter((p) => p.typeKey === cfg.typeKey && (p.status === 'soon' || p.status === 'expired') && !p.successor && !p.renewal);
  const replaced = cfg.replacesField && needed === 1 && old.length === 1 && old[0]!.requirementIds.length === 1 ? { [cfg.replacesField]: old[0]!.id } : {};
  return { fields: { [field.key]: field.type === 'references' ? [requirementId] : requirementId, ...replaced } };
}

/** Champs écrits par « Contrôle fait… ». */
export function checkFields(config: ComplianceConfig, done: string, next: string | null): Record<string, string | null> {
  const req = config.requirements;
  return { ...(req?.lastCheckField ? { [req.lastCheckField]: done } : {}), ...(req?.nextCheckField ? { [req.nextCheckField]: next } : {}) };
}

/* ------------------------------------------------------------------ Chiffres de tête, de l'encart et du fichier */

export interface SpaceFigure {
  key: string;
  label: string;
  value: string | number;
  tone?: 'warning' | 'danger';
}

export function complianceFigures(o: ComplianceOverview): SpaceFigure[] {
  const c = o.counts;
  return [
    ...(c.requirements > 0 ? [{ key: 'covered', label: 'Exigences couvertes', value: `${c.covered} sur ${c.requirements}`, ...(c.uncovered > 0 ? { tone: 'warning' as const } : {}) }] : []),
    { key: 'expired', label: 'Preuves échues', value: c.expired, ...(c.expired > 0 ? { tone: 'danger' as const } : {}) },
    { key: 'soon', label: 'Preuves à renouveler', value: c.soon, ...(c.soon > 0 ? { tone: 'warning' as const } : {}) },
    ...(c.requirements > 0 ? [{ key: 'checks', label: 'Contrôles à faire', value: c.checksDue, ...(c.checksDue > 0 ? { tone: 'warning' as const } : {}) }] : []),
  ];
}
