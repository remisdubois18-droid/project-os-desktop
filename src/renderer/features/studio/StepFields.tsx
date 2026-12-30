/**
 * Réglages d'une étape partagés par la partie « Étapes » des réglages avancés et par le panneau du schéma (D-763) : description, durée
 * indicative, rôle pilote, rôle décideur de la sortie. Identifiants au chemin du contrat : une erreur de validation y mène.
 */
import type { MethodDefinition, PhaseDef } from '../../../core/contracts/method';
import type { DurationUnit } from '../../../core/contracts/method-v2';
import { withMilestoneDecider } from '../../../core/studio/milestone-editing';
import { fid } from './paths';

/** SM-33 (D-145) : unité des durées d'étape d'une méthode ; absente de la définition, « jours du calendrier ». */
export const unitOf = (def: MethodDefinition): DurationUnit => (def.durationUnit === 'work' ? 'work' : 'calendar');

export const withStep = (def: MethodDefinition, index: number, change: (p: PhaseDef) => PhaseDef): MethodDefinition => ({ ...def, phases: def.phases.map((x, j) => (j === index ? change(x) : x)) });

/**
 * Pilote (phase) ou décideur (jalon de sortie) : clé de rôle de projet, ou aucune. Décideur : règle unique `withMilestoneDecider`
 * (retirer le décideur retire l'approbation réservée et les délégataires, mandat D-288).
 */
function withPhaseRole(p: PhaseDef, as: 'owner' | 'decider', key: string): PhaseDef {
  if (as === 'owner') {
    const { ownerRole: _o, ...rest } = p;
    return key ? { ...rest, ownerRole: key } : rest;
  }
  return { ...p, exit: withMilestoneDecider(p.exit ?? { checks: [] }, key || null) };
}

export interface StepFieldProps {
  def: MethodDefinition;
  index: number;
  onChange: (def: MethodDefinition) => void;
}

/** Rôle pilote de l'étape, ou rôle décideur de sa sortie ; rien tant que la méthode n'a pas de rôle de projet. */
export function StepRoleField({ def, index: i, as, onChange }: StepFieldProps & { as: 'owner' | 'decider' }) {
  const p = def.phases[i];
  const roles = def.projectRoles ?? [];
  if (!p || roles.length === 0) return null;
  const id = as === 'owner' ? fid('phases', i, 'ownerRole') : fid('phases', i, 'exit', 'deciderRole');
  return (
    <div className="studio-label">
      <label htmlFor={id}>{as === 'owner' ? `Rôle pilote de l’étape ${i + 1}` : `Rôle décideur du jalon de l’étape ${i + 1}`}</label>
      <select id={id} value={(as === 'owner' ? p.ownerRole : p.exit?.deciderRole) ?? ''} onChange={(e) => onChange(withStep(def, i, (x) => withPhaseRole(x, as, e.target.value)))}>
        <option value="">— Aucun —</option>
        {roles.map((r) => (
          <option key={r.key} value={r.key}>
            {r.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Date de la fiche du projet que la fin de l'étape reprend (D-1376) ; rien tant que la fiche n'a pas de champ « date ». */
function StepSheetDate({ def, index: i, onChange }: StepFieldProps) {
  const p = def.phases[i];
  const dates = def.projectFields.filter((f) => f.type === 'date');
  if (!p || (dates.length === 0 && !p.endField)) return null;
  const id = fid('phases', i, 'endField');
  return (
    <div className="studio-label">
      <label htmlFor={id}>Fin de l’étape {i + 1}, reprise de la fiche du projet</label>
      <select
        id={id}
        value={p.endField ?? ''}
        onChange={(e) =>
          onChange(
            withStep(def, i, (x) => {
              const { endField: _e, ...rest } = x;
              return e.target.value ? { ...rest, endField: e.target.value } : rest;
            }),
          )
        }
      >
        <option value="">— Aucune —</option>
        {p.endField && !dates.some((f) => f.key === p.endField) && <option value={p.endField}>Champ retiré de la fiche</option>}
        {dates.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
      <span className="hint">Le jalon de sortie prend cette date, et la suit tant que personne n’en choisit une autre.</span>
    </div>
  );
}

/** Description, durée indicative, date reprise de la fiche et rôle pilote de l'étape. */
export function StepAbout({ def, index: i, onChange }: StepFieldProps) {
  const p = def.phases[i];
  if (!p) return null;
  return (
    <>
      <div className="studio-label">
        <label htmlFor={fid('phases', i, 'description')}>Description de l’étape {i + 1}</label>
        <input
          id={fid('phases', i, 'description')}
          value={p.description ?? ''}
          maxLength={2000}
          onChange={(e) =>
            onChange(
              withStep(def, i, (x) => {
                const { description: _d, ...rest } = x;
                return e.target.value ? { ...rest, description: e.target.value } : rest;
              }),
            )
          }
        />
      </div>
      <div className="studio-label">
        <label htmlFor={fid('phases', i, 'suggestedDurationDays')}>
          Durée indicative de l’étape {i + 1} ({unitOf(def) === 'work' ? 'jours de travail' : 'jours'}, facultatif)
        </label>
        <input
          id={fid('phases', i, 'suggestedDurationDays')}
          type="number"
          min={1}
          max={3650}
          step={1}
          value={p.suggestedDurationDays ?? ''}
          onChange={(e) =>
            onChange(
              withStep(def, i, (x) => {
                const { suggestedDurationDays: _s, ...rest } = x;
                // Valeur saisie telle quelle (même invalide) : la validation de la méthode l'explique.
                return e.target.value === '' ? rest : { ...rest, suggestedDurationDays: Number(e.target.value) };
              }),
            )
          }
        />
        <span className="hint">Sert à suggérer la date du jalon de sortie ; jamais imposée.</span>
      </div>
      <StepSheetDate def={def} index={i} onChange={onChange} />
      <StepRoleField def={def} index={i} as="owner" onChange={onChange} />
    </>
  );
}
