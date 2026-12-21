/**
 * Réunions attendues d'une étape, ou de la fin du projet, dans le Studio (SM-20, §7, D-139 Q-FOURNI, ARB-R-30). Une réunion a un nom,
 * un objectif, un type de réunion, des rôles, une obligation (« Obligatoire » : le passage est refusé tant qu'elle n'est pas tenue ;
 * « Facultative » : jamais) et, s'il y en a, le point de validation qui la demande ; sans point, elle est contrôlée à la sortie de
 * l'étape (à la clôture pour la fin du projet). La case « Contrôler les présences » est l'option de la méthode, cochée par défaut.
 * Sans droit d'écrire, rien ne s'édite : tout reste écrit. Aucune clé ni aucun identifiant à l'écran.
 */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { ExpectedMeeting } from '../../../core/contracts/method-v2';
import { pointChoices } from '../../../core/studio/deliverable-editing';
import {
  addMeeting,
  addMeetingKind,
  attendanceCheckOn,
  homonymMeetingKind,
  homonymMeetingKindText,
  MEETING_KIND_ADDED,
  MEETING_KIND_LABEL,
  MEETING_KIND_MISSING,
  meetingKinds,
  meetingsAt,
  meetingTypeChoices,
  removeMeeting,
  roleChoices,
  setAttendanceCheck,
  updateMeeting,
  type MeetingPatch,
} from '../../../core/studio/meeting-editing';
import { Button } from '../../components/ui';

const OBLIGATION_LABELS = { required: 'Obligatoire', optional: 'Facultative' } as const;
const EXIT_CHOICE = 'La sortie de l’étape';

export interface StepMeetingsProps {
  def: MethodDefinition;
  stepKey: string | null;
  canEdit: boolean;
  onChange: (def: MethodDefinition) => void;
  /** Montre l'option « Contrôler les présences » (une seule fois dans le panneau : la méthode n'en a qu'une). */
  withAttendanceOption?: boolean;
  /** STU-18 : titres des réunions créées au départ du projet pour cette étape, dites dans ce même bloc (rien s'il n'y en a pas). */
  starters?: readonly string[];
}

export function StepMeetings({ def, stepKey, canEdit, onChange, withAttendanceOption = true, starters = [] }: StepMeetingsProps) {
  // Dernier refus de l'écran : il disparaît à l'action suivante.
  const [refusal, setRefusal] = useState<string | null>(null);
  // Dernier ajout fait d'un clic (type « Réunion ») : dit, puis effacé à l'action suivante.
  const [done, setDone] = useState<string | null>(null);
  const meetings = meetingsAt(def, stepKey);
  const types = meetingTypeChoices(def);
  const roles = roleChoices(def);
  const choices = stepKey === null ? [] : pointChoices(def, stepKey);
  const typeName = (m: ExpectedMeeting) => types.find((t) => t.key === m.meetingType)?.label;
  const pointName = (m: ExpectedMeeting) => choices.find((p) => p.id === m.point)?.label;
  const roleNames = (m: ExpectedMeeting) => (m.roles ?? []).map((k) => roles.find((r) => r.key === k)?.label).filter((x): x is string => !!x);
  const refuse = (text: string) => {
    setDone(null);
    setRefusal(text);
  };
  const apply = (next: MethodDefinition) => {
    setRefusal(null);
    setDone(null);
    onChange(next);
  };
  // Demande D2 de s05 : sans sorte « réunion », le refus est suivi d'un geste pour l'ajouter, puis la réunion demandée.
  const missingKind = canEdit && refusal === MEETING_KIND_MISSING && meetingKinds(def).length === 0;
  const homonym = missingKind ? homonymMeetingKind(def) : undefined;
  const addKindThenMeeting = () => {
    const k = addMeetingKind(def);
    if ('refused' in k) return refuse(k.refused);
    const m = addMeeting(k.def, stepKey);
    if ('refused' in m) {
      apply(k.def);
      return refuse(m.refused);
    }
    apply(m.def);
    setDone(MEETING_KIND_ADDED);
  };
  const presences = attendanceCheckOn(def);
  // Lecture seule et rien à dire : rien à montrer.
  if (!canEdit && meetings.length === 0 && !withAttendanceOption && starters.length === 0) return null;
  const patch = (m: ExpectedMeeting, change: MeetingPatch) => {
    const r = updateMeeting(def, m.id, change);
    if ('refused' in r) refuse(r.refused);
    else apply(r.def);
  };

  return (
    <div className="studio-step-meetings" data-step-meetings>
      <h3>{stepKey === null ? 'Réunions à tenir à la fin du projet' : 'Réunions à tenir'}</h3>
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      {missingKind &&
        (homonym ? (
          <p className="muted small">{homonymMeetingKindText(homonym.label)}</p>
        ) : (
          <p>
            <Button size="sm" onClick={addKindThenMeeting}>
              {`Ajouter le type « ${MEETING_KIND_LABEL} »`}
            </Button>
          </p>
        ))}
      {done && (
        <p role="status" className="small">
          {done}
        </p>
      )}
      {meetings.length === 0 && <p className="muted small">{stepKey === null ? 'Aucune réunion attendue à la fin du projet.' : canEdit ? 'Aucune réunion nommée : ajoutez-en une ci-dessous.' : 'Aucune réunion attendue à cette étape.'}</p>}
      {meetings.map((m, j) => {
        if (!canEdit) {
          return (
            <p key={m.id} className="small" data-meeting={j + 1}>
              <strong>{m.label}</strong> — {OBLIGATION_LABELS[m.obligation]}
              {typeName(m) ? ` — ${typeName(m)}` : ''}
              {pointName(m) ? ` — demandée pour « ${pointName(m)} »` : ''}
              {roleNames(m).length > 0 ? ` — rôles : ${roleNames(m).join(', ')}` : ''}
              {m.objective ? ` — ${m.objective}` : ''}
            </p>
          );
        }
        return (
          <fieldset key={m.id} className="studio-card studio-meeting" data-meeting={j + 1}>
            <legend>
              {m.label || `Réunion ${j + 1}`} — {OBLIGATION_LABELS[m.obligation]}
            </legend>
            {m.objective && <p className="muted small">Objectif : {m.objective}</p>}
            <div className="studio-grid">
              <label className="studio-inline-label">
                Nom <input aria-label={`Nom de la réunion « ${m.label} »`} value={m.label} maxLength={120} onChange={(e) => patch(m, { label: e.target.value })} />
              </label>
              <label className="studio-inline-label">
                Obligation{' '}
                <select aria-label={`Obligation de la réunion « ${m.label} »`} value={m.obligation} onChange={(e) => patch(m, { obligation: e.target.value as ExpectedMeeting['obligation'] })}>
                  <option value="optional">{OBLIGATION_LABELS.optional}</option>
                  <option value="required">{OBLIGATION_LABELS.required}</option>
                </select>
              </label>
              {types.length > 0 && (
                <label className="studio-inline-label">
                  Type de réunion{' '}
                  <select aria-label={`Type de la réunion « ${m.label} »`} value={m.meetingType ?? ''} onChange={(e) => patch(m, { meetingType: e.target.value || null })}>
                    <option value="">Aucun</option>
                    {types.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {stepKey !== null && (
                <label className="studio-inline-label">
                  Demandée pour{' '}
                  <select aria-label={`Point de validation qui demande la réunion « ${m.label} »`} value={m.point ?? ''} onChange={(e) => patch(m, { point: e.target.value || null })}>
                    <option value="">{EXIT_CHOICE}</option>
                    {choices.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="studio-inline-label">
                Objectif{' '}
                <textarea aria-label={`Objectif de la réunion « ${m.label} »`} rows={2} maxLength={2000} value={m.objective ?? ''} onChange={(e) => patch(m, { objective: e.target.value || null })} />
              </label>
            </div>
            {roles.length > 0 && (
              <fieldset className="studio-inline-label">
                <legend className="small">Rôles attendus</legend>
                {roles.map((r) => (
                  <label key={r.key} className="studio-inline-label">
                    <input
                      type="checkbox"
                      aria-label={`Rôle « ${r.label} » attendu à la réunion « ${m.label} »`}
                      checked={(m.roles ?? []).includes(r.key)}
                      onChange={(e) => patch(m, { roles: e.target.checked ? [...(m.roles ?? []), r.key] : (m.roles ?? []).filter((k) => k !== r.key) })}
                    />{' '}
                    {r.label}
                  </label>
                ))}
              </fieldset>
            )}
            <div className="studio-card-actions" role="group" aria-label={`Actions de la réunion « ${m.label} »`}>
              <Button
                size="sm"
                aria-label={`Retirer la réunion « ${m.label} »`}
                onClick={() => {
                  const r = removeMeeting(def, m.id);
                  if ('refused' in r) refuse(r.refused);
                  else apply(r.def);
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
              const r = addMeeting(def, stepKey);
              if ('refused' in r) refuse(r.refused);
              else apply(r.def);
            }}
          >
            Ajouter une réunion
          </Button>
        </p>
      )}
      {starters.length > 0 && (
        <p className="small" data-starter-meetings>
          {starters.length === 1 ? 'Réunion créée au départ du projet : ' : 'Réunions créées au départ du projet : '}
          {starters.join(', ')}.
        </p>
      )}
      {withAttendanceOption &&
        (canEdit ? (
          <p>
            <label className="studio-inline-label">
              <input type="checkbox" aria-label="Contrôler les présences à la fin d’une réunion" checked={presences} onChange={(e) => apply(setAttendanceCheck(def, e.target.checked))} /> Contrôler les présences à la fin d’une réunion
            </label>
            <span className="muted small"> Coché : une réunion ne se termine qu’une fois la présence de chaque participant indiquée.</span>
          </p>
        ) : (
          <p className="small">Présences à la fin d’une réunion : {presences ? 'contrôlées' : 'non contrôlées'}.</p>
        ))}
    </div>
  );
}
