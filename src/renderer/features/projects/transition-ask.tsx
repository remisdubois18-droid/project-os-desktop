/**
 * Champs demandés à un changement de statut (D-596), communs à la fiche et au tableau Kanban : la liste vient de la partie locale
 * (`TransitionOption.ask`), la saisie se fait avec les champs habituels, et les réponses partent avec le passage, dans la même écriture.
 */
import { useState } from 'react';
import type { FieldValue, FieldValues, Item, TransitionOption } from '../../../core/contracts/entities';
import type { ObjectTypeDef, WorkflowDef } from '../../../core/contracts/method';
import { changeField } from '../../../core/domain/field-rules';
import { isEmpty } from '../../../core/domain/fields';
import { asksWithAnswers } from '../../../core/domain/workflow';
import { FieldInput, type ReferenceOption } from '../../components/FieldInput';
import { FileOwnerContext } from '../../components/FilesInput';
import { FormField } from '../../components/ui';
import { YesNoInput } from '../../components/YesNoInput';

export interface TransitionAnswers {
  /** Valeurs de l'élément, réponses comprises. */
  values: FieldValues;
  set: (key: string, value: FieldValue) => void;
  /** Champs demandés à cet instant. */
  asks: NonNullable<TransitionOption['ask']>;
  /** Il manque une réponse exigée. */
  incomplete: boolean;
  /** Champs exigés encore vides, par leur nom. */
  missing: string[];
  /** Élément qui change de statut : un fichier demandé lui est joint (D-731). */
  itemId: string | null;
  /** À savoir avant de confirmer (D-864). */
  warning?: string | undefined;
  /** Réponses à envoyer : les champs demandés qui ont changé ; `undefined` s'il n'y en a aucun. */
  fields: FieldValues | undefined;
}

export function useTransitionAnswers(workflow: WorkflowDef | undefined, type: ObjectTypeDef | undefined, item: (Pick<Item, 'title' | 'state' | 'fields'> & Partial<Pick<Item, 'id'>>) | null | undefined, option: TransitionOption | null | undefined): TransitionAnswers {
  // Seulement ce que la personne a saisi ici : le reste de l'élément peut changer pendant ce temps (fiche ouverte).
  const [typed, setTyped] = useState<FieldValues>({});
  const base = item?.fields ?? {};
  const values = { ...base, ...typed };
  // Une réponse peut en rendre une autre obligatoire : la liste suit la saisie.
  const asks = !option ? [] : workflow && type && item ? asksWithAnswers(workflow, type, item, option, typed) : (option.ask ?? []);
  const missing = asks.filter((a) => a.required && isEmpty(values[a.field])).map((a) => type?.fields.find((f) => f.key === a.field)?.label ?? a.field);
  const changed = asks.filter((a) => JSON.stringify(values[a.field] ?? null) !== JSON.stringify(base[a.field] ?? null));
  return {
    warning: option?.warning,
    itemId: item?.id ?? null,
    values,
    asks,
    set: (key, value) => {
      const next = changeField(type?.fields ?? [], values, key, value);
      setTyped({ ...typed, ...Object.fromEntries(Object.keys({ ...values, ...next }).filter((k) => next[k] !== values[k]).map((k) => [k, next[k] ?? null])) });
    },
    incomplete: missing.length > 0,
    missing,
    fields: changed.length ? Object.fromEntries(changed.map((a) => [a.field, values[a.field] ?? null])) : undefined,
  };
}

export function TransitionAskFields({
  type,
  answers,
  idPrefix,
  referenceOptions,
}: {
  type: ObjectTypeDef;
  answers: TransitionAnswers;
  idPrefix: string;
  referenceOptions: (refType: string | undefined) => ReferenceOption[];
}) {
  return (
    <FileOwnerContext value={answers.itemId === null ? null : { itemId: answers.itemId }}>
      {answers.warning && <p data-testid="transition-warning">{answers.warning}</p>}
      {answers.asks.map((a) => {
        const f = type.fields.find((x) => x.key === a.field);
        if (!f) return null;
        const id = `${idPrefix}-${f.key}`;
        return (
          <FormField key={f.key} label={f.label} htmlFor={id} required={a.required} hint={f.description}>
            {a.required && f.type === 'boolean' ? (
              <YesNoInput id={id} value={answers.values[f.key]} onChange={(v) => answers.set(f.key, v)} />
            ) : (
            <FieldInput def={{ ...f, required: a.required }} id={id} value={answers.values[f.key]} siblings={answers.values} onChange={(v) => answers.set(f.key, v)} referenceOptions={referenceOptions(f.refType)} />
            )}
          </FormField>
        );
      })}
      {answers.missing.length > 0 && (
        <p className="muted small" data-testid="transition-missing">
          Pour confirmer, remplissez {answers.missing.map((m) => `« ${m} »`).join(', ')}.
        </p>
      )}
    </FileOwnerContext>
  );
}
