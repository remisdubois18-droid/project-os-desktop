/**
 * Simuler un arbitrage de charge (mandat D-288, tranche l4-2 ; L4.9-b, L4.9-c, L4.9-d, L4.9-f, EXT-C-b ; UC-18, UC-21), puis l'appliquer
 * (tranche l4-3 ; L4.9-g, EXT-C-c, S10-c).
 * Ouverte depuis la charge partagée, pour une personne : on compose un ou deux scénarios (report, réaffectation ou renfort, reprise du retard)
 * et l'écran montre côte à côte l'état actuel et chaque scénario — capacité, charge de la période en cours, reste en retard, surcharges, charge
 * par période, éléments déplacés, jalons et fin de chaque projet. Tout est calculé par le serveur (`portfolio.workload` avec `scenario`) ;
 * la simulation n'écrit rien. Aucun calcul à l'écran.
 * Tranche l4-3 : « Appliquer le scénario A » (ou B ; « Confirmer la reprise » pour une reprise du retard) écrit exactement les écritures que le
 * serveur a rendues (`writes`), après une nouvelle simulation identique et, s'il le faut, la case D-274
 * (`scenario-writes.ts`) ; un seul « Annuler ». Puis « Consigner la décision » ouvre la fiche de création d'une décision, préremplie, dans le projet
 * que la personne choisit (aucun par défaut) : rien n'est créé sans son clic. Après « Annuler », plus de décision à consigner (`afterUndo`) ; une
 * simulation affichée qui ne correspond plus aux changements composés (nouvelle simulation en échec) n'offre pas de bouton (`shownIsCurrent`).
 * Ouverte par « Simuler la reprise cette semaine » (EXT-C-b), le scénario A reçoit d'emblée la reprise de chaque élément que le serveur dit en retard.
 * Réaffectation (L4.9-c) : la personne se choisit parmi celles de l'unité (liste proposée) ; un autre nom reste permis, mais l'écran prévient.
 */
import { plural } from '../../components/text';
import { ArbitrationForm } from './arbitrations/ArbitrationsPanel';
import { closeForm } from '../../components/close-form';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { codedRef, lineRef } from '../../../core/domain/qualified-ref';
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { SharedLeveling, WorkloadScenarioChange, WorkloadScenarioRequest, WorkloadScenarioResult, WorkloadScenarioWrite } from '../../../core/contracts/api/portfolio';
import type { Item, MethodVersionRecord } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { formatAmount } from '../../../core/finance/format';
import { SCENARIO_NOTHING_WRITTEN, scenarioFiguresText } from '../../../core/portfolio/workload-scenario';
import { atomicWhy, call, toApiError, undoNotSavedSentence, withBatch, type ApiError, type Atomic } from '../../api/client';
import { PersonInput } from '../../components/PersonInput';
import { closeChoice, type PersonChoice } from '../../components/people-context';
import { useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { ItemEditor, type EditorTarget } from '../projects/ItemEditor';
import {
  APPLY_INTRO,
  D274_CHECK,
  DECISION_UNDONE,
  STALE_SIMULATION,
  afterUndo,
  applyLabel,
  applyScenario,
  decisionDraft,
  needsD274,
  notApplicable,
  prepareDecision,
  scenarioRequest,
  shownIsCurrent,
  undoScenario,
  undoText,
  type AppliedState,
  type DecisionDraft,
  type ScenarioCall,
} from './scenario-writes';
import { Sign } from '../../components/icons';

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
  // Reprise composée d'emblée par l'application, ou simulation déjà gardée avec un arbitrage : rien n'est à perdre.
  const [given, setGiven] = useState('');
  const dirty = options.some((o) => o.length > 0) && JSON.stringify(options) !== given;
  // Scénarios composés changement par changement : ni Échap ni un raccourci ne les jette, et une copie au verrouillage ne les rendrait pas (FDP-04).
  useDirtyGuard(dirty, undefined, 'refuse');
  const close = () => closeForm(dirty, onClose);
  const seeded = useRef(!catchUpLate);
  const [result, setResult] = useState<WorkloadScenarioResult | null>(null);
  // Tranche l4-3 : la demande qui a produit la simulation montrée (rejouée telle quelle avant d'appliquer).
  const [asked, setAsked] = useState<WorkloadScenarioRequest | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(true);
  // Tranche l4-3 : relecture après une application ou une annulation ; case D-274 de chaque scénario ; dernier geste et son « Annuler ».
  const [version, setVersion] = useState(0);
  const [confirmed, setConfirmed] = useState<[boolean, boolean]>([false, false]);
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [last, setLast] = useState<AppliedState | null>(null);
  const [arbitrating, setArbitrating] = useState(false);

  const key = JSON.stringify(options);
  // La demande des changements composés à l'écran ; la simulation montrée (`asked`) ne s'applique que si elle en est issue.
  const composed = scenarioRequest(resource, unit, options);
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError(null);
    const request = scenarioRequest(resource, unit, options);
    call('portfolio.workload', { period, includeClosed, scenario: request })
      .then((w) => {
        if (!live) return;
        setResult(w.scenario ?? null);
        setAsked(request);
        setMissing(!w.scenario);
      })
      .catch((e) => live && setError(toApiError(e)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
    // `key` résume les scénarios composés ; `version` relit après une écriture.
  }, [key, version, resource, unit, period, includeClosed]);

  // Une case D-274 cochée ne vaut que pour le scénario qu'elle a vu : tout changement composé la décoche.
  useEffect(() => setConfirmed([false, false]), [key]);

  const scall = call as unknown as ScenarioCall;
  const apply = async (index: number) => {
    if (!result || !asked || writing || !shownIsCurrent(asked, composed)) return;
    const shown = result.options[index];
    if (!shown) return;
    setWriting(true);
    setMessage(null);
    try {
      const r = await applyScenario(scall, { period, includeClosed, scenario: asked, index, shown, confirmed: confirmed[index] === true }, withBatch as unknown as Atomic<ScenarioCall>);
      setMessage(r.text);
      if (r.ok) {
        const draft = decisionDraft({ result, index, written: r.written, period, today: toIsoDate(new Date()) });
        const projects = [...new Map(r.written.map((w: WorkloadScenarioWrite) => [w.projectId, w.projectName])).entries()].map(([id, name]) => ({ id, name }));
        setLast({ undo: r.undo, draft, projects, undone: false });
        // Scénarios vidés : la simulation relue montre l'état réel après l'application.
        setOptions([[], []]);
        setVersion((v) => v + 1);
      } else if (r.fresh) {
        setResult(r.fresh);
      } else if (r.undone) {
        setVersion((v) => v + 1);
      }
    } finally {
      setWriting(false);
    }
  };
  const undo = async () => {
    const u = last?.undo;
    if (!u || writing) return;
    setWriting(true);
    try {
      let report: Awaited<ReturnType<typeof undoScenario>>;
      try {
        // « Annuler » en un seul lot (DATA-01, D-351) : une coupure ne remet rien à moitié.
        report = await withBatch((c) => undoScenario(c as unknown as ScenarioCall, u));
      } catch (e) {
        setMessage(undoNotSavedSentence(atomicWhy(e)));
        return;
      }
      setMessage(`Annulation : ${undoText(report)}`);
      // Annulé : plus d'« Annuler », et plus de décision « retenu et appliqué » à consigner.
      setLast((l) => (l ? afterUndo(l) : l));
      setVersion((v) => v + 1);
    } finally {
      setWriting(false);
    }
  };

  // EXT-C-b : une seule fois, à la première réponse, la reprise des éléments en retard (lus dans les candidats du serveur, jamais jugés ici).
  useEffect(() => {
    if (seeded.current || !result) return;
    seeded.current = true;
    const late = result.candidates.filter((c) => c.late);
    if (late.length === 0) return;
    const catchUp = late.map((c): WorkloadScenarioChange => ({ kind: 'catchUp', itemId: c.itemId, periods: 1 }));
    setGiven(JSON.stringify([catchUp, []]));
    setOptions((all) => [[...all[0]!, ...catchUp], all[1]!]);
  }, [result]);

  // D-1052 : l'application compose les reports ; la simulation les montre, et la personne décide.
  const level = async () => {
    if (busy || writing) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = (await call('portfolio.workload', { period, includeClosed, level: { resource, unit } })).leveling;
      if (r) {
        setMessage(levelingText(r));
        if (r.within.length + r.beyond.length > 0) setOptions(r.within.length > 0 ? [r.within, r.beyond] : [r.beyond, []]);
      }
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const nameOf = (itemId: string) => {
    const c = result?.candidates.find((x) => x.itemId === itemId);
    return c ? `${lineRef(c, c.ref)} ${c.title}` : 'un élément';
  };
  const remove = (o: number, i: number) => setOptions((all) => all.map((list, k) => (k === o ? list.filter((_, j) => j !== i) : list)));
  const add = (o: number, c: WorkloadScenarioChange) => setOptions((all) => all.map((list, k) => (k === o ? [...list, c] : list)));
  const shown = options[1]!.length > 0 ? 2 : 1;
  const columns = ['État actuel', ...LETTERS.slice(0, shown).map((l) => `Scénario ${l}`)];

  return (
    <Modal title={`Simuler un arbitrage — ${resource}`} onClose={close} wide footer={<Button onClick={close}>Fermer</Button>}>
      <div data-scenario="dialogue">
        <p role="note" className="portfolio-applied" data-scenario="rien-ecrit">
          <strong>{SCENARIO_NOTHING_WRITTEN}</strong>
        </p>
        <ErrorBanner error={error} title="Simulation impossible." />
        {message && (
          <p role="status" className="portfolio-applied" data-scenario="message">
            {message}
          </p>
        )}
        {last && (
          <AppliedBar state={last} disabled={writing} onUndo={() => void undo()} onConsigned={(text) => setMessage(text)} />
        )}
        {missing && (
          <p className="muted" data-scenario="indisponible">
            La simulation n’a pas pu être calculée. Changez les scénarios ou rouvrez la fenêtre.
          </p>
        )}
        {!result && !error && !missing ? (
          <Spinner label="Simulation…" />
        ) : result ? (
          <>
            <p>
              <Button disabled={busy || writing} onClick={() => void level()} data-testid="scenario-level">
                Proposer un lissage
              </Button>{' '}
              <span className="muted small">Reporte ce qui peut l’être, dans tous ses projets, pour que la charge tienne dans la capacité. Remplace les scénarios ci-dessous.</span>
            </p>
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
                  {o < result.options.length && options[o]!.length > 0 && (
                    <ApplyBar
                      option={result.options[o]!}
                      label={applyLabel(options[o]!, letter)}
                      letter={letter}
                      shownFor={asked}
                      composed={composed}
                      confirmed={confirmed[o]!}
                      onConfirm={(v) => setConfirmed((c) => (o === 0 ? [v, c[1]] : [c[0], v]))}
                      disabled={busy || writing}
                      onApply={() => void apply(o)}
                    />
                  )}
                </div>
              ))}
            </section>
            {/* Audit du 2026-12-11 (FUN-08) : garder la simulation comme donnée d'entrée d'un arbitrage enregistré (rien n'est appliqué). */}
            {asked && shownIsCurrent(asked, composed) && options.some((list) => list.length > 0) && (
              <p data-scenario="arbitrage">
                <Button disabled={busy || writing} onClick={() => setArbitrating(true)}>
                  Enregistrer comme arbitrage
                </Button>{' '}
                <span className="muted small">La décision est gardée avec cette simulation ; aucun élément n’est modifié.</span>
              </p>
            )}
            {arbitrating && asked && (
              <ArbitrationForm
                draft={{
                  title: `Arbitrage de charge — ${resource}`,
                  projectIds: [...new Set(options.flat().map((c) => result.candidates.find((x) => x.itemId === c.itemId)?.projectId).filter((id): id is string => !!id))],
                  workload: { period, includeClosed, scenario: asked, label: `${resource}, ${plural(options.filter((l) => l.length > 0).length, 'scénario', 'scénarios')}` },
                }}
                onClose={() => setArbitrating(false)}
                onSaved={(a) => {
                  setArbitrating(false);
                  if (a.inputs.workload) setGiven(JSON.stringify(options));
                  setMessage(`Arbitrage ${a.ref} enregistré ${a.inputs.workload ? 'avec' : 'sans'} la simulation : il est dans la rubrique « Arbitrages ».`);
                }}
              />
            )}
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

/** D-1052 : ce que le lissage propose, en une ou deux phrases. */
export function levelingText({ within, beyond, overloads }: SharedLeveling): string {
  if (overloads.before === 0) return 'Aucune surcharge : rien à lisser.';
  const left = overloads.left === 0 ? '' : ` ${plural(overloads.left, 'surcharge reste', 'surcharges restent')} : ces éléments ne peuvent pas être reportés assez.`;
  if (within.length + beyond.length === 0) return `Aucun report ne réduit la charge.${left}`;
  if (within.length === 0) return `Le scénario A repousse la fin d’au moins un projet : aucun report ne suffit sans cela.${left}`;
  if (beyond.length === 0) return `Le scénario A garde la fin de chaque projet.${left}`;
  return `Le scénario A garde la fin de chaque projet. Le scénario B lisse davantage, mais repousse la fin d’au moins un projet.${left}`;
}

/** L4.9-c : personnes proposées pour une réaffectation — celles de l'unité, sans la personne visée, sans doublon, par ordre alphabétique. */
export function reassignChoices(people: readonly string[], focus: string): PersonChoice[] {
  return [...new Set(people)]
    .filter((p) => p !== focus)
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .map((name) => ({ name }));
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
    <form className="portfolio-new-capacity" onSubmit={submit} data-scenario="ajout" data-typing-ignored>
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
              {c.projectName} · {codedRef(c, c.ref)} {c.title} : {formatAmount(c.load)} {result.unit}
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
            <PersonInput id="scenario-to" value={to} onChange={setTo} choices={choices} noAdd />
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
                {person.resource} — capacité {person.figures[0]!.capacity === null ? 'non saisie' : `${formatAmount(person.figures[0]!.capacity)} ${unit} par ${period === 'week' ? 'semaine' : 'mois'}`}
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
                      {p.capacity !== null && <span className="muted small" style={{ display: 'block', fontWeight: 'var(--weight-normal)' }}>capacité {formatAmount(p.capacity)} {unit}</span>}
                    </th>
                    {p.loads.map((l, i) => (
                      <td key={i} className={`portfolio-num ${p.overloads[i] ? 'portfolio-overload' : ''}`} data-scenario-col={i}>
                        {l === 0 ? <span className="muted">—</span> : `${formatAmount(l)} ${unit}`}
                        {p.overloads[i] && <span className="portfolio-overload-mark"> <Sign kind="warning" /> surcharge</span>}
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

/**
 * Tranche l4-3 : bouton d'application d'un scénario (« Appliquer le scénario A », « Confirmer la reprise ») ; non offert pour un scénario qui contient
 * un changement refusé ou qui ne change rien ; case D-274 obligatoire quand un élément déjà commencé est repoussé en touchant d'autres tâches ou la fin
 * du projet. L'écran ne recalcule rien : il dit ce que le serveur a rendu.
 */
export function ApplyBar({
  option,
  label,
  letter,
  shownFor,
  composed,
  confirmed,
  onConfirm,
  disabled,
  onApply,
}: {
  option: WorkloadScenarioResult['options'][number];
  label: string;
  letter: string;
  /** La demande qui a produit la simulation montrée, et celle des changements composés : un bouton seulement si elles sont identiques. */
  shownFor: WorkloadScenarioRequest | null;
  composed: WorkloadScenarioRequest;
  confirmed: boolean;
  onConfirm: (v: boolean) => void;
  disabled: boolean;
  onApply: () => void;
}) {
  const blocked = notApplicable(option);
  const d274 = needsD274(option);
  if (!blocked && !shownIsCurrent(shownFor, composed) && !disabled)
    return (
      <div data-scenario-apply={letter}>
        <p className="portfolio-flag portfolio-flag-warning" data-scenario="perimee">
          {STALE_SIMULATION}
        </p>
      </div>
    );
  return (
    <div data-scenario-apply={letter}>
      {blocked ? (
        <p className="portfolio-flag portfolio-flag-warning" data-scenario="non-applicable">
          {blocked}
        </p>
      ) : (
        <>
          <p className="muted small">{APPLY_INTRO}</p>
          {d274 && (
            <label data-scenario="d274" style={{ display: 'block' }}>
              <input type="checkbox" checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} /> {D274_CHECK}
            </label>
          )}
          <Button variant="primary" disabled={disabled || (d274 && !confirmed)} onClick={onApply} aria-label={`${label} (scénario ${letter})`}>
            {label}
          </Button>
        </>
      )}
    </div>
  );
}

/**
 * Tranche l4-3 : après une application, « Annuler » (une seule annulation) et « Consigner la décision » (S10-c). Après « Annuler », ni l'un ni
 * l'autre : la décision dirait « retenu et appliqué » d'un scénario défait (relecture de la tranche).
 */
export function AppliedBar({ state, disabled, onUndo, onConsigned }: { state: AppliedState; disabled: boolean; onUndo: () => void; onConsigned: (text: string) => void }) {
  return (
    <section className="portfolio-block" aria-label="Scénario appliqué" data-scenario="applique">
      {state.undo !== null && (
        <Button onClick={onUndo} disabled={disabled}>
          Annuler
        </Button>
      )}
      {state.undone ? (
        <p className="muted small" data-scenario="decision-annulee">
          {DECISION_UNDONE}
        </p>
      ) : (
        <DecisionPanel draft={state.draft} projects={state.projects} onConsigned={onConsigned} />
      )}
    </section>
  );
}

/**
 * S10-c : la décision du comité se consigne dans un projet que la personne choisit parmi les projets touchés (aucun par défaut). « Consigner la
 * décision » ouvre la fiche de création d'une décision (type « décision » de la méthode du projet), préremplie : titre, et texte avec le scénario, les
 * chiffres avant et après, les projets et les éléments touchés cités par leur référence. Rien n'est créé tant que la personne n'enregistre pas la fiche.
 */
export function DecisionPanel({ draft, projects, onConsigned }: { draft: DecisionDraft; projects: readonly { id: string; name: string }[]; onConsigned: (text: string) => void }) {
  const [projectId, setProjectId] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [editor, setEditor] = useState<{ target: EditorTarget; method: MethodVersionRecord; items: Item[]; projectId: string; name: string } | null>(null);
  const open = async () => {
    if (!projectId || opening) return;
    const name = projects.find((p) => p.id === projectId)?.name ?? '';
    setOpening(true);
    setNote(null);
    try {
      // Aucune écriture ici : la fiche s'ouvre, la décision n'est créée que si la personne l'enregistre.
      const p = await prepareDecision(call as unknown as ScenarioCall, projectId, draft);
      if (!p.ok) return setNote(p.why);
      setEditor({ target: { mode: 'create', typeKey: p.typeKey, preset: p.preset }, method: p.method, items: p.items, projectId, name });
    } finally {
      setOpening(false);
    }
  };
  return (
    <div data-scenario="decision">
      <h4>Consigner la décision</h4>
      <p className="muted small">
        La décision qui retient ce scénario se consigne dans un projet que vous choisissez ; la fiche s’ouvre préremplie et rien n’est créé tant que vous ne
        l’enregistrez pas.
      </p>
      <label htmlFor="scenario-decision-project">Projet de la décision</label>{' '}
      <select id="scenario-decision-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
        <option value="">— choisir —</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>{' '}
      <Button onClick={() => void open()} disabled={!projectId || opening}>
        Consigner la décision
      </Button>
      {note && (
        <p className="portfolio-flag portfolio-flag-warning" data-scenario="decision-note">
          {note}
        </p>
      )}
      {editor && (
        <ItemEditor
          target={editor.target}
          method={editor.method}
          items={editor.items}
          projectId={editor.projectId}
          onClose={() => setEditor(null)}
          onSaved={(item) => onConsigned(`Décision ${item.ref} consignée dans « ${editor.name} ».`)}
        />
      )}
    </div>
  );
}
