/**
 * « Recette et qualité » dans l'onglet « Types d'objets » du brouillon de méthode (emplacement `studioInserts`, contrat
 * `StudioDraftContext` ; chantier BAO-14 étape 1). La personne choisit quels types jouent les rôles et quels états valent
 * « réussi » ou « en échec » ; pour la campagne, l'exécution et la réserve, elle peut demander un type d'exemple, marqué
 * « exemple, à valider ». Le brouillon complet est calculé par `insertQuality` (pur) puis transmis à `apply` ; rien n'est
 * enregistré avant « Enregistrer le brouillon ». Aucun appel au serveur.
 */
import { useMemo, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findWorkflow } from '../../../core/domain/method-model';
import { QUALITY_ROLE_LABELS, resolveQualityConfig } from '../../../core/quality/config';
import { defaultSeverityField, defaultStates, insertQuality, type QualityInsertChoices } from '../../../core/quality/insert';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

const NONE = '';
const EXAMPLE = '__exemple__';

type States = { passedStates: string[]; failedStates: string[] };

function TypeSelect({ id, label, value, onChange, draft, example }: { id: string; label: string; value: string; onChange: (v: string) => void; draft: MethodDefinition; example?: boolean }) {
  return (
    <div className="studio-label">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value={NONE}>— aucun —</option>
        {example && <option value={EXAMPLE}>Ajouter un type d’exemple (à valider)</option>}
        {draft.objectTypes.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function StatesPicker({ id, draft, typeKey, value, onChange }: { id: string; draft: MethodDefinition; typeKey: string; value: States; onChange: (v: States) => void }) {
  const wf = findWorkflow(draft, typeKey);
  if (!wf) return <p className="muted small">Ce type n’a pas de statuts : choisissez-en un qui en a.</p>;
  const toggle = (which: keyof States, key: string, on: boolean) => {
    const other: keyof States = which === 'passedStates' ? 'failedStates' : 'passedStates';
    const next = { ...value, [which]: on ? [...value[which].filter((k) => k !== key), key] : value[which].filter((k) => k !== key) };
    if (on) next[other] = next[other].filter((k) => k !== key);
    onChange(next);
  };
  return (
    <table className="small" aria-label={`États de « ${wf.label} »`}>
      <thead>
        <tr>
          <th scope="col">État</th>
          <th scope="col">Réussi</th>
          <th scope="col">En échec</th>
        </tr>
      </thead>
      <tbody>
        {wf.states.map((s) => (
          <tr key={s.key}>
            <th scope="row">{s.label}</th>
            <td>
              <input type="checkbox" id={`${id}-ok-${s.key}`} aria-label={`${s.label} : réussi`} checked={value.passedStates.includes(s.key)} onChange={(e) => toggle('passedStates', s.key, e.target.checked)} />
            </td>
            <td>
              <input type="checkbox" id={`${id}-ko-${s.key}`} aria-label={`${s.label} : en échec`} checked={value.failedStates.includes(s.key)} onChange={(e) => toggle('failedStates', s.key, e.target.checked)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function QualityInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const [req, setReq] = useState(NONE);
  const [tests, setTests] = useState(NONE);
  const [testStates, setTestStates] = useState<States>({ passedStates: [], failedStates: [] });
  const [campaigns, setCampaigns] = useState(NONE);
  const [executions, setExecutions] = useState(NONE);
  const [execStates, setExecStates] = useState<States>({ passedStates: [], failedStates: [] });
  const [anomalies, setAnomalies] = useState(NONE);
  const [severity, setSeverity] = useState(NONE);
  const [reserves, setReserves] = useState(NONE);
  const current = resolveQualityConfig(draft);

  const choices: QualityInsertChoices = {
    requirements: req ? { typeKey: req } : null,
    tests: tests ? { typeKey: tests, ...testStates } : null,
    campaigns: campaigns === EXAMPLE ? 'example' : campaigns ? { typeKey: campaigns } : null,
    executions: executions === EXAMPLE ? 'example' : executions ? { typeKey: executions, ...execStates } : null,
    anomalies: anomalies ? { typeKey: anomalies, ...(severity ? { severityField: severity } : {}) } : null,
    reserves: reserves === EXAMPLE ? 'example' : reserves ? { typeKey: reserves } : null,
  };
  const any = Object.values(choices).some((c) => c !== null);
  const choicesSignature = JSON.stringify(choices);
  const result = useMemo(() => (open && any ? insertQuality(draft, choices) : null), [open, any, draft, choicesSignature]);
  const anomalyType = draft.objectTypes.find((t) => t.key === anomalies);

  const pickTests = (v: string) => {
    setTests(v);
    setTestStates(v ? defaultStates(draft, v) : { passedStates: [], failedStates: [] });
  };
  const pickExecutions = (v: string) => {
    setExecutions(v);
    setExecStates(v && v !== EXAMPLE ? defaultStates(draft, v) : { passedStates: [], failedStates: [] });
  };
  const pickAnomalies = (v: string) => {
    setAnomalies(v);
    setSeverity(defaultSeverityField(draft.objectTypes.find((t) => t.key === v)) ?? NONE);
  };

  return (
    <details className="quality-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Recette et qualité</summary>
      {open && (
        <div className="studio-panel">
          <p className="small muted">
            Désignez les types qui jouent chaque rôle de la recette. Les types d’exemple ajoutés portent la mention « exemple, à valider » : relisez-les avant de publier.
            {current.source === 'method' && ' La méthode a déjà un bloc « Recette et qualité » : il sera remplacé.'}
          </p>
          <div className="studio-grid">
            <TypeSelect id="quality-insert-requirements" label={QUALITY_ROLE_LABELS.requirements} value={req} onChange={setReq} draft={draft} />
            <TypeSelect id="quality-insert-tests" label={QUALITY_ROLE_LABELS.tests} value={tests} onChange={pickTests} draft={draft} />
            <TypeSelect id="quality-insert-campaigns" label={QUALITY_ROLE_LABELS.campaigns} value={campaigns} onChange={setCampaigns} draft={draft} example />
            <TypeSelect id="quality-insert-executions" label={QUALITY_ROLE_LABELS.executions} value={executions} onChange={pickExecutions} draft={draft} example />
            <TypeSelect id="quality-insert-anomalies" label={QUALITY_ROLE_LABELS.anomalies} value={anomalies} onChange={pickAnomalies} draft={draft} />
            <TypeSelect id="quality-insert-reserves" label={QUALITY_ROLE_LABELS.reserves} value={reserves} onChange={setReserves} draft={draft} example />
            {anomalyType && (
              <div className="studio-label">
                <label htmlFor="quality-insert-severity">Gravité de l’anomalie</label>
                <select id="quality-insert-severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                  <option value={NONE}>— aucune —</option>
                  {anomalyType.fields
                    .filter((f) => f.type === 'enum')
                    .map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
          {tests && (
            <>
              <div className="studio-subtitle">États d’un cas de test</div>
              <StatesPicker id="quality-insert-tests-states" draft={draft} typeKey={tests} value={testStates} onChange={setTestStates} />
            </>
          )}
          {executions && executions !== EXAMPLE && (
            <>
              <div className="studio-subtitle">États d’une exécution</div>
              <StatesPicker id="quality-insert-exec-states" draft={draft} typeKey={executions} value={execStates} onChange={setExecStates} />
            </>
          )}
          {result && (
            <div role="status" aria-live="polite">
              {result.notes.length > 0 && (
                <ul className="small" aria-label="Ce que fera l’insertion">
                  {result.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
              {result.definition ? (
                <Button variant="primary" onClick={() => (apply(result.definition!), setOpen(false))}>
                  Insérer dans le brouillon
                </Button>
              ) : (
                <div className="banner banner-error" role="alert">
                  <strong>Insertion impossible :</strong>
                  <ul>
                    {result.issues.map((i, n) => (
                      <li key={n}>{i.message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </details>
  );
}
