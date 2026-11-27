/**
 * Contenu d'un dossier d'opportunité (BAO-22, étape 3) : quatre sections de texte courtes, une matrice de décision du projet
 * citée (facultative), les montants du retour sur investissement **tapés par la personne** (investissement de départ, gains
 * et coûts de chaque année, devise, taux facultatif), puis le résultat calculé sur le poste (`computeRoi`, noyau) avec ses
 * définitions et l'exemple. **Aucune reprise du budget** (D-274) : aucun appel `finance.*`, aucun bouton « reprendre du
 * budget ». Les matrices citables sont lues par `callIfAllowed` seulement (`loadCitableMatrices`). Le dossier n'est pas
 * l'ancienne « Expression_Besoin » : aucun besoin détaillé.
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
import { money, OPPORTUNITY_NO_RATE, rateText } from '../../../core/analyses/opportunity-print';
import { computeRoi, paybackText, ROI_DEFINITIONS, roiPercentText } from '../../../core/analyses/roi';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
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
    </div>
  );
}
