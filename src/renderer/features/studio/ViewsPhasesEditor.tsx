/**
 * Édition des vues (UC-08 : genre, types, colonnes) et des phases déclaratives (UC-09 : liste ordonnée).
 * ERG-01 : une liste à gauche, une seule fiche à droite (une vue ; une étape, la clôture, les rôles de projet ou les durées).
 */
import { Fragment, useState, type FormEvent } from 'react';
import { VIEW_KINDS, type FieldDef, type MethodDefinition, type PhaseDef, type ProjectRoleDef, type ViewDef, type ViewKind } from '../../../core/contracts/method';
import { addStep, removeStep, duplicateStepLabelMessage, duplicateStepLabels, move, uniqueKey, withoutUnavailableCards } from '../../../core/studio/editing';
import type { DurationUnit } from '../../../core/contracts/method-v2';
import { moduleColumnsFor } from '../../../core/domain/view-columns';
import { isRollupColumn } from '../../../core/domain/rollups';
import { withoutLostStart } from '../../../core/domain/view-start';
import { Button } from '../../components/ui';
import { plural } from '../../components/text';
import { projectRoleUsed, withClosure, withDeliverableTypes, withExit, withMilestoneDecider } from '../../../core/studio/milestone-editing';
import { MilestoneApprovalControls } from './StepPanel';
import { BUILTIN_COLUMNS, VIEW_KIND_LABELS } from './labels';
import { DeliverableTypesEditor, MilestoneEditor } from './MilestoneEditor';
import { Fold } from './Fold';
import { ViewStartEditor } from './ViewStartEditor';
import { fid, type SettingsPlace } from './paths';
import { boardMode } from '../../../core/domain/board';
import { FREE_BOARD_MESSAGE } from '../../../core/studio/simulation';

function ViewCard({ def, vi, onChange }: { def: MethodDefinition; vi: number; onChange: (def: MethodDefinition) => void }) {
  const view = def.views[vi]!;
  const base = ['views', vi] as const;
  const [column, setColumn] = useState('');
  const setView = (next: ViewDef) => onChange({ ...def, views: def.views.map((v, i) => (i === vi ? next : v)) });
  /** Genre ou types changés : un tri ou un regroupement que la vue ne propose plus est retiré (D-597). */
  const reshape = (next: ViewDef) => setView(withoutLostStart(def, next));
  const available: Record<string, string> = { ...BUILTIN_COLUMNS };
  for (const t of def.objectTypes.filter((x) => view.typeKeys.includes(x.key))) for (const f of t.fields) available[f.key] ??= f.label;
  // Colonnes calculées par un module pour les types de la vue (écarts EC-09, EC-16).
  const computed = moduleColumnsFor(def, view.typeKeys);
  for (const c of computed) available[c.key] = isRollupColumn(c.key) ? `${c.label} (total)` : `${c.label} (calculée par le module)`;
  const columns = view.columns;
  /** Champs « Fichier ou image » des types montrés (D-734). */
  const images = [...new Map(def.objectTypes.filter((t) => view.typeKeys.includes(t.key)).flatMap((t) => t.fields.filter((f) => f.type === 'file').map((f): [string, FieldDef] => [f.key, f]))).values()];
  const addable = Object.keys(available).filter((k) => !(columns ?? []).includes(k));

  return (
    <fieldset className="studio-card" id={fid(...base)}>
      <legend>Vue {view.label || '(sans libellé)'}</legend>
      <div className="studio-card-actions">
        <code className="studio-key">{view.key}</code>
        <Button size="sm" variant="ghost" aria-label={`Monter la vue ${view.label}`} atEdge={vi === 0} onClick={() => onChange({ ...def, views: move(def.views, vi, -1) })}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Descendre la vue ${view.label}`} atEdge={vi === def.views.length - 1} onClick={() => onChange({ ...def, views: move(def.views, vi, 1) })}>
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
              const { columns: _c, imageField: _i, ...rest } = view;
              reshape(kind === 'list' || kind === 'gallery' ? { ...rest, kind, ...(columns ? { columns } : {}) } : { ...rest, kind });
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
                onChange={(e) => reshape({ ...view, typeKeys: e.target.checked ? [...view.typeKeys, t.key] : view.typeKeys.filter((k) => k !== t.key) })}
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
      {view.kind === 'gallery' && (
        <div className="studio-label">
          <label htmlFor={fid(...base, 'imageField')}>Image de chaque fiche</label>
          <select
            id={fid(...base, 'imageField')}
            value={view.imageField ?? ''}
            onChange={(e) => {
              const { imageField: _i, ...rest } = view;
              setView(e.target.value ? { ...rest, imageField: e.target.value } : rest);
            }}
          >
            <option value="">Un champ « Fichier ou image », sinon la couverture ou la première image jointe</option>
            {view.imageField && !images.some((f) => f.key === view.imageField) && <option value={view.imageField}>{view.imageField} (inconnu)</option>}
            {images.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {(view.kind === 'list' || view.kind === 'gallery') && (
        <div className="studio-label" id={fid(...base, 'columns')} role="group" aria-label={`Colonnes de la vue ${view.label}`}>
          <span>Colonnes {columns ? '' : '(par défaut : référence, titre, statut et champs principaux)'}</span>
          {columns && (
            <ol className="studio-list">
              {columns.map((c, i) => (
                <li key={c} className="studio-row">
                  <span className="studio-grow">{available[c] ?? `${c} (inconnue)`}</span>
                  <Button size="sm" variant="ghost" aria-label={`Monter la colonne ${available[c] ?? c}`} atEdge={i === 0} onClick={() => setView({ ...view, columns: move(columns, i, -1) })}>
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Descendre la colonne ${available[c] ?? c}`}
                    atEdge={i === columns.length - 1}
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
      <ViewStartEditor def={def} view={view} base={base} onChange={setView} />
    </fieldset>
  );
}

export function ViewsEditor({ def, onChange, selected = 0, onSelect }: { def: MethodDefinition; onChange: (def: MethodDefinition) => void; selected?: number; onSelect?: (index: number) => void }) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<ViewKind>('list');
  // Hors de l'éditeur (rendu isolé), la liste garde elle-même la vue choisie.
  const [own, setOwn] = useState(selected);
  const select = onSelect ?? setOwn;
  const index = Math.min(onSelect ? selected : own, def.views.length - 1);
  const add = (e: FormEvent) => {
    e.preventDefault();
    const first = def.objectTypes[0];
    if (!label.trim() || !first) return;
    const view: ViewDef = { key: uniqueKey(label, def.views.map((v) => v.key)), label: label.trim(), kind, typeKeys: [first.key] };
    onChange({ ...def, views: [...def.views, view] });
    select(def.views.length);
    setLabel('');
  };
  return (
    <div id="studio-views">
      <p className="muted">Les vues apparaissent comme onglets des projets, dans cet ordre.</p>
      <div className="studio-split">
        <nav className="studio-side" aria-label="Vues de la méthode">
          <ol className="studio-side-list">
            {def.views.map((v, i) => (
              <li key={`${v.key}-${i}`}>
                <button type="button" className={i === index ? 'studio-side-item active' : 'studio-side-item'} aria-current={i === index ? 'true' : undefined} onClick={() => select(i)}>
                  {v.label || '(sans libellé)'} <span className="muted small">{VIEW_KIND_LABELS[v.kind]}</span>
                </button>
              </li>
            ))}
          </ol>
          <form className="studio-side-add" onSubmit={add} aria-label="Ajouter une vue">
            <div className="studio-label">
              <label htmlFor="studio-new-view-label">Libellé de la nouvelle vue</label>
              <input id="studio-new-view-label" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div className="studio-label">
              <label htmlFor="studio-new-view-kind">Genre de la nouvelle vue</label>
              <select id="studio-new-view-kind" value={kind} onChange={(e) => setKind(e.target.value as ViewKind)}>
                {VIEW_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {VIEW_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <Button size="sm" type="submit" disabled={!label.trim() || def.objectTypes.length === 0}>
              Ajouter la vue
            </Button>
          </form>
        </nav>
        {index >= 0 ? (
          <ViewCard
            key={`${def.views[index]!.key}-${index}`}
            def={def}
            vi={index}
            onChange={(next) => {
              // La vue affichée suit la vue déplacée ; après un retrait, la voisine prend sa place.
              const key = def.views[index]!.key;
              const at = next.views.findIndex((v) => v.key === key);
              if (at >= 0 && at !== index) select(at);
              else if (at < 0) select(Math.max(0, Math.min(index, next.views.length - 1)));
              onChange(next);
            }}
          />
        ) : (
          <p className="muted">Aucune vue : ajoutez-en une.</p>
        )}
      </div>
    </div>
  );
}

/**
 * Rôles de projet de la méthode (UC-09, ADR-R7) : déclarés ici, cités comme pilote d'une phase ou décideur d'un jalon,
 * attribués dans chaque projet. Un passage peut leur être réservé (D-631).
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
        Rôles cités par les étapes (pilote) et les jalons (décideur), attribués dans chaque projet à une personne. Ils ne donnent aucun droit, mais un
        jalon peut refuser la décision des autres personnes. Un changement de statut peut être réservé à un rôle, dans l’onglet « Statuts ».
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
              title={usedBy(r.key) ? 'Rôle cité par une étape, un jalon ou un changement de statut : retirez d’abord ces références.' : undefined}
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

type PhasesItem = SettingsPlace['phasesItem'];
const COMMON_ITEMS: { key: Exclude<PhasesItem, { step: string } | null>; label: string }[] = [
  { key: 'closure', label: 'Clôture du projet' },
  { key: 'roles', label: 'Rôles de projet' },
  { key: 'durations', label: 'Durées des étapes' },
];

/**
 * `avoidKeys` : clés d'étape qu'une phase neuve ne reprend jamais (autres versions, ancêtres, étapes retirées, clés citées ; ARB-I-12), les mêmes que pour la frise.
 * `selected` : fiche affichée (une étape par sa clé, la clôture, les rôles de projet ou les durées) ; sans elle, la première étape.
 */
export function PhasesEditor({
  def,
  onChange,
  avoidKeys = [],
  selected = null,
  onSelect,
  onRemove,
}: {
  def: MethodDefinition;
  onChange: (def: MethodDefinition) => void;
  /** Demande de retrait : l'éditeur ouvre la même confirmation que la frise. */
  onRemove?: (key: string) => void;
  avoidKeys?: readonly string[];
  selected?: PhasesItem;
  onSelect?: (item: PhasesItem) => void;
}) {
  const [label, setLabel] = useState('');
  // Hors de l'éditeur (rendu isolé), la liste garde elle-même la fiche choisie.
  const [own, setOwn] = useState<PhasesItem>(selected);
  const select = onSelect ?? setOwn;
  const wanted = onSelect ? selected : own;
  const setPhases = (phases: PhaseDef[]) => onChange({ ...def, phases });
  const roles = def.projectRoles ?? [];
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const next = addStep(def, label, avoidKeys);
    const added = next.phases[next.phases.length - 1];
    onChange(next);
    if (added) select({ step: added.key });
    setLabel('');
  };
  // Fiche affichée : l'étape demandée si elle existe encore, sinon la première étape, sinon les durées (méthode sans étape).
  const wantedStep = wanted !== null && typeof wanted === 'object' ? def.phases.findIndex((x) => x.key === wanted.step) : -1;
  const i = typeof wanted === 'string' ? -1 : wantedStep >= 0 ? wantedStep : def.phases.length > 0 ? 0 : -1;
  const common = typeof wanted === 'string' ? wanted : i < 0 ? 'durations' : null;
  const p = i >= 0 ? def.phases[i] : undefined;
  const expectedCount = p?.deliverableTypes?.length ?? 0;
  // STU-07 : une autre étape porte déjà le nom de l'étape affichée.
  const sameName = [...duplicateStepLabels(def).values()].some((ranks) => ranks.includes(i));
  /** Déplace l'étape affichée : la fiche la suit (elle est désignée par sa clé, plus par son rang). */
  const moveShown = (delta: number) => {
    if (!p) return;
    select({ step: p.key });
    setPhases(move(def.phases, i, delta));
  };
  /** Retire l'étape affichée : la fiche passe à l'étape voisine (la suivante, sinon la précédente). */
  const removeShown = () => {
    if (!p) return;
    if (onRemove) return onRemove(p.key);
    const neighbour = def.phases[i + 1] ?? def.phases[i - 1];
    select(neighbour ? { step: neighbour.key } : null);
    onChange(removeStep(def, p.key).def);
  };
  return (
    <div id="studio-phases">
      <p className="muted">
        Étapes : le déroulement des projets de cette méthode. Chaque projet passe d’une étape à la suivante par une décision de jalon (rubrique
        « Étapes et jalons » du projet) ; les éléments attendus, les prérequis de chaque jalon, l’exception justifiée et le jalon de clôture se règlent ici. La
        durée indicative, facultative, sert seulement à suggérer la date d’un jalon : chaque projet garde sa date libre.
      </p>
      <div className="studio-split">
        <nav className="studio-side" aria-label="Étapes et réglages communs">
          {def.phases.length === 0 && <p className="muted">Aucune étape : la méthode n’impose pas de déroulement.</p>}
          <ol className="studio-side-list studio-phases">
            {def.phases.map((x, j) => (
              <li key={x.key}>
                <button type="button" className={j === i ? 'studio-side-item active' : 'studio-side-item'} aria-current={j === i ? 'true' : undefined} onClick={() => select({ step: x.key })}>
                  <span className="muted small">{j + 1}.</span> {x.label || '(sans nom)'}
                </button>
              </li>
            ))}
          </ol>
          <form className="studio-side-add" onSubmit={add} aria-label="Ajouter une étape">
            <div className="studio-label">
              <label htmlFor="studio-new-phase">Libellé de la nouvelle étape</label>
              <input id="studio-new-phase" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <Button size="sm" type="submit" disabled={!label.trim()}>
              Ajouter l’étape
            </Button>
          </form>
          <ul className="studio-side-list studio-side-common" aria-label="Réglages communs à toutes les étapes">
            {COMMON_ITEMS.map((c) => (
              <li key={c.key}>
                <button type="button" className={c.key === common ? 'studio-side-item active' : 'studio-side-item'} aria-current={c.key === common ? 'true' : undefined} onClick={() => select(c.key)}>
                  {c.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="studio-detail">
          {p && (
            <section key={p.key} id={fid('phases', i)} className="studio-card" aria-label={`Étape ${i + 1} : ${p.label}`}>
              <h3 className="studio-detail-title">
                Étape {i + 1} : {p.label || '(sans nom)'}
              </h3>
            <div className="studio-grid">
              <div className="studio-label">
                <label htmlFor={fid('phases', i, 'label')}>
                  Étape {i + 1}
                </label>
                <input
                  id={fid('phases', i, 'label')}
                  value={p.label}
                  maxLength={120}
                  aria-describedby={sameName ? `${fid('phases', i, 'label')}-same` : undefined}
                  onChange={(e) => setPhases(def.phases.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                />
                {sameName && (
                  <span className="hint studio-hint-warning" id={`${fid('phases', i, 'label')}-same`} role="status" data-same-step-name>
                    {duplicateStepLabelMessage(p.label)}
                  </span>
                )}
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
            <Fold title={`Éléments attendus dans l’étape ${i + 1}`} detail={expectedCount > 0 ? plural(expectedCount, 'type choisi', 'types choisis') : 'aucun type choisi'}>
              <DeliverableTypesEditor def={def} phase={p} index={i} onChange={(keys) => setPhases(def.phases.map((x, j) => (j === i ? withDeliverableTypes(x, keys) : x)))} />
            </Fold>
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
              <Button size="sm" variant="ghost" aria-label={`Monter l’étape ${p.label}`} atEdge={i === 0} onClick={() => moveShown(-1)}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Descendre l’étape ${p.label}`} atEdge={i === def.phases.length - 1} onClick={() => moveShown(1)}>
                ↓
              </Button>
              <Button size="sm" variant="danger" aria-label={`Retirer l’étape ${p.label}`} onClick={removeShown}>
                Retirer
              </Button>
            </div>
            </section>
          )}
          {common === 'closure' && (
            <div className="studio-card" id="studio-closure-card">
              <MilestoneEditor def={def} milestone={def.closure} phase={null} base={['closure']} title="Jalon de clôture du projet" onChange={(closure) => onChange(withClosure(def, closure))} />
            </div>
          )}
          {common === 'roles' && <ProjectRolesEditor def={def} onChange={onChange} />}
          {common === 'durations' && (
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
          )}
        </div>
      </div>
    </div>
  );
}
