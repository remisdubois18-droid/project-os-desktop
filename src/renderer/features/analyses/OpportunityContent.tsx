/**
 * Contenu d'un dossier d'opportunité (BAO-22, étape 3) : quatre sections de texte courtes, une matrice de décision du projet
 * citée (facultative), les montants du retour sur investissement **tapés par la personne** (investissement de départ, gains
 * et coûts de chaque année, devise, taux facultatif), puis le résultat calculé sur le poste (`computeRoi`, noyau) avec ses
 * définitions et l'exemple. **Aucune reprise du budget** (D-274) : aucun appel `finance.*`, aucun bouton « reprendre du
 * budget ». Les matrices citables sont lues par `callIfAllowed` seulement (`loadCitableMatrices`). Le dossier n'est pas
 * l'ancienne « Expression_Besoin » : aucun besoin détaillé.
 *
 * Mandat D-288, tranche x-d (EXT-D4) : section facultative « Rapprochement » **sur demande**, selon une seule règle
 * (`reconciliationAccess`, noyau) : offerte seulement sur un poste en mode individuel avec le droit « Lire le budget » (aperçu des droits,
 * sans trace). Le bouton « Rapprocher du budget » lit le budget une fois (`callIfAllowed`), montre côte à côte les hypothèses tapées, le
 * budget approuvé et le réalisé, puis « Figer ce rapprochement » en pose une copie datée et signée dans le dossier (enregistrée par
 * « Enregistrer », comme le reste). Les montants tapés ne sont jamais remplacés. Ailleurs (en équipe, ou sans le droit), un rapprochement
 * figé se dit par sa date et son auteur, jamais par ses montants ; le retrait reste offert à qui lit le budget.
 */
import { useId, useState } from 'react';
import {
  OPPORTUNITY_AMOUNT_MAX,
  OPPORTUNITY_CURRENCY_MAX,
  OPPORTUNITY_SECTION_LABELS,
  OPPORTUNITY_SECTION_MAX,
  OPPORTUNITY_SECTIONS,
  OPPORTUNITY_YEARS_MAX,
  OPPORTUNITY_YEARS_MIN,
  type OpportunityData,
  type OpportunitySection,
} from '../../../core/analyses/opportunity';
import {
  RECONCILIATION_RULE,
  reconciliationAccess,
  reconciliationBudgetOf,
  reconciliationCurrencyNote,
  reconciliationOf,
  reconciliationRows,
  reconciliationSameCurrency,
  type OpportunityReconciliation,
  type ReconciliationBudget,
} from '../../../core/analyses/opportunity';
import { money, OPPORTUNITY_NO_RATE, rateText, reconciliationAmount, reconciliationFrozenText, reconciliationGap, reconciliationHiddenText } from '../../../core/analyses/opportunity-print';
import { computeRoi, paybackText, ROI_DEFINITIONS, roiPercentText } from '../../../core/analyses/roi';
import { toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { Button } from '../../components/ui';
import { useCurrentPerson } from '../projects/views/use-current-person';
import type { ProjectContext } from '../types';
import { OPPORTUNITY_NO_MATRIX, OPPORTUNITY_NOT_A_NEED, OPPORTUNITY_RATE_NOTE, OPPORTUNITY_TYPED_NOTE, parseAmountInput, parseRateInput } from './analyses-text';
import { loadCitableMatrices } from './data';

interface Props {
  data: OpportunityData;
  editable: boolean;
  onChange: (d: OpportunityData) => void;
  ctx: ProjectContext;
}

/** Champ de montant : le texte tapé est gardé tel quel (virgule, saisie en cours) ; le nombre lu est envoyé au dossier. */
function AmountField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  const shown = parseAmountInput(text) === value ? text : String(value).replace('.', ',');
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      className="analyses-count"
      value={shown}
      maxLength={16}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseAmountInput(e.target.value);
        if (n !== null) onChange(n);
      }}
    />
  );
}

function RateField({ value, onChange }: { value: number | null; onChange: (n: number | null) => void }) {
  const id = useId();
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','));
  const shown = parseRateInput(text) === value ? text : value === null ? '' : String(value).replace('.', ',');
  return (
    <div className="analyses-field">
      <label htmlFor={id}>Taux d’actualisation (%, facultatif)</label>
      <input
        id={id}
        inputMode="decimal"
        value={shown}
        maxLength={8}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseRateInput(e.target.value);
          if (n !== undefined) onChange(n);
        }}
      />
    </div>
  );
}

function SectionView({ section, text, editable, onChange }: { section: OpportunitySection; text: string; editable: boolean; onChange: (t: string) => void }) {
  const id = useId();
  const label = OPPORTUNITY_SECTION_LABELS[section];
  return (
    <section className="analyses-field" data-dossier-section={section}>
      {editable ? (
        <>
          <label htmlFor={id}>{label}</label>
          <textarea id={id} rows={4} value={text} maxLength={OPPORTUNITY_SECTION_MAX} onChange={(e) => onChange(e.target.value)} />
          <span className="small muted">{`${text.length} / ${OPPORTUNITY_SECTION_MAX.toLocaleString('fr-FR')} signes`}</span>
        </>
      ) : (
        <>
          <h3>{label}</h3>
          {text.trim() === '' ? <p className="small muted">Rien d’écrit.</p> : <p className="analyses-text">{text}</p>}
        </>
      )}
    </section>
  );
}

export const RECONCILIATION_INTRO =
  'Facultatif : rapprocher, à la date du jour, les hypothèses tapées dans ce dossier du budget approuvé et du réalisé du projet. Rien n’est repris dans les montants tapés.';
export const RECONCILIATION_NOT_CONFIGURED = 'La méthode du projet ne configure pas de budget : rien à rapprocher.';
export const RECONCILIATION_UNREAD = 'Votre compte ne lit pas le budget de ce projet : le rapprochement n’est pas offert.';
export const RECONCILIATION_FREEZE_NOTE =
  'Figé, le rapprochement entre dans le dossier et dans l’historique du projet, avec sa date et son auteur. À l’écran, ses montants ne sont montrés que sur un poste en mode individuel qui lit le budget ; le PDF ne les porte pas.';
export const RECONCILIATION_TEAM =
  'Le rapprochement avec le budget n’est offert que sur un poste en mode individuel : en équipe, ses montants ne sont pas encore réservés aux comptes qui lisent tout le budget.';
export const RECONCILIATION_FROZEN_SAVE = 'Rapprochement figé dans le dossier : enregistrez le dossier pour le garder.';
export const RECONCILIATION_REMOVED_SAVE = 'Rapprochement figé retiré : enregistrez le dossier pour confirmer (l’historique du projet garde l’enregistrement qui l’avait figé).';
export const RECONCILIATION_NO_NAME = 'Votre nom n’est pas connu sur ce poste : le rapprochement ne peut pas être figé sans auteur.';

/** Tableau d'un rapprochement (en cours ou figé) : rangées de `reconciliationRows`, montants et écarts dans leur devise. */
function ReconciliationTable({ r, caption }: { r: Omit<OpportunityReconciliation, 'frozenAt' | 'frozenBy'>; caption: string }) {
  return (
    <div className="table-wrap">
      <table className="analyses-table" data-dossier="rapprochement-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Rubrique</th>
            <th scope="col">Mesure</th>
            <th scope="col" className="analyses-num">
              Montant
            </th>
            <th scope="col" className="analyses-num">
              Écart à l’investissement
            </th>
          </tr>
        </thead>
        <tbody>
          {reconciliationRows(r).map((x) => (
            <tr key={x.measure} data-rapprochement={x.measure}>
              <td>{x.group}</td>
              <th scope="row">{x.label}</th>
              <td className="analyses-num">{reconciliationAmount(x.value, x.currency)}</td>
              <td className="analyses-num">{reconciliationGap(x.gap, x.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">{reconciliationSameCurrency(r) ? RECONCILIATION_RULE : reconciliationCurrencyNote(r.currency, r.budgetCurrency)}</p>
    </div>
  );
}

type LiveReconciliation = { status: 'ok'; budget: ReconciliationBudget; at: string } | { status: 'not_configured' } | { status: 'unread' } | { status: 'failed'; why: string };

/** Section « Rapprochement » (EXT-D4) : sur demande, réservée aux comptes qui lisent le budget ; figée par « Figer ce rapprochement ». */
function ReconciliationSection({ data, editable, onChange, ctx }: Props) {
  const projectId = ctx.project.id;
  const access = (n: { entityKind: string }[]) => n.some((x) => x.entityKind.startsWith('access') || x.entityKind === 'workspace');
  const budgetRight = useQuery(() => permissionFor('finance.budget', projectId), [projectId, 'budget-right'], access).data ?? null;
  const canBudget = budgetRight === 'yes';
  const { me, accountKey } = useCurrentPerson();
  // Une seule règle (noyau) : ouvert seulement en mode individuel (`local`) avec le droit ; compte pas encore lu : mode inconnu.
  const state = reconciliationAccess(accountKey === null ? null : accountKey === 'local', budgetRight);
  const open = state === 'open';
  const [live, setLive] = useState<LiveReconciliation | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const frozen = data.reconciliation ?? null;

  const read = async () => {
    setBusy(true);
    setNote('');
    try {
      const summary = await callIfAllowed('finance.budget', { projectId }, projectId);
      const budget = summary === null ? null : reconciliationBudgetOf(summary);
      setLive(summary === null ? { status: 'unread' } : budget === null ? { status: 'not_configured' } : { status: 'ok', budget, at: new Date().toISOString() });
    } catch (e) {
      setLive({ status: 'failed', why: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  };
  const freeze = () => {
    if (!open || live?.status !== 'ok' || me === null) return;
    onChange({ ...data, reconciliation: reconciliationOf(data, live.budget, new Date().toISOString(), me) });
    setLive(null);
    setNote(RECONCILIATION_FROZEN_SAVE);
  };
  const remove = () => {
    if (!canBudget) return;
    onChange({ ...data, reconciliation: null });
    setNote(RECONCILIATION_REMOVED_SAVE);
  };
  // Rien à montrer : section fermée (sans le droit, ou mode inconnu) et aucun rapprochement figé.
  if (!open && state !== 'team' && frozen === null) return null;
  const draft = open && live?.status === 'ok' ? reconciliationOf(data, live.budget, live.at, me ?? '') : null;

  return (
    <section className="analyses-field" data-dossier="rapprochement" aria-label="Rapprochement avec le budget">
      <h3>Rapprochement avec le budget</h3>
      {open && <p className="small muted">{RECONCILIATION_INTRO}</p>}
      {state === 'team' && <p className="small muted">{RECONCILIATION_TEAM}</p>}
      {frozen !== null &&
        (open ? (
          <div data-dossier="rapprochement-fige">
            <ReconciliationTable r={frozen} caption={reconciliationFrozenText(frozen)} />
          </div>
        ) : (
          <p className="small" data-dossier="rapprochement-fige">
            {reconciliationHiddenText(frozen)}
          </p>
        ))}
      {frozen !== null && editable && canBudget && (
        <Button size="sm" variant="ghost" onClick={remove}>
          Retirer le rapprochement figé
        </Button>
      )}
      {open && (
        <p>
          <Button size="sm" disabled={busy} onClick={() => void read()}>
            Rapprocher du budget
          </Button>
        </p>
      )}
      {live?.status === 'not_configured' && <p className="small muted">{RECONCILIATION_NOT_CONFIGURED}</p>}
      {live?.status === 'unread' && <p className="small muted">{RECONCILIATION_UNREAD}</p>}
      {live?.status === 'failed' && <p className="small text-warning">{`Budget non lu (${live.why}) : rien n’est rapproché.`}</p>}
      {draft !== null && (
        <div data-dossier="rapprochement-apercu">
          <ReconciliationTable r={draft} caption="Rapprochement du jour, non figé" />
          {editable && (
            <>
              <p className="small muted">{me === null ? RECONCILIATION_NO_NAME : RECONCILIATION_FREEZE_NOTE}</p>
              <Button size="sm" disabled={me === null} onClick={freeze}>
                {frozen === null ? 'Figer ce rapprochement' : 'Figer ce rapprochement (remplace celui déjà figé)'}
              </Button>
            </>
          )}
        </div>
      )}
      <p role="status" aria-live="polite" className="small" data-dossier="rapprochement-message">
        {note}
      </p>
    </section>
  );
}

export function OpportunityContent({ data, editable, onChange, ctx }: Props) {
  const matrices = useQuery(() => loadCitableMatrices(ctx.project.id), [ctx.project.id, 'matrices'], (n) => n.some((x) => x.entityKind === 'analysis')).data ?? null;
  const roi = computeRoi(data);
  const cur = data.currency.trim() || '?';
  const matrixId = useId();
  const currencyId = useId();
  const cited = data.matrixId === null ? null : (matrices?.find((m) => m.id === data.matrixId) ?? null);
  const setYear = (i: number, y: { gain: number; cost: number }) => onChange({ ...data, years: data.years.map((x, k) => (k === i ? y : x)) });

  return (
    <div className="analyses-dossier" data-analyses="dossier">
      <p className="small muted">{OPPORTUNITY_NOT_A_NEED}</p>
      {OPPORTUNITY_SECTIONS.map((s) => (
        <SectionView key={s} section={s} text={data[s]} editable={editable} onChange={(t) => onChange({ ...data, [s]: t })} />
      ))}

      <section className="analyses-field" data-dossier="matrice">
        <h3>Matrice de décision citée</h3>
        {editable ? (
          <>
            <label htmlFor={matrixId} className="small">
              Matrice du projet (facultative)
            </label>
            <select id={matrixId} value={data.matrixId ?? ''} onChange={(e) => onChange({ ...data, matrixId: e.target.value === '' ? null : e.target.value })}>
              <option value="">{OPPORTUNITY_NO_MATRIX}</option>
              {(matrices ?? [])
                .filter((m) => !m.archived || m.id === data.matrixId)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.archived ? `${m.title} (archivée)` : m.title}
                  </option>
                ))}
            </select>
          </>
        ) : (
          <p className="small">{data.matrixId === null ? OPPORTUNITY_NO_MATRIX : cited ? `${cited.title}${cited.archived ? ' (archivée)' : ''}` : 'Matrice citée introuvable dans ce projet.'}</p>
        )}
      </section>

      <section className="analyses-dossier-roi" data-dossier="montants" aria-label="Retour sur investissement">
        <h3>Retour sur investissement</h3>
        <p className="small muted">{OPPORTUNITY_TYPED_NOTE}</p>
        {editable ? (
          <>
            <div className="analyses-row">
              <div className="analyses-field">
                <label htmlFor={currencyId}>Devise</label>
                <input id={currencyId} value={data.currency} maxLength={OPPORTUNITY_CURRENCY_MAX} onChange={(e) => onChange({ ...data, currency: e.target.value })} />
              </div>
              <div className="analyses-field">
                <span>Investissement de départ</span>
                <AmountField label="Investissement de départ" value={data.investment} onChange={(n) => onChange({ ...data, investment: n })} />
              </div>
              <RateField value={data.rate} onChange={(rate) => onChange({ ...data, rate })} />
            </div>
            <p className="small muted">{`${OPPORTUNITY_RATE_NOTE} Montants de 0 à ${OPPORTUNITY_AMOUNT_MAX.toLocaleString('fr-FR')}, au centime ; durée de ${OPPORTUNITY_YEARS_MIN} à ${OPPORTUNITY_YEARS_MAX} ans.`}</p>
          </>
        ) : (
          <p className="small">{`Investissement de départ : ${money(data.investment, cur)} · taux : ${data.rate === null ? 'aucun' : rateText(data.rate)}`}</p>
        )}
        <div className="table-wrap">
          <table className="analyses-table" data-dossier="annees">
            <caption>{`Gains et coûts par année (${cur}), et cumul en fin d’année, investissement déduit`}</caption>
            <thead>
              <tr>
                <th scope="col">Année</th>
                <th scope="col" className="analyses-num">
                  Gains
                </th>
                <th scope="col" className="analyses-num">
                  Coûts
                </th>
                <th scope="col" className="analyses-num">
                  Cumul
                </th>
                {editable && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {data.years.map((y, i) => (
                <tr key={i}>
                  <th scope="row">{`Année ${i + 1}`}</th>
                  <td className="analyses-num">{editable ? <AmountField label={`Gains de l’année ${i + 1}`} value={y.gain} onChange={(gain) => setYear(i, { ...y, gain })} /> : money(y.gain, cur)}</td>
                  <td className="analyses-num">{editable ? <AmountField label={`Coûts de l’année ${i + 1}`} value={y.cost} onChange={(cost) => setYear(i, { ...y, cost })} /> : money(y.cost, cur)}</td>
                  <td className="analyses-num">{money(roi.years[i]?.cumulative ?? 0, cur)}</td>
                  {editable && (
                    <td>
                      <Button size="sm" disabled={data.years.length <= OPPORTUNITY_YEARS_MIN} onClick={() => onChange({ ...data, years: data.years.filter((_, k) => k !== i) })}>
                        {`Retirer l’année ${i + 1}`}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {editable && (
          <Button size="sm" disabled={data.years.length >= OPPORTUNITY_YEARS_MAX} onClick={() => onChange({ ...data, years: [...data.years, { gain: 0, cost: 0 }] })}>
            Ajouter une année
          </Button>
        )}
        <dl className="analyses-dossier-result" data-dossier="resultat">
          <dt>Gain net</dt>
          <dd data-dossier-mesure="gain-net">{money(roi.netGain, cur)}</dd>
          <dt>Retour en pour cent</dt>
          <dd data-dossier-mesure="pour-cent">{roiPercentText(roi.roiPercent)}</dd>
          <dt>Délai de retour</dt>
          <dd data-dossier-mesure="delai">{paybackText(roi.payback)}</dd>
          <dt>Valeur actuelle nette</dt>
          <dd data-dossier-mesure="van">{roi.npv === null ? OPPORTUNITY_NO_RATE : money(roi.npv, cur)}</dd>
        </dl>
        <ul className="small muted" data-dossier="definitions">
          {ROI_DEFINITIONS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </section>
      <ReconciliationSection data={data} editable={editable} onChange={onChange} ctx={ctx} />
    </div>
  );
}
