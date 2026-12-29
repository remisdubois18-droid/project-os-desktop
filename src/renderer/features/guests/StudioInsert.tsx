/** « Invités et programme » dans le brouillon du Studio (D-1110) : pose, règle ou retire le bloc `modules.guests`. */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { GUESTS_MODULE_ID, validateGuestsConfig, withRecommendedGuests } from '../../../core/guests';
import { fitBlock, type BlockField, type BlockValues } from '../../../core/studio/block-fields';
import { definitionAdditions, setModuleBlock } from '../../../core/studio/module-blocks';
import { BlockFields, BlockIssues, BlockTypeChoice } from '../../components/BlockFields';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

type Part = 'programme' | 'guests';
type Draft = Partial<Record<Part, BlockValues>>;

export const GUESTS_PARTS: readonly { key: Part; title: string; type: string; fields: readonly BlockField[] }[] = [
  {
    key: 'programme',
    title: 'Programme',
    type: 'Type des temps du programme',
    fields: [
      { key: 'dateField', label: 'Date', kinds: ['date'] },
      { key: 'hoursField', label: 'Horaire', kinds: ['text'], optional: true },
      { key: 'placeField', label: 'Salle ou lieu', kinds: ['text'], optional: true },
      { key: 'speakerField', label: 'Animé par', kinds: ['person', 'text'], optional: true },
    ],
  },
  {
    key: 'guests',
    title: 'Invités',
    type: 'Type des invités',
    fields: [
      { key: 'nameField', label: 'Nom', kinds: ['text', 'person'], written: true },
      { key: 'organisationField', label: 'Organisation', kinds: ['text'], optional: true, written: true },
      { key: 'emailField', label: 'Courriel', kinds: ['text'], optional: true, written: true },
      { key: 'companionsField', label: 'Nombre d’accompagnants', kinds: ['number'], optional: true },
      { key: 'momentsField', label: 'Temps du programme', kinds: ['reference', 'references'], target: 'programme', optional: true },
      { key: 'invitedOnField', label: 'Invitation envoyée le', kinds: ['date'], optional: true, written: true },
      { key: 'presentField', label: 'Arrivée le jour même', kinds: ['boolean'], optional: true, written: true },
      { key: 'invitedState', label: 'Statut « invitation envoyée »', state: 'open' },
      { key: 'comingState', label: 'Statut « vient »', state: 'done' },
    ],
  },
];

const readDraft = (block: unknown): Draft | null => {
  const b = block as Draft | null;
  return typeof b === 'object' && b !== null && GUESTS_PARTS.every((p) => b[p.key] === undefined || (typeof b[p.key] === 'object' && b[p.key] !== null)) ? b : null;
};
const targetsOf = (d: Draft): BlockValues => ({ programme: d.programme?.typeKey });

/** Autre type choisi, ou aucun : chaque partie garde ses réglages qui conviennent encore. */
export function withGuestsType(def: MethodDefinition, d: Draft, part: Part, typeKey: string): Draft {
  const next: Draft = { ...d };
  if (typeKey) next[part] = { ...d[part], typeKey };
  else delete next[part];
  const targets = targetsOf(next);
  for (const p of GUESTS_PARTS) if (next[p.key]) next[p.key] = fitBlock(def, next[p.key]!.typeKey ?? '', p.fields, targets, next[p.key]);
  return next;
}

export function GuestsStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const block = draft.modules?.[GUESTS_MODULE_ID];
  const value = block === undefined ? null : readDraft(block);
  const issues = block === undefined ? [] : validateGuestsConfig(block, draft).issues;
  const save = (next: Draft | undefined) => apply(setModuleBlock(draft, GUESTS_MODULE_ID, next && JSON.parse(JSON.stringify(next))));
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="guests-studio">
      <summary>Invités et programme</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">Montre le programme d’un événement par salle, et suit les invités, leurs réponses et leur arrivée.</p>
          {block === undefined ? (
            <>
              <p className="small">L’exemple ajoute : {definitionAdditions(draft, withRecommendedGuests(draft), { projectFields: false }).join(', ')}. Rien n’est remplacé.</p>
              <Button variant="primary" onClick={() => apply(withRecommendedGuests(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <>
              {value === null ? (
                <p className="small">Ce réglage ne peut pas être lu ici : il est gardé tel quel. Retirez-le pour repartir de l’exemple.</p>
              ) : (
                GUESTS_PARTS.map((p) => (
                  <div key={p.key} role="group" aria-label={p.title} data-guests-part={p.key}>
                    <div className="studio-subtitle">{p.title}</div>
                    <div className="studio-grid">
                      <BlockTypeChoice id={`guests-${p.key}`} label={p.type} draft={draft} value={value[p.key]?.typeKey} optional onChange={(typeKey) => save(withGuestsType(draft, value, p.key, typeKey))} />
                      {value[p.key] && <BlockFields id={`guests-${p.key}`} draft={draft} fields={p.fields} targets={targetsOf(value)} values={value[p.key]!} onChange={(key, v) => save({ ...value, [p.key]: { ...value[p.key], [key]: v } })} />}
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
