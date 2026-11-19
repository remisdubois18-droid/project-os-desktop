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
import { FormField } from '../../../components/ui';

export interface RestSourceFormViewProps extends Omit<SourceFormProps, 'catalog'> {
  descriptors: readonly RestSourceDescriptor[];
}

const CLASS_WORDS: [string, string][] = [['_', 'tiret bas'], ['.', 'point'], [' ', 'espace'], [',', 'virgule'], ['-', 'tiret']];

/**
 * Phrase pour un motif simple « un ensemble de caractères, répété » (`[A-Za-z0-9_\-]*`) ; rien pour tout autre motif :
 * une expression régulière brute ne se montre jamais. Le motif reste porté par l'attribut `pattern` du champ.
 */
function patternHint(pattern: string): string | undefined {
  const m = /^\^?\[((?:\\.|[^\]\\])+)\][+*]?\$?$/.exec(pattern);
  if (!m) return undefined;
  const chars = new Set<string>();
  let lower = false, upper = false, digit = false, accent = false;
  const body = m[1]!;
  for (let i = 0; i < body.length; i++) {
    const range = /^(.)-(.)/.exec(body.slice(i, i + 3));
    if (range && body[i] !== '\\') {
      const r = range[1]! + range[2]!;
      if (r === 'az') lower = true;
      else if (r === 'AZ') upper = true;
      else if (r === '09') digit = true;
      else if (r === 'À' + 'ÿ') accent = true;
      else return undefined;
      i += 2;
      continue;
    }
    const c = body[i] === '\\' ? body[++i]! : body[i]!;
    if (!CLASS_WORDS.some(([k]) => k === c)) return undefined;
    chars.add(c);
  }
  const parts = [
    ...(lower && upper ? [accent ? 'lettres (accents admis)' : 'lettres'] : lower ? ['lettres minuscules'] : upper ? ['lettres majuscules'] : accent ? ['lettres accentuées'] : []),
    ...(digit ? ['chiffres'] : []),
    ...CLASS_WORDS.filter(([k]) => chars.has(k)).map(([, w]) => w),
  ];
  if (parts.length === 0) return undefined;
  return `Caractères admis : ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0]}.`;
}

/**
 * Valeurs réduites à ce que **déclare** le descripteur courant, à sa version (CONN-JT2, relance 1, D-JT2-3) : un paramètre
 * ou un filtre rangé par une version antérieure et que le descripteur ne déclare plus n'est jamais renvoyé (le service le
 * refuserait : « Filtre … inconnu de ce connecteur »). Les valeurs déclarées sont gardées telles quelles.
 */
export function declaredValues(d: RestSourceDescriptor, v: SourceValues): SourceValues {
  const keep = (declared: readonly { key: string }[], rec: Record<string, string> | undefined) =>
    Object.fromEntries(declared.flatMap((x) => (rec && Object.hasOwn(rec, x.key) ? [[x.key, rec[x.key]!] as const] : [])));
  const filters = keep(d.resource.filters ?? [], v.filters);
  return { descriptor: d.id, version: d.version, params: keep(d.resource.params, v.params), ...(Object.keys(filters).length > 0 ? { filters } : {}) };
}

const keyCount = (v: SourceValues) => Object.keys(v.params).length + Object.keys(v.filters ?? {}).length;

export function RestSourceFormView({ descriptors, value, onChange, idBase }: RestSourceFormViewProps) {
  const chosen = descriptors.find((d) => d.id === value?.descriptor) ?? descriptors[0];
  const stored = chosen && value && value.descriptor === chosen.id ? value : null;
  const current: SourceValues | null = chosen ? (stored ? declaredValues(chosen, stored) : { descriptor: chosen.id, version: chosen.version, params: {} }) : null;
  // Sans paramètre obligatoire, la personne ne touche aucun champ : la valeur initiale part dès que le descripteur est choisi
  // (une seule fois : ensuite `value` porte ce descripteur et l'effet ne ré-émet rien). De même, une valeur réglée dans une
  // version antérieure du descripteur (autre version, ou clé qu'il ne déclare plus) est rendue réduite et à la version
  // courante dès l'ouverture : « Le connecteur a changé » se règle par Modifier, en saisissant ce que le descripteur demande.
  const needsInitial = !!chosen && (!stored || stored.version !== chosen.version || keyCount(stored) !== keyCount(current!));
  useEffect(() => {
    if (current && needsInitial) onChange(current);
  }, [chosen?.id, needsInitial]);
  if (!chosen || !current) return null;
  const set = (part: 'params' | 'filters', key: string, v: string) => onChange({ ...current, [part]: { ...(current[part] ?? {}), [key]: v } });
  return (
    <fieldset className="connectors-fieldset">
      <legend>Depuis un outil : {chosen.label}</legend>
      {descriptors.length > 1 && (
        <FormField label="Connecteur" htmlFor={`${idBase}-descriptor`}>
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
        </FormField>
      )}
      {chosen.resource.params.map((p) => (
        <FormField key={`p-${p.key}`} label={p.label} htmlFor={`${idBase}-p-${p.key}`} required hint={patternHint(p.pattern)}>
          <input id={`${idBase}-p-${p.key}`} required pattern={p.pattern} value={current.params[p.key] ?? ''} onChange={(e) => set('params', p.key, e.target.value)} />
        </FormField>
      ))}
      {(chosen.resource.filters ?? []).map((f) => (
        <FormField key={`f-${f.key}`} label={`${f.label} (filtre facultatif)`} htmlFor={`${idBase}-f-${f.key}`} hint={patternHint(f.pattern)}>
          <input id={`${idBase}-f-${f.key}`} pattern={f.pattern} value={current.filters?.[f.key] ?? ''} onChange={(e) => set('filters', f.key, e.target.value)} />
        </FormField>
      ))}
      <p className="hint">Lecture seule : rien n’est jamais écrit dans l’outil. {chosen.tokenHint}</p>
    </fieldset>
  );
}

export function RestSourceForm(props: SourceFormProps) {
  return <RestSourceFormView descriptors={restDescriptorsOffered(props.catalog)} value={props.value} onChange={props.onChange} idBase={props.idBase} />;
}
