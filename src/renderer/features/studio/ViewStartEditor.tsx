/** Départ d'une vue (D-597) : ce qu'elle montre, son tri, son regroupement. La personne garde la main dans chaque projet. */
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { startGroups, startSorts, viewFields, viewStates } from '../../../core/domain/view-start';
import { viewColumn } from '../../../core/domain/view-table';
import { defaultRowFor, fromBuilder } from '../../../core/studio/condition-builder';
import { ConditionsEditor } from './ConditionsEditor';
import { conditionList, conditionOf } from './FieldRulesEditor';
import { fid } from './paths';

/** Pose ou retire un réglage : un réglage vide n'est jamais écrit dans la méthode. */
function withStart<K extends 'showWhen' | 'sort' | 'groupBy' | 'hideClosed'>(view: ViewDef, key: K, value: ViewDef[K] | undefined): ViewDef {
  const { [key]: _old, ...rest } = view;
  return (value === undefined ? rest : { ...rest, [key]: value }) as ViewDef;
}

export function ViewStartEditor({ def, view, base, onChange }: { def: MethodDefinition; view: ViewDef; base: readonly (string | number)[]; onChange: (view: ViewDef) => void }) {
  const id = (s: string) => fid(...base, s);
  const fields = viewFields(def, view);
  const states = viewStates(def, view);
  const sorts = startSorts(def, view);
  const groups = startGroups(def, view);
  const { sort } = view;
  const first = fields[0];
  return (
    <div className="studio-view-start" role="group" aria-label={`À l’ouverture de la vue ${view.label}`}>
      <div className="studio-subtitle">À l’ouverture</div>
      <p className="muted small">Un point de départ : dans son projet, chacun peut tout montrer, trier et regrouper autrement.</p>
      {(sorts.length > 0 || groups.length > 0) && (
        <div className="studio-grid">
          {sorts.length > 0 && (
            <>
              <div className="studio-label">
                <label htmlFor={id('sort')}>Trier par</label>
                <select id={id('sort')} value={sort?.key ?? ''} onChange={(e) => onChange(withStart(view, 'sort', e.target.value ? { key: e.target.value, dir: sort?.dir ?? 'asc' } : undefined))}>
                  <option value="">Référence, du plus ancien au plus récent</option>
                  {sort && !sorts.includes(sort.key) && <option value={sort.key}>{sort.key} (inconnue)</option>}
                  {sorts.map((k) => (
                    <option key={k} value={k}>
                      {viewColumn(def, view, k).label}
                    </option>
                  ))}
                </select>
              </div>
              {sort && (
                <div className="studio-label">
                  <label htmlFor={id('sort-dir')}>Ordre</label>
                  <select id={id('sort-dir')} value={sort.dir} onChange={(e) => onChange(withStart(view, 'sort', { key: sort.key, dir: e.target.value === 'desc' ? 'desc' : 'asc' }))}>
                    <option value="asc">Croissant</option>
                    <option value="desc">Décroissant</option>
                  </select>
                </div>
              )}
            </>
          )}
          {groups.length > 0 && (
            <div className="studio-label">
              <label htmlFor={id('groupBy')}>{view.kind === 'kanban' ? 'Lignes du tableau' : 'Regrouper par'}</label>
              <select id={id('groupBy')} value={view.groupBy ?? ''} onChange={(e) => onChange(withStart(view, 'groupBy', e.target.value || undefined))}>
                <option value="">{view.kind === 'kanban' ? 'Aucune' : 'Aucun regroupement'}</option>
                {view.groupBy && !groups.some((g) => g.key === view.groupBy) && <option value={view.groupBy}>{view.groupBy} (inconnu)</option>}
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      {view.kind === 'list' && states.length > 0 && (
        <label className="checkbox">
          <input type="checkbox" id={id('hideClosed')} checked={view.hideClosed === true} onChange={(e) => onChange(withStart(view, 'hideClosed', e.target.checked ? true : undefined))} />
          Masquer les éléments terminés ou annulés
        </label>
      )}
      <div className="studio-when">
        <label className="checkbox">
          <input
            type="checkbox"
            id={id('showWhen-on')}
            checked={view.showWhen !== undefined}
            onChange={(e) => onChange(withStart(view, 'showWhen', e.target.checked ? conditionOf(fromBuilder({ combinator: 'and', rows: [defaultRowFor(first?.key ?? 'title', first, 'filled')] })) : undefined))}
          />
          Montrer seulement certains éléments
        </label>
        {view.showWhen && (
          <>
            <p className="muted small">La vue dit combien d’éléments elle cache. Rien n’est supprimé.</p>
            <ConditionsEditor conditions={conditionList(view.showWhen)} fields={fields} states={states} withState={states.length > 0} withMessage={false} emptyText="" idBase={[...base, 'showWhen']} onChange={(list) => onChange(withStart(view, 'showWhen', conditionOf(list)))} />
          </>
        )}
      </div>
    </div>
  );
}
