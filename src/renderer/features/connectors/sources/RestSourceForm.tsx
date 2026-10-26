/**
 * Sous-formulaire d'une source REST (fiche `connecteurs-familles` §3.2, CF1a, point 11), piloté par le descripteur :
 * libellé du descripteur, paramètres et filtres avec leur motif (affiché et porté par l'attribut `pattern`).
 * `RestSourceFormView` est une vue sans effet (rendu statique possible) ; `RestSourceForm` la rend avec les seuls
 * descripteurs **offerts** par le catalogue chargé (`restDescriptorsOffered` : entrée activable de même identifiant et de
 * même version). En CF1a, aucun descripteur n'est offert : rien n'est rendu. Ce n'est pas une protection : la règle
 * d'usage du service refuse toute source non traitée.
 */
import { useEffect } from 'react';
import type { RestSourceDescriptor } from '../../../../core/connectors/descriptor';
import type { SourceFormProps, SourceValues } from './registry';
import { restDescriptorsOffered } from './source-choice';

export interface RestSourceFormViewProps extends Omit<SourceFormProps, 'catalog'> {
  descriptors: readonly RestSourceDescriptor[];
}

export function RestSourceFormView({ descriptors, value, onChange, idBase }: RestSourceFormViewProps) {
  const chosen = descriptors.find((d) => d.id === value?.descriptor) ?? descriptors[0];
  const current: SourceValues | null = chosen ? (value && value.descriptor === chosen.id ? value : { descriptor: chosen.id, version: chosen.version, params: {} }) : null;
  // Sans paramètre obligatoire, la personne ne touche aucun champ : la valeur initiale part dès que le descripteur est choisi
  // (une seule fois : ensuite `value` porte ce descripteur et l'effet ne ré-émet rien).
  const needsInitial = !!chosen && !(value && value.descriptor === chosen.id);
  useEffect(() => {
    if (current && needsInitial) onChange(current);
  }, [chosen?.id, needsInitial]);
  if (!chosen || !current) return null;
  const set = (part: 'params' | 'filters', key: string, v: string) => onChange({ ...current, version: chosen.version, [part]: { ...(current[part] ?? {}), [key]: v } });
  return (
    <fieldset className="connectors-fieldset">
      <legend>Depuis un outil : {chosen.label}</legend>
      {descriptors.length > 1 && (
        <label htmlFor={`${idBase}-descriptor`}>
          Connecteur
          <select id={`${idBase}-descriptor`} value={chosen.id} onChange={(e) => {
            const d = descriptors.find((x) => x.id === e.target.value);
            if (d) onChange({ descriptor: d.id, version: d.version, params: {} });
          }}>
            {descriptors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {chosen.resource.params.map((p) => (
        <label key={`p-${p.key}`} htmlFor={`${idBase}-p-${p.key}`}>
          {p.label}
          <input id={`${idBase}-p-${p.key}`} required pattern={p.pattern} value={current.params[p.key] ?? ''} onChange={(e) => set('params', p.key, e.target.value)} />
          <span className="hint">Forme attendue : {p.pattern}</span>
        </label>
      ))}
      {(chosen.resource.filters ?? []).map((f) => (
        <label key={`f-${f.key}`} htmlFor={`${idBase}-f-${f.key}`}>
          {f.label} (filtre facultatif)
          <input id={`${idBase}-f-${f.key}`} pattern={f.pattern} value={current.filters?.[f.key] ?? ''} onChange={(e) => set('filters', f.key, e.target.value)} />
          <span className="hint">Forme attendue : {f.pattern}</span>
        </label>
      ))}
      <p className="hint">Lecture seule : rien n’est jamais écrit dans l’outil. {chosen.tokenHint}</p>
    </fieldset>
  );
}

export function RestSourceForm(props: SourceFormProps) {
  return <RestSourceFormView descriptors={restDescriptorsOffered(props.catalog)} value={props.value} onChange={props.onChange} idBase={props.idBase} />;
}
