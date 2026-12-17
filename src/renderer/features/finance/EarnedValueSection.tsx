/**
 * BAO-24, étape 2b (D-274 ; UC-18) — section « Valeur acquise » de l'onglet Budget : les chiffres de `finance.earnedValue`
 * à la date du jour (celle que le serveur lit ; aucun champ de choix), tels que le serveur les rend. Rien n'est écrit.
 *
 * Règle des fuites (D-267 ; l'écran montre des coûts de personnes) :
 * - l'aperçu du droit est lu sans trace (`permissionFor`) ; la section n'existe que s'il rend `'yes'` — `'partial'` vaut un
 *   refus — puis la lecture passe par `callIfAllowed` (abstention au lieu d'un refus inscrit au Journal) ;
 * - les chiffres ne sont rendus que si `status === 'shown'` et que `peopleReason` vaut `counted`, `no_rate` ou `no_load` ;
 *   `partial_read`, `not_configured`, `unavailable` et `shown` avec `peopleReason: 'no_right'` : la phrase de `message`, seule
 *   (ni chiffre, ni « — », ni devise, ni tableau, ni graphique, ni note, ni date) ; tout autre contenu : rien ;
 * - `useQuery` garde les données précédentes quand une relecture échoue : aucun chiffre n'est rendu si `error` est posé, si le
 *   droit relu n'est plus `'yes'`, si la lecture s'est abstenue, ou si les données sont celles d'un autre projet ; la section
 *   relit à tout avis (avis de droits et d'espace compris). Le texte d'une erreur n'est jamais montré.
 *
 * Règle CH-12 : aucun calcul ici. Montants par `OutlookAmount` (BAO-8), indices par `formatIndex` (noyau), date par
 * `formatDateFr`, phrases, explications et notes du serveur montrées telles quelles, graphique par l'enveloppe commune
 * (`Chart`, forme `line` du modèle commun de BAO-19 : courbe en S, étape 3, FINITIONS-D280 F1).
 */
import { HowComputed } from '../../components/MoreHelp';
import './earned-value.css';
import type { EarnedValueSummary } from '../../../core/contracts/api/finance';
import { formatDateFr } from '../../../core/domain/dates';
import { formatIndex } from '../../../core/finance/earned-value';
import { useQuery, type QueryState } from '../../api/hooks';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { callIfAllowed, permissionFor, type Permission } from '../../components/permissions';
import { OutlookAmount } from './BudgetOutlookSection';

const METHOD = 'finance.earnedValue';

/** Phrase fixe d'une relecture en échec (côté écran) : ne dit ni la cause ni le texte de l'erreur. */
export const EARNED_VALUE_FAILED = 'Valeur acquise non lue : sa lecture a échoué. Rouvrez l’onglet Budget pour la relire.';

/** Ce que la section a lu : pour quel projet, sous quel droit, et la réponse (absente sans le droit ou si la lecture s'est abstenue). */
export interface EarnedValueLoad {
  projectId: string;
  right: Permission;
  summary: EarnedValueSummary | null;
}

export interface EarnedValueDeps {
  permissionFor: (method: string, projectId: string) => Promise<Permission>;
  callIfAllowed: (method: typeof METHOD, params: { projectId: string }, projectId: string) => Promise<EarnedValueSummary | null>;
}

const DEPS: EarnedValueDeps = { permissionFor, callIfAllowed };

/** Lecture de la section : l'aperçu du droit d'abord (sans trace) ; l'appel seulement à `'yes'`, sans date d'état (celle du jour). */
export async function loadEarnedValue(projectId: string, deps: EarnedValueDeps = DEPS): Promise<EarnedValueLoad> {
  const right = await deps.permissionFor(METHOD, projectId);
  if (right !== 'yes') return { projectId, right, summary: null };
  return { projectId, right, summary: await deps.callIfAllowed(METHOD, { projectId }, projectId) };
}

type Shown = { kind: 'none' } | { kind: 'failed' } | { kind: 'message'; state: string; message: string } | { kind: 'figures'; summary: EarnedValueSummary };

const NONE: Shown = { kind: 'none' };
const WITH_FIGURES: readonly unknown[] = ['counted', 'no_rate', 'no_load'];
const MESSAGE_ONLY: readonly unknown[] = ['partial_read', 'not_configured', 'unavailable'];

/** Décision d'affichage, en un seul endroit : rien, la phrase d'échec, la phrase d'un état, ou les chiffres. */
function decide(state: Pick<QueryState<EarnedValueLoad>, 'data' | 'error'>, projectId: string): Shown {
  const d = state.data as Partial<EarnedValueLoad> | null | undefined;
  if (!d || d.projectId !== projectId || d.right !== 'yes') return NONE;
  if (state.error) return { kind: 'failed' };
  const s = d.summary;
  if (!s) return NONE;
  if (s.status === 'shown' && WITH_FIGURES.includes(s.peopleReason)) return { kind: 'figures', summary: s };
  const state_ = s.status === 'shown' && s.peopleReason === 'no_right' ? 'no_right' : MESSAGE_ONLY.includes(s.status) ? s.status : null;
  return state_ && typeof s.message === 'string' && s.message !== '' ? { kind: 'message', state: state_, message: s.message } : NONE;
}

/**
 * Graphique : courbe en S (BAO-24 étape 3) des valeurs cumulées par période, telles que le serveur les rend ; forme `line` du
 * modèle commun (une valeur absente y est un trou, jamais 0). Mêmes séries, tons et mots que le tableau ; il remplace les barres.
 * La valeur planifiée en pointillé : ses tons `planned` et `progress` sont proches et une courbe n'a pas les motifs des barres.
 */
export function earnedValueChartModel(s: EarnedValueSummary): ChartModel {
  return {
    title: 'Valeur acquise : courbe en S des cumuls par période',
    categoryHeader: 'Période',
    categoryNoun: ['période', 'périodes'],
    categories: s.periods.map((p) => p.label),
    series: [
      { key: 'plannedCumulative', shape: 'line', dashed: true, label: 'Valeur planifiée cumulée', tone: 'planned', values: s.periods.map((p) => p.plannedCumulative) },
      { key: 'earnedCumulative', shape: 'line', label: 'Valeur acquise cumulée', tone: 'progress', values: s.periods.map((p) => p.earnedCumulative) },
      { key: 'actualCumulative', shape: 'line', label: 'Coût réel cumulé', tone: 'actual', values: s.periods.map((p) => p.actualCumulative) },
    ],
    unit: { kind: 'amount', currency: s.currency },
  };
}

const AMOUNTS = [
  ['plannedValue', 'Valeur planifiée'],
  ['earnedValue', 'Valeur acquise'],
  ['actualCost', 'Coût réel'],
  ['budgetAtCompletion', 'Budget à l’achèvement'],
] as const;
const INDICES = [
  ['cpi', 'Indice de coût (CPI)'],
  ['spi', 'Indice de délai (SPI)'],
] as const;
const PERIOD_COLUMNS = [
  ['planned', 'Valeur planifiée'],
  ['plannedCumulative', 'Valeur planifiée cumulée'],
  ['actual', 'Coût réel'],
  ['actualCumulative', 'Coût réel cumulé'],
  ['earnedCumulative', 'Valeur acquise cumulée'],
] as const;

function Frame({ state, children }: { state: string; children: React.ReactNode }) {
  return (
    <section className="finance-block finance-ev-block" aria-labelledby="finance-ev-title" data-finance="valeur-acquise" data-finance-ev={state}>
      <h2 id="finance-ev-title">Valeur acquise</h2>
      {children}
    </section>
  );
}

function Figures({ s }: { s: EarnedValueSummary }) {
  const explanation = (key: string) => s.explanations.find((e) => e.key === key)?.text;
  const isNote = (key: string) => key.startsWith('note.');
  const rule = s.explanations.filter((e) => !isNote(e.key) && !INDICES.some(([k]) => k === e.key));
  const notes = s.explanations.filter((e) => isNote(e.key));
  return (
    <Frame state={String(s.peopleReason)}>
      <p className="small muted finance-ev-date" data-finance="valeur-acquise-date">
        Date d’état : {formatDateFr(s.asOf)}
      </p>
      {s.message && (
        <p className="finance-ev-message" data-finance="valeur-acquise-message">
          {s.message}
        </p>
      )}
      <div className="finance-kpis finance-ev-kpis">
        {AMOUNTS.map(([key, label]) => (
          <section key={key} className="finance-kpi finance-ev-kpi" aria-labelledby={`finance-ev-${key}`} data-finance={`valeur-acquise-${key}`}>
            <h3 id={`finance-ev-${key}`}>{label}</h3>
            <p className="finance-kpi-value">
              <OutlookAmount value={s[key]} currency={s.currency} />
            </p>
          </section>
        ))}
        {INDICES.map(([key, label]) => (
          <section key={key} className="finance-kpi finance-ev-kpi" aria-labelledby={`finance-ev-${key}`} data-finance={`valeur-acquise-${key}`}>
            <h3 id={`finance-ev-${key}`}>{label}</h3>
            <p className="finance-kpi-value">{s[key] === null ? <span className="muted">—</span> : formatIndex(s[key])}</p>
            <HowComputed>{explanation(key)}</HowComputed>
          </section>
        ))}
      </div>

      <h3 className="finance-ev-subtitle">Règle de calcul</h3>
      <ul className="finance-explain" data-finance="valeur-acquise-regle">
        {rule.map((e) => (
          <li key={e.key}>{e.text}</li>
        ))}
      </ul>
      {notes.length > 0 && (
        <ul className="finance-explain small muted finance-ev-notes" data-finance="valeur-acquise-notes">
          {notes.map((e) => (
            <li key={e.key}>{e.text}</li>
          ))}
        </ul>
      )}

      {s.excluded.length > 0 && (
        <>
          <h3 className="finance-ev-subtitle">Éléments écartés de la valeur acquise</h3>
          <ul className="finance-explain" data-finance="valeur-acquise-ecartes">
            {s.excluded.map((e, k) => (
              <li key={k}>{e.text}</li>
            ))}
          </ul>
        </>
      )}

      {s.periods.length > 0 && (
        <>
          <h3 className="finance-ev-subtitle">Par période</h3>
          <div className="table-wrap">
            <table className="table" data-finance="valeur-acquise-periodes">
              <thead>
                <tr>
                  <th scope="col">Période</th>
                  {PERIOD_COLUMNS.map(([key, label]) => (
                    <th scope="col" key={key} className="finance-num">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.periods.map((p) => (
                  <tr key={p.key} data-finance-ev-period={p.status}>
                    <th scope="row">
                      {p.label}
                      {p.status === 'current' && <span className="small muted"> (période de la date d’état)</span>}
                    </th>
                    {PERIOD_COLUMNS.map(([key]) => (
                      <td key={key} className="finance-num">
                        <OutlookAmount value={p[key]} currency={s.currency} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Chart model={earnedValueChartModel(s)} name="valeur-acquise" height={280} />
        </>
      )}
    </Frame>
  );
}

/** Présentation sans lecture (essais, rendu serveur) : ce que la section montre pour un état de `useQuery` donné. */
export function EarnedValueView({ projectId, state }: { projectId: string; state: Pick<QueryState<EarnedValueLoad>, 'data' | 'error'> }) {
  const shown = decide(state, projectId);
  if (shown.kind === 'none') return null;
  if (shown.kind === 'figures') return <Figures s={shown.summary} />;
  return (
    <Frame state={shown.kind === 'failed' ? 'failed' : shown.state}>
      <p className="finance-ev-message" data-finance="valeur-acquise-message">
        {shown.kind === 'failed' ? EARNED_VALUE_FAILED : shown.message}
      </p>
    </Frame>
  );
}

export function EarnedValueSection({ projectId }: { projectId: string }) {
  // Aucun filtre d'avis : toute écriture validée relit le droit puis la valeur (avis de droits et d'espace compris).
  const q = useQuery(() => loadEarnedValue(projectId), [projectId]);
  return <EarnedValueView projectId={projectId} state={q} />;
}
