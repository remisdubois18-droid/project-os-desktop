/** « Formations » dans le brouillon du Studio (D-801) : pose, règle ou retire le bloc `modules.training`. */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { TRAINING_MODULE_ID, validateTrainingConfig, withRecommendedTraining } from '../../../core/training';
import { Button } from '../../components/ui';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import type { StudioDraftContext } from '../types';

type Part = 'courses' | 'sessions' | 'registrations';
type Draft = Record<Part, BlockValues>;

export const TRAINING_PARTS: readonly { key: Part; title: string; type: string; fields: readonly BlockField[] }[] = [
  {
    key: 'courses',
    title: 'Formation',
    type: 'Type de la formation',
    fields: [
      { key: 'validityMonthsField', label: 'À refaire après (mois)', kinds: ['number'], optional: true },
      { key: 'seatsField', label: 'Places par session', kinds: ['number'], optional: true },
    ],
  },
  {
    key: 'sessions',
    title: 'Session',
    type: 'Type de la session',
    fields: [
      { key: 'courseField', label: 'Formation de la session', kinds: ['reference'], target: 'courses' },
      { key: 'dateField', label: 'Date', kinds: ['date'] },
      { key: 'endField', label: 'Dernier jour', kinds: ['date'], optional: true },
      { key: 'seatsField', label: 'Places', kinds: ['number'], optional: true },
      { key: 'placeField', label: 'Lieu', kinds: ['text'], optional: true },
      { key: 'trainerField', label: 'Qui forme', kinds: ['person', 'text'], optional: true },
      { key: 'hoursField', label: 'Horaires', kinds: ['text'], optional: true },
    ],
  },
  {
    key: 'registrations',
    title: 'Inscription',
    type: 'Type de l’inscription',
    fields: [
      { key: 'personField', label: 'Personne', kinds: ['person'], written: true },
      { key: 'courseField', label: 'Formation demandée', kinds: ['reference'], target: 'courses' },
      { key: 'sessionField', label: 'Session', kinds: ['reference'], target: 'sessions' },
      { key: 'trainedOnField', label: 'Formation suivie le', kinds: ['date'], optional: true, written: true },
      { key: 'emailField', label: 'Courriel', kinds: ['text'], optional: true, written: true },
      { key: 'calledField', label: 'Convocation envoyée le', kinds: ['date'], optional: true, written: true },
      { key: 'registeredState', label: 'Statut « inscrite »', state: 'open' },
      { key: 'absentState', label: 'Statut « absence »', state: 'open' },
      { key: 'trainedState', label: 'Statut « formation suivie »', state: 'done' },
    ],
  },
];

const readDraft = (block: unknown): Draft | null => {
  const b = block as Partial<Draft> | null;
  return typeof b === 'object' && b !== null && TRAINING_PARTS.every((p) => typeof b[p.key] === 'object' && b[p.key] !== null) ? (b as Draft) : null;
};
const targetsOf = (d: Draft): BlockValues => ({ courses: d.courses.typeKey, sessions: d.sessions.typeKey });

/** Un type changé : les champs des trois types qui le désignaient sont cherchés de nouveau. */
export function withTrainingType(def: MethodDefinition, d: Draft, part: Part, typeKey: string): Draft {
  const next: Draft = { ...d, [part]: { ...d[part], typeKey } };
  const targets = targetsOf(next);
  for (const p of TRAINING_PARTS) next[p.key] = fitBlock(def, next[p.key].typeKey ?? '', p.fields, targets, next[p.key]);
  return next;
}

export function TrainingStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[TRAINING_MODULE_ID];
  const value = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateTrainingConfig(block, draft).issues;
  const save = (next: Draft | undefined) => apply(setModuleBlock(draft, TRAINING_MODULE_ID, next && JSON.parse(JSON.stringify(next))));
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="training-studio">
      <summary>Formations</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Suit les sessions et leurs places, les inscriptions, les présences, et qui a déjà suivi chaque formation.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedTraining(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedTraining(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {value === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                TRAINING_PARTS.map((p) => (
                  <div key={p.key} role="group" aria-label={p.title} data-training-part={p.key}>
                    <div className="studio-subtitle">{p.title}</div>
                    <div className="studio-grid">
                      <BlockTypeChoice id={`training-${p.key}`} label={p.type} draft={draft} value={value[p.key].typeKey} onChange={(typeKey) => save(withTrainingType(draft, value, p.key, typeKey))} />
                      <BlockFields id={`training-${p.key}`} draft={draft} fields={p.fields} targets={targetsOf(value)} values={value[p.key]} onChange={(key, v) => save({ ...value, [p.key]: { ...value[p.key], [key]: v } })} />
                    </div>
                  </div>
                ))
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
