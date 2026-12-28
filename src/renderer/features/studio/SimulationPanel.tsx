/**
 * Simulation d'une méthode (UC-12) : alertes de la simulation statique et simulateur interactif
 * (objet d'exemple → transitions autorisées, bloquées ou non prévues, avec raisons).
 */
import { useMemo, useState } from 'react';
import type { FieldValue } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { changeField } from '../../../core/domain/field-rules';
import { findWorkflow } from '../../../core/domain/method-model';
import { runSandbox } from '../../../core/studio/sandbox';
import { isPublicationBar, locateProblems } from '../../../core/studio/issue-text';
import type { SimulationFinding } from '../../../core/studio/simulation';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button } from '../../components/ui';
import { Fold } from './Fold';

/** Au-delà, les types sans vue tiennent en une ligne à déplier. */
const GROUPED_FROM = 5;

const RULE_LABELS: Record<SimulationFinding['rule'], string> = {
  unreachable_state: 'Statut inaccessible',
  dead_end: 'Impasse',
  impossible_condition: 'Condition impossible',
  method_check: 'Contrôle de la méthode',
  trapped_cycle: 'Cycle sans issue',
  no_final_state: 'Aucun statut final',
  unused_workflow: 'Statuts inutilisés',
  empty_rollup: 'Total toujours vide',
  type_without_view: 'Type sans vue',
  unusable_view: 'Vue inexploitable',
  free_board: 'Tableau libre',
  impossible_rule: 'Contrôle jamais satisfait',
  formula_problem: 'Formule incohérente',
  field_condition: 'Champ jamais affiché ou exigé',
  gone_value: 'Valeur disparue',
  form_section: 'Mise en page du formulaire',
  project_role: 'Rôle de projet',
};

/** Mot de gravité : celui du comptage des problèmes (ARB-I-28) — « Bloquant » (barre de publication), « À vérifier » ou « Information ». */
function severityWord(f: SimulationFinding, def: MethodDefinition | undefined): string {
  if (f.severity !== 'warning') return 'Information';
  return def && isPublicationBar(f, def) ? 'Bloquant' : 'À vérifier';
}

export function FindingsList({ findings, onNavigate, def }: { findings: SimulationFinding[]; onNavigate?: ((path: string) => void) | undefined; def?: MethodDefinition | undefined }) {
  if (findings.length === 0) return <p className="studio-ok">Aucune alerte : aucun statut inaccessible, impasse, condition impossible ni cycle sans issue détecté.</p>;
  // Deux alertes de même message se distinguent par leur rang (« vue 1 », « étape 2 » ou « 1 sur 2 »), comme dans la liste des problèmes.
  const where = locateProblems(findings.map((f) => ({ severity: 'check' as const, message: f.message, path: f.path })));
  const row = (f: SimulationFinding, i: number) => (
    <li key={i} className={`studio-finding studio-finding-${f.severity}`}>
      <Badge tone={f.severity === 'warning' ? 'warning' : 'info'}>{severityWord(f, def)}</Badge>{' '}
      <strong>{RULE_LABELS[f.rule]}</strong> — {f.message}
      {where[i] ? ` (${where[i]})` : ''}{' '}
      {onNavigate && (
        <Button size="sm" variant="ghost" aria-label={`Voir : ${f.message}${where[i] ? ` (${where[i]})` : ''}`} onClick={() => onNavigate(f.path)}>
          Voir
        </Button>
      )}
    </li>
  );
  // Une méthode riche a des dizaines de types visibles dans leur seule rubrique : une ligne les compte, un clic les montre.
  const rows = findings.map((f, i) => ({ f, i }));
  const hidden = rows.filter(({ f }) => f.rule === 'type_without_view' && f.severity !== 'warning');
  const grouped = hidden.length > GROUPED_FROM;
  return (
    <>
      <ul className="studio-findings">{rows.filter((r) => !grouped || !hidden.includes(r)).map(({ f, i }) => row(f, i))}</ul>
      {grouped && (
        <Fold title={`Information : ${hidden.length} types n’apparaissent dans aucune vue`} detail="visibles dans d’autres modules">
          <ul className="studio-findings">{hidden.map(({ f, i }) => row(f, i))}</ul>
        </Fold>
      )}
    </>
  );
}

export function Sandbox({ def }: { def: MethodDefinition }) {
  const typed = def.objectTypes.filter((t) => t.workflow);
  const [typeKey, setTypeKey] = useState(typed[0]?.key ?? '');
  const type = def.objectTypes.find((t) => t.key === typeKey) ?? typed[0];
  const workflow = type ? findWorkflow(def, type.key) : undefined;
  const [state, setState] = useState<string | null>(null);
  const [title, setTitle] = useState('Élément d’exemple');
  const [fields, setFields] = useState<Record<string, FieldValue>>({});
  const currentState = state && workflow?.states.some((s) => s.key === state) ? state : workflow?.initial ?? null;
  const result = useMemo(
    () => (type ? runSandbox(def, { typeKey: type.key, state: currentState, title, fields }) : null),
    [def, type, currentState, title, fields],
  );

  if (!type || !workflow) return <p className="muted">Aucun type d’élément n’a de statuts : rien à simuler.</p>;
  return (
    <div className="studio-sandbox">
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor="studio-sb-type">
            Type de l’élément d’exemple
          </label>
          <select
            id="studio-sb-type"
            value={type.key}
            onChange={(e) => {
              setTypeKey(e.target.value);
              setState(null);
              setFields({});
            }}
          >
            {typed.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="studio-label">
          <label htmlFor="studio-sb-state">
            Statut actuel de l’exemple
          </label>
          <select id="studio-sb-state" value={currentState ?? ''} onChange={(e) => setState(e.target.value)}>
            {workflow.states.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="studio-label">
          <label htmlFor="studio-sb-title">
            {type.titleLabel ?? 'Titre'} de l’exemple
          </label>
          <input id="studio-sb-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        {type.fields.map((f) => (
          <div key={f.key} className="studio-label">
            <label htmlFor={`studio-sb-f-${f.key}`}>
              {f.label} (exemple)
            </label>
            <FieldInput def={f} id={`studio-sb-f-${f.key}`} value={fields[f.key]} siblings={fields} onChange={(v) => setFields(changeField(type.fields, fields, f.key, v))} />
          </div>
        ))}
      </div>
      {result && result.issues.length > 0 && (
        <div className="banner banner-warning" role="status">
          Saisie de l’exemple :
          <ul>
            {result.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      <h4>Passages possibles depuis « {workflow.states.find((s) => s.key === currentState)?.label} »</h4>
      <ul className="studio-sandbox-results" aria-live="polite" aria-label="Résultat de la simulation interactive">
        {result?.targets.map((t) => (
          <li key={t.to} className={`studio-target studio-target-${t.status}`} data-target={t.to}>
            <strong>{t.label}</strong> —{' '}
            {t.status === 'allowed' ? 'autorisé' : t.status === 'blocked' ? 'bloqué' : 'non prévu'}
            {t.commentRequired && ' (commentaire obligatoire)'}
            {t.status !== 'allowed' && t.reasons.length > 0 && (
              <ul>
                {t.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
