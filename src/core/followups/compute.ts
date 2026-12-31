/**
 * Suites du projet (D-793, D-794) : ce qui reste à faire après la clôture, et ce que la fenêtre de clôture propose de garder. Calculs purs.
 * Rien n'est gardé sans une case cochée par une personne ; les éléments d'origine ne changent pas.
 */
import type { Vat } from '../vat';
import { complianceOverview } from '../compliance/compute';
import { resolveComplianceConfig } from '../compliance/config';
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, formatDateFr, isIsoDate } from '../domain/dates';
import { displayValue, TEXT_MAX } from '../domain/fields';
import { findState, findType, findWorkflow, roleDate, stateCategory } from '../domain/method-model';
import { plural } from '../domain/text';
import { pushTo } from '../domain/grouping';
import { formatMoney, roundAmount } from '../finance/format';
import { incomeOverview } from '../income/compute';
import { resolveIncomeConfig } from '../income/config';
import { computeProcurement } from '../procurement/compute';
import { resolveProcurementConfig } from '../procurement/config';
import { typeForItem } from '../procurement/credit-notes';
import { reserveStatus } from '../quality/campaigns';
import { resolveQualityConfig } from '../quality/config';
import { boundedTitle, CHAIN_LINK_KIND } from '../raid/treatments';
import { assigneeOf } from '../reminders/work';
import { visitsOverview } from '../visits/compute';
import { resolveVisitsConfig } from '../visits/config';
import { FOLLOWUP_NOTICE_DAYS, type FollowupKind, type FollowupsConfig } from './config';

/** `done` : terminée ; `dropped` : sans suite. */
export type FollowupStatus = 'late' | 'soon' | 'later' | 'undated' | 'done' | 'dropped';

export interface FollowupLine {
  id: string;
  ref: string;
  title: string;
  kind: string | null;
  status: FollowupStatus;
  stateLabel: string | null;
  owner: string | null;
  due: string | null;
  /** Jours du calendrier jusqu'à l'échéance ; négatif : passée. */
  daysLeft: number | null;
  expected: string | null;
  outcome: string | null;
}

export interface FollowupsOverview {
  /** À suivre, la plus proche d'abord, sans date à la fin. */
  open: FollowupLine[];
  closed: FollowupLine[];
  counts: { open: number; late: number; soon: number; done: number };
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });
const textOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

export function followupsOverview(def: MethodDefinition, config: FollowupsConfig, items: readonly Item[], today: string): FollowupsOverview {
  const type = findType(def, config.typeKey);
  const notice = config.noticeDays ?? FOLLOWUP_NOTICE_DAYS;
  const kind = type?.fields.find((f) => f.key === config.kindField);
  const lines = items
    .filter((i) => i.typeKey === config.typeKey && !i.deletedAt)
    .map((item): FollowupLine => {
      const category = stateCategory(def, item.typeKey, item.state);
      const due = roleDate(type, item.fields, 'due');
      const daysLeft = due ? dayNumber(due) - dayNumber(today) : null;
      const status: FollowupStatus = category === 'done' ? 'done' : category === 'cancelled' ? 'dropped' : daysLeft === null ? 'undated' : daysLeft < 0 ? 'late' : daysLeft <= notice ? 'soon' : 'later';
      return {
        id: item.id,
        ref: item.ref,
        title: item.title,
        kind: kind ? textOf(displayValue(kind, item.fields[kind.key])) : null,
        status,
        stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? null,
        owner: assigneeOf(def, item),
        due,
        daysLeft,
        expected: config.expectedField ? textOf(item.fields[config.expectedField]) : null,
        outcome: config.outcomeField ? textOf(item.fields[config.outcomeField]) : null,
      };
    })
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || REF_ORDER.compare(a.ref, b.ref));
  const over = (l: FollowupLine) => l.status === 'done' || l.status === 'dropped';
  const open = lines.filter((l) => !over(l));
  return { open, closed: lines.filter(over), counts: { open: open.length, late: open.filter((l) => l.status === 'late').length, soon: open.filter((l) => l.status === 'soon').length, done: lines.filter((l) => l.status === 'done').length } };
}

export const FOLLOWUP_STATUS_LABELS: Record<FollowupStatus, string> = { late: 'En retard', soon: 'Bientôt', later: 'À venir', undated: 'Sans date', done: 'Terminée', dropped: 'Sans suite' };

export function followupsFigures(o: FollowupsOverview): { key: string; label: string; value: number; tone?: 'warning' }[] {
  const c = o.counts;
  return [
    { key: 'open', label: 'À suivre', value: c.open },
    { key: 'late', label: 'En retard', value: c.late, ...(c.late > 0 ? { tone: 'warning' as const } : {}) },
    { key: 'soon', label: 'Bientôt', value: c.soon },
    { key: 'done', label: 'Terminées', value: c.done },
  ];
}

/* ------------------------------------------------------------------ Ce que la fenêtre de clôture propose de garder */

export interface FollowupProposal {
  key: string;
  kind: FollowupKind;
  title: string;
  detail: string;
  due: string | null;
  /** Personne de l'élément d'origine ; `null` : à choisir. */
  owner: string | null;
  /** Éléments d'origine : la suite leur est reliée. */
  sources: string[];
}

/** Éléments au plus reliés à une suite : au-delà, son texte dit combien ils sont. */
export const FOLLOWUP_SOURCES_MAX = 50;

/**
 * Lignes à proposer à la clôture : garanties qui courent, contrats ouverts, factures à payer, retenues à rendre, argent à recevoir (D-1411),
 * réserves à lever, preuves à renouveler.
 * Un élément déjà relié à une suite, même terminée, n'est pas proposé une seconde fois (projet rouvert puis clôturé de nouveau).
 */
export function followupProposals(def: MethodDefinition, config: FollowupsConfig, items: readonly Item[], links: readonly Link[], today: string, vat: Vat | null = null): FollowupProposal[] {
  const live = items.filter((i) => !i.deletedAt && !i.copy);
  const byId = new Map(live.map((i) => [i.id, i]));
  const covered = new Set<string>();
  for (const l of links) {
    if (l.kind !== CHAIN_LINK_KIND) continue;
    if (byId.get(l.fromId)?.typeKey === config.typeKey) covered.add(l.toId);
    if (byId.get(l.toId)?.typeKey === config.typeKey) covered.add(l.fromId);
  }
  const labelOf = (i: Item) => {
    const type = findType(def, i.typeKey);
    return type ? typeForItem(def, type, i.fields).label : i.typeKey;
  };
  const ahead = (d: string | null): d is string => d !== null && d >= today;
  const out: FollowupProposal[] = [];
  const add = (kind: FollowupKind, id: string, title: string, detail: string, due: string | null, owner = byId.has(id) ? assigneeOf(def, byId.get(id)!) : null) => {
    const item = byId.get(id);
    if (item && !covered.has(id)) out.push({ key: `${kind}:${id}:${due ?? ''}`, kind, title: boundedTitle(title), detail: `${labelOf(item)} ${item.ref} : ${item.title}. ${detail}`.trim(), due, owner, sources: [id] });
  };

  // Garanties : une ligne par date de fin, un lot de matériel se suit d'un seul rappel.
  const warranties = new Map<string, Item[]>();
  const guard = (item: Item | undefined, date: unknown) => {
    if (item && !covered.has(item.id) && typeof date === 'string' && isIsoDate(date) && ahead(date) && stateCategory(def, item.typeKey, item.state) !== 'cancelled' && !warranties.get(date)?.includes(item)) pushTo(warranties, date, item);
  };
  const buying = resolveProcurementConfig(def);
  const p = buying.config ? computeProcurement(def, buying, live, today, undefined, vat) : null;
  for (const e of p?.equipment ?? []) if (e.status !== 'retired') guard(byId.get(e.id), e.warranty);
  for (const d of config.dates ?? []) for (const i of live) if (i.typeKey === d.typeKey) guard(i, i.fields[d.dateField]);
  for (const [date, group] of warranties) {
    const one = group[0]!;
    if (group.length === 1) add('garantie', one.id, `Fin de garantie : ${one.title}`, `Garantie jusqu’au ${formatDateFr(date)}.`, date);
    else {
      const names = group.slice(0, 10).map((i) => `${i.ref} ${i.title}`).join(', ');
      const owners = new Set(group.map((i) => assigneeOf(def, i)));
      out.push({
        key: `garantie:${date}`,
        kind: 'garantie',
        title: `Fin de garantie de ${plural(group.length, 'élément', 'éléments')}`,
        detail: `Garantie jusqu’au ${formatDateFr(date)} : ${names}${group.length > 10 ? ` et ${group.length - 10} de plus` : ''}.`,
        due: date,
        owner: owners.size === 1 ? [...owners][0]! : null,
        sources: group.slice(0, FOLLOWUP_SOURCES_MAX).map((i) => i.id),
      });
    }
  }

  for (const c of p?.contracts ?? []) {
    if (!c.open) continue;
    const end = c.end ? `Fin le ${formatDateFr(c.end)}.` : 'Sans date de fin.';
    if (ahead(c.noticeDeadline)) add('contrat', c.id, `Préavis à donner : ${c.title}`, `${end} Préavis à donner avant le ${formatDateFr(c.noticeDeadline)}.`, c.noticeDeadline);
    else add('contrat', c.id, ahead(c.end) ? `Fin du contrat : ${c.title}` : `Contrat à clore : ${c.title}`, end, ahead(c.end) ? c.end : null);
  }
  const payable = (n: number) => `${formatMoney(n)} ${p?.payCurrency ?? p?.currency ?? ''}`.trim();
  const pieces = new Map((p?.pieces ?? []).map((x) => [x.id, x]));
  for (const f of p?.invoices ?? []) {
    const piece = pieces.get(f.id);
    if (!piece || piece.excluded) continue;
    // Une facture payée sauf sa retenue ne garde que la retenue ; les deux restes se suivent à part, leurs dates diffèrent.
    const left = f.pay ? f.pay.left : f.left;
    if (!f.paid && left !== 0) {
      const rest = left === null ? 'Montant non écrit.' : piece.credit ? `À recevoir du fournisseur : ${payable(Math.abs(left))}.` : left > 0 ? `Reste à payer : ${payable(left)}.` : null;
      if (rest) add('autre', f.id, `${piece.credit ? 'Avoir à régler' : 'Facture à payer'} : ${piece.title}`, rest, f.due);
    }
    if (f.retention > 0 && f.retentionReleased === null) add('somme', f.id, `Retenue de garantie à rendre : ${piece.title}`, `Montant retenu : ${payable(f.pay?.retention ?? f.retention)}.`, f.retentionDue);
  }

  // Argent à recevoir : une ligne par somme, comme dans « Rappels », le justificatif d'abord puisque le versement en dépend.
  const income = resolveIncomeConfig(def).config;
  const money = income && incomeOverview(def, income, live, today);
  const awaited = (n: number) => `${formatMoney(n)} ${money!.currency}`;
  for (const s of money ? [...money.payments, ...money.funding] : []) {
    if ('payments' in s) {
      // Accordé, mais écrit dans aucune somme à recevoir : sans cette ligne, le solde se perdrait.
      const rest = roundAmount(s.remaining - s.payments.reduce((n, x) => n + Math.max(0, x.remaining), 0));
      const unknown = s.payments.some((x) => x.amount === null && x.status !== 'received' && x.status !== 'dropped');
      const said = s.amount === null ? (s.payments.length === 0 ? 'Montant non écrit.' : null) : rest > 0 && !unknown ? `Accordé et pas encore reçu : ${awaited(rest)}.` : null;
      if (s.status === 'granted' && said) add('autre', s.id, `Solde à recevoir : ${s.title}`, said, null);
      continue;
    }
    const open = s.firm && s.status !== 'received' && s.status !== 'dropped' && (s.amount === null || s.remaining !== 0);
    const back = s.remaining < 0;
    const rest = !open ? '' : s.amount === null ? 'Montant non écrit.' : `${back ? 'À rendre' : 'Reste à recevoir'} : ${awaited(Math.abs(s.remaining))}${s.expected ? `, attendu le ${formatDateFr(s.expected)}` : ''}.`;
    // Financement pas encore accordé : rien n'est dû, sauf le justificatif d'une somme déjà versée.
    if ((s.firm || s.received !== 0) && (s.proof === 'waiting' || s.proof === 'soon' || s.proof === 'late')) add('autre', s.id, `Justificatif à remettre : ${s.title}`, `À remettre avant le ${formatDateFr(s.proofDue!)}. ${rest}`, s.proofDue);
    else if (open) add('autre', s.id, `${back ? 'Avoir à rendre' : 'Somme à recevoir'} : ${s.title}`, rest, s.expected);
  }

  // La personne et l'échéance d'une réserve peuvent venir de l'action qui la lève : la même lecture que « Réserves et visites ».
  const visits = resolveVisitsConfig(def).config;
  const seen = new Map((visits ? visitsOverview(def, visits, live, today, links).reserves : []).map((r) => [r.id, r]));
  const reserveTypes = new Set([visits?.reserves.typeKey, resolveQualityConfig(def).config?.reserves?.typeKey]);
  for (const i of live) {
    if (!reserveTypes.has(i.typeKey)) continue;
    const status = reserveStatus(def, i);
    if (status === 'open' || status === 'blocked') {
      const line = seen.get(i.id);
      add('reserve', i.id, `Réserve à lever : ${i.title}`, '', line ? line.due : roleDate(findType(def, i.typeKey), i.fields, 'due'), line ? line.owner : assigneeOf(def, i));
    }
  }

  const rules = resolveComplianceConfig(def).config;
  for (const proof of rules ? complianceOverview(def, rules, live, today).proofs : []) {
    if ((proof.status === 'valid' || proof.status === 'soon' || proof.status === 'expired') && proof.end && !proof.successor) add('preuve', proof.id, `Preuve à renouveler : ${proof.title}`, `Valable jusqu’au ${formatDateFr(proof.end)}.`, proof.end);
  }
  return out.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title, 'fr', { numeric: true }));
}

/** Contenu d'une suite à créer ; les champs que la méthode n'a pas sont laissés de côté. */
export function followupDraft(def: MethodDefinition, config: FollowupsConfig, p: Pick<FollowupProposal, 'kind' | 'title' | 'detail' | 'due' | 'owner'>): { typeKey: string; title: string; fields: Record<string, string> } {
  const type = findType(def, config.typeKey)!;
  const fields: Record<string, string> = {};
  const set = (key: string | undefined, value: string | null) => {
    const f = type.fields.find((x) => x.key === key);
    if (f && !f.formula && value) fields[f.key] = f.type === 'text' && value.length > TEXT_MAX ? `${value.slice(0, TEXT_MAX - 1)}…` : value;
  };
  set(type.roles?.due, p.due);
  set(type.roles?.assignee, p.owner);
  set(type.roles?.description, p.detail);
  if (type.fields.find((f) => f.key === config.kindField)?.options?.some((o) => o.key === p.kind)) set(config.kindField, p.kind);
  return { typeKey: config.typeKey, title: p.title, fields };
}
