/**
 * Simuler un arbitrage de charge (mandat D-288, tranche l4-2 ; L4.9-b, L4.9-c, L4.9-d, L4.9-f, EXT-C-b ; UC-18, UC-21).
 * Ouverte depuis la charge partagée, pour une personne : on compose un ou deux scénarios (report, réaffectation ou renfort, reprise du retard)
 * et l'écran montre côte à côte l'état actuel et chaque scénario — capacité, charge de la période en cours, reste en retard, surcharges, charge
 * par période, éléments déplacés, jalons et fin de chaque projet. Tout est calculé par le serveur (`portfolio.workload` avec `scenario`) sur les
 * seuls éléments lus ; **rien n'est écrit** (l'application d'un scénario est une tranche suivante). Aucun calcul à l'écran.
 * Ouverte par « Simuler la reprise cette semaine » (EXT-C-b), le scénario A reçoit d'emblée la reprise de chaque élément que le serveur dit en retard.
 * Réaffectation (L4.9-c) : la personne se choisit parmi celles de l'unité (liste proposée) ; un autre nom reste permis, mais l'écran prévient.
 */
import { plural } from '../../components/text';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { WorkloadScenarioChange, WorkloadScenarioResult } from '../../../core/contracts/api/portfolio';
import { formatDateFr } from '../../../core/domain/dates';
import { formatAmount } from '../../../core/finance/format';
import { SCENARIO_NOTHING_WRITTEN, scenarioFiguresText } from '../../../core/portfolio/workload-scenario';
import { call, toApiError, type ApiError } from '../../api/client';
import { PersonInput } from '../../components/PersonInput';
import { closeChoice, type PersonChoice } from '../../components/people-context';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';

type Kind = WorkloadScenarioChange['kind'];
const LETTERS = ['A', 'B'] as const;
const KIND_WORDS: Record<Kind, string> = { postpone: 'Reporter', reassign: 'Réaffecter (ou renforcer)', catchUp: 'Reprendre le retard' };

/** Libellé court d'un changement composé (l'élément par sa référence et son titre, lus dans les candidats rendus par le serveur). */
function changeLabel(c: WorkloadScenarioChange, name: string, period: WorkloadPeriodKind): string {
  if (c.kind === 'postpone') return `Reporter ${name} de ${plural(c.workdays, 'jour', 'jours')} de travail`;
  if (c.kind === 'reassign') return c.percent && c.percent < 100 ? `Renfort de ${c.to} sur ${name} (${c.percent} %)` : `Réaffecter ${name} à ${c.to}`;
  const unitWord = period === 'week' ? (c.periods > 1 ? 'semaines' : 'semaine') : 'mois';
  return `Reprendre le retard de ${name} sur ${c.periods} ${unitWord}`;
}

export function WorkloadScenarioDialog({
  resource,
  unit,
  period,
  includeClosed,
  catchUpLate = false,
  people = [],
  onClose,
}: {
  resource: string;
  unit: string;
  period: WorkloadPeriodKind;
  includeClosed: boolean;
  /** EXT-C-b : le scénario A reçoit d'emblée la reprise, sur la période en cours, de chaque élément que le serveur dit en retard pour la personne. */
  catchUpLate?: boolean;
  /** L4.9-c : personnes de l'unité (charge partagée déjà lue), proposées pour une réaffectation. */
  people?: readonly string[];
  onClose: () => void;
}) {
  const [options, setOptions] = useState<WorkloadScenarioChange[][]>([[], []]);
  const seeded = useRef(!catchUpLate);
  const [result, setResult] = useState<WorkloadScenarioResult | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(true);

  const key = JSON.stringify(options);
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError(null);
    const used = options[1]!.length > 0 ? options : [options[0]!];
    call('portfolio.workload', { period, includeClosed, scenario: { resource, unit, options: used.map((changes) => ({ changes })) } })
      .then((w) => {
        if (!live) return;
        setResult(w.scenario ?? null);
        setMissing(!w.scenario);
      })
      .catch((e) => live && setError(toApiError(e)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
    // `key` résume les scénarios composés.
  }, [key, resource, unit, period, includeClosed]);

  // EXT-C-b : une seule fois, à la première réponse, la reprise des éléments en retard (lus dans les candidats du serveur, jamais jugés ici).
  useEffect(() => {
    if (seeded.current || !result) return;
    seeded.current = true;
    const late = result.candidates.filter((c) => c.late);
    if (late.length > 0) setOptions((all) => [[...all[0]!, ...late.map((c): WorkloadScenarioChange => ({ kind: 'catchUp', itemId: c.itemId, periods: 1 }))], all[1]!]);
  }, [result]);

  const nameOf = (itemId: string) => {
    const c = result?.candidates.find((x) => x.itemId === itemId);
    return c ? `${c.ref} ${c.title}` : 'un élément';
  };
  const remove = (o: number, i: number) => setOptions((all) => all.map((list, k) => (k === o ? list.filter((_, j) => j !== i) : list)));
  const add = (o: number, c: WorkloadScenarioChange) => setOptions((all) => all.map((list, k) => (k === o ? [...list, c] : list)));
  const shown = options[1]!.length > 0 ? 2 : 1;
  const columns = ['État actuel', ...LETTERS.slice(0, shown).map((l) => `Scénario ${l}`)];

  return (
    <Modal title={`Simuler un arbitrage — ${resource}`} onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <div data-scenario="dialogue">
        <p role="note" className="portfolio-applied" data-scenario="rien-ecrit">
          <strong>{SCENARIO_NOTHING_WRITTEN}</strong>
        </p>
        <ErrorBanner error={error} title="Simulation impossible." />
        {missing && (
          <p className="muted" data-scenario="indisponible">
            La simulation n’a pas été rendue pour votre compte : elle ne porte que sur les éléments que vous lisez.
          </p>
        )}
        {!result && !error && !missing ? (
          <Spinner label="Simulation…" />
        ) : result ? (
          <>
            <ChangeForm result={result} period={period} disabled={busy} people={people} onAdd={add} />
            <section className="portfolio-block" aria-label="Scénarios composés" data-scenario="composes">
              {LETTERS.map((letter, o) => (
                <div key={letter} data-scenario-option={letter}>
                  <h4>Scénario {letter}</h4>
                  {options[o]!.length === 0 ? (
                    <p className="muted small">Aucun changement{o === 1 ? ' : ajoutez-en un pour comparer deux scénarios.' : '.'}</p>
                  ) : (
                    <ul>
                      {options[o]!.map((c, i) => (
                        <li key={`${letter}:${i}`}>
                          {changeLabel(c, nameOf(c.itemId), period)}{' '}
                          <Button size="sm" onClick={() => remove(o, i)} aria-label={`Retirer du scénario ${letter} : ${changeLabel(c, nameOf(c.itemId), period)}`}>
                            Retirer
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {o < result.options.length && <OptionOutcome option={result.options[o]!} letter={letter} />}
                </div>
              ))}
            </section>
            {busy && <Spinner label="Simulation…" />}
            <Comparison result={result} columns={columns} period={period} />
            <ul className="muted small" data-scenario="regles">
              {result.explanations.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

/** L4.9-c : personnes proposées pour une réaffectation — celles de l'unité, sans la personne visée, sans doublon, par ordre alphabétique. */
export function reassignChoices(people: readonly string[], focus: string): PersonChoice[] {
  return [...new Set(people)]
    .filter((p) => p !== focus)
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .map((name) => ({ name, accountId: null }));
}

/**
 * L4.9-c : nom saisi hors de la liste (faute de frappe, personne sans capacité connue) ; `null` s'il est dans la liste, vide, la personne visée,
 * ou voisin d'un nom de la liste (la saisie propose alors « Vouliez-vous dire »).
 */
export function personOutsideUnit(typed: string, focus: string, choices: readonly PersonChoice[]): string | null {
  const t = typed.trim();
  if (t === '' || t === focus || choices.some((c) => c.name === t) || closeChoice(t, choices)) return null;
  return t;
}

/** Ajout d'un changement : scénario, élément de la personne, nature et paramètre. */
function ChangeForm({
  result,
  period,
  disabled,
  people,
  onAdd,
}: {
  result: WorkloadScenarioResult;
  period: WorkloadPeriodKind;
  disabled: boolean;
  people: readonly string[];
  onAdd: (o: number, c: WorkloadScenarioChange) => void;
}) {
  const [option, setOption] = useState(0);
  const [itemId, setItemId] = useState('');
  const [kind, setKind] = useState<Kind>('postpone');
  const [days, setDays] = useState('5');
  const [to, setTo] = useState('');
  const [percent, setPercent] = useState('100');
  const [periods, setPeriods] = useState('1');
  const item = result.candidates.find((c) => c.itemId === itemId) ?? null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    if (kind === 'postpone') onAdd(option, { kind, itemId, workdays: Math.max(1, Math.round(Number(days) || 0)) });
    else if (kind === 'reassign') {
      if (!to.trim()) return;
      const p = Math.round(Number(percent) || 100);
      onAdd(option, { kind, itemId, to: to.trim(), ...(p > 0 && p < 100 ? { percent: p } : {}) });
    } else onAdd(option, { kind, itemId, periods: Math.max(1, Math.round(Number(periods) || 1)) });
  };
  const periodWord = period === 'week' ? 'semaines' : 'mois';
  // L4.9-c : personnes de l'unité, sauf la personne visée ; un nom hors de la liste (faute de frappe, personne sans capacité) est signalé.
  const choices = reassignChoices(people, result.resource);
  const outside = personOutsideUnit(to, result.resource, choices);
  return (
    <form className="portfolio-new-capacity" onSubmit={submit} data-scenario="ajout">
      <div>
        <label htmlFor="scenario-option">Scénario</label>
        <select id="scenario-option" value={option} onChange={(e) => setOption(Number(e.target.value))}>
          {LETTERS.map((l, i) => (
            <option key={l} value={i}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="scenario-item">Élément de {result.resource}</label>
        <select id="scenario-item" value={itemId} onChange={(e) => setItemId(e.target.value)}>
          <option value="">— choisir —</option>
          {result.candidates.map((c) => (
            <option key={c.itemId} value={c.itemId}>
              {c.projectName} · {c.ref} {c.title} : {formatAmount(c.load)} {result.unit}
              {c.late ? ' en retard' : c.end ? `, fin le ${formatDateFr(c.end)}` : ''}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="scenario-kind">Changement</label>
        <select id="scenario-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          {(Object.keys(KIND_WORDS) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_WORDS[k]}
            </option>
          ))}
        </select>
      </div>
      {kind === 'postpone' && (
        <div>
          <label htmlFor="scenario-days">Jours de travail</label>
          <input id="scenario-days" type="number" min={1} max={130} value={days} onChange={(e) => setDays(e.target.value)} />
          {item?.noPostpone && <span className="muted small" style={{ display: 'block' }}>Ne peut pas être repoussé : {item.noPostpone}.</span>}
        </div>
      )}
      {kind === 'reassign' && (
        <>
          <div>
            <label htmlFor="scenario-to">À la personne</label>
            <PersonInput id="scenario-to" value={to} onChange={setTo} choices={choices} />
            {outside && (
              <span className="portfolio-flag portfolio-flag-warning" data-scenario="personne-hors-liste" style={{ display: 'block' }}>
                « {outside} » n’est pas une personne de l’unité « {result.unit} » dans la charge partagée : aucune capacité ne lui est connue, la comparaison ne
                dira pas sa surcharge. Vérifiez le nom.
              </span>
            )}
          </div>
          <div>
            <label htmlFor="scenario-percent">Part (%)</label>
            <input id="scenario-percent" type="number" min={1} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} />
          </div>
        </>
      )}
      {kind === 'catchUp' && (
        <div>
          <label htmlFor="scenario-periods">Sur combien de {periodWord}</label>
          <input id="scenario-periods" type="number" min={1} max={12} value={periods} onChange={(e) => setPeriods(e.target.value)} />
          {item && !item.late && <span className="muted small" style={{ display: 'block' }}>Cet élément n’est pas en retard.</span>}
        </div>
      )}
      <Button type="submit" variant="primary" disabled={disabled || !item || (kind === 'reassign' && !to.trim())}>
        Ajouter au scénario
      </Button>
    </form>
  );
}

/** Ce que chaque scénario a simulé ou refusé, puis l'effet sur chaque projet (éléments déplacés, jalons, fin du projet). */
export function OptionOutcome({ option, letter }: { option: WorkloadScenarioResult['options'][number]; letter: string }) {
  return (
    <div data-scenario-outcome={letter}>
      {option.applied.length > 0 && (
        <ul>
          {option.applied.map((a) => (
            <li key={a.index}>
              {a.text}
              {a.warning && (
                <span className="portfolio-flag portfolio-flag-warning" style={{ display: 'block' }}>
                  {a.warning}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {option.refused.length > 0 && (
        <ul data-scenario="refus">
          {option.refused.map((r) => (
            <li key={r.index} className="portfolio-flag portfolio-flag-warning">
              {r.text}
            </li>
          ))}
        </ul>
      )}
      {option.projects.map((p) => (
        <div key={p.projectId} data-scenario-project={p.projectName}>
          <strong>{p.projectName}</strong> — fin du projet{' '}
          {p.endBefore === p.endAfter ? `inchangée (${p.endAfter ? formatDateFr(p.endAfter) : 'aucun élément daté'})` : `${p.endBefore ? formatDateFr(p.endBefore) : 'aucune'} → ${p.endAfter ? formatDateFr(p.endAfter) : 'aucune'}`}
          <ul>
            {p.moves.map((m, i) => (
              <li key={`${m.itemId}:${i}`}>
                {m.ref} {m.title} : {m.text}
              </li>
            ))}
            {p.affected.map((a) => (
              <li key={`touche:${a.itemId}`} className="portfolio-flag portfolio-flag-warning">
                {a.ref} {a.title} : {a.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="muted small">Surcharges dans ce scénario (toutes personnes) : {option.alerts}.</p>
    </div>
  );
}

/** Comparaison côte à côte par personne : chiffres de l'état actuel et de chaque scénario, puis charge par période. */
export function Comparison({ result, columns, period }: { result: WorkloadScenarioResult; columns: string[]; period: WorkloadPeriodKind }) {
  const unit = result.unit;
  return (
    <section className="portfolio-block" aria-label="Comparaison" data-scenario="comparaison">
      <h4>Comparaison (surcharges actuelles : {result.alerts})</h4>
      {result.persons.map((person) => (
        <div key={person.resource} data-scenario-person={person.resource}>
          <div className="table-wrap">
            <table className="table portfolio-workload">
              <caption>
                {person.resource} — capacité partagée {person.figures[0]!.capacity === null ? 'non saisie' : `${formatAmount(person.figures[0]!.capacity)} ${unit} par ${period === 'week' ? 'semaine' : 'mois'}`}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Période</th>
                  {columns.map((c) => (
                    <th scope="col" key={c} className="portfolio-num">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr data-scenario-row="synthese">
                  <th scope="row">Synthèse</th>
                  {person.figures.map((f, i) => (
                    <td key={i} data-scenario-col={i}>
                      {scenarioFiguresText(f, unit, period)} Charge totale {formatAmount(f.total)} {unit}.
                    </td>
                  ))}
                </tr>
                {person.periods.map((p) => (
                  <tr key={p.period} data-scenario-period={p.period}>
                    <th scope="row">
                      {p.label}
                      {p.capacity !== null && <span className="muted small" style={{ display: 'block', fontWeight: 'normal' }}>capacité {formatAmount(p.capacity)} {unit}</span>}
                    </th>
                    {p.loads.map((l, i) => (
                      <td key={i} className={`portfolio-num ${p.overloads[i] ? 'portfolio-overload' : ''}`} data-scenario-col={i}>
                        {l === 0 ? <span className="muted">—</span> : `${formatAmount(l)} ${unit}`}
                        {p.overloads[i] && <span className="portfolio-overload-mark"> ▲ surcharge</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  );
}
