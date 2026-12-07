/**
 * Panneau de l'étape choisie (SM-09, §17, E06) : documents, points de validation (la sortie, puis les points ajoutés : SM-14),
 * réunions de départ en lecture, activités. SM-17 (documents) et SM-20 (réunions) l'enrichiront.
 * Titre mis au point à l'ouverture ; Échap rend le focus à l'étape de la frise. Aucune clé ni JSON à l'écran. Sans droit
 * d'écrire, le nom est du texte et rien ne s'édite.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { STARTER_MODULE_ID, type MethodDefinition, type ObjectTypeDef } from '../../../core/contracts/method';
import { withClosureDeciderRole, withPointDeciderRole } from '../../../core/studio/milestone-editing';
import { Button } from '../../components/ui';
import { FRISE } from './mots-methodes';
import { fid } from './paths';
import { StepDeliverables } from './StepDeliverables';
import { StepMeetings } from './StepMeetings';
import { StepPoints } from './StepPoints';

/** Demande de mise au point du panneau : `title` à l'ouverture d'une étape, `name` après l'ajout d'une étape (nom sélectionné). */
export interface PanelFocusRequest {
  kind: 'title' | 'name';
  n: number;
}

const isDocument = (t: ObjectTypeDef): boolean => t.traits.includes('document') || t.traits.includes('deliverable');

interface StarterLine {
  title: string;
  type: ObjectTypeDef | undefined;
}

function starterLines(def: MethodDefinition, stepKey: string): StarterLine[] {
  const block = def.modules?.[STARTER_MODULE_ID] as { items?: unknown } | undefined;
  const items = Array.isArray(block?.items) ? (block.items as { typeKey?: unknown; title?: unknown; phase?: unknown }[]) : [];
  return items
    .filter((i) => i && i.phase === stepKey && typeof i.title === 'string')
    .map((i) => ({ title: i.title as string, type: def.objectTypes.find((t) => t.key === i.typeKey) }));
}

export function StepPanel({
  def,
  stepKey,
  canEdit,
  onRename,
  onChangeDef,
  onOpenSettings,
  onEscape,
  focusRequest,
  onFocusHandled,
}: {
  def: MethodDefinition;
  stepKey: string;
  canEdit: boolean;
  onRename: (label: string) => void;
  /** Remplace la méthode (points de validation et couleur de l'étape, SM-14) ; sans lui, le panneau reste en lecture. */
  onChangeDef?: (def: MethodDefinition) => void;
  onOpenSettings: () => void;
  /** Échap dans le panneau : le focus retourne à l'étape de la frise. */
  onEscape?: () => void;
  focusRequest?: PanelFocusRequest | null;
  /** La demande de mise au point a été traitée : l'appelant l'efface (jamais rejouée à un montage ultérieur). */
  onFocusHandled?: () => void;
}) {
  const step = def.phases.find((p) => p.key === stepKey);
  const title = useRef<HTMLHeadingElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const nameId = useId();
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.kind === 'name' && name.current) {
      name.current.focus();
      name.current.select();
    } else title.current?.focus();
    onFocusHandled?.();
  }, [focusRequest]);
  if (!step) return null;

  const expected = (step.deliverableTypes ?? []).map((k) => def.objectTypes.find((t) => t.key === k)).filter((t): t is ObjectTypeDef => t !== undefined);
  const documents = expected.filter(isDocument);
  const activities = expected.filter((t) => !isDocument(t) && !t.traits.includes('meeting'));
  const starters = starterLines(def, stepKey);
  const meetings = starters.filter((s) => s.type?.traits.includes('meeting'));
  const startActivities = starters.filter((s) => !s.type?.traits.includes('meeting'));
  const exit = step.exit;
  const decider = def.projectRoles?.find((r) => r.key === exit?.deciderRole)?.label;

  return (
    <section
      className="studio-step-panel"
      aria-label={`Étape ${step.label}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented && onEscape) {
          e.stopPropagation();
          onEscape();
        }
      }}
    >
      <h2 tabIndex={-1} ref={title}>
        {step.label}
      </h2>
      {canEdit && (
        <div className="studio-label">
          <label htmlFor={nameId}>{FRISE.stepName}</label>
          <input id={nameId} ref={name} value={step.label} maxLength={120} onChange={(e) => onRename(e.target.value)} />
        </div>
      )}
      <h3>Documents à fournir</h3>
      {documents.length === 0 ? (
        <p className="muted">Aucun document attendu à cette étape.</p>
      ) : (
        <ul>
          {documents.map((t) => (
            <li key={t.key}>{t.pluralLabel}</li>
          ))}
        </ul>
      )}
      <StepDeliverables def={def} stepKey={stepKey} canEdit={canEdit && onChangeDef !== undefined} onChange={onChangeDef ?? (() => undefined)} />
      {def.phases[def.phases.length - 1]?.key === stepKey && (
        <StepDeliverables def={def} stepKey={null} canEdit={canEdit && onChangeDef !== undefined} onChange={onChangeDef ?? (() => undefined)} />
      )}
      <StepMeetings def={def} stepKey={stepKey} canEdit={canEdit && onChangeDef !== undefined} onChange={onChangeDef ?? (() => undefined)} withAttendanceOption={def.phases[0]?.key === stepKey} />
      {def.phases[def.phases.length - 1]?.key === stepKey && (
        <StepMeetings def={def} stepKey={null} canEdit={canEdit && onChangeDef !== undefined} onChange={onChangeDef ?? (() => undefined)} withAttendanceOption={false} />
      )}
      <h3>Points de validation</h3>
      {exit ? (
        <ul>
          <li>
            {exit.label ?? 'Passage à l’étape suivante'} — sortie de l’étape — obligatoire
            {exit.checks.length > 0 ? ` — ${exit.checks.length} prérequis` : ''} — exception justifiée : {exit.derogable ? 'oui' : 'non'}
            {decider ? ` — décideur : ${decider}` : ''}
          </li>
        </ul>
      ) : (step.points ?? []).length === 0 ? (
        <p className="muted">Aucun point de validation : le passage à l’étape suivante se décide sans prérequis.</p>
      ) : (
        <p className="muted">Le passage à l’étape suivante se décide sans prérequis propres à la sortie.</p>
      )}
      <StepPoints def={def} stepKey={stepKey} canEdit={canEdit && onChangeDef !== undefined} onChange={onChangeDef ?? (() => undefined)} />
      <StepDeciders def={def} stepKey={stepKey} canEdit={canEdit && onChangeDef !== undefined} onChange={onChangeDef ?? (() => undefined)} />
      <h3>Réunions</h3>
      {meetings.length === 0 ? (
        <p className="muted">Aucune réunion de départ pour cette étape.</p>
      ) : (
        <ul>
          {meetings.map((m, i) => (
            <li key={i}>{m.title}</li>
          ))}
        </ul>
      )}
      <h3>Activités</h3>
      {activities.length + startActivities.length === 0 ? (
        <p className="muted">Aucune activité attendue ni proposée au départ.</p>
      ) : (
        <ul>
          {activities.map((t) => (
            <li key={t.key}>{t.pluralLabel} attendus</li>
          ))}
          {startActivities.map((s, i) => (
            <li key={i}>{s.title}</li>
          ))}
        </ul>
      )}
      <p>
        <Button size="sm" onClick={onOpenSettings}>
          {FRISE.openSettings}
        </Button>
      </p>
    </section>
  );
}

/**
 * Rôle décideur des points de validation de l'étape et, sur la dernière étape, du jalon de clôture (mandat D-288, EXT-A-10), sur le
 * modèle du décideur de la sortie (onglet Étapes des réglages). Information seulement : ce choix ne donne ni ne retire aucun droit.
 * Identifiants au chemin du contrat (`phases[i].points[j].deciderRole`, `closure.deciderRole`) : une erreur de validation y mène.
 * Un rôle cité mais absent de la méthode reste affiché (« Rôle absent de la méthode ») pour être corrigé, jamais effacé en silence.
 */
function StepDeciders({ def, stepKey, canEdit, onChange }: { def: MethodDefinition; stepKey: string; canEdit: boolean; onChange: (def: MethodDefinition) => void }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const index = def.phases.findIndex((p) => p.key === stepKey);
  const step = def.phases[index];
  if (!step) return null;
  const points = step.points ?? [];
  const isLast = index === def.phases.length - 1;
  if (points.length === 0 && !isLast) return null;
  const roles = def.projectRoles ?? [];
  const labelOf = (key: string | undefined) => (key ? (roles.find((r) => r.key === key)?.label ?? 'Rôle absent de la méthode') : 'aucun');
  const apply = (r: { def: MethodDefinition } | { refused: string }) => {
    if ('refused' in r) setRefusal(r.refused);
    else {
      setRefusal(null);
      onChange(r.def);
    }
  };
  const lines = [
    ...points.map((pt, j) => ({ id: fid('phases', index, 'points', j, 'deciderRole'), label: `Rôle décideur du point « ${pt.label} »`, value: pt.deciderRole, set: (key: string | null) => apply(withPointDeciderRole(def, stepKey, pt.id, key)) })),
    ...(isLast ? [{ id: fid('closure', 'deciderRole'), label: 'Rôle décideur du jalon de clôture', value: def.closure?.deciderRole, set: (key: string | null) => apply(withClosureDeciderRole(def, key)) }] : []),
  ];
  return (
    <div className="studio-step-deciders" data-step-deciders>
      <h4>Décideurs attendus</h4>
      <p className="muted small">Information seulement : le rôle décideur est rappelé au moment de décider ; il ne donne ni ne retire aucun droit.</p>
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      {canEdit && roles.length === 0 && <p className="muted small">Déclarez d’abord un rôle de projet (réglages détaillés, onglet Étapes) pour désigner un décideur.</p>}
      {canEdit && roles.length > 0 ? (
        lines.map((l) => (
          <div className="studio-label" key={l.id}>
            <label htmlFor={l.id}>{l.label}</label>
            <select id={l.id} value={l.value ?? ''} onChange={(e) => l.set(e.target.value || null)}>
              <option value="">— Aucun —</option>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
              {l.value && !roles.some((r) => r.key === l.value) && <option value={l.value}>Rôle absent de la méthode</option>}
            </select>
          </div>
        ))
      ) : (
        <ul>
          {lines.map((l) => (
            <li key={l.id}>
              {l.label} : {labelOf(l.value)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
