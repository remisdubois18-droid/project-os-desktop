/**
 * Champs du document demandés à la génération (UC-25, B2). Bloc à props simples : l'état des valeurs et l'appel de
 * `documents.generate` restent à `GenerateDialog.tsx` (la reprise des données, B3, doit pouvoir préremplir les valeurs).
 * La validation est celle du noyau (`generation-fields.ts`) ; ici, présentation seulement.
 */
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import type { FormSectionView } from '../../../core/domain/method-model';
import type { GenerationFieldGroups } from '../../../core/documents/generation-fields';
import { FieldInput, type ReferenceOption } from '../../components/FieldInput';
import { FormField } from '../../components/ui';
import { useShownFields } from '../../components/use-shown-fields';
import { FormSections } from '../projects/FormSections';
import { MOTS } from './mots-modeles';
import { isWideField } from '../../../core/domain/fields';

/** Section repliée des champs que ni la méthode (obligatoire) ni le modèle n'exigent. */
export const OTHER_FIELDS_LABEL = MOTS.autresInformations;

/** Réponse d'un oui/non obligatoire : « Non » est une valeur (`false`), jamais une absence. */
export const yesNoValue = (answer: 'oui' | 'non'): boolean => answer === 'oui';

/** Oui/non obligatoire sans valeur par défaut : deux choix explicites, aucun présélectionné. */
const asksYesNo = (def: FieldDef): boolean => def.type === 'boolean' && def.required === true && def.defaultValue === undefined;

/** Phrase de résumé d'un refus : quels champs sont à corriger. */
export function refusalSummary(defs: readonly FieldDef[], errors: Record<string, string>): string {
  const labels = defs.filter((d) => d.key in errors).map((d) => d.label);
  return MOTS.resumeRefus(labels.length, labels);
}

/** Donne le focus au premier champ fautif (dans l'ordre d'affichage) ; rend sa clé. */
export function focusFirstFault(root: ParentNode, idPrefix: string, ordered: readonly FieldDef[], errors: Record<string, string>): string | null {
  const first = ordered.find((d) => d.key in errors);
  if (!first) return null;
  const el = root.querySelector<HTMLElement>(`[id="${idPrefix}-${first.key}"]`);
  const target = el && el.matches('input, select, textarea') ? el : el?.querySelector<HTMLElement>('input, select, textarea');
  target?.focus();
  return first.key;
}

export function GenerationFields({
  groups,
  values,
  errors,
  onChange,
  referenceOptions,
  idPrefix,
  notes,
}: {
  groups: GenerationFieldGroups;
  values: FieldValues;
  errors: Record<string, string>;
  onChange: (key: string, value: FieldValue) => void;
  referenceOptions: (refType: string | undefined) => ReferenceOption[];
  idPrefix: string;
  /** Note par clé de champ (B3 : « Repris du document N-1 », « Manque… »). Un champ annoté ouvre la section repliée qui le porte. */
  notes?: Record<string, string> | undefined;
}) {
  const shown = useShownFields([...groups.main, ...groups.others], values, {}, idPrefix);
  const of = (group: readonly FieldDef[]) => shown.filter((f) => group.some((g) => g.key === f.key));
  const others = of(groups.others);
  const sections: FormSectionView[] = [
    { key: 'main', label: null, description: null, collapsed: false, fields: of(groups.main) },
    ...(others.length ? [{ key: 'others', label: OTHER_FIELDS_LABEL, description: null, collapsed: true, fields: others }] : []),
  ];
  return (
    <FormSections
      sections={sections}
      hasError={(f) => f.key in errors || (notes !== undefined && f.key in notes)}
      renderField={(f) => {
        const id = `${idPrefix}-${f.key}`;
        return (
          <div key={f.key} className={isWideField(f) ? 'span-2' : ''} data-generation-field={f.key}>
            <FormField label={f.label} htmlFor={id} required={f.required} hint={f.description} error={errors[f.key]}>
              {asksYesNo(f) ? (
                <div id={id} role="radiogroup" className="documents-yesno" aria-required="true">
                  {(['oui', 'non'] as const).map((answer) => (
                    <label key={answer} className="checkbox">
                      <input
                        type="radio"
                        name={`${idPrefix}-${f.key}-answer`}
                        checked={values[f.key] === yesNoValue(answer)}
                        onChange={() => onChange(f.key, yesNoValue(answer))}
                      />
                      {answer === 'oui' ? 'Oui' : 'Non'}
                    </label>
                  ))}
                </div>
              ) : (
                <FieldInput def={f} id={id} value={values[f.key]} siblings={values} onChange={(v) => onChange(f.key, v)} referenceOptions={referenceOptions(f.refType)} />
              )}
            </FormField>
            {notes?.[f.key] && (
              <p className="small muted reuse-note" data-generation-note={f.key}>
                {notes[f.key]}
              </p>
            )}
          </div>
        );
      }}
    />
  );
}
