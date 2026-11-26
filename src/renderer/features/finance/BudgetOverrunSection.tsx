/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — section « Dépassements » de l'onglet Budget : chaque
 * dépassement du payé au-delà du commandé, passé ou présent, des lignes du budget **que le compte lit** (les lignes de
 * `finance.budget`, jamais une autre), relu dans l'historique de ces lignes. Rien n'est écrit ni gardé.
 *
 * Règle des fuites (D-267) :
 * - repliée (état de départ, à chaque ouverture de l'onglet) : l'état présent seulement, lu sur le budget déjà reçu ;
 *   **aucun appel** `history.list` ;
 * - l'aperçu du droit de lire l'historique est lu sans trace (`permissionFor`) ; le bouton « Afficher les dépassements
 *   passés » n'est montré que s'il est acquis sans condition (`'yes'`) ; `'no'` ou `'partial'` : l'état présent et la phrase ;
 * - à l'ouverture, le droit est relu (`decisionFor`) et, seulement à `'yes'`, l'historique de chaque ligne du budget est lu
 *   par `history.list` pour le compte de cet aperçu : aucun appel qui pourrait être refusé, donc aucun refus inscrit ;
 * - les événements sont ceux que le filtre d'accès existant rend au compte ; la reconstruction est celle du noyau
 *   (`budgetOverrunSection`), la même que l'export.
 */
import { useState } from 'react';
import './budget-overruns.css';
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import type { HistoryEvent } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { paidOverrunLabel } from '../../../core/finance/budget-export';
import { BUDGET_OVERRUN_METHOD_NOTE, BUDGET_OVERRUN_NO_HISTORY, budgetOverrunEpisodeText, budgetOverrunSection, gatedOverrunHistory, type BudgetOverrunEpisode } from '../../../core/finance/budget-overruns';
import { formatAmount } from '../../../core/finance/format';
import { callFor } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor, permissionFor, type Decision, type Permission } from '../../components/permissions';
import { Button, ErrorBanner } from '../../components/ui';

export const OVERRUN_SHOW_PAST = 'Afficher les dépassements passés';
export const OVERRUN_HIDE_PAST = 'Masquer les dépassements passés';

export interface OverrunHistoryDeps {
  decisionFor: (method: string, projectId: string) => Promise<Decision>;
  callFor: typeof callFor;
}

/**
 * Historique des lignes du budget, par ligne ; `null` sans lecture. Section fermée : aucun appel (pas même l'aperçu). Section
 * ouverte : l'aperçu du droit `history.list` d'abord ; `history.list` n'est appelé que s'il est acquis sans condition, pour le
 * compte de cet aperçu, une ligne du budget après l'autre (garde du noyau : `gatedOverrunHistory`).
 */
export async function loadOverrunHistory(
  open: boolean,
  projectId: string,
  lines: readonly { id: string }[],
  deps: OverrunHistoryDeps = { decisionFor, callFor },
): Promise<ReadonlyMap<string, HistoryEvent[]> | null> {
  return gatedOverrunHistory(
    open,
    () => deps.decisionFor('history.list', projectId),
    (account, q) => deps.callFor(account, 'history.list', q),
    projectId,
    lines,
  );
}

export interface BudgetOverrunViewProps {
  summary: BudgetSummary;
  def: MethodDefinition;
  /** Aperçu du droit de lire l'historique ; `undefined` : pas encore lu. */
  right: Permission | undefined;
  open: boolean;
  /** Historique lu (section ouverte) ; `null` : non lu faute de droit ; `undefined` : pas encore rendu. */
  past: ReadonlyMap<string, readonly HistoryEvent[]> | null | undefined;
  loading: boolean;
  error: { message: string } | null;
  onToggle: () => void;
  onOpenItem: (id: string) => void;
}

/** Vue de la section (sans lecture) : ce qui est montré dépend du droit et de l'historique reçu, jamais d'autre chose. */
export function BudgetOverrunView({ summary, def, right, open, past, loading, error, onToggle, onOpenItem }: BudgetOverrunViewProps) {
  const canRead = right === 'yes';
  // L'historique n'est employé que section ouverte, droit acquis et lecture rendue ; sinon, l'état présent seulement.
  const history = canRead && open && past instanceof Map ? (past as ReadonlyMap<string, readonly HistoryEvent[]>) : null;
  const section = budgetOverrunSection(def, summary, history);
  const refused = right === 'no' || right === 'partial' || (canRead && open && past === null);
  const money = (n: number) => `${formatAmount(n)} ${summary.currency}`;
  const lineOf = new Map(summary.lines.map((l) => [l.id, l]));
  const byLine = new Map<string, BudgetOverrunEpisode[]>();
  for (const ep of section.episodes) byLine.set(ep.lineId, [...(byLine.get(ep.lineId) ?? []), ep]);
  return (
    <section className="finance-block" aria-labelledby="finance-overruns-title" data-finance="depassements">
      <h2 id="finance-overruns-title">Dépassements ({section.episodes.length})</h2>
      {refused && (
        <p className="small muted" data-finance="depassements-sans-historique">
          {BUDGET_OVERRUN_NO_HISTORY}
        </p>
      )}
      {section.episodes.length === 0 ? (
        <p className="muted small">{history ? 'Aucun dépassement du payé au-delà du commandé, passé ou présent.' : 'Aucun dépassement du payé au-delà du commandé.'}</p>
      ) : (
        <ul className="finance-overrun-list">
          {[...byLine.entries()].map(([id, episodes]) => {
            const line = lineOf.get(id)!;
            return (
              <li key={id} data-overrun-ref={line.ref}>
                <span className="ref">{line.ref}</span>{' '}
                <button type="button" className="link-button" onClick={() => onOpenItem(id)}>
                  « {line.title} »
                </button>{' '}
                —{' '}
                {episodes.map((ep, k) => (
                  <span key={k} className={ep.present ? 'finance-overrun-present' : 'finance-overrun-past'} data-overrun-present={ep.present ? 'oui' : 'non'}>
                    {k > 0 && ' ; '}
                    {budgetOverrunEpisodeText(ep, money, ep.present ? paidOverrunLabel(line, money) : null)}
                  </span>
                ))}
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
          {open && loading && <span className="small muted"> Lecture de l’historique…</span>}
        </p>
      )}
      {canRead && open && error && <ErrorBanner error={error} title="L’historique des dépassements n’a pas pu être lu." />}
      {history && <p className="small muted">{BUDGET_OVERRUN_METHOD_NOTE}</p>}
    </section>
  );
}

/** Section montée dans l'onglet Budget : repliée au départ ; l'historique est relu à chaque ouverture et à chaque budget relu. */
export function BudgetOverrunSection({ projectId, summary, def, onOpenItem }: { projectId: string; summary: BudgetSummary; def: MethodDefinition; onOpenItem: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const right = useQuery(
    () => permissionFor('history.list', projectId),
    [projectId],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  const lines = summary.lines;
  // Le résultat porte l'état pour lequel il a été lu : un résultat d'avant (section alors fermée, budget d'avant) n'est jamais montré.
  const past = useQuery(
    async () => ({ open, lines, history: await loadOverrunHistory(open, projectId, lines) }),
    [projectId, open, summary],
    () => false,
  );
  const fresh = past.data && past.data.open === open && past.data.lines === lines ? past.data : undefined;
  return (
    <BudgetOverrunView
      summary={summary}
      def={def}
      right={right.data}
      open={open}
      past={open && fresh ? fresh.history : undefined}
      loading={open && !fresh}
      error={past.error}
      onToggle={() => setOpen((v) => !v)}
      onOpenItem={onOpenItem}
    />
  );
}
