/**
 * « Essayer ma méthode » par scénarios (SM-23, §21, parcours E10) : on choisit des réponses à la fiche du projet et l'écran montre
 * aussitôt les étapes, les points de validation, les documents, les réunions, les obligations et ce qui bloquerait le passage ;
 * deux scénarios se comparent côte à côte. Aucun appel d'API, aucun stockage : tout se calcule en mémoire (`core/studio/trial.ts`,
 * qui lit `domain/obligations.ts`), fermer la fenêtre fait tout disparaître.
 *
 * Tranche l3-2 du mandat D-288 : sous chaque point, le rôle qui décide (L3.5-b) ; une section « Indicateurs de ce projet » (L3.5-c), une
 * seule, car ils dépendent de la méthode et non des réponses (`scenarioIndicators`, qui lit la règle du portefeuille).
 */
import { useMemo, useState } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { newScenario, setScenarioAnswer, setScenarioTitle, type ScenarioItem, type ScenarioStep, type TrialScenario } from '../../../core/studio/trial';
import { FieldInput } from '../../components/FieldInput';
import { Button } from '../../components/ui';
import {
  deciderWords,
  presenceWord,
  SCENARIO_INDICATORS_NOTE,
  SCENARIO_INDICATORS_TITLE,
  SCENARIO_INTRO,
  SCENARIO_MAX,
  SCENARIO_NO_STEPS,
  SCENARIO_NOT_SHOWN,
  scenarioColumns,
  scenarioDiffs,
  scenarioIndicatorsView,
  whereWords,
} from './trial-view';
import './scenario-compare.css';

export interface ScenarioActions {
  answer(id: string, key: string, value: unknown): void;
  title(id: string, title: string): void;
  add(): void;
  remove(id: string): void;
}

/** Les scénarios de l'essai : un au départ, trois au plus. L'état vit dans la fenêtre, pas dans l'onglet (changer d'onglet ne l'efface pas). */
export function useScenarios(def: MethodDefinition): { scenarios: TrialScenario[]; actions: ScenarioActions } {
  const [state, setState] = useState(() => ({ scenarios: [newScenario(def, 's1', 'Scénario 1')], next: 2 }));
  const actions: ScenarioActions = {
    answer: (id, key, value) => setState((s) => ({ ...s, scenarios: s.scenarios.map((x) => (x.id === id ? setScenarioAnswer(x, key, value) : x)) })),
    title: (id, title) => setState((s) => ({ ...s, scenarios: s.scenarios.map((x) => (x.id === id ? setScenarioTitle(x, title) : x)) })),
    add: () =>
      setState((s) => {
        if (s.scenarios.length >= SCENARIO_MAX) return s;
        const last = s.scenarios[s.scenarios.length - 1]!;
        return { scenarios: [...s.scenarios, newScenario(def, `s${s.next}`, `Scénario ${s.next}`, last)], next: s.next + 1 };
      }),
    remove: (id) => setState((s) => (s.scenarios.length <= 1 ? s : { ...s, scenarios: s.scenarios.filter((x) => x.id !== id) })),
  };
  return { scenarios: state.scenarios, actions };
}

/* ------------------------------------------------------------------------------------------------------ Une étape */

function ItemLine({ item, kind }: { item: ScenarioItem; kind?: 'meeting' }) {
  const why = item.required ? item.requiredBy : item.optionalBy;
  return (
    <li>
      <strong className={item.required ? 'scenario-required' : undefined}>{item.label}</strong> <span>{presenceWord(item.required ? 'required' : 'optional', kind)}</span>{' '}
      <span className="muted small">{whereWords(item.where, kind)}</span>
      {why.length > 0 && <span className="muted small">{` — ${why.length > 1 ? 'Règles' : 'Règle'} de la méthode : ${why.map((w) => `« ${w} »`).join(', ')}`}</span>}
    </li>
  );
}

function Step({ step }: { step: ScenarioStep }) {
  return (
    <li className="scenario-step" data-step={step.key ?? 'closure'}>
      <h5>{step.label}</h5>
      {step.points.length > 0 && (
        <>
          <h6>Points de validation</h6>
          <ul>
            {step.points.map((p) => (
              <li key={p.key}>
                <strong className={p.presence === 'required' ? 'scenario-required' : undefined}>{p.label}</strong> <span>{p.presence === 'required' ? 'obligatoire' : 'pour information'}</span>
                {p.addedByRule && <span className="muted small"> — ajouté par une règle de la méthode</span>}{' '}
                <span className="muted small" data-decider={p.decider ? 'role' : 'none'}>
                  {deciderWords(p.decider)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {step.documents.length > 0 && (
        <>
          <h6>Documents</h6>
          <ul>
            {step.documents.map((d) => (
              <ItemLine key={d.id} item={d} />
            ))}
          </ul>
        </>
      )}
      {step.meetings.length > 0 && (
        <>
          <h6>Réunions</h6>
          <ul>
            {step.meetings.map((m) => (
              <ItemLine key={m.id} item={m} kind="meeting" />
            ))}
          </ul>
        </>
      )}
      {step.blockers.length > 0 && (
        <div className="scenario-blockers">
          <h6>Pour passer cette étape</h6>
          <ul>
            {step.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/* ---------------------------------------------------------------------------------------------------- Les colonnes */

export function ScenarioCompare({ def, scenarios, actions }: { def: MethodDefinition; scenarios: TrialScenario[]; actions: ScenarioActions }) {
  // Recalcul synchrone à chaque réponse : un calcul pur de quelques millisecondes, aucune attente, aucune écriture.
  const columns = useMemo(() => scenarioColumns(def, scenarios), [def, scenarios]);
  const diffs = useMemo(() => scenarioDiffs(columns), [columns]);
  const indicators = useMemo(() => scenarioIndicatorsView(def, scenarios), [def, scenarios]);
  return (
    <div className="scenario">
      <p className="muted">{SCENARIO_INTRO}</p>
      <div className="scenario-columns">
        {columns.map(({ scenario, questions, outcome }) => (
          <section key={scenario.id} className="scenario-column" aria-label={scenario.label} data-scenario={scenario.id}>
            <div className="scenario-head">
              <h4>{scenario.label}</h4>
              {columns.length > 1 && (
                <Button size="sm" aria-label={`Retirer ${scenario.label}`} onClick={() => actions.remove(scenario.id)}>
                  Retirer
                </Button>
              )}
            </div>
            <div className="scenario-questions">
              <div>
                <label htmlFor={`${scenario.id}-titre`}>Titre du projet (facultatif)</label>
                <input id={`${scenario.id}-titre`} type="text" value={scenario.title} onChange={(e) => actions.title(scenario.id, e.target.value)} />
              </div>
              {questions.map((q) => (
                <div key={q.key}>
                  <label htmlFor={`${scenario.id}-${q.key}`}>{q.label}</label>
                  <FieldInput def={q} id={`${scenario.id}-${q.key}`} value={scenario.answers[q.key] as FieldValue | undefined} siblings={scenario.answers as FieldValues} onChange={(v) => actions.answer(scenario.id, q.key, v)} />
                </div>
              ))}
              {questions.length === 0 && <p className="muted small">Cette méthode ne pose aucune question à la fiche du projet.</p>}
            </div>
            {outcome.contradictions.map((c) => (
              <p key={c} className="banner banner-warning" role="status">
                {c}
              </p>
            ))}
            {outcome.unevaluable.map((u) => (
              <p key={u.label} className="banner banner-warning" role="status">
                {`La règle de la méthode « ${u.label} » ne peut pas être évaluée : elle n’a aucun effet.`}
              </p>
            ))}
            {!outcome.steps.some((st) => st.key !== null) ? (
              <p className="muted">{SCENARIO_NO_STEPS}</p>
            ) : (
              <ol className="scenario-steps">
                {outcome.steps.map((step) => (
                  <Step key={step.key ?? 'closure'} step={step} />
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
      <div>
        <Button onClick={actions.add} disabled={scenarios.length >= SCENARIO_MAX}>
          Ajouter un scénario
        </Button>
        {scenarios.length >= SCENARIO_MAX && <span className="muted small"> Trois scénarios au plus.</span>}
      </div>
      {diffs.length > 0 && (
        <section className="scenario-diffs" aria-label="Différences entre les scénarios">
          {diffs.map((d) => (
            <div key={d.title}>
              {d.sentences.length > 0 ? (
                <>
                  <h4>{d.title}</h4>
                  <ul>
                    {d.sentences.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>{d.none}</p>
              )}
            </div>
          ))}
        </section>
      )}
      {indicators && (
        <section className="scenario-indicators" aria-label={SCENARIO_INDICATORS_TITLE}>
          <h4>{SCENARIO_INDICATORS_TITLE}</h4>
          <p className="muted small">{SCENARIO_INDICATORS_NOTE}</p>
          <ul>
            {indicators.indicators.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <h5>{indicators.dashboardTitle}</h5>
          <ul>
            {indicators.dashboard.map((t, i) => (
              <li key={`${i}-${t}`}>{t}</li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Ce que cet essai ne montre pas">
        <h5>Ce que cet essai ne montre pas</h5>
        <ul>
          {SCENARIO_NOT_SHOWN.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
