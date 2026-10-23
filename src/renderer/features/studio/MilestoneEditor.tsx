/**
 * Édition des jalons dans le Studio (UC-09, REV-ST-3 a, stu-T1) : livrables attendus d'une phase, prérequis d'un jalon
 * (de sortie de phase ou de clôture), dérogation permise. La décision reste humaine : les prérequis sont seulement
 * contrôlés avant elle (onglet « Phases » du projet).
 */
import { useState } from 'react';
import type { MethodDefinition, MilestoneDef, PhaseCheck, PhaseDef } from '../../../core/contracts/method';
import {
  CHECK_KIND_LABELS,
  changeCheckKind,
  checkFields,
  checkStates,
  conditionToList,
  listToCondition,
  newCheck,
  type CheckKind,
} from '../../../core/studio/milestone-editing';
import { Button } from '../../components/ui';
import { ConditionsEditor } from './ConditionsEditor';
import { fid } from './paths';

const KINDS: CheckKind[] = ['all_items', 'min_items', 'project'];

/** Livrables attendus d'une phase : types d'éléments proposés et suivis dans la phase. */
export function DeliverableTypesEditor({ def, phase, index, onChange }: { def: MethodDefinition; phase: PhaseDef; index: number; onChange: (keys: string[]) => void }) {
  const selected = phase.deliverableTypes ?? [];
  const unknown = selected.filter((k) => !def.objectTypes.some((t) => t.key === k));
  return (
    <fieldset className="studio-radios" id={fid('phases', index, 'deliverableTypes')}>
      <legend>Éléments attendus dans la phase {index + 1} (livrables, activités)</legend>
      {def.objectTypes.length === 0 && <p className="muted small">Aucun type d’élément dans la méthode.</p>}
      {def.objectTypes.map((t) => (
        <label key={t.key} className="studio-inline-label">
          <input
            type="checkbox"
            checked={selected.includes(t.key)}
            onChange={(e) => onChange(e.target.checked ? [...selected, t.key] : selected.filter((k) => k !== t.key))}
          />{' '}
          {t.pluralLabel}
        </label>
      ))}
      {unknown.map((k) => (
        <label key={k} className="studio-inline-label">
          <input type="checkbox" checked onChange={() => onChange(selected.filter((x) => x !== k))} /> {k} (type inconnu)
        </label>
      ))}
    </fieldset>
  );
}

/** Retire un jalon devenu vide (ni prérequis, ni libellé, ni dérogation, ni décideur) : simple décision humaine. */
function normalized(m: MilestoneDef): MilestoneDef | undefined {
  return m.checks.length === 0 && !m.label && !m.derogable && !m.deciderRole ? undefined : m;
}

function CheckEditor({
  def,
  phase,
  check,
  base,
  n,
  onChange,
  onRemove,
}: {
  def: MethodDefinition;
  phase: PhaseDef | null;
  check: PhaseCheck;
  base: (string | number)[];
  n: number;
  onChange: (check: PhaseCheck) => void;
  onRemove: () => void;
}) {
  const [refused, setRefused] = useState(false);
  const id = (...s: (string | number)[]) => fid(...base, ...s);
  const fields = checkFields(def, check);
  const states = checkStates(def, check);
  const conditions = check.kind === 'min_items' && !check.condition ? undefined : conditionToList(check.condition);
  const setConditions = (list: ReturnType<typeof conditionToList>) => {
    const condition = listToCondition(list);
    if (!condition) {
      if (check.kind === 'min_items') {
        const { condition: _c, ...rest } = check;
        onChange(rest);
        return;
      }
      // « Tous les éléments » et « fiche du projet » exigent une condition : la dernière ne se retire pas.
      setRefused(true);
      return;
    }
    setRefused(false);
    onChange({ ...check, condition } as PhaseCheck);
  };

  return (
    <fieldset className="studio-card" id={id()} data-check={n}>
      <legend>Prérequis {n}</legend>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={id('kind')}>Sorte du prérequis {n}</label>
          <select
            id={id('kind')}
            value={check.kind}
            onChange={(e) => {
              const next = changeCheckKind(check, e.target.value as CheckKind, def, phase);
              if (next) onChange(next);
            }}
          >
            {KINDS.map((k) => (
              <option key={k} value={k} disabled={k !== 'project' && def.objectTypes.length === 0}>
                {CHECK_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        {check.kind !== 'project' && phase && (
          <div className="studio-label">
            <label htmlFor={id('scope')}>Éléments comptés (prérequis {n})</label>
            <select id={id('scope')} value={check.scope} onChange={(e) => onChange({ ...check, scope: e.target.value as 'phase' | 'project' })}>
              <option value="phase">ceux de la phase</option>
              <option value="project">tous ceux du projet</option>
            </select>
          </div>
        )}
        {check.kind === 'min_items' && (
          <div className="studio-label">
            <label htmlFor={id('min')}>Nombre minimal (prérequis {n})</label>
            <input
              id={id('min')}
              type="number"
              min={1}
              step={1}
              value={check.min}
              onChange={(e) => onChange({ ...check, min: e.target.value === '' ? 1 : Number(e.target.value) })}
            />
          </div>
        )}
        <div className="studio-label studio-grow">
          <label htmlFor={id('message')}>Texte affiché du prérequis {n}</label>
          <input id={id('message')} value={check.message} maxLength={500} onChange={(e) => onChange({ ...check, message: e.target.value })} />
          <span className="hint">Ce que voit la personne qui décide du jalon, rempli ou non.</span>
        </div>
      </div>
      {check.kind !== 'project' && (
        <fieldset className="studio-radios" id={id('typeKeys')}>
          <legend>Types d’éléments concernés (prérequis {n})</legend>
          {def.objectTypes.map((t) => (
            <label key={t.key} className="studio-inline-label">
              <input
                type="checkbox"
                checked={check.typeKeys.includes(t.key)}
                // Au moins un type : le dernier coché ne se retire pas (le format l'exige).
                disabled={check.typeKeys.length === 1 && check.typeKeys[0] === t.key}
                onChange={(e) =>
                  onChange({ ...check, typeKeys: e.target.checked ? [...check.typeKeys, t.key] : check.typeKeys.filter((k) => k !== t.key) })
                }
              />{' '}
              {t.pluralLabel}
            </label>
          ))}
          {check.typeKeys
            .filter((k) => !def.objectTypes.some((t) => t.key === k))
            .map((k) => (
              <span key={k} className="muted small">
                {k} (type inconnu, à retirer){' '}
                <Button size="sm" variant="ghost" onClick={() => onChange({ ...check, typeKeys: check.typeKeys.filter((x) => x !== k) })} disabled={check.typeKeys.length === 1}>
                  Retirer
                </Button>
              </span>
            ))}
        </fieldset>
      )}
      <p className="muted small">
        {check.kind === 'project'
          ? 'Condition sur les champs de la fiche du projet.'
          : check.kind === 'all_items'
            ? 'Chaque élément concerné doit remplir la condition ; « Catégorie d’état » vaut l’avancement de l’élément (à faire, en cours, terminé, annulé).'
            : 'Seuls les éléments qui remplissent la condition comptent ; « Catégorie d’état » vaut l’avancement de l’élément.'}
      </p>
      {conditions === undefined ? (
        <p className="muted small">
          Sans condition : tout élément concerné compte.{' '}
          <Button size="sm" onClick={() => onChange({ ...check, condition: { op: 'eq', field: 'category', value: 'done' } } as PhaseCheck)}>
            Ajouter une condition
          </Button>
        </p>
      ) : (
        <ConditionsEditor conditions={conditions} fields={fields} states={states} idBase={[...base, 'condition']} onChange={setConditions} />
      )}
      {refused && (
        <p className="small studio-expr-error" role="status">
          Ce prérequis exige au moins une condition : changez de sorte (« au moins un nombre d’éléments ») pour n’en avoir aucune, ou retirez le prérequis.
        </p>
      )}
      <div className="studio-card-actions">
        <Button size="sm" variant="danger" aria-label={`Retirer le prérequis ${n}`} onClick={onRemove}>
          Retirer le prérequis
        </Button>
      </div>
    </fieldset>
  );
}

/**
 * Jalon de sortie d'une phase (`phase` donnée) ou de clôture du projet (`phase` null). `base` : chemin du jalon dans la
 * définition (`['phases', i, 'exit']` ou `['closure']`), pour les identifiants des contrôles.
 */
export function MilestoneEditor({
  def,
  milestone,
  phase,
  base,
  title,
  onChange,
}: {
  def: MethodDefinition;
  milestone: MilestoneDef | undefined;
  phase: PhaseDef | null;
  base: (string | number)[];
  title: string;
  onChange: (milestone: MilestoneDef | undefined) => void;
}) {
  const m: MilestoneDef = milestone ?? { checks: [] };
  const set = (next: MilestoneDef) => onChange(normalized(next));
  const add = (kind: CheckKind) => {
    const check = newCheck(kind, def, phase);
    if (check) set({ ...m, checks: [...m.checks, check] });
  };
  return (
    <section className="studio-milestone" id={fid(...base)} aria-label={title}>
      <div className="studio-subtitle">{title}</div>
      <p className="muted small">
        Les prérequis sont contrôlés automatiquement avant la décision de jalon ; la décision reste celle d’une personne (validé, avec réserves,
        refusé{m.derogable ? ', ou dérogation motivée' : ''}). Sans prérequis, le jalon se franchit par simple décision.
      </p>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>Libellé ({title.toLowerCase()})</label>
          <input
            id={fid(...base, 'label')}
            value={m.label ?? ''}
            maxLength={120}
            placeholder="Facultatif"
            onChange={(e) => {
              const { label: _l, ...rest } = m;
              set(e.target.value ? { ...rest, label: e.target.value } : rest);
            }}
          />
        </div>
        <label className="studio-inline-label studio-check" htmlFor={fid(...base, 'derogable')}>
          <input
            id={fid(...base, 'derogable')}
            type="checkbox"
            checked={!!m.derogable}
            onChange={(e) => {
              const { derogable: _d, ...rest } = m;
              set(e.target.checked ? { ...rest, derogable: true } : rest);
            }}
          />{' '}
          Dérogation permise quand des prérequis ne sont pas remplis (motif obligatoire, tracé)
        </label>
      </div>
      {m.checks.length === 0 && <p className="muted">Aucun prérequis.</p>}
      {m.checks.map((c, j) => (
        <CheckEditor
          key={j}
          def={def}
          phase={phase}
          check={c}
          base={[...base, 'checks', j]}
          n={j + 1}
          onChange={(next) => set({ ...m, checks: m.checks.map((x, k) => (k === j ? next : x)) })}
          onRemove={() => set({ ...m, checks: m.checks.filter((_, k) => k !== j) })}
        />
      ))}
      <div className="studio-card-actions" role="group" aria-label={`Ajouter un prérequis (${title.toLowerCase()})`}>
        <Button size="sm" disabled={def.objectTypes.length === 0} onClick={() => add('all_items')}>
          + Tous les éléments…
        </Button>
        <Button size="sm" disabled={def.objectTypes.length === 0} onClick={() => add('min_items')}>
          + Au moins N éléments…
        </Button>
        <Button size="sm" onClick={() => add('project')}>
          + Fiche du projet…
        </Button>
      </div>
    </section>
  );
}
