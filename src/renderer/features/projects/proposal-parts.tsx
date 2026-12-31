/**
 * Pièces communes d'une proposition à valider (onglet « Propositions », conversation et onglet « Assistant IA », écran d'une réunion) :
 * champs obligatoires que la proposition laisse vides, saisis sur place et envoyés avec l'acceptation (`overrides`), et extrait d'une
 * proposition de « Réunion — actions » avec ses détails techniques repliés.
 */
import { useId, useState } from 'react';
import type { FieldValues, Proposal } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { applyFormulas } from '../../../core/domain/expressions';
import { changeField, isRequiredNow, missingRequired } from '../../../core/domain/field-rules';
import { initialFieldValues, isEmpty } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { readAssistantHeader } from '../../../core/providers/assistants';
import { citedPassage } from '../../../core/providers/proposal-excerpt';
import type { ProposalScope } from './ProposalsTab';
import { TransitionAskFields, type TransitionAnswers } from './transition-ask';

/**
 * Champs obligatoires vides d'une proposition de création : la règle du noyau (`missingRequired`, champs sous condition compris), sur les
 * valeurs que l'élément aurait. Un champ rempli ici reste montré ; une réponse peut en demander une autre.
 */
export function useRequiredAnswers(p: Proposal, definition: MethodDefinition): TransitionAnswers {
  const [typed, setTyped] = useState<FieldValues>({});
  const type = p.kind === 'create' && p.status === 'pending' ? findType(definition, p.targetTypeKey) : undefined;
  if (!type) return { itemId: null, values: {}, asks: [], set: () => undefined, incomplete: false, missing: [], fields: undefined };
  const { fields } = type;
  const base = initialFieldValues(fields, p.payload.fields).values;
  const values = { ...base, ...typed };
  const ctx = { title: p.payload.title, state: findWorkflow(definition, type.key)?.initial ?? null };
  const judged = applyFormulas(fields, values, ctx.title);
  const missing = new Set(missingRequired(fields, judged, ctx).map((i) => i.path));
  const asks = fields.filter((f) => !f.formula && (missing.has(`fields.${f.key}`) || f.key in typed)).map((f) => ({ field: f.key, required: isRequiredNow(f, fields, judged, ctx) }));
  const sent = (k: string) => (typed[k] === '' ? null : (typed[k] ?? null));
  const changed = Object.keys(typed).filter((k) => JSON.stringify(sent(k)) !== JSON.stringify(base[k] ?? null));
  return {
    itemId: null,
    values,
    asks,
    set: (key, value) => {
      const next = changeField(fields, values, key, value);
      setTyped({ ...typed, ...Object.fromEntries(Object.keys({ ...values, ...next }).filter((k) => next[k] !== values[k]).map((k) => [k, next[k] ?? null])) });
    },
    incomplete: asks.some((a) => a.required && isEmpty(values[a.field])),
    // Déjà dit au-dessus des champs : « À remplir avant d'accepter ».
    missing: [],
    fields: changed.length ? Object.fromEntries(changed.map((k) => [k, sent(k)])) : undefined,
  };
}

/** Saisie de ces champs dans la proposition ; rien si elle est complète. */
export function RequiredFields({ p, ctx, answers }: { p: Proposal; ctx: ProposalScope; answers: TransitionAnswers }) {
  const uid = useId();
  const type = findType(ctx.method.definition, p.targetTypeKey);
  if (!type || answers.asks.length === 0) return null;
  return (
    <div role="group" aria-label={`Champs obligatoires — ${p.payload.title}`} data-testid="proposal-required">
      <p className="small">À remplir avant d’accepter : ces informations sont obligatoires et manquent dans la proposition.</p>
      <TransitionAskFields
        type={type}
        answers={answers}
        idPrefix={`${uid}-f`}
        referenceOptions={(refType) => ctx.items.filter((i) => i.typeKey === refType && !i.deletedAt).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }))}
      />
    </div>
  );
}

/** Extrait d'une proposition d'assistant : le passage cité, puis la trace entière sous « Détails » ; tout autre texte tel quel. */
export function AssistantExcerpt({ p, point = true }: { p: Proposal; point?: boolean }) {
  const header = readAssistantHeader(p);
  const text = header && !point ? header.rest : (p.sourceExcerpt ?? '');
  const passage = citedPassage(text);
  if (!passage) return <>{text}</>;
  return (
    <>
      {header && point && <div>{text.slice(0, text.indexOf('\n'))}</div>}
      Passage du compte rendu : « {passage} »
      <details className="providers-details">
        <summary>Détails</summary>
        {header && point ? header.rest : text}
      </details>
    </>
  );
}
