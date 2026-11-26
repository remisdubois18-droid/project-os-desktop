/**
 * BAO-8, étape 4d et sa relance 1 (D-271, réponses 14 et 20 ; UC-18, UC-37, UC-08) — section « Dépassements » de l'onglet
 * Budget : chaque dépassement du payé au-delà du commandé, passé ou présent, des lignes du budget **que le compte lit** (les
 * lignes de `finance.budget`, jamais une autre), relu dans l'historique de ces lignes. Rien n'est écrit.
 *
 * Règle des fuites (D-267) :
 * - repliée (état de départ, à chaque ouverture de l'onglet) : l'état présent seulement, lu sur le budget déjà reçu ;
 *   **aucun appel** `history.list` ;
 * - l'aperçu du droit de lire l'historique est lu sans trace (`permissionFor`) ; à `'no'` : aucun appel, l'état présent et la
 *   phrase, aucun bouton ; à `'yes'` **ou `'partial'`** (réponse 20) : bouton « Afficher les dépassements passés » ;
 * - à l'ouverture, le droit est relu (`decisionFor`) et, s'il n'est pas `'no'`, l'historique de chaque ligne du budget est lu
 *   par `history.list({ entityId })`, **sans `projectId`**, pour le compte de cet aperçu ; le noyau décide ligne par ligne :
 *   une ligne lue dont le compte ne lit pas l'historique est refusée (refus inscrit par le noyau, au plus un par ligne et
 *   par minute — écart voulu avec la règle d'abstention de `permissions.ts`, fiche, relance 1, point 6) et reste à l'état
 *   présent, avec la phrase de la ligne ;
 * - les événements sont ceux que le filtre d'accès existant rend au compte ; la reconstruction est celle du noyau
 *   (`budgetOverrunSection`), la même que l'export.
 *
 * Relectures bornées (m4) : l'historique est lu à l'ouverture, puis seulement pour la ligne qui change (avis de changement
 * de cette ligne) ; un budget relu sans changement de ligne ne relit rien ; « Actualiser » relit tout. L'historique gardé
 * est lié au compte et à l'aperçu : tout avis `access_*` (sauf `access_denial` : un refus ne change aucun droit, et chaque
 * refus inscrit en émet un) ou `workspace`, et toute ligne sortie du budget, le vident ; il est relu sous le compte nouveau.
 */
import { useEffect, useRef, useState } from 'react';
import './budget-overruns.css';
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import type { ChangeNotice, HistoryEvent } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { paidOverrunLabel } from '../../../core/finance/budget-export';
import {
  BUDGET_OVERRUN_LINE_NO_HISTORY,
  BUDGET_OVERRUN_LOOSE,
  BUDGET_OVERRUN_METHOD_NOTE,
  BUDGET_OVERRUN_NO_HISTORY,
  budgetOverrunEpisodeText,
  budgetOverrunSection,
  gatedOverrunHistory,
  overrunGestureText,
  readOverrunLine,
  type BudgetOverrunEpisode,
  type BudgetOverrunHistory,
} from '../../../core/finance/budget-overruns';
import { formatAmount } from '../../../core/finance/format';
import { callFor, onAppEvent, toApiError, type AccountPin } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor, permissionFor, type Decision, type Permission } from '../../components/permissions';
import { Button, ErrorBanner } from '../../components/ui';

export const OVERRUN_SHOW_PAST = 'Afficher les dépassements passés';
export const OVERRUN_HIDE_PAST = 'Masquer les dépassements passés';
export const OVERRUN_REFRESH = 'Actualiser';

export interface OverrunHistoryDeps {
  decisionFor: (method: string, projectId: string) => Promise<Decision>;
  callFor: typeof callFor;
}

/** Résultat d'une lecture : l'historique par ligne (`null` : aperçu `'no'`, rien n'a été lu) et le compte de l'aperçu. */
interface OverrunRead {
  history: Map<string, HistoryEvent[] | null> | null;
  account: AccountPin;
}

async function readAll(open: boolean, projectId: string, lines: readonly { id: string }[], deps: OverrunHistoryDeps): Promise<OverrunRead> {
  let account: AccountPin;
  const history = await gatedOverrunHistory(
    open,
    async () => {
      const decision = await deps.decisionFor('history.list', projectId);
      account = decision.account;
      return decision;
    },
    (pin, q) => deps.callFor(pin, 'history.list', q),
    lines,
  );
  return { history, account };
}

/**
 * Historique des lignes du budget, par ligne ; `null` sans lecture. Section fermée : aucun appel (pas même l'aperçu). Section
 * ouverte : l'aperçu du droit `history.list` d'abord ; à `'no'`, aucun appel ; sinon `history.list` est appelé pour le compte
 * de cet aperçu, une ligne du budget après l'autre, sans `projectId` (garde du noyau : `gatedOverrunHistory`).
 */
export async function loadOverrunHistory(
  open: boolean,
  projectId: string,
  lines: readonly { id: string }[],
  deps: OverrunHistoryDeps = { decisionFor, callFor },
): Promise<BudgetOverrunHistory | null> {
  return (await readAll(open, projectId, lines, deps)).history;
}

/** Avis qui vide l'historique gardé : droits, comptes ou espace changés — jamais un refus inscrit (`access_denial`). */
export const overrunHistoryReset = (notices: readonly ChangeNotice[]): boolean =>
  notices.some((n) => (n.entityKind.startsWith('access_') && n.entityKind !== 'access_denial') || n.entityKind === 'workspace');

export interface OverrunHistoryState {
  open: boolean;
  /** Historique lu ; `null` : non lu faute de droit ; `undefined` : pas (encore) lu. */
  past: BudgetOverrunHistory | null | undefined;
  loading: boolean;
  error: { message: string } | null;
}

/**
 * Historique gardé par la section (m4), hors de React pour être essayé tel quel : lu en entier à l'ouverture et à
 * « Actualiser » ; relu pour la seule ligne qu'un avis de changement désigne ; jamais relu parce que le budget l'a été. Il
 * est vidé, puis relu sous le compte et l'aperçu nouveaux, à tout avis de droits, de compte ou d'espace (sauf
 * `access_denial`) et dès qu'une ligne sort du budget ; fermer la section le vide aussi.
 */
export class OverrunHistoryStore {
  private open = false;
  private lines: readonly { id: string }[] = [];
  private read: OverrunRead | undefined;
  private error: { message: string } | null = null;
  private generation = 0;
  private running = 0;

  constructor(
    private readonly projectId: string,
    private readonly onChange: () => void = () => undefined,
    private readonly deps: OverrunHistoryDeps = { decisionFor, callFor },
  ) {}

  state(): OverrunHistoryState {
    return { open: this.open, past: this.open ? this.read?.history : undefined, loading: this.open && (this.running > 0 || this.read === undefined) && this.error === null, error: this.error };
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

  /** Avis de changement : droits, compte ou espace → tout est vidé puis relu ; une ligne du budget changée → elle seule est relue. */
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
      const read = await readAll(true, this.projectId, lines, this.deps);
      if (generation !== this.generation) return;
      this.read = read;
      // Lignes arrivées au budget pendant la lecture : lues à leur tour, elles seules.
      const missing = read.history ? this.lines.filter((l) => !read.history!.has(l.id)).map((l) => l.id) : [];
      if (missing.length > 0) await this.fill(generation, missing);
    });
  }

  private async loadLines(ids: readonly string[]): Promise<void> {
    // Sans historique lu (lecture en cours, aperçu « no ») : rien à compléter ; la lecture entière en cours couvre le budget d'après.
    if (ids.length === 0 || !this.read?.history) return;
    await this.run((generation) => this.fill(generation, ids));
  }

  /** Relit les lignes données pour le compte de la lecture gardée (appel épinglé : refusé sans trace si le compte a changé). */
  private async fill(generation: number, ids: readonly string[]): Promise<void> {
    const read = this.read;
    if (!read?.history) return;
    for (const id of ids) {
      const events = await readOverrunLine((q) => this.deps.callFor(read.account, 'history.list', q), id);
      if (generation !== this.generation || this.read !== read) return;
      read.history = new Map(read.history).set(id, events);
    }
  }
}

export interface BudgetOverrunViewProps {
  summary: BudgetSummary;
  def: MethodDefinition;
  /** Aperçu du droit de lire l'historique ; `undefined` : pas encore lu. */
  right: Permission | undefined;
  open: boolean;
  /** Historique lu (section ouverte) ; `null` : non lu faute de droit ; `undefined` : pas encore rendu. */
  past: BudgetOverrunHistory | null | undefined;
  loading: boolean;
  error: { message: string } | null;
  onToggle: () => void;
  onRefresh?: () => void;
  onOpenItem: (id: string) => void;
}

/** Vue de la section (sans lecture) : ce qui est montré dépend du droit et de l'historique reçu, jamais d'autre chose. */
export function BudgetOverrunView({ summary, def, right, open, past, loading, error, onToggle, onRefresh, onOpenItem }: BudgetOverrunViewProps) {
  // Réponse 20 : l'aperçu n'existe que pour le projet ; « yes » ou « partial » → le noyau décide ligne par ligne.
  const canRead = right === 'yes' || right === 'partial';
  // L'historique n'est employé que section ouverte, droit non refusé et lecture rendue ; sinon, l'état présent seulement.
  const history = canRead && open && past instanceof Map ? (past as BudgetOverrunHistory) : null;
  const section = budgetOverrunSection(def, summary, history);
  const refused = right === 'no' || (canRead && open && past === null);
  const money = (n: number) => `${formatAmount(n)} ${summary.currency}`;
  const lineOf = new Map(summary.lines.map((l) => [l.id, l]));
  const byLine = new Map<string, BudgetOverrunEpisode[]>();
  for (const ep of section.episodes) byLine.set(ep.lineId, [...(byLine.get(ep.lineId) ?? []), ep]);
  const lineRefused = new Set(section.refused.map((r) => r.lineId));
  const looseOf = new Map(section.loose.map((x) => [x.lineId, x.gestures]));
  // Lignes montrées : celles qui ont un dépassement, un geste sans dépassement, ou dont l'historique n'est pas lu par le compte.
  const shown = [...summary.lines].sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true })).filter((l) => byLine.has(l.id) || lineRefused.has(l.id) || looseOf.has(l.id));
  return (
    <section className="finance-block" aria-labelledby="finance-overruns-title" data-finance="depassements">
      <h2 id="finance-overruns-title">Dépassements ({section.episodes.length})</h2>
      {refused && (
        <p className="small muted" data-finance="depassements-sans-historique">
          {BUDGET_OVERRUN_NO_HISTORY}
        </p>
      )}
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
                {lineRefused.has(line.id) && (
                  <span className="small muted" data-overrun-line-refused="">
                    {episodes.length > 0 && '. '}
                    {BUDGET_OVERRUN_LINE_NO_HISTORY}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canRead && (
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
      )}
      {canRead && open && error && <ErrorBanner error={error} title="L’historique des dépassements n’a pas pu être lu." />}
      {history && <p className="small muted">{BUDGET_OVERRUN_METHOD_NOTE}</p>}
    </section>
  );
}

/** Section montée dans l'onglet Budget : repliée au départ ; l'historique est lu à l'ouverture, puis ligne par ligne (`OverrunHistoryStore`). */
export function BudgetOverrunSection({ projectId, summary, def, onOpenItem }: { projectId: string; summary: BudgetSummary; def: MethodDefinition; onOpenItem: (id: string) => void }) {
  const right = useQuery(
    () => permissionFor('history.list', projectId),
    [projectId],
    (n) => overrunHistoryReset(n),
  );
  const [, redraw] = useState(0);
  const store = useRef<OverrunHistoryStore | null>(null);
  const lines = summary.lines;
  const linesRef = useRef(lines);
  linesRef.current = lines;
  useEffect(() => {
    const s = new OverrunHistoryStore(projectId, () => redraw((n) => n + 1));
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
      right={right.data}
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
