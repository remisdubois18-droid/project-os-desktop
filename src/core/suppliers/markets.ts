/**
 * Marchés, montants et alertes de tous les projets (D-787). Rien n'est recalculé ici : chaque projet donne son `procurement.summary`, réduit à ce que la
 * page montre. Une somme se fait devise par devise, jamais d'une devise à l'autre.
 */
import type { ProcurementAlert, ProcurementContractRow, ProcurementSummary } from '../contracts/api/procurement';
import type { SupplierCard } from '../contracts/api/suppliers';
import { roundAmount } from '../finance/format';
import { SupplierDirectory, supplierKey } from './index';

export type MarketRow = Pick<ProcurementContractRow, 'id' | 'ref' | 'title' | 'stateLabel' | 'excluded' | 'open' | 'number' | 'end' | 'noticeDeadline' | 'current' | 'ordered' | 'invoiced' | 'remaining'> & {
  supplier: string | null;
  /** Alertes du marché et de ses pièces. */
  alerts: number;
  danger: boolean;
};

export interface MarketAlert {
  level: ProcurementAlert['level'];
  message: string;
  /** Élément à ouvrir. */
  item: { id: string; ref: string; title: string };
  contractId: string | null;
  supplier: string | null;
}

/** Ce que la page garde d'un projet. */
export interface ProjectMarkets {
  currency: string;
  contracts: MarketRow[];
  alerts: MarketAlert[];
  /** Commandes passées et factures, avec ou sans marché. */
  pieces: { kind: 'order' | 'invoice'; supplier: string | null; amount: number }[];
  /** Noms des fournisseurs du projet, cités ou non. */
  suppliers: string[];
}

export function projectMarkets(s: ProcurementSummary): ProjectMarkets {
  const contracts = new Map(s.contracts.map((c) => [c.id, c]));
  /** À quel marché et à quel fournisseur se rattache chaque élément qu'une alerte peut désigner. */
  const about = new Map<string, Omit<MarketAlert, 'level' | 'message'>>();
  const put = (item: { id: string; ref: string; title: string }, contractId: string | null, supplier: string | null) =>
    about.set(item.id, { item: { id: item.id, ref: item.ref, title: item.title }, contractId, supplier: supplier ?? (contractId === null ? null : (contracts.get(contractId)?.supplier?.label ?? null)) });
  const under = (item: { id: string; ref: string; title: string }, parentId: string | null) => {
    const parent = parentId === null ? undefined : about.get(parentId);
    put(item, parent?.contractId ?? null, parent?.supplier ?? null);
  };
  for (const c of s.contracts) put(c, c.id, c.supplier?.label ?? null);
  for (const a of s.amendments) put(a, a.contractId, null);
  for (const p of s.pieces) put(p, p.contractId, p.supplier?.label ?? null);
  // Une facture sans marché suit la commande qu'elle règle ; son propre fournisseur, s'il est écrit, passe avant.
  for (const p of s.pieces) {
    const order = p.kind === 'invoice' && p.contractId === null && p.previousId !== null ? about.get(p.previousId) : undefined;
    if (order) put(p, order.contractId, p.supplier?.label ?? order.supplier);
  }
  for (const l of s.orderLines) under(l, l.orderId);
  for (const r of s.receipts) under(r, r.orderId);
  for (const e of s.equipment) under(e, e.orderLineId);

  const alerts = s.alerts.flatMap((a): MarketAlert[] => {
    const target = about.get(a.itemId);
    return target ? [{ level: a.level, message: a.message, ...target }] : [];
  });
  const names = new Map<string, string>();
  const cite = (name: string | null | undefined) => {
    if (name && !names.has(supplierKey(name))) names.set(supplierKey(name), name.trim());
  };
  for (const x of s.suppliers) cite(x.title);
  for (const x of [...s.contracts, ...s.pieces]) cite(x.supplier?.label);
  return {
    currency: s.currency,
    contracts: s.contracts.map((c) => {
      const own = alerts.filter((a) => a.contractId === c.id);
      return {
        id: c.id, ref: c.ref, title: c.title, stateLabel: c.stateLabel, excluded: c.excluded, open: c.open, number: c.number, end: c.end, noticeDeadline: c.noticeDeadline,
        current: c.current, ordered: c.ordered, invoiced: c.invoiced, remaining: c.remaining,
        supplier: c.supplier?.label ?? null, alerts: own.length, danger: own.some((a) => a.level === 'danger'),
      };
    }),
    alerts,
    pieces: s.pieces.flatMap((p) => (p.kind === 'quote' || p.excluded || p.pending ? [] : [{ kind: p.kind, supplier: about.get(p.id)!.supplier, amount: p.net ?? 0 }])),
    suppliers: [...names.values()],
  };
}

export interface MarketProject {
  project: { id: string; name: string };
  markets: ProjectMarkets;
}

export interface CurrencyTotals {
  currency: string;
  current: number;
  ordered: number;
  invoiced: number;
}

function totalsBy(entries: Iterable<{ currency: string } & Partial<Omit<CurrencyTotals, 'currency'>>>): CurrencyTotals[] {
  const out = new Map<string, CurrencyTotals>();
  for (const e of entries) {
    const t = out.get(e.currency) ?? { currency: e.currency, current: 0, ordered: 0, invoiced: 0 };
    t.current = roundAmount(t.current + (e.current ?? 0));
    t.ordered = roundAmount(t.ordered + (e.ordered ?? 0));
    t.invoiced = roundAmount(t.invoiced + (e.invoiced ?? 0));
    out.set(e.currency, t);
  }
  return [...out.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

/** Sommes des marchés donnés, par devise ; un marché annulé ne compte pas. */
export const marketTotals = (lines: readonly { currency: string; contract: MarketRow }[]): CurrencyTotals[] =>
  totalsBy(lines.filter((l) => !l.contract.excluded).map(({ currency, contract: c }) => ({ currency, current: c.current ?? 0, ordered: c.ordered, invoiced: c.invoiced })));

export interface SupplierLine {
  /** Identifiant de la fiche ; sans fiche, `nom:` et le nom comparé. */
  key: string;
  card: SupplierCard | null;
  name: string;
  /** Une autre fiche porte le même nom. */
  double: boolean;
  projects: { id: string; name: string }[];
  /** Marchés ni terminés, ni annulés. */
  openContracts: number;
  /** Commandes passées et factures de tous les projets lus, avec ou sans marché. */
  amounts: CurrencyTotals[];
  alerts: number;
}

/** Clé sous laquelle un nom est rangé : sa fiche commune, sinon le nom lui-même. */
export const supplierLineKey = (directory: SupplierDirectory, name: string): string => directory.find(name)?.id ?? `nom:${supplierKey(name)}`;

/** Un fournisseur par ligne : toutes les fiches de l'annuaire, puis les noms des projets qui n'en ont pas. */
export function supplierLines(projects: readonly MarketProject[], cards: readonly SupplierCard[]): SupplierLine[] {
  const directory = new SupplierDirectory(cards);
  const lines = new Map<string, SupplierLine & { parts: { currency: string; ordered?: number; invoiced?: number }[] }>();
  const empty = { projects: [], openContracts: 0, amounts: [], alerts: 0 };
  for (const card of cards) lines.set(card.id, { ...empty, projects: [], key: card.id, card, name: card.name, double: directory.isDouble(card.id), parts: [] });
  const lineOf = (name: string) => {
    const key = supplierLineKey(directory, name);
    let line = lines.get(key);
    if (!line) lines.set(key, (line = { ...empty, projects: [], key, card: null, name, double: false, parts: [] }));
    return line;
  };
  for (const { project, markets } of projects) {
    for (const name of markets.suppliers) {
      const line = lineOf(name);
      if (!line.projects.some((p) => p.id === project.id)) line.projects.push({ id: project.id, name: project.name });
    }
    for (const c of markets.contracts) if (c.open && c.supplier !== null) lineOf(c.supplier).openContracts += 1;
    for (const p of markets.pieces) if (p.supplier !== null) lineOf(p.supplier).parts.push({ currency: markets.currency, [p.kind === 'order' ? 'ordered' : 'invoiced']: p.amount });
    for (const a of markets.alerts) if (a.supplier !== null) lineOf(a.supplier).alerts += 1;
  }
  return [...lines.values()]
    .map(({ parts, ...line }) => ({ ...line, amounts: totalsBy(parts) }))
    .sort((a, b) => Number(a.card === null) - Number(b.card === null) || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }));
}
