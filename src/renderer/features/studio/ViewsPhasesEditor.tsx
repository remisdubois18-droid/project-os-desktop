/**
 * Édition des vues (UC-08 : genre, types, colonnes) et des phases déclaratives (UC-09 : liste ordonnée).
 */
import { Fragment, useState, type FormEvent } from 'react';
import { VIEW_KINDS, type MethodDefinition, type PhaseDef, type ProjectRoleDef, type ViewDef, type ViewKind } from '../../../core/contracts/method';
import { addStep, move, uniqueKey, withoutUnavailableCards } from '../../../core/studio/editing';
import type { DurationUnit } from '../../../core/contracts/method-v2';
import { moduleColumnsFor } from '../../../core/domain/view-columns';
import { Button } from '../../components/ui';
import { projectRoleUsed, withClosure, withDeliverableTypes, withExit, withMilestoneDecider } from '../../../core/studio/milestone-editing';
import { MilestoneApprovalControls } from './StepPanel';
import { BUILTIN_COLUMNS, VIEW_KIND_LABELS } from './labels';
import { DeliverableTypesEditor, MilestoneEditor } from './MilestoneEditor';
import { fid } from './paths';
import { boardMode } from '../../../core/domain/board';
import { FREE_BOARD_MESSAGE } from '../../../core/studio/simulation';

function ViewCard({ def, vi, onChange }: { def: MethodDefinition; vi: number; onChange: (def: MethodDefinition) => void }) {
  const view = def.views[vi]!;
  const base = ['views', vi] as const;
  const [column, setColumn] = useState('');
  const setView = (next: ViewDef) => onChange({ ...def, views: def.views.map((v, i) => (i === vi ? next : v)) });
  const available: Record<string, string> = { ...BUILTIN_COLUMNS };
  for (const t of def.objectTypes.filter((x) => view.typeKeys.includes(x.key))) for (const f of t.fields) available[f.key] ??= f.label;
  // Colonnes calculées par un module pour les types de la vue (écarts EC-09, EC-16).
  const computed = moduleColumnsFor(def, view.typeKeys);
  for (const c of computed) available[c.key] = `${c.label} (calculée par le module)`;
  const columns = view.columns;
  const addable = Object.keys(available).filter((k) => !(columns ?? []).includes(k));

  return (
    <fieldset className="studio-card" id={fid(...base)}>
      <legend>Vue {view.label || '(sans libellé)'}</legend>
      <div className="studio-card-actions">
        <code className="studio-key">{view.key}</code>
        <Button size="sm" variant="ghost" aria-label={`Monter la vue ${view.label}`} disabled={vi === 0} onClick={() => onChange({ ...def, views: move(def.views, vi, -1) })}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Descendre la vue ${view.label}`} disabled={vi === def.views.length - 1} onClick={() => onChange({ ...def, views: move(def.views, vi, 1) })}>
          ↓
        </Button>
        <Button
          size="sm"
          variant="danger"
          aria-label={`Retirer la vue ${view.label}`}
          title={def.dashboard?.cards.some((c) => c.kind === 'view' && c.view === view.key) ? 'Les encarts du tableau de bord qui listent cette vue sont retirés avec elle.' : undefined}
          onClick={() => onChange(withoutUnavailableCards({ ...def, views: def.views.filter((_, i) => i !== vi) }))}
        >
          Retirer
        </Button>
      </div>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>
            Libellé
          </label>
          <input id={fid(...base, 'label')} value={view.label} maxLength={120} onChange={(e) => setView({ ...view, label: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'kind')}>
            Genre de vue
          </label>
          <select
            id={fid(...base, 'kind')}
            value={view.kind}
            onChange={(e) => {
              const kind = e.target.value as ViewKind;
              const { columns: _c, ...rest } = view;
              setView(kind === 'list' ? { ...rest, kind, ...(columns ? { columns } : {}) } : { ...rest, kind });
            }}
          >
            {VIEW_KINDS.map((k) => (
              <option key={k} value={k}>
                {VIEW_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="studio-label" role="group" aria-label={`Types affichés dans la vue ${view.label}`} id={fid(...base, 'typeKeys')}>
        <span>Types affichés</span>
        <div className="checkbox-group">
          {def.objectTypes.map((t) => (
            <label key={t.key} className="checkbox">
              <input
                type="checkbox"
                checked={view.typeKeys.includes(t.key)}
                onChange={(e) => setView({ ...view, typeKeys: e.target.checked ? [...view.typeKeys, t.key] : view.typeKeys.filter((k) => k !== t.key) })}
              />
              {t.pluralLabel}
            </label>
          ))}
        </div>
      </div>
      {view.kind === 'kanban' && boardMode(def, view).mode === 'free' && (
        <p className="banner banner-info" role="note">
          {FREE_BOARD_MESSAGE}
        </p>
      )}
      {view.kind === 'list' && (
        <div className="studio-label" id={fid(...base, 'columns')} role="group" aria-label={`Colonnes de la vue ${view.label}`}>
          <span>Colonnes {columns ? '' : '(par défaut : référence, titre, statut et champs principaux)'}</span>
          {columns && (
            <ol className="studio-list">
              {columns.map((c, i) => (
                <li key={c} className="studio-row">
                  <span className="studio-grow">{available[c] ?? `${c} (inconnue)`}</span>
                  <Button size="sm" variant="ghost" aria-label={`Monter la colonne ${available[c] ?? c}`} disabled={i === 0} onClick={() => setView({ ...view, columns: move(columns, i, -1) })}>
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Descendre la colonne ${available[c] ?? c}`}
                    disabled={i === columns.length - 1}
                    onClick={() => setView({ ...view, columns: move(columns, i, 1) })}
                  >
                    ↓
                  </Button>
                  <Button size="sm" variant="danger" aria-label={`Retirer la colonne ${available[c] ?? c}`} onClick={() => setView({ ...view, columns: columns.filter((x) => x !== c) })}>
                    Retirer
                  </Button>
                </li>
              ))}
            </ol>
          )}
          <div className="studio-row">
            <select aria-label={`Colonne à ajouter à la vue ${view.label}`} value={column} onChange={(e) => setColumn(e.target.value)}>
              <option value="">— colonne —</option>
              {addable.map((k) => (
                <option key={k} value={k} title={computed.find((c) => c.key === k)?.description}>
                  {available[k]}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={!column}
              onClick={() => {
                setView({ ...view, columns: [...(columns ?? ['ref', 'title', 'state']).filter((c) => c !== column), column] });
                setColumn('');
              }}
            >
              Ajouter la colonne
            </Button>
          </div>
        </div>
      )}
    </fieldset>
  );
}

export function ViewsEditor({ def, onChange }: { def: MethodDefinition; onChange: (def: MethodDefinition) => void }) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<ViewKind>('list');
  const add = (e: FormEvent) => {
    e.preventDefault();
    const first = def.objectTypes[0];
    if (!label.trim() || !first) return;
    const view: ViewDef = { key: uniqueKey(label, def.views.map((v) => v.key)), label: label.trim(), kind, typeKeys: [first.key] };
    onChange({ ...def, views: [...def.views, view] });
    setLabel('');
  };
  return (
    <div id="studio-views">
      <p className="muted">Les vues apparaissent comme onglets des projets, dans cet ordre.</p>
      {def.views.map((v, i) => (
        <ViewCard key={`${v.key}-${i}`} def={def} vi={i} onChange={onChange} />
      ))}
      <form className="studio-add" onSubmit={add} aria-label="Ajouter une vue">
        <div className="studio-label">
          <label htmlFor="studio-new-view-label">
            Libellé de la nouvelle vue
          </label>
          <input id="studio-new-view-label" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div className="studio-label">
          <label htmlFor="studio-new-view-kind">
            Genre de la nouvelle vue
          </label>
          <select id="studio-new-view-kind" value={kind} onChange={(e) => setKind(e.target.value as ViewKind)}>
            {VIEW_KINDS.map((k) => (
              <option key={k} value={k}>
                {VIEW_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={!label.trim() || def.objectTypes.length === 0}>
          Ajouter la vue
        </Button>
      </form>
    </div>
  );
}

/**
 * Rôles de projet de la méthode (UC-09, ADR-R7) : déclarés ici, cités comme pilote d'une phase ou décideur d'un jalon,
 * attribués dans chaque projet. Information seulement : aucun droit (les droits sont ceux de l'espace d'équipe).
 */
function ProjectRolesEditor({ def, onChange }: { def: MethodDefinition; onChange: (def: MethodDefinition) => void }) {
  const [label, setLabel] = useState('');
  const roles = def.projectRoles ?? [];
  const setRoles = (next: ProjectRoleDef[]) => {
    const { projectRoles: _r, ...rest } = def;
    onChange(next.length ? { ...rest, projectRoles: next } : rest);
  };
  const usedBy = (key: string) => projectRoleUsed(def, key);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setRoles([...roles, { key: uniqueKey(label, roles.map((r) => r.key)), label: label.trim() }]);
    setLabel('');
  };
  return (
    <section id="studio-project-roles" aria-labelledby="studio-project-roles-title">
      <h3 id="studio-project-roles-title">Rôles de projet</h3>
      <p className="muted small">
        Rôles cités par les étapes (pilote) et les jalons (décideur), attribués dans chaque projet à une personne. Information seulement : ils ne donnent
        ni ne retirent aucun droit.
      </p>
      {roles.length === 0 && <p className="muted">Aucun rôle de projet.</p>}
      <ul className="studio-list">
        {roles.map((r, i) => (
          <li key={r.key} className="studio-row" id={fid('projectRoles', i)}>
            <input aria-label={`Libellé du rôle ${i + 1}`} value={r.label} maxLength={120} onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <code className="studio-key">{r.key}</code>
            <Button
              size="sm"
              variant="danger"
              aria-label={`Retirer le rôle ${r.label}`}
              disabled={usedBy(r.key)}
              title={usedBy(r.key) ? 'Rôle cité par une étape ou un jalon : retirez d’abord ces références.' : undefined}
              onClick={() => setRoles(roles.filter((_, j) => j !== i))}
            >
              Retirer
            </Button>
          </li>
        ))}
      </ul>
      <form className="studio-add" onSubmit={add} aria-label="Ajouter un rôle de projet">
        <div className="studio-label">
          <label htmlFor="studio-new-project-role">Libellé du nouveau rôle de projet</label>
          <input id="studio-new-project-role" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <Button type="submit" disabled={!label.trim()}>
          Ajouter le rôle
        </Button>
      </form>
    </section>
  );
}

/**
 * Pilote (phase) ou décideur (jalon de sortie) : clé de rôle de projet, ou aucune. Décideur : règle unique `withMilestoneDecider`
 * (retirer le décideur retire l'approbation réservée et les délégataires, mandat D-288).
 */
function withPhaseRole(p: PhaseDef, as: 'owner' | 'decider', key: string): PhaseDef {
  if (as === 'owner') {
    const { ownerRole: _o, ...rest } = p;
    return key ? { ...rest, ownerRole: key } : rest;
  }
  return { ...p, exit: withMilestoneDecider(p.exit ?? { checks: [] }, key || null) };
}

/** SM-33 (D-145) : unité des durées d'étape d'une méthode ; absente de la définition, « jours du calendrier ». */
type WithUnit = MethodDefinition & { durationUnit?: DurationUnit };
const unitOf = (def: MethodDefinition): DurationUnit => ((def as WithUnit).durationUnit === 'work' ? 'work' : 'calendar');

/** Choix de l'unité des durées : « jours de travail » l'écrit, « jours du calendrier » le retire (c'est l'état d'une méthode sans réglage). Le reste est identique. */
export function withDurationUnit(def: MethodDefinition, unit: DurationUnit): MethodDefinition {
  const { durationUnit: _u, ...rest } = def as WithUnit;
  return (unit === 'work' ? { ...rest, durationUnit: 'work' } : rest) as MethodDefinition;
}

/** `avoidKeys` : clés d'étape qu'une phase neuve ne reprend jamais (autres versions, ancêtres, étapes retirées, clés citées ; ARB-I-12), les mêmes que pour la frise. */
export function PhasesEditor({ def, onChange, avoidKeys = [] }: { def: MethodDefinition; onChange: (def: MethodDefinition) => void; avoidKeys?: readonly string[] }) {
  const [label, setLabel] = useState('');
  const setPhases = (phases: PhaseDef[]) => onChange({ ...def, phases });
  const roles = def.projectRoles ?? [];
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onChange(addStep(def, label, avoidKeys));
    setLabel('');
  };
  return (
    <div id="studio-phases">
      <div className="banner banner-info">
        Étapes : le déroulement des projets de cette méthode. Chaque projet passe d’une étape à la suivante par une décision de jalon (onglet
        « Étapes » du projet) ; les éléments attendus, les prérequis de chaque jalon, l’exception justifiée et le jalon de clôture se règlent ici. La
        durée indicative, facultative, sert seulement à suggérer la date d’un jalon : chaque projet garde sa date libre.
      </div>
      <div className="studio-label">
        <label htmlFor="studio-duration-unit">Les durées des étapes se comptent en</label>
        <select id="studio-duration-unit" value={unitOf(def)} onChange={(e) => onChange(withDurationUnit(def, e.target.value === 'work' ? 'work' : 'calendar'))}>
          <option value="calendar">jours du calendrier</option>
          <option value="work">jours de travail</option>
        </select>
        <span className="hint">
          En jours de travail, la date proposée suit le calendrier de la personne nommée pour l’étape, sinon celui de l’équipe. La date n’est jamais imposée ni
          déplacée. Les versions déjà publiées gardent leur façon de compter.
        </span>
      </div>
      {def.phases.length === 0 && <p className="muted">Aucune étape : la méthode n’impose pas de déroulement.</p>}
      <ol className="studio-phases">
        {def.phases.map((p, i) => (
          <li key={p.key} id={fid('phases', i)} className="studio-card">
            <div className="studio-grid">
              <div className="studio-label">
                <label htmlFor={fid('phases', i, 'label')}>
                  Étape {i + 1}
                </label>
                <input id={fid('phases', i, 'label')} value={p.label} maxLength={120} onChange={(e) => setPhases(def.phases.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              </div>
              <div className="studio-label">
                <label htmlFor={fid('phases', i, 'description')}>
                  Description de l’étape {i + 1}
                </label>
                <input
                  id={fid('phases', i, 'description')}
                  value={p.description ?? ''}
                  maxLength={2000}
                  onChange={(e) =>
                    setPhases(
                      def.phases.map((x, j) => {
                        if (j !== i) return x;
                        const { description: _d, ...rest } = x;
                        return e.target.value ? { ...rest, description: e.target.value } : rest;
                      }),
                    )
                  }
                />
              </div>
              <div className="studio-label">
                <label htmlFor={fid('phases', i, 'suggestedDurationDays')}>
                  Durée indicative de l’étape {i + 1} ({unitOf(def) === 'work' ? 'jours de travail' : 'jours'}, facultatif)
                </label>
                <input
                  id={fid('phases', i, 'suggestedDurationDays')}
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  value={p.suggestedDurationDays ?? ''}
                  onChange={(e) =>
                    setPhases(
                      def.phases.map((x, j) => {
                        if (j !== i) return x;
                        const { suggestedDurationDays: _s, ...rest } = x;
                        // Valeur saisie telle quelle (même invalide) : la validation de la méthode l'explique.
                        return e.target.value === '' ? rest : { ...rest, suggestedDurationDays: Number(e.target.value) };
                      }),
                    )
                  }
                />
                <span className="hint">Sert à suggérer la date du jalon de sortie ; jamais imposée.</span>
              </div>
              {roles.length > 0 &&
                (['owner', 'decider'] as const).map((as) => (
                  <Fragment key={as}>
                    <div className="studio-label">
                      <label htmlFor={as === 'owner' ? fid('phases', i, 'ownerRole') : fid('phases', i, 'exit', 'deciderRole')}>
                        {as === 'owner' ? `Rôle pilote de l’étape ${i + 1}` : `Rôle décideur du jalon de l’étape ${i + 1}`}
                      </label>
                      <select
                        // Identifiant au chemin du contrat (`phases[i].exit.deciderRole`) : une erreur de validation y mène.
                        id={as === 'owner' ? fid('phases', i, 'ownerRole') : fid('phases', i, 'exit', 'deciderRole')}
                        value={(as === 'owner' ? p.ownerRole : p.exit?.deciderRole) ?? ''}
                        onChange={(e) => setPhases(def.phases.map((x, j) => (j === i ? withPhaseRole(x, as, e.target.value) : x)))}
                      >
                        <option value="">— Aucun —</option>
                        {roles.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {as === 'decider' && (
                      <MilestoneApprovalControls def={def} milestone={p.exit} target={{ kind: 'exit', phaseKey: p.key }} base={['phases', i, 'exit']} name={`du jalon de l’étape ${i + 1}`} onChange={onChange} />
                    )}
                  </Fragment>
                ))}
            </div>
            <DeliverableTypesEditor def={def} phase={p} index={i} onChange={(keys) => setPhases(def.phases.map((x, j) => (j === i ? withDeliverableTypes(x, keys) : x)))} />
            <MilestoneEditor
              def={def}
              milestone={p.exit}
              phase={p}
              base={['phases', i, 'exit']}
              title={`Jalon de sortie de l’étape ${i + 1}`}
              onChange={(exit) => setPhases(def.phases.map((x, j) => (j === i ? withExit(x, exit) : x)))}
            />
            <div className="studio-card-actions">
              <code className="studio-key">{p.key}</code>
              <Button size="sm" variant="ghost" aria-label={`Monter l’étape ${p.label}`} disabled={i === 0} onClick={() => setPhases(move(def.phases, i, -1))}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Descendre l’étape ${p.label}`} disabled={i === def.phases.length - 1} onClick={() => setPhases(move(def.phases, i, 1))}>
                ↓
              </Button>
              <Button size="sm" variant="danger" aria-label={`Retirer l’étape ${p.label}`} onClick={() => setPhases(def.phases.filter((_, j) => j !== i))}>
                Retirer
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <form className="studio-add" onSubmit={add} aria-label="Ajouter une étape">
        <div className="studio-label">
          <label htmlFor="studio-new-phase">
            Libellé de la nouvelle étape
          </label>
          <input id="studio-new-phase" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <Button type="submit" disabled={!label.trim()}>
          Ajouter l’étape
        </Button>
      </form>
      <div className="studio-card" id="studio-closure-card">
        <MilestoneEditor def={def} milestone={def.closure} phase={null} base={['closure']} title="Jalon de clôture du projet" onChange={(closure) => onChange(withClosure(def, closure))} />
      </div>
      <ProjectRolesEditor def={def} onChange={onChange} />
    </div>
  );
}
