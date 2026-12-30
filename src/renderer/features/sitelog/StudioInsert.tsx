/** « Journal de chantier » dans le brouillon du Studio (D-1340) : pose, règle ou retire le bloc `modules.sitelog`. */
import { useState } from 'react';
import { SITELOG_MODULE_ID, validateSitelogConfig, withRecommendedSitelog } from '../../../core/sitelog';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const SITELOG_FIELDS: readonly BlockField[] = [
  { key: 'dateField', label: 'Date', kinds: ['date'], written: true },
  { key: 'morningField', label: 'Météo du matin', kinds: ['enum'], optional: true, written: true },
  { key: 'afternoonField', label: 'Météo de l’après-midi', kinds: ['enum'], optional: true, written: true },
  { key: 'lowField', label: 'Température la plus basse', kinds: ['number'], optional: true, written: true },
  { key: 'highField', label: 'Température la plus haute', kinds: ['number'], optional: true, written: true },
  { key: 'lostHoursField', label: 'Heures perdues', kinds: ['number'], optional: true, written: true },
  { key: 'crewField', label: 'Effectifs', kinds: ['longtext'], optional: true, written: true },
  { key: 'workField', label: 'Travaux du jour', kinds: ['longtext'], optional: true, written: true },
  { key: 'deliveriesField', label: 'Livraisons', kinds: ['longtext'], optional: true, written: true },
  { key: 'incidentsField', label: 'Incidents', kinds: ['longtext'], optional: true, written: true },
  { key: 'photosField', label: 'Photos', kinds: ['file'], optional: true },
];

/** Un bloc plat, même incomplet ; `null` : sa forme ne se lit pas ici. */
const readDraft = (block: unknown): BlockValues | null => (typeof block === 'object' && block !== null && !Array.isArray(block) && Object.values(block).every((v) => typeof v === 'string') ? (block as BlockValues) : null);

export function SitelogStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[SITELOG_MODULE_ID];
  const values = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateSitelogConfig(block, draft).issues;
  const put = (next: BlockValues | undefined) => apply(setModuleBlock(draft, SITELOG_MODULE_ID, next === undefined ? undefined : JSON.parse(JSON.stringify(next))));
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="sitelog-studio">
      <summary>Journal de chantier</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Note chaque jour du chantier : météo, effectifs, travaux, livraisons et incidents.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedSitelog(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedSitelog(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {values === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                <div className="studio-grid">
                  <BlockTypeChoice id="sitelog-type" label="Type d’une journée" draft={draft} value={values.typeKey} onChange={(typeKey) => put(fitBlock(draft, typeKey, SITELOG_FIELDS, {}, values))} />
                  <BlockFields id="sitelog" draft={draft} fields={SITELOG_FIELDS} targets={{}} values={values} onChange={(key, v) => put({ ...values, [key]: v })} />
                </div>
              )}
              <BlockIssues issues={issues} />
              <Button size="sm" variant="ghost" onClick={() => put(undefined)}>
                Retirer ce réglage de la méthode
              </Button>
              <p className="small muted">Le type et les journées restent.</p>
            </>
          )}
        </div>
      )}
    </details>
  );
}
