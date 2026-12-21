/**
 * Points de validation d'une étape dans le Studio (SM-14, D-139 Q-VALIDATIONS) : plusieurs par étape, deux niveaux
 * (« Pour information » n'arrête rien, « Obligatoire » refuse le passage tant que le point n'est pas décidé), exception justifiée
 * réglée point par point, et couleur de l'étape toujours écrite avec son nom (jamais l'échantillon seul). Sans droit d'écrire,
 * rien ne s'édite : les niveaux restent écrits. Aucune clé ni aucun identifiant à l'écran.
 * ERG-20 : la couleur de l'étape (`StepColor`) se règle sous le nom de l'étape, plus au milieu des points de validation.
 */
import { useId, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { PointLevel } from '../../../core/contracts/method-v2';
import { addPoint, colorLabel, detachmentSentence, movePoint, removePoint, setPointLevel, STEP_COLORS, withStepColor } from '../../../core/studio/milestone-editing';
import { Button } from '../../components/ui';
import { MilestoneEditor } from './MilestoneEditor';

const LEVEL_LABELS: Record<PointLevel, string> = { info: 'Pour information', required: 'Obligatoire' };

/**
 * Couleur de l'étape (SM-14 ; ERG-20) : une liste de 200 points de large, sur la ligne du nom de l'étape. La couleur est toujours
 * écrite avec son nom : dans la liste quand on peut la changer, à côté de l'échantillon sinon. Sans couleur, aucun échantillon
 * (un carré vide se prenait pour une case à cocher).
 */
export function StepColor({ def, stepKey, canEdit, onChange }: { def: MethodDefinition; stepKey: string; canEdit: boolean; onChange: (def: MethodDefinition) => void }) {
  const id = useId();
  const step = def.phases.find((p) => p.key === stepKey);
  if (!step) return null;
  const color = step.color;
  // Une couleur enregistrée avec une autre casse (méthode reçue) reste reconnue : la liste montre son nom, jamais « Aucune ».
  const match = STEP_COLORS.find((c) => c.value.toLowerCase() === (color ?? '').toLowerCase());
  const known = match !== undefined;
  return (
    <div className="studio-label studio-step-color" data-step-color>
      {canEdit ? <label htmlFor={id}>Couleur de l’étape</label> : <span>Couleur de l’étape</span>}
      <span className="studio-color-row">
        {color && <span className="studio-swatch" aria-hidden={true} style={{ background: color }} />}
        {canEdit ? (
          <select id={id} value={match?.value ?? color ?? ''} onChange={(e) => onChange(withStepColor(def, stepKey, e.target.value || null))}>
            <option value="">Aucune</option>
            {STEP_COLORS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.name}
              </option>
            ))}
            {color && !known && <option value={color}>{colorLabel(color)}</option>}
          </select>
        ) : (
          <span className="studio-color-name">{colorLabel(color)}</span>
        )}
      </span>
    </div>
  );
}

export function StepPoints({ def, stepKey, canEdit, onChange }: { def: MethodDefinition; stepKey: string; canEdit: boolean; onChange: (def: MethodDefinition) => void }) {
  // Dernier refus ou dernière information de l'écran : il disparaît à l'action suivante.
  const [refusal, setRefusal] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const index = def.phases.findIndex((p) => p.key === stepKey);
  const step = def.phases[index];
  if (!step) return null;
  const points = step.points ?? [];
  const apply = (next: MethodDefinition) => {
    setRefusal(null);
    setNotice(null);
    onChange(next);
  };

  return (
    <div className="studio-step-points" data-step-points>
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      {notice && (
        <p role="status" className="banner banner-info">
          {notice}
        </p>
      )}
      {points.length === 0 && <p className="muted small">Aucun autre point de validation dans cette étape.</p>}
      {points.map((pt, j) => {
        const level = pt.level;
        const name = `Point de validation ${j + 1}`;
        if (!canEdit) {
          return (
            <p key={pt.id} className="small" data-point={j + 1}>
              <strong>{pt.label}</strong> — {LEVEL_LABELS[level]}
              {level === 'required' ? ` — exception justifiée : ${pt.derogable ? 'oui' : 'non'}` : ''}
              {pt.checks.length > 0 ? ` — ${pt.checks.length} prérequis` : ''}
            </p>
          );
        }
        return (
          <fieldset key={pt.id} className="studio-card studio-point" data-point={j + 1}>
            <legend>
              {name} — {LEVEL_LABELS[level]}
            </legend>
            <div className="studio-grid">
              <label className="studio-inline-label">
                Niveau{' '}
                <select
                  aria-label={`Niveau du point « ${pt.label} »`}
                  value={level}
                  onChange={(e) => {
                    const r = setPointLevel(def, stepKey, pt.id, e.target.value as PointLevel);
                    if ('refused' in r) setRefusal(r.refused);
                    else apply(r.def);
                  }}
                >
                  <option value="info">{LEVEL_LABELS.info}</option>
                  <option value="required">{LEVEL_LABELS.required}</option>
                </select>
              </label>
              <label className="studio-inline-label">
                Description{' '}
                <textarea
                  aria-label={`Description du point « ${pt.label} »`}
                  rows={2}
                  maxLength={2000}
                  value={pt.description ?? ''}
                  onChange={(e) => {
                    const { description: _d, ...rest } = pt;
                    apply({ ...def, phases: def.phases.map((p) => (p.key === stepKey ? { ...p, points: points.map((x) => (x.id === pt.id ? (e.target.value ? { ...rest, description: e.target.value } : rest) : x)) } : p)) });
                  }}
                />
              </label>
            </div>
            <MilestoneEditor
              def={def}
              milestone={pt}
              phase={step}
              base={['phases', index, 'points', j]}
              title={name}
              exceptionAllowed={level === 'required'}
              withIds={true}
              onChange={(m) => {
                const next = { ...pt, ...(m ?? { checks: [] }), label: m?.label ?? '' };
                apply({ ...def, phases: def.phases.map((p) => (p.key === stepKey ? { ...p, points: points.map((x) => (x.id === pt.id ? (next as typeof pt) : x)) } : p)) });
              }}
            />
            <div className="studio-card-actions" role="group" aria-label={`Actions du point « ${pt.label} »`}>
              <Button size="sm" disabled={j === 0} aria-label={`Monter le point « ${pt.label} »`} onClick={() => apply(movePoint(def, stepKey, pt.id, -1))}>
                Monter
              </Button>
              <Button size="sm" disabled={j === points.length - 1} aria-label={`Descendre le point « ${pt.label} »`} onClick={() => apply(movePoint(def, stepKey, pt.id, 1))}>
                Descendre
              </Button>
              <Button
                size="sm"
                aria-label={`Retirer le point « ${pt.label} »`}
                onClick={() => {
                  const r = removePoint(def, stepKey, pt.id);
                  if ('refused' in r) {
                    setNotice(null);
                    setRefusal(r.refused);
                    return;
                  }
                  apply(r.def);
                  setNotice(detachmentSentence(pt.label, r.documents, r.meetings, r.after));
                }}
              >
                Retirer
              </Button>
            </div>
          </fieldset>
        );
      })}
      {canEdit && (
        <p>
          <Button
            size="sm"
            onClick={() => {
              const r = addPoint(def, stepKey);
              if ('refused' in r) setRefusal(r.refused);
              else apply(r.def);
            }}
          >
            Ajouter un point de validation
          </Button>
        </p>
      )}
    </div>
  );
}
