/** « Exigences et preuves » dans le brouillon du Studio (D-799) : pose, règle ou retire le bloc `modules.compliance`. */
import { useState } from 'react';
import { COMPLIANCE_MODULE_ID, DEFAULT_NOTICE_DAYS, PROOF_TYPES_MAX, validateComplianceConfig, withRecommendedCompliance } from '../../../core/compliance';
import type { MethodDefinition } from '../../../core/contracts/method';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { Button } from '../../components/ui';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import type { StudioDraftContext } from '../types';

export const REQUIREMENT_FIELDS: readonly BlockField[] = [
  { key: 'nextCheckField', label: 'Prochain contrôle', kinds: ['date'], optional: true, written: true },
  { key: 'lastCheckField', label: 'Dernier contrôle', kinds: ['date'], optional: true, written: true },
  { key: 'everyMonthsField', label: 'Contrôle tous les (mois)', kinds: ['number'], optional: true },
  { key: 'proofsNeededField', label: 'Nombre de preuves demandées', kinds: ['number'], optional: true },
];
export const PROOF_FIELDS: readonly BlockField[] = [
  { key: 'endField', label: 'Fin de validité', kinds: ['date'] },
  { key: 'startField', label: 'Début de validité', kinds: ['date'], optional: true },
  { key: 'requirementField', label: 'Exigences couvertes', kinds: ['reference', 'references'], target: 'requirement', optional: true },
  { key: 'noticeDaysField', label: 'Prévenir avant la fin (jours)', kinds: ['number'], optional: true },
  { key: 'fileField', label: 'Fichier', kinds: ['file'], optional: true },
  { key: 'replacesField', label: 'Preuve remplacée', kinds: ['reference'], target: 'self', optional: true },
];

interface Draft {
  requirements?: BlockValues;
  proofs: BlockValues[];
  noticeDays?: number;
}
/** Le bloc tel qu'il est écrit, même incomplet ; `null` : sa forme ne se lit pas ici. */
function readDraft(block: unknown): Draft | null {
  const b = block as Partial<Draft> | null;
  if (typeof b !== 'object' || b === null || !Array.isArray(b.proofs) || b.proofs.some((p) => typeof p !== 'object' || p === null)) return null;
  if (b.requirements !== undefined && (typeof b.requirements !== 'object' || b.requirements === null)) return null;
  return b as Draft;
}

export function ComplianceStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[COMPLIANCE_MODULE_ID];
  const value = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateComplianceConfig(block, draft).issues;
  const save = (next: Draft | undefined, def: MethodDefinition = draft) => apply(setModuleBlock(def, COMPLIANCE_MODULE_ID, next && JSON.parse(JSON.stringify(next))));
  const targets = { requirement: value?.requirements?.typeKey };
  const setProof = (i: number, next: BlockValues | null) => save({ ...value!, proofs: value!.proofs.flatMap((p, k) => (k !== i ? [p] : next ? [next] : [])) });
  const setRequirements = (typeKey: string) => {
    const { requirements: was, ...rest } = value!;
    // Les preuves désignaient l'ancien type : leur champ est cherché de nouveau.
    const proofs = rest.proofs.map((p) => fitBlock(draft, p.typeKey ?? '', PROOF_FIELDS, { requirement: typeKey || undefined }, p));
    save(typeKey ? { ...rest, requirements: fitBlock(draft, typeKey, REQUIREMENT_FIELDS, {}, was), proofs } : { ...rest, proofs });
  };
  const free = draft.objectTypes.find((t) => t.key !== targets.requirement && !value?.proofs.some((p) => p.typeKey === t.key) && t.fields.some((f) => f.type === 'date'));
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="compliance-studio">
      <summary>Exigences et preuves</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Suit la fin de validité des certificats, des assurances et des habilitations, et les contrôles à refaire.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedCompliance(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedCompliance(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {value === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                <>
                  <div className="studio-subtitle">Exigences</div>
                  <div className="studio-grid">
                    <BlockTypeChoice id="compliance-requirements" label="Type qui porte les exigences" draft={draft} value={targets.requirement} optional onChange={setRequirements} />
                    {value.requirements && (
                      <BlockFields id="compliance-requirement" draft={draft} fields={REQUIREMENT_FIELDS} targets={{}} values={value.requirements} onChange={(key, v) => save({ ...value, requirements: { ...value.requirements, [key]: v } })} />
                    )}
                  </div>
                  {value.proofs.map((p, i) => (
                    <div key={i} role="group" aria-label={`Preuve ${i + 1}`} data-proof-type={p.typeKey}>
                      <div className="studio-subtitle">{value.proofs.length > 1 ? `Preuves (${i + 1})` : 'Preuves'}</div>
                      <div className="studio-grid">
                        <BlockTypeChoice id={`compliance-proof-${i}`} label="Type qui sert de preuve" draft={draft} value={p.typeKey} onChange={(typeKey) => setProof(i, fitBlock(draft, typeKey, PROOF_FIELDS, targets, p))} />
                        <BlockFields id={`compliance-proof-${i}`} draft={draft} fields={PROOF_FIELDS} targets={targets} values={p} onChange={(key, v) => setProof(i, { ...p, [key]: v })} />
                      </div>
                      {value.proofs.length > 1 && (
                        <Button size="sm" variant="ghost" onClick={() => setProof(i, null)}>
                          Retirer ce type de preuve<span className="sr-only"> ({i + 1})</span>
                        </Button>
                      )}
                    </div>
                  ))}
                  <div className="studio-grid">
                    <div className="studio-label">
                      <label htmlFor="compliance-notice">Prévenir avant la fin (jours), si la preuve ne le dit pas</label>
                      <input
                        id="compliance-notice"
                        type="number"
                        min={0}
                        max={3650}
                        value={value.noticeDays ?? ''}
                        placeholder={String(DEFAULT_NOTICE_DAYS)}
                        onChange={(e) => {
                          const { noticeDays: _, ...rest } = value;
                          save(e.target.value === '' ? rest : { ...rest, noticeDays: Number(e.target.value) });
                        }}
                      />
                    </div>
                  </div>
                  {free && value.proofs.length < PROOF_TYPES_MAX && (
                    <Button size="sm" onClick={() => save({ ...value, proofs: [...value.proofs, fitBlock(draft, free.key, PROOF_FIELDS, targets)] })}>
                      Ajouter un type de preuve
                    </Button>
                  )}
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
