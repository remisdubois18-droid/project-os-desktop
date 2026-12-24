/**
 * Critères de « Rechercher ou demander » (D-600) : quatre listes sous le champ (type, statut, responsable, date), le reste sous « Plus de
 * critères ». Un critère posé se voit : sa liste est colorée, et « Tout effacer » les retire tous.
 */
import type { SearchChoices, SearchPerson } from '../../../core/domain/saved-searches';
import { SEARCH_DUES, SEARCH_STATUSES } from '../../../core/domain/search-filters';
import type { PersonChoice } from '../../components/people-context';
import { ANYONE, ANY_DUE, ANY_STATUS, ANY_TYPE, CLEAR_CRITERIA, CRITERIA_LABEL, DUE_LABEL, ME_LABEL, NOBODY_LABEL, STATUS_LABEL } from './search-messages';
import { hasChoices } from './use-search';

const NO_CHOICES: SearchChoices = { type: undefined, status: undefined, person: undefined, due: undefined, without: undefined, projectId: undefined };

/** Valeur d'une option : `me`, `none` ou `=nom` (une personne peut s'appeler « me »). */
const personValue = (p: SearchPerson | undefined): string => (!p ? '' : p.kind === 'named' ? `=${p.name}` : p.kind);
function personOf(value: string): SearchPerson | undefined {
  if (value === 'me' || value === 'none') return { kind: value };
  return value.startsWith('=') ? { kind: 'named', name: value.slice(1) } : undefined;
}

function Choice({ label, value, any, options, onChange }: { label: string; value: string; any: string; options: readonly { value: string; label: string }[]; onChange(value: string): void }) {
  // Valeur gardée dans une recherche enregistrée mais absente de la liste du jour : elle reste montrée.
  const known = value === '' || options.some((o) => o.value === value);
  return (
    <select className={value === '' ? 'search-choice' : 'search-choice is-set'} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{any}</option>
      {!known && <option value={value}>{value.replace(/^=/, '')}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function SearchCriteriaBar({ choices, types, people, onChange }: { choices: SearchChoices; types: readonly string[]; people: readonly PersonChoice[]; onChange(patch: SearchChoices): void }) {
  const me = people.find((p) => p.self);
  return (
    <div className="search-criteria" role="group" aria-label={CRITERIA_LABEL}>
      <Choice label="Type" any={ANY_TYPE} value={choices.type ?? ''} options={types.map((t) => ({ value: t, label: t }))} onChange={(v) => onChange({ type: v || undefined })} />
      <Choice label="Statut" any={ANY_STATUS} value={choices.status ?? ''} options={SEARCH_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} onChange={(v) => onChange({ status: SEARCH_STATUSES.find((s) => s === v) })} />
      <Choice
        label="Responsable"
        any={ANYONE}
        value={personValue(choices.person)}
        options={[...(me ? [{ value: 'me', label: `${ME_LABEL} (${me.name})` }] : []), { value: 'none', label: NOBODY_LABEL }, ...people.filter((p) => !p.self).map((p) => ({ value: `=${p.name}`, label: p.name }))]}
        onChange={(v) => onChange({ person: personOf(v) })}
      />
      <Choice label="Échéance" any={ANY_DUE} value={choices.due ?? ''} options={SEARCH_DUES.map((d) => ({ value: d, label: DUE_LABEL[d] }))} onChange={(v) => onChange({ due: SEARCH_DUES.find((d) => d === v) })} />
      {(hasChoices(choices) || choices.projectId) && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(NO_CHOICES)}>
          {CLEAR_CRITERIA}
        </button>
      )}
    </div>
  );
}
