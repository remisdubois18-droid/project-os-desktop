/** « Argent à recevoir » dans le brouillon du Studio (D-795) : pose, règle ou retire le bloc `modules.income`. */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { DEFAULT_PROOF_NOTICE_DAYS, INCOME_MODULE_ID, validateIncomeConfig, withRecommendedIncome } from '../../../core/income';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const FUNDING_FIELDS: readonly BlockField[] = [
  { key: 'amountField', label: 'Montant du financement', kinds: ['number'] },
  { key: 'payerField', label: 'Payeur', kinds: ['text', 'person', 'reference'], optional: true },
  { key: 'dayPriceField', label: 'Prix d’une journée', kinds: ['number'], optional: true },
];
export const PAYMENT_FIELDS: readonly BlockField[] = [
  { key: 'fundingField', label: 'Financement concerné', kinds: ['reference'], target: 'funding' },
  { key: 'amountField', label: 'Montant de la somme', kinds: ['number'], written: true },
  { key: 'receivedField', label: 'Déjà reçu', kinds: ['number'], written: true },
  { key: 'receivedOnField', label: 'Reçue le', kinds: ['date'], optional: true, written: true },
  { key: 'expectedField', label: 'Attendue le', kinds: ['date'], optional: true, written: true },
  { key: 'askedField', label: 'Demandée le', kinds: ['date'], optional: true, written: true },
  { key: 'numberField', label: 'Numéro de facture ou de demande', kinds: ['text'], optional: true, written: true },
  { key: 'daysField', label: 'Jours facturés', kinds: ['number'], optional: true, written: true },
  { key: 'proofDueField', label: 'Justificatif à remettre avant le', kinds: ['date'], optional: true },
  { key: 'proofSentField', label: 'Justificatif remis le', kinds: ['date'], optional: true, written: true },
];

interface Draft {
  funding: BlockValues;
  payments: BlockValues;
  noticeDays?: number;
}
const record = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Le bloc tel qu'il est écrit, même incomplet ; `null` : sa forme ne se lit pas ici. */
const readDraft = (block: unknown): Draft | null => (record(block) && record((block as Draft).funding) && record((block as Draft).payments) ? (block as Draft) : null);

export function IncomeStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[INCOME_MODULE_ID];
  const value = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateIncomeConfig(block, draft).issues;
  const save = (next: Draft | undefined, def: MethodDefinition = draft) => apply(setModuleBlock(def, INCOME_MODULE_ID, next && JSON.parse(JSON.stringify(next))));
  const targets = { funding: value?.funding.typeKey };
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="income-studio">
      <summary>Argent à recevoir</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Suit les subventions, les participations et les contrats avec un client : ce qui est accordé, demandé, reçu et encore attendu.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedIncome(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedIncome(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {value === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                <>
                  <div className="studio-subtitle">Financements</div>
                  <div className="studio-grid">
                    <BlockTypeChoice
                      id="income-funding"
                      label="Type qui porte les financements"
                      draft={draft}
                      value={value.funding.typeKey}
                      onChange={(typeKey) => save({ ...value, funding: fitBlock(draft, typeKey, FUNDING_FIELDS, {}, value.funding), payments: fitBlock(draft, value.payments.typeKey ?? '', PAYMENT_FIELDS, { funding: typeKey }, value.payments) })}
                    />
                    <BlockFields id="income-funding" draft={draft} fields={FUNDING_FIELDS} targets={{}} values={value.funding} onChange={(key, v) => save({ ...value, funding: { ...value.funding, [key]: v } })} />
                  </div>
                  <div className="studio-subtitle">Sommes à recevoir</div>
                  <div className="studio-grid">
                    <BlockTypeChoice id="income-payment" label="Type qui porte les sommes à recevoir" draft={draft} value={value.payments.typeKey} onChange={(typeKey) => save({ ...value, payments: fitBlock(draft, typeKey, PAYMENT_FIELDS, targets, value.payments) })} />
                    <BlockFields id="income-payment" draft={draft} fields={PAYMENT_FIELDS} targets={targets} values={value.payments} onChange={(key, v) => save({ ...value, payments: { ...value.payments, [key]: v } })} />
                    <div className="studio-label">
                      <label htmlFor="income-notice">Prévenir avant la remise d’un justificatif (jours)</label>
                      <input
                        id="income-notice"
                        type="number"
                        min={0}
                        max={3650}
                        value={value.noticeDays ?? ''}
                        placeholder={String(DEFAULT_PROOF_NOTICE_DAYS)}
                        onChange={(e) => {
                          const { noticeDays: _, ...rest } = value;
                          save(e.target.value === '' ? rest : { ...rest, noticeDays: Number(e.target.value) });
                        }}
                      />
                    </div>
                  </div>
                </>
              )}
              <BlockIssues issues={issues} />
              <Button size="sm" variant="ghost" onClick={() => save(undefined)}>
                Retirer ce réglage de la méthode
              </Button>
              <p className="small muted">Les types et les éléments restent.</p>
            </>
          )}
        </div>
      )}
    </details>
  );
}
