/**
 * Champs demandés à un changement de statut (D-596), communs à la fiche et au tableau Kanban : la liste vient de la partie locale
 * (`TransitionOption.ask`), la saisie se fait avec les champs habituels, et les réponses partent avec le passage, dans la même écriture.
 */
import { useState } from 'react';
import type { FieldValue, FieldValues, Item, TransitionOption } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { changeField } from '../../../core/domain/field-rules';
import { isEmpty } from '../../../core/domain/fields';
import { FieldInput, type ReferenceOption } from '../../components/FieldInput';
import { FormField } from '../../components/ui';

export interface TransitionAnswers {
  /** Valeurs de l'élément, réponses comprises. */
  values: FieldValues;
  set: (key: string, value: FieldValue) => void;
  /** Il manque une réponse exigée. */
  incomplete: boolean;
  /** Réponses à envoyer : les champs demandés qui ont changé ; `undefined` s'il n'y en a aucun. */
  fields: FieldValues | undefined;
}

export function useTransitionAnswers(type: ObjectTypeDef | undefined, item: Pick<Item, 'fields'> | null | undefined, option: TransitionOption | null | undefined): TransitionAnswers {
  const [typed, setTyped] = useState<FieldValues | null>(null);
  const base = item?.fields ?? {};
  const values = typed ?? base;
  const asks = option?.ask ?? [];
  const changed = asks.filter((a) => JSON.stringify(values[a.field] ?? null) !== JSON.stringify(base[a.field] ?? null));
  return {
    values,
    set: (key, value) => setTyped(changeField(type?.fields ?? [], values, key, value)),
    incomplete: asks.some((a) => a.required && isEmpty(values[a.field])),
    fields: changed.length ? Object.fromEntries(changed.map((a) => [a.field, values[a.field] ?? null])) : undefined,
  };
}

export function TransitionAskFields({
  type,
  option,
  answers,
  idPrefix,
  referenceOptions,
}: {
  type: ObjectTypeDef;
  option: TransitionOption;
  answers: TransitionAnswers;
  idPrefix: string;
  referenceOptions: (refType: string | undefined) => ReferenceOption[];
}) {
  return (
    <>
      {(option.ask ?? []).map((a) => {
        const f = type.fields.find((x) => x.key === a.field);
        if (!f) return null;
        const id = `${idPrefix}-${f.key}`;
        return (
          <FormField key={f.key} label={f.label} htmlFor={id} required={a.required} hint={f.description}>
            <FieldInput def={{ ...f, required: a.required }} id={id} value={answers.values[f.key]} siblings={answers.values} onChange={(v) => answers.set(f.key, v)} referenceOptions={referenceOptions(f.refType)} />
          </FormField>
        );
      })}
    </>
  );
}
