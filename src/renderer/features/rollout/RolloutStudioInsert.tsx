/**
 * « Déploiement par vagues » dans le brouillon de méthode du Studio (D-779), onglet « Types d'objets » : partir de l'exemple, régler les étapes,
 * ajouter une grille pour une migration ou un inventaire. Chaque geste rend un brouillon complet et valide ; rien n'est enregistré ici.
 */
import { useState } from 'react';
import type { Issue } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { validateMethodDefinition } from '../../../core/domain/method-validation';
import {
  addGridStep, GRID_PRESETS, gridTypes, GRIDS_MAX, moveGridStep, removeGridStep, renameGridStep, resolveRolloutConfig, setGridField, STEPS_MAX, withoutGrid, withoutRollout, withRecommendedRollout, withGridEquipment, withRolloutGrid, equipmentTypesOf, isEquipmentField, type RolloutGrid,
} from '../../../core/rollout';
import { fieldsOfType } from '../../../core/studio/module-blocks';
import { Sign } from '../../components/icons';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';
import './rollout.css';

export function RolloutStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState<Issue[]>([]);
  const state = resolveRolloutConfig(draft);
  const commit = (next: MethodDefinition): boolean => {
    const checked = validateMethodDefinition(next);
    const issues = [...(checked.ok ? [] : checked.issues), ...resolveRolloutConfig(next).issues];
    setRefused(issues);
    if (issues.length === 0) apply(next);
    return issues.length === 0;
  };
  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="rollout-studio">
      <summary>Déploiement par vagues</summary>
      {open && (
        <div className="studio-panel">
          <p className="muted small">
            La rubrique « Déploiement » suit chaque site, poste, service ou application, étape par étape. La même grille sert à changer d’outil ou à faire un inventaire.
          </p>
          {state.source === 'none' && (
            <>
              <p className="small">L’exemple ajoute deux types : « Cible à déployer », avec quatre étapes, et « Vague ». Rien de ce qui existe n’est remplacé.</p>
              <Button variant="primary" onClick={() => commit(withRecommendedRollout(draft))}>
                Partir de l’exemple recommandé
              </Button>
              <NewGrid draft={draft} commit={commit} />
            </>
          )}
          {state.source === 'method' && !state.config && (
            <div className="banner banner-error" role="alert">
              <strong>Ce réglage est à corriger : la rubrique « Déploiement » reste masquée.</strong>
              <ul>
                {state.issues.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
          {state.config && (
            <>
              {state.config.grids.map((g) => (
                <GridEditor key={g.typeKey} draft={draft} grid={g} commit={commit} />
              ))}
              {state.config.grids.length < GRIDS_MAX && <NewGrid draft={draft} commit={commit} />}
            </>
          )}
          {refused.length > 0 && (
            <div className="banner banner-error" role="alert">
              <strong>Changement refusé : la méthode ne serait plus valide.</strong>
              <ul>
                {refused.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
          {state.source === 'method' && (
            <Button variant="ghost" onClick={() => commit(withoutRollout(draft))}>
              Retirer le déploiement
            </Button>
          )}
        </div>
      )}
    </details>
  );
}

/** Aucune clé de champ ne peut s'écrire ainsi. */
const NEW_FIELD = '+';

function GridEditor({ draft, grid, commit }: { draft: MethodDefinition; grid: RolloutGrid; commit: (next: MethodDefinition) => void }) {
  const [label, setLabel] = useState('');
  const name = findType(draft, grid.typeKey)?.label ?? grid.typeKey;
  const id = `rollout-${grid.typeKey}`;
  const add = () => {
    commit(addGridStep(draft, grid.typeKey, label));
    setLabel('');
  };
  const choice = (field: 'kindField' | 'placeField', text: string, types: Parameters<typeof fieldsOfType>[2]) => (
    <div className="studio-label">
      <label htmlFor={`${id}-${field}`}>{text}</label>
      <select id={`${id}-${field}`} value={grid[field] ?? ''} onChange={(e) => commit(setGridField(draft, grid.typeKey, field, e.target.value) ?? draft)}>
        <option value="">Aucun</option>
        {fieldsOfType(draft, grid.typeKey, types)
          .filter((f) => !f.formula)
          .map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
      </select>
    </div>
  );
  const equipmentTypes = equipmentTypesOf(draft);
  const equipmentFields = (findType(draft, grid.typeKey)?.fields ?? []).filter((f) => isEquipmentField(f, equipmentTypes) && !f.formula);
  return (
    <section aria-labelledby={`${id}-title`} data-rollout-grid={grid.typeKey}>
      <div className="studio-subtitle" id={`${id}-title`}>
        Étapes de « {name} »
      </div>
      <ol className="rollout-studio-steps">
        {grid.steps.map((s, i) => (
          <li key={`${s.key}:${s.label}`}>
            <input
              aria-label={`Nom de l’étape ${i + 1}`}
              defaultValue={s.label}
              maxLength={60}
              onBlur={(e) => {
                const next = e.target.value.trim();
                if (next === '') e.target.value = s.label;
                else if (next !== s.label) commit(renameGridStep(draft, grid.typeKey, s.key, next));
              }}
            />
            <Button size="sm" variant="ghost" aria-label={`Monter « ${s.label} »`} disabled={i === 0} onClick={() => commit(moveGridStep(draft, grid.typeKey, i, -1))}>
              <Sign kind="up" />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Descendre « ${s.label} »`} disabled={i === grid.steps.length - 1} onClick={() => commit(moveGridStep(draft, grid.typeKey, i, 1))}>
              <Sign kind="down" />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Retirer « ${s.label} »`} disabled={grid.steps.length === 1} onClick={() => commit(removeGridStep(draft, grid.typeKey, s.key))}>
              Retirer
            </Button>
          </li>
        ))}
      </ol>
      <p className="muted small">Une étape retirée quitte la grille. Ses deux dates restent dans la fiche.</p>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={`${id}-new`}>Nouvelle étape</label>
          <input id={`${id}-new`} value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <Button size="sm" className="rollout-studio-add" disabled={label.trim() === '' || grid.steps.length >= STEPS_MAX} onClick={add}>
          Ajouter l’étape
        </Button>
        {choice('kindField', 'Champ de la nature', ['enum'])}
        {choice('placeField', 'Champ du lieu ou du service', ['text', 'enum'])}
        {equipmentTypes.length > 0 && (
          <div className="studio-label">
            <label htmlFor={`${id}-equipmentField`}>Champ du matériel reçu</label>
            <select id={`${id}-equipmentField`} value={grid.equipmentField ?? ''} onChange={(e) => commit(e.target.value === NEW_FIELD ? withGridEquipment(draft, grid.typeKey) : (setGridField(draft, grid.typeKey, 'equipmentField', e.target.value) ?? draft))}>
              <option value="">Aucun</option>
              {equipmentFields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
              {equipmentFields.length === 0 && <option value={NEW_FIELD}>Ajouter un champ « Matériel »</option>}
            </select>
          </div>
        )}
      </div>
      <Button size="sm" variant="ghost" onClick={() => commit(withoutGrid(draft, grid.typeKey))}>
        Retirer cette grille
      </Button>
    </section>
  );
}

const NEW_TYPE = '';

/** Une grille de plus : un modèle de départ, un type nouveau ou un type déjà là, et ses étapes. */
function NewGrid({ draft, commit }: { draft: MethodDefinition; commit: (next: MethodDefinition) => boolean }) {
  const [open, setOpen] = useState(false);
  const [presetKey, setPresetKey] = useState(GRID_PRESETS[1]!.key);
  const preset = GRID_PRESETS.find((p) => p.key === presetKey)!;
  const [typeKey, setTypeKey] = useState(NEW_TYPE);
  const [label, setLabel] = useState(preset.label);
  const [plural, setPlural] = useState(preset.pluralLabel);
  const [steps, setSteps] = useState(preset.steps.join('\n'));
  const pick = (key: string) => {
    const p = GRID_PRESETS.find((x) => x.key === key)!;
    setPresetKey(p.key);
    setLabel(p.label);
    setPlural(p.pluralLabel);
    setSteps(p.steps.join('\n'));
  };
  const named = steps.split('\n').filter((s) => s.trim() !== '');
  const ready = named.length > 0 && named.length <= STEPS_MAX && (typeKey !== NEW_TYPE || label.trim() !== '');
  if (!open)
    return (
      <div>
        <Button size="sm" onClick={() => setOpen(true)}>
          Ajouter une grille…
        </Button>
      </div>
    );
  return (
    <section aria-label="Nouvelle grille" data-rollout-grid="nouvelle">
      <div className="studio-subtitle">Nouvelle grille</div>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor="rollout-new-preset">Partir de</label>
          <select id="rollout-new-preset" value={presetKey} onChange={(e) => pick(e.target.value)}>
            {GRID_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="studio-label">
          <label htmlFor="rollout-new-type">Une ligne est</label>
          <select id="rollout-new-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            <option value={NEW_TYPE}>Un type nouveau</option>
            {gridTypes(draft).map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        {typeKey === NEW_TYPE && (
          <>
            <div className="studio-label">
              <label htmlFor="rollout-new-label">Nom du type</label>
              <input id="rollout-new-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div className="studio-label">
              <label htmlFor="rollout-new-plural">Au pluriel</label>
              <input id="rollout-new-plural" value={plural} maxLength={60} onChange={(e) => setPlural(e.target.value)} />
            </div>
          </>
        )}
        <div className="studio-label">
          <label htmlFor="rollout-new-steps">Étapes, une par ligne ({STEPS_MAX} au plus)</label>
          <textarea id="rollout-new-steps" rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} />
        </div>
      </div>
      <Button
        size="sm"
        disabled={!ready}
        onClick={() => {
          // Refusée, la saisie reste : la raison est écrite dessous.
          if (commit(withRolloutGrid(draft, { ...preset, ...(typeKey === NEW_TYPE ? {} : { typeKey }), label, pluralLabel: plural, steps: named }))) setOpen(false);
        }}
      >
        Ajouter la grille
      </Button>{' '}
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Annuler
      </Button>
    </section>
  );
}
