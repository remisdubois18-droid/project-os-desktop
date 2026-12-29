/**
 * BAO-24, étape 2b (D-274 ; UC-18) — section « Valeur acquise » de l'onglet Budget : les chiffres de `finance.earnedValue`
 * à la date d'état, tels que le serveur les rend. Rien n'est écrit. Deux choix, gardés le temps de l'écran : la référence du planning qui donne
 * le prévu (D-865), et la date d'état (D-1053), le jour du serveur par défaut.
 *
 * - Les chiffres ne sont rendus que si `status === 'shown'` et que `peopleReason` vaut `counted`, `no_rate` ou `no_load` ;
 *   `not_configured`, `unavailable` et `restricted` : la phrase de `message`, seule ; tout autre contenu : rien ;
 * - `useQuery` garde les données précédentes quand une relecture échoue : aucun chiffre n'est rendu si `error` est posé, si la
 *   réponse est vide, ou si les données sont celles d'un autre projet ; la section
 *   relit à tout avis. Le texte d'une erreur n'est jamais montré.
 *
 * Règle CH-12 : aucun calcul ici. Montants par `OutlookAmount` (BAO-8), indices par `formatIndex` (noyau), date par
 * `formatDateFr`, phrases, explications et notes du serveur montrées telles quelles, graphique par l'enveloppe commune
 * (`Chart`, forme `line` du modèle commun de BAO-19 : courbe en S, étape 3, FINITIONS-D280 F1).
 */
import { useEffect, useState } from 'react';
import { HowComputed } from '../../components/MoreHelp';
import './earned-value.css';
import type { EarnedValueSummary } from '../../../core/contracts/api/finance';
import { addDays, formatDateFr, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { formatIndex } from '../../../core/finance/earned-value';
import { useQuery, type QueryState } from '../../api/hooks';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { call } from '../../api/client';
import { Button } from '../../components/ui';
import { OutlookAmount } from './BudgetOutlookSection';

const METHOD = 'finance.earnedValue';

/** Phrase fixe d'une relecture en échec (côté écran) : ne dit ni la cause ni le texte de l'erreur. */
export const EARNED_VALUE_FAILED = 'Valeur acquise non lue : sa lecture a échoué. Rouvrez la rubrique « Budget » pour la relire.';

/** Ce que la section a lu : pour quel projet, et la réponse. */
export interface EarnedValueLoad {
  projectId: string;
  summary: EarnedValueSummary;
}

export interface EarnedValueDeps {
  read: (method: typeof METHOD, params: { projectId: string; referenceId?: string | null; asOf?: string }) => Promise<EarnedValueSummary>;
}

const DEPS: EarnedValueDeps = { read: (method, params) => call(method, params) };

/** Référence demandée : absente, la plus récente (choix du serveur) ; `null`, les dates actuelles. */
export type ReferenceChoice = string | null | undefined;

/** Lecture de la section ; sans date d'état, celle du jour. */
export async function loadEarnedValue(projectId: string, deps: EarnedValueDeps = DEPS, referenceId?: ReferenceChoice, asOf?: string): Promise<EarnedValueLoad> {
  return { projectId, summary: await deps.read(METHOD, { projectId, ...(referenceId === undefined ? {} : { referenceId }), ...(asOf ? { asOf } : {}) }) };
}

export interface DateChoice {
  asOf: string | undefined;
  set: (asOf: string | undefined) => void;
}

type Shown = { kind: 'none' } | { kind: 'failed' } | { kind: 'message'; state: string; message: string } | { kind: 'figures'; summary: EarnedValueSummary };

const NONE: Shown = { kind: 'none' };
const WITH_FIGURES: readonly unknown[] = ['counted', 'no_rate', 'no_load'];
const MESSAGE_ONLY: readonly unknown[] = ['not_configured', 'unavailable', 'restricted'];

/** Décision d'affichage, en un seul endroit : rien, la phrase d'échec, la phrase d'un état, ou les chiffres. */
function decide(state: Pick<QueryState<EarnedValueLoad>, 'data' | 'error'>, projectId: string): Shown {
  const d = state.data as Partial<EarnedValueLoad> | null | undefined;
  if (!d || d.projectId !== projectId) return NONE;
  if (state.error) return { kind: 'failed' };
  const s = d.summary;
  if (!s) return NONE;
  if (s.status === 'shown' && WITH_FIGURES.includes(s.peopleReason)) return { kind: 'figures', summary: s };
  return MESSAGE_ONLY.includes(s.status) && s.message ? { kind: 'message', state: s.status, message: s.message } : NONE;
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

const DATE_MIN = '2000-01-01';

/** Date d'état au choix (D-1053) : un jour passé, la fin du mois dernier d'un clic, ou aujourd'hui. */
function DateLine({ shown, date }: { shown: string; date: DateChoice }) {
  const today = toIsoDate(new Date());
  // Le champ garde la frappe : le refaire à chaque date lui ferait perdre le clavier.
  const [typed, setTyped] = useState(shown);
  useEffect(() => setTyped(shown), [shown]);
  // Une date en cours de frappe (année incomplète) n'est pas demandée.
  const pick = (v: string) => {
    setTyped(v);
    if (isIsoDate(v) && v >= DATE_MIN && v <= today) date.set(v === today ? undefined : v);
  };
  const lastMonth = addDays(`${today.slice(0, 7)}-01`, -1);
  return (
    <div className="finance-ev-asof" data-finance="valeur-acquise-choix-date">
      <label>
        Date d’état <input type="date" value={typed} min={DATE_MIN} max={today} onChange={(e) => pick(e.target.value)} aria-label="Date d’état" data-testid="ev-date" />
      </label>
      <Button size="sm" aria-pressed={date.asOf === lastMonth} onClick={() => date.set(lastMonth)}>
        Fin du mois dernier
      </Button>
      {date.asOf !== undefined && (
        <Button size="sm" onClick={() => date.set(undefined)}>
          Aujourd’hui
        </Button>
      )}
    </div>
  );
}

/** Ce qui donne le prévu : la référence, nommée et au choix, puis la phrase du serveur. */
function ReferenceLine({ s, choice, onReference }: { s: EarnedValueSummary; choice?: ReferenceChoice; onReference?: (id: string | null) => void }) {
  const read = s.reference?.id ?? '';
  // Le choix se voit tout de suite, avant la réponse ; une référence retirée entre-temps laisse celle que le serveur a prise.
  const value = choice === null ? '' : choice !== undefined && s.references.some((r) => r.id === choice) ? choice : read;
  const text = s.explanations.find((e) => e.key === REFERENCE_NOTE)?.text;
  return (
    <div className="finance-ev-reference" data-finance="valeur-acquise-reference">
      {s.references.length > 0 && (
        <label>
          Prévu calculé sur{' '}
          <select value={value} aria-busy={value !== read || undefined} onChange={(e) => onReference?.(e.target.value || null)}>
            {s.references.map((r) => (
              <option key={r.id} value={r.id}>
                Référence n° {r.number} « {r.label} »
              </option>
            ))}
            <option value="">Dates actuelles du planning</option>
          </select>
        </label>
      )}
      {text && <p className="small muted">{text}</p>}
    </div>
  );
}

const REFERENCE_NOTE = 'note.reference';

function Figures({ s, date, choice, onReference }: { s: EarnedValueSummary; date?: DateChoice | undefined; choice?: ReferenceChoice; onReference?: (id: string | null) => void }) {
  const explanation = (key: string) => s.explanations.find((e) => e.key === key)?.text;
  const isNote = (key: string) => key.startsWith('note.');
  const rule = s.explanations.filter((e) => !isNote(e.key) && !INDICES.some(([k]) => k === e.key));
  const notes = s.explanations.filter((e) => isNote(e.key) && e.key !== REFERENCE_NOTE);
  return (
    <Frame state={String(s.peopleReason)}>
      <p className="small muted finance-ev-date" data-finance="valeur-acquise-date">
        Date d’état : {formatDateFr(s.asOf)}
      </p>
      {date && <DateLine shown={date.asOf ?? s.asOf} date={date} />}
      <ReferenceLine s={s} choice={choice} onReference={onReference} />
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
            <table aria-label="Valeur acquise par période" className="table" data-finance="valeur-acquise-periodes">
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
export function EarnedValueView({ projectId, state, date, choice, onReference }: { projectId: string; date?: DateChoice | undefined; state: Pick<QueryState<EarnedValueLoad>, 'data' | 'error'>; choice?: ReferenceChoice; onReference?: (id: string | null) => void }) {
  const shown = decide(state, projectId);
  if (shown.kind === 'none') return null;
  if (shown.kind === 'figures') return <Figures s={shown.summary} date={date} choice={choice} onReference={onReference} />;
  return (
    <Frame state={shown.kind === 'failed' ? 'failed' : shown.state}>
      {date?.asOf && <DateLine shown={date.asOf} date={date} />}
      <p className="finance-ev-message" data-finance="valeur-acquise-message">
        {shown.kind === 'failed' ? EARNED_VALUE_FAILED : shown.message}
      </p>
    </Frame>
  );
}

export function EarnedValueSection({ projectId }: { projectId: string }) {
  // Aucun filtre d'avis : toute écriture validée relit la valeur.
  const [choice, setChoice] = useState<{ projectId: string; id: string | null } | null>(null);
  const referenceId = choice?.projectId === projectId ? choice.id : undefined;
  const [day, setDay] = useState<{ projectId: string; asOf: string | undefined } | null>(null);
  const asOf = day?.projectId === projectId ? day.asOf : undefined;
  const q = useQuery(() => loadEarnedValue(projectId, DEPS, referenceId, asOf), [projectId, referenceId, asOf]);
  return <EarnedValueView projectId={projectId} state={q} date={{ asOf, set: (v) => setDay({ projectId, asOf: v }) }} choice={referenceId} onReference={(id) => setChoice({ projectId, id })} />;
}
