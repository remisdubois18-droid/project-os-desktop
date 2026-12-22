/**
 * BAO-8, étape 4d et sa relance 1 (D-271, réponses 14 et 20 ; UC-18, UC-37, UC-08) — section « Dépassements » de l'onglet
 * Budget : chaque dépassement du payé au-delà du commandé, passé ou présent, des lignes de `finance.budget`, relu dans l'historique de ces lignes. Rien n'est écrit.
 *
 * - repliée (état de départ, à chaque ouverture de l'onglet) : l'état présent seulement, lu sur le budget déjà reçu ;
 *   **aucun appel** `history.list` ;
 * - à l'ouverture, l'historique de chaque ligne du budget est lu par `history.list({ entityId })`, **sans `projectId`** ;
 * - la reconstruction est celle du noyau (`budgetOverrunSection`), la même que l'export.
 *
 * Relectures bornées (m4) : l'historique est lu à l'ouverture, puis seulement pour la ligne qui change (avis de changement
 * de cette ligne) ; un budget relu sans changement de ligne ne relit rien ; « Actualiser » relit tout. Un avis
 * `workspace` et toute ligne sortie du budget vident l'historique gardé, qui est relu.
 */
import { useEffect, useRef, useState } from 'react';
import './budget-overruns.css';
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import type { ChangeNotice, HistoryEvent } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { paidOverrunLabel } from '../../../core/finance/budget-export';
import {
  BUDGET_OVERRUN_LOOSE,
  BUDGET_OVERRUN_METHOD_NOTE,
  budgetOverrunEpisodeText,
  budgetOverrunSection,
  readOverrunHistory,
  overrunGestureText,
  readOverrunLine,
  type BudgetOverrunEpisode,
  type BudgetOverrunHistory,
  type OverrunHistoryQuery,
} from '../../../core/finance/budget-overruns';
import { formatMoney } from '../../../core/finance/format';
import { call, onAppEvent, toApiError } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';

export const OVERRUN_SHOW_PAST = 'Afficher les dépassements passés';
export const OVERRUN_HIDE_PAST = 'Masquer les dépassements passés';
export const OVERRUN_REFRESH = 'Actualiser';

export interface OverrunHistoryDeps {
  list: (params: OverrunHistoryQuery) => Promise<HistoryEvent[]>;
}

const DEFAULT_DEPS: OverrunHistoryDeps = { list: (q) => call('history.list', q) };

/** Avis qui vide l'historique gardé : l'espace a changé. */
export const overrunHistoryReset = (notices: readonly ChangeNotice[]): boolean => notices.some((n) => n.entityKind === 'workspace');

export interface OverrunHistoryState {
  open: boolean;
  /** Historique lu ; `undefined` : pas (encore) lu. */
  past: BudgetOverrunHistory | undefined;
  loading: boolean;
  error: { message: string } | null;
}

/**
 * Historique gardé par la section (m4), hors de React pour être essayé tel quel : lu en entier à l'ouverture et à
 * « Actualiser » ; relu pour la seule ligne qu'un avis de changement désigne ; jamais relu parce que le budget l'a été. Il
 * est vidé, puis relu, à tout avis d'espace et dès qu'une ligne sort du budget ; fermer la section le vide aussi.
 */
export class OverrunHistoryStore {
  private open = false;
  private lines: readonly { id: string }[] = [];
  private read: BudgetOverrunHistory | undefined;
  private error: { message: string } | null = null;
  private generation = 0;
  private running = 0;

  constructor(
    private readonly onChange: () => void = () => undefined,
    private readonly deps: OverrunHistoryDeps = DEFAULT_DEPS,
  ) {}

  state(): OverrunHistoryState {
    return { open: this.open, past: this.open ? this.read : undefined, loading: this.open && (this.running > 0 || this.read === undefined) && this.error === null, error: this.error };
  }

  /** Ouvre ou ferme la section : fermée, rien n'est gardé ni lu ; ouverte, tout est lu. */
  async setOpen(open: boolean): Promise<void> {
    if (open === this.open) return;
    this.open = open;
    this.clear();
    if (open) await this.loadAll();
  }

  /** Budget relu : rien n'est relu, sauf une ligne nouvelle (lue seule) ; une ligne sortie du budget vide tout. */
  async setLines(lines: readonly { id: string }[]): Promise<void> {
    const before = this.lines;
    this.lines = lines;
    if (!this.open) return;
    const ids = new Set(lines.map((l) => l.id));
    if (before.some((l) => !ids.has(l.id))) {
      this.clear();
      await this.loadAll();
      return;
    }
    const known = new Set(before.map((l) => l.id));
    await this.loadLines(lines.filter((l) => !known.has(l.id)).map((l) => l.id));
  }

  /** Avis de changement : espace → tout est vidé puis relu ; une ligne du budget changée → elle seule est relue. */
  async notices(notices: readonly ChangeNotice[]): Promise<void> {
    if (overrunHistoryReset(notices)) {
      this.clear();
      if (this.open) await this.loadAll();
      return;
    }
    if (!this.open) return;
    const ids = new Set(this.lines.map((l) => l.id));
    await this.loadLines([...new Set(notices.filter((n) => n.entityKind === 'item' && ids.has(n.entityId)).map((n) => n.entityId))]);
  }

  /** « Actualiser » : tout est relu. */
  async refresh(): Promise<void> {
    if (!this.open) return;
    this.clear();
    await this.loadAll();
  }

  /** Écran quitté : plus rien n'est gardé, aucun résultat en cours n'est retenu. */
  dispose(): void {
    this.open = false;
    this.generation += 1;
    this.read = undefined;
  }

  private clear(): void {
    this.generation += 1;
    this.read = undefined;
    this.error = null;
    this.onChange();
  }

  private async run(job: (generation: number) => Promise<void>): Promise<void> {
    const generation = this.generation;
    this.running += 1;
    this.onChange();
    try {
      await job(generation);
    } catch (e) {
      if (generation === this.generation) this.error = toApiError(e);
    } finally {
      this.running -= 1;
      this.onChange();
    }
  }

  private loadAll(): Promise<void> {
    return this.run(async (generation) => {
      const lines = this.lines;
      const read = await readOverrunHistory(this.deps.list, lines);
      if (generation !== this.generation) return;
      this.read = read;
      // Lignes arrivées au budget pendant la lecture : lues à leur tour, elles seules.
      const missing = this.lines.filter((l) => !read.has(l.id)).map((l) => l.id);
      if (missing.length > 0) await this.fill(generation, missing);
    });
  }

  private async loadLines(ids: readonly string[]): Promise<void> {
    // Lecture entière en cours : rien à compléter, elle couvre le budget d'après.
    if (ids.length === 0 || !this.read) return;
    await this.run((generation) => this.fill(generation, ids));
  }

  /** Relit les lignes données de la lecture gardée. */
  private async fill(generation: number, ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      const events = await readOverrunLine(this.deps.list, id);
      if (generation !== this.generation) return;
      this.read = new Map(this.read).set(id, events);
    }
  }
}

export interface BudgetOverrunViewProps {
  summary: BudgetSummary;
  def: MethodDefinition;
  open: boolean;
  /** Historique lu (section ouverte) ; `undefined` : pas encore rendu. */
  past: BudgetOverrunHistory | undefined;
  loading: boolean;
  error: { message: string } | null;
  onToggle: () => void;
  onRefresh?: () => void;
  onOpenItem: (id: string) => void;
}

/** Vue de la section (sans lecture) : ce qui est montré ne dépend que de l'historique reçu. */
export function BudgetOverrunView({ summary, def, open, past, loading, error, onToggle, onRefresh, onOpenItem }: BudgetOverrunViewProps) {
  // L'historique n'est employé que section ouverte et lecture rendue ; sinon, l'état présent seulement.
  const history = open && past ? past : null;
  const section = budgetOverrunSection(def, summary, history);
  const money = (n: number) => `${formatMoney(n)} ${summary.currency}`;
  const byLine = new Map<string, BudgetOverrunEpisode[]>();
  for (const ep of section.episodes) byLine.set(ep.lineId, [...(byLine.get(ep.lineId) ?? []), ep]);
  const looseOf = new Map(section.loose.map((x) => [x.lineId, x.gestures]));
  // Lignes montrées : celles qui ont un dépassement ou un geste sans dépassement.
  const shown = [...summary.lines].sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true })).filter((l) => byLine.has(l.id) || looseOf.has(l.id));
  return (
    <section className="finance-block" aria-labelledby="finance-overruns-title" data-finance="depassements">
      <h2 id="finance-overruns-title">Dépassements ({section.episodes.length})</h2>
      {section.episodes.length === 0 && <p className="muted small">{history ? 'Aucun dépassement du payé au-delà du commandé, passé ou présent.' : 'Aucun dépassement du payé au-delà du commandé.'}</p>}
      {shown.length > 0 && (
        <ul className="finance-overrun-list">
          {shown.map((line) => {
            const episodes = byLine.get(line.id) ?? [];
            const loose = looseOf.get(line.id) ?? [];
            return (
              <li key={line.id} data-overrun-ref={line.ref}>
                <span className="ref">{line.ref}</span>{' '}
                <button type="button" className="link-button" onClick={() => onOpenItem(line.id)}>
                  « {line.title} »
                </button>{' '}
                —{' '}
                {episodes.map((ep, k) => (
                  <span key={k} className={ep.present ? 'finance-overrun-present' : 'finance-overrun-past'} data-overrun-present={ep.present ? 'oui' : 'non'}>
                    {k > 0 && ' ; '}
                    {budgetOverrunEpisodeText(ep, money, ep.present ? paidOverrunLabel(line, money) : null)}
                  </span>
                ))}
                {loose.length > 0 && (
                  <span className="finance-overrun-past" data-overrun-loose="">
                    {episodes.length > 0 && ' ; '}
                    {BUDGET_OVERRUN_LOOSE} : {loose.map((g) => overrunGestureText(g, money)).join(', ')}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="finance-overrun-actions">
        <Button size="sm" onClick={onToggle} aria-expanded={open} data-finance="depassements-passes">
          {open ? OVERRUN_HIDE_PAST : OVERRUN_SHOW_PAST}
        </Button>
        {open && onRefresh && (
          <>
            {' '}
            <Button size="sm" onClick={onRefresh} disabled={loading} data-finance="depassements-actualiser">
              {OVERRUN_REFRESH}
            </Button>
          </>
        )}
        {open && loading && <span className="small muted"> Lecture de l’historique…</span>}
      </p>
      {open && error && <ErrorBanner error={error} title="L’historique des dépassements n’a pas pu être lu." />}
      {history && <p className="small muted">{BUDGET_OVERRUN_METHOD_NOTE}</p>}
    </section>
  );
}

/** Section montée dans l'onglet Budget : repliée au départ ; l'historique est lu à l'ouverture, puis ligne par ligne (`OverrunHistoryStore`). */
export function BudgetOverrunSection({ projectId, summary, def, onOpenItem }: { projectId: string; summary: BudgetSummary; def: MethodDefinition; onOpenItem: (id: string) => void }) {
  const [, redraw] = useState(0);
  const store = useRef<OverrunHistoryStore | null>(null);
  const lines = summary.lines;
  const linesRef = useRef(lines);
  linesRef.current = lines;
  useEffect(() => {
    const s = new OverrunHistoryStore(() => redraw((n) => n + 1));
    store.current = s;
    void s.setLines(linesRef.current);
    const off = onAppEvent('data.changed', (notices) => void s.notices(notices));
    redraw((n) => n + 1);
    return () => {
      off();
      s.dispose();
      store.current = null;
    };
  }, [projectId]);
  useEffect(() => {
    void store.current?.setLines(lines);
  }, [lines]);
  const state: OverrunHistoryState = store.current?.state() ?? { open: false, past: undefined, loading: false, error: null };
  return (
    <BudgetOverrunView
      summary={summary}
      def={def}
      open={state.open}
      past={state.past}
      loading={state.loading}
      error={state.error}
      onToggle={() => void store.current?.setOpen(!state.open)}
      onRefresh={() => void store.current?.refresh()}
      onOpenItem={onOpenItem}
    />
  );
}
