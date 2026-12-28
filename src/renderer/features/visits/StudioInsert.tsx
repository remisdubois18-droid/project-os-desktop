/** « Réserves et visites » dans le brouillon du Studio (D-791) : pose, règle ou retire le bloc `modules.visits`. */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { validateVisitsConfig, VISITS_MODULE_ID, withRecommendedVisits } from '../../../core/visits';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const VISIT_FIELDS: readonly BlockField[] = [
  { key: 'dateField', label: 'Date de la visite', kinds: ['date'] },
  { key: 'placeField', label: 'Lieu', kinds: ['text', 'enum', 'reference'], optional: true },
  { key: 'peopleField', label: 'Personnes présentes', kinds: ['people', 'text'], optional: true },
  { key: 'notesField', label: 'Constats', kinds: ['longtext', 'text'], optional: true },
  { key: 'photosField', label: 'Photos', kinds: ['file'], optional: true },
];
export const RESERVE_FIELDS: readonly BlockField[] = [
  { key: 'companyField', label: 'Entreprise', kinds: ['text', 'enum', 'reference'], optional: true },
  { key: 'placeField', label: 'Lieu', kinds: ['text', 'enum', 'reference'], optional: true },
  { key: 'photosField', label: 'Photos', kinds: ['file'], optional: true },
  { key: 'visitField', label: 'Visite où elle a été vue', kinds: ['reference'], target: 'visit', optional: true },
  { key: 'planField', label: 'Plan (un document)', kinds: ['reference'], target: 'document', optional: true },
  { key: 'spotField', label: 'Endroit sur le plan', kinds: ['text'], optional: true, written: true },
  { key: 'liftedField', label: 'Levée le', kinds: ['date'], optional: true, written: true },
];

interface Draft {
  reserves: BlockValues;
  visits?: BlockValues;
}
const isObject = (v: unknown): v is BlockValues => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Le bloc tel qu'il est écrit, même incomplet ; `null` : sa forme ne se lit pas ici. */
function readDraft(block: unknown): Draft | null {
  if (!isObject(block)) return null;
  const { reserves, visits } = block as unknown as Partial<Draft>;
  return isObject(reserves) && (visits === undefined || isObject(visits)) ? (block as unknown as Draft) : null;
}

export function VisitsStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[VISITS_MODULE_ID];
  const value = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateVisitsConfig(block, draft).issues;
  const save = (next: Draft | undefined, def: MethodDefinition = draft) => apply(setModuleBlock(def, VISITS_MODULE_ID, next && JSON.parse(JSON.stringify(next))));
  // Le champ « Plan » désigne le type de document déjà choisi, sinon le premier de la méthode.
  const planType = (typeKey: string | undefined, field: string | undefined) => draft.objectTypes.find((t) => t.key === typeKey)?.fields.find((f) => f.key === field)?.refType;
  const targetsOf = (visit: string | undefined): BlockValues => ({ visit, document: planType(value?.reserves.typeKey, value?.reserves.planField) ?? draft.objectTypes.find((t) => t.traits.includes('document'))?.key });
  const targets = targetsOf(value?.visits?.typeKey);
  const setVisits = (typeKey: string) => {
    const { visits: was, ...rest } = value!;
    const reserves = fitBlock(draft, rest.reserves.typeKey ?? '', RESERVE_FIELDS, targetsOf(typeKey || undefined), rest.reserves);
    save(typeKey ? { reserves, visits: fitBlock(draft, typeKey, VISIT_FIELDS, {}, was) } : { reserves });
  };
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="visits-studio">
      <summary>Réserves et visites</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Dit qui doit lever quoi, où et pour quand, avec les photos, l’endroit sur le plan et le compte rendu de visite.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedVisits(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedVisits(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {value === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                <>
                  <div className="studio-subtitle">Réserves</div>
                  <div className="studio-grid">
                    <BlockTypeChoice id="visits-reserves" label="Type qui porte les réserves" draft={draft} value={value.reserves.typeKey} onChange={(typeKey) => save({ ...value, reserves: fitBlock(draft, typeKey, RESERVE_FIELDS, targets, value.reserves) })} />
                    <BlockFields id="visits-reserve" draft={draft} fields={RESERVE_FIELDS} targets={targets} values={value.reserves} onChange={(key, v) => save({ ...value, reserves: { ...value.reserves, [key]: v } })} />
                  </div>
                  <p className="small muted">La personne et l’échéance sont celles du type, dans « Rôles des champs ».</p>
                  <div className="studio-subtitle">Visites</div>
                  <div className="studio-grid">
                    <BlockTypeChoice id="visits-visits" label="Type qui porte les visites" draft={draft} value={value.visits?.typeKey} optional onChange={setVisits} />
                    {value.visits && <BlockFields id="visits-visit" draft={draft} fields={VISIT_FIELDS} targets={{}} values={value.visits} onChange={(key, v) => save({ ...value, visits: { ...value.visits, [key]: v } })} />}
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
