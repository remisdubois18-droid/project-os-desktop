/** « Suites du projet » dans le brouillon du Studio (D-793) : pose, règle ou retire le bloc `modules.followups`. */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { FOLLOWUP_DATES_MAX, FOLLOWUP_NOTICE_DAYS, FOLLOWUPS_MODULE_ID, validateFollowupsConfig, withRecommendedFollowups } from '../../../core/followups';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const FOLLOWUP_FIELDS: readonly BlockField[] = [
  { key: 'kindField', label: 'Nature', kinds: ['enum'], optional: true, written: true },
  { key: 'expectedField', label: 'Résultat attendu', kinds: ['text', 'longtext'], optional: true, written: true },
  { key: 'outcomeField', label: 'Ce qui a été constaté', kinds: ['text', 'longtext'], optional: true, written: true },
];
export const DATE_FIELDS: readonly BlockField[] = [{ key: 'dateField', label: 'Date à suivre', kinds: ['date'] }];

interface Draft {
  dates?: BlockValues[];
  noticeDays?: number;
  values: BlockValues;
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Le bloc tel qu'il est écrit, même incomplet ; `null` : sa forme ne se lit pas ici. */
function readDraft(block: unknown): Draft | null {
  if (!isObject(block)) return null;
  const { dates, noticeDays, ...values } = block;
  if (dates !== undefined && (!Array.isArray(dates) || !dates.every(isObject))) return null;
  return { values: values as BlockValues, ...(dates ? { dates: dates as BlockValues[] } : {}), ...(typeof noticeDays === 'number' ? { noticeDays } : {}) };
}

export function FollowupsStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[FOLLOWUPS_MODULE_ID];
  const value = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateFollowupsConfig(block, draft).issues;
  const put = (next: unknown, def: MethodDefinition = draft) => apply(setModuleBlock(def, FOLLOWUPS_MODULE_ID, next === undefined ? undefined : JSON.parse(JSON.stringify(next))));
  const save = ({ values, dates, ...rest }: Draft) => put({ ...values, ...rest, ...(dates?.length ? { dates } : {}) });
  const dates = value?.dates ?? [];
  const setDate = (i: number, next: BlockValues | null) => save({ ...value!, dates: dates.flatMap((d, k) => (k !== i ? [d] : next ? [next] : [])) });
  const free = draft.objectTypes.find((t) => t.key !== value?.values.typeKey && !dates.some((d) => d.typeKey === t.key) && t.fields.some((f) => f.type === 'date'));
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="followups-studio">
      <summary>Suites du projet</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Garde vivantes, une fois le projet clôturé, les garanties, les contrats, les réserves et les résultats à mesurer.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedFollowups(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedFollowups(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {value === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                <>
                  <div className="studio-grid">
                    <BlockTypeChoice id="followups-type" label="Type qui porte les suites" draft={draft} value={value.values.typeKey} onChange={(typeKey) => save({ ...value, values: fitBlock(draft, typeKey, FOLLOWUP_FIELDS, {}, value.values) })} />
                    <BlockFields id="followups" draft={draft} fields={FOLLOWUP_FIELDS} targets={{}} values={value.values} onChange={(key, v) => save({ ...value, values: { ...value.values, [key]: v } })} />
                    <div className="studio-label">
                      <label htmlFor="followups-notice">Prévenir avant l’échéance (jours)</label>
                      <input
                        id="followups-notice"
                        type="number"
                        min={0}
                        max={3650}
                        value={value.noticeDays ?? ''}
                        placeholder={String(FOLLOWUP_NOTICE_DAYS)}
                        onChange={(e) => {
                          const { noticeDays: _, ...rest } = value;
                          save(e.target.value === '' ? rest : { ...rest, noticeDays: Number(e.target.value) });
                        }}
                      />
                    </div>
                  </div>
                  <p className="small muted">Les éléments de ce type restent modifiables après la clôture. La personne et l’échéance sont celles du type.</p>
                  <div className="studio-subtitle">Autres dates proposées à la clôture</div>
                  <p className="small">Les garanties du matériel, les contrats, les réserves et les preuves sont déjà proposés.</p>
                  {dates.map((d, i) => (
                    <div key={i} role="group" aria-label={`Date ${i + 1}`}>
                      <div className="studio-grid">
                        <BlockTypeChoice id={`followups-date-${i}`} label="Type" draft={draft} value={d.typeKey} onChange={(typeKey) => setDate(i, fitBlock(draft, typeKey, DATE_FIELDS, {}, d))} />
                        <BlockFields id={`followups-date-${i}`} draft={draft} fields={DATE_FIELDS} targets={{}} values={d} onChange={(key, v) => setDate(i, { ...d, [key]: v })} />
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => setDate(i, null)}>
                        Retirer cette date<span className="sr-only"> ({i + 1})</span>
                      </Button>
                    </div>
                  ))}
                  {free && dates.length < FOLLOWUP_DATES_MAX && (
                    <Button size="sm" className="followups-studio-add" onClick={() => save({ ...value, dates: [...dates, fitBlock(draft, free.key, DATE_FIELDS, {})] })}>
                      Ajouter une date
                    </Button>
                  )}
                </>
              )}
              <BlockIssues issues={issues} />
              <Button size="sm" variant="ghost" onClick={() => put(undefined)}>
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
