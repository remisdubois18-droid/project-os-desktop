/**
 * Panneau de l'étape choisie (SM-09, §17, E06) : nom et couleur, documents, réunions (un seul bloc, STU-18), points de validation
 * (la sortie, puis les points ajoutés : SM-14), activités.
 * Titre mis au point à l'ouverture ; Échap rend le focus à l'étape de la frise. Aucune clé ni JSON à l'écran.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { STARTER_MODULE_ID, type MethodDefinition, type MilestoneDef, type ObjectTypeDef } from '../../../core/contracts/method';
import { duplicateStepLabelMessage, duplicateStepLabels } from '../../../core/studio/editing';
import { withClosureDeciderRole, withMilestoneApproval, withPointDeciderRole, type MilestoneTarget } from '../../../core/studio/milestone-editing';
import { Button } from '../../components/ui';
import { FRISE } from './mots-methodes';
import { Fold } from './Fold';
import { fid } from './paths';
import { StepDeliverables } from './StepDeliverables';
import { StepAbout } from './StepFields';
import { StepMeetings } from './StepMeetings';
import { StepColor, StepPoints } from './StepPoints';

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
  onRename,
  onChangeDef,
  onSave,
  onOpenSettings,
  onEscape,
  focusRequest,
  onFocusHandled,
}: {
  def: MethodDefinition;
  stepKey: string;
  onRename: (label: string) => void;
  /** Remplace la méthode (points de validation et couleur de l'étape, SM-14). */
  onChangeDef: (def: MethodDefinition) => void;
  /** Enregistre le brouillon s'il a changé ; `false` : l'enregistrement est refusé. */
  onSave: () => Promise<boolean>;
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
  // STU-07 : une autre étape porte déjà ce nom (un nom vide est signalé ailleurs, il bloque).
  const stepIndex = def.phases.indexOf(step);
  const sameName = [...duplicateStepLabels(def).values()].some((ranks) => ranks.includes(stepIndex));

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
      {/* ERG-20 : le nom et la couleur de l'étape sur une même ligne, avant tout le reste. */}
      <div className="studio-step-identity">
        <div className="studio-label studio-step-name">
          <label htmlFor={nameId}>{FRISE.stepName}</label>
          <input id={nameId} ref={name} value={step.label} maxLength={120} aria-describedby={sameName ? `${nameId}-same` : undefined} onChange={(e) => onRename(e.target.value)} />
          {sameName && (
            <span className="hint studio-hint-warning" id={`${nameId}-same`} role="status" data-same-step-name>
              {duplicateStepLabelMessage(step.label)}
            </span>
          )}
        </div>
        <StepColor def={def} stepKey={stepKey} onChange={onChangeDef} />
      </div>
      <Fold title="Description, durée et pilote">
        <div className="studio-grid">
          <StepAbout def={def} index={stepIndex} onChange={onChangeDef} />
        </div>
      </Fold>
      <h3>Documents à fournir</h3>
      {documents.length > 0 && (
        <ul>
          {documents.map((t) => (
            <li key={t.key}>{t.pluralLabel}</li>
          ))}
        </ul>
      )}
      <StepDeliverables def={def} stepKey={stepKey} onChange={onChangeDef} onSave={onSave} />
      {def.phases[def.phases.length - 1]?.key === stepKey && (
        <StepDeliverables def={def} stepKey={null} onChange={onChangeDef} onSave={onSave} />
      )}
      {/* STU-18 : un seul bloc pour les réunions de l'étape ; les réunions créées au départ du projet y sont dites, s'il y en a. */}
      <StepMeetings
        def={def}
        stepKey={stepKey}
        onChange={onChangeDef}
        withAttendanceOption={def.phases[0]?.key === stepKey}
        starters={meetings.map((m) => m.title)}
      />
      {def.phases[def.phases.length - 1]?.key === stepKey && (
        <StepMeetings def={def} stepKey={null} onChange={onChangeDef} withAttendanceOption={false} />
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
      <StepPoints def={def} stepKey={stepKey} onChange={onChangeDef} />
      <StepDeciders def={def} stepKey={stepKey} onChange={onChangeDef} />
      <h3>Activités</h3>
      {activities.length + startActivities.length === 0 ? (
        <p className="muted">Aucune activité attendue ni proposée au départ.</p>
      ) : (
        <ul>
          {activities.map((t) => (
            <li key={t.key}>À prévoir : {t.pluralLabel}</li>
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
export function StepDeciders({
  def,
  stepKey,
  onChange,
  only,
}: {
  def: MethodDefinition;
  stepKey: string;
  onChange: (def: MethodDefinition) => void;
  /** Ce point seul (son identifiant), ou la clôture seule (panneau du schéma, D-764). */
  only?: { point: string } | 'closure';
}) {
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
  const every: DeciderLine[] = [
    ...points.map((pt, j) => ({
      id: fid('phases', index, 'points', j, 'deciderRole'),
      label: `Rôle décideur du point « ${pt.label} »`,
      value: pt.deciderRole,
      set: (key: string | null) => apply(withPointDeciderRole(def, stepKey, pt.id, key)),
      milestone: pt,
      target: { kind: 'point' as const, phaseKey: stepKey, pointId: pt.id },
      base: ['phases', index, 'points', j],
      name: `du point « ${pt.label} »`,
    })),
    ...(isLast
      ? [
          {
            id: fid('closure', 'deciderRole'),
            label: 'Rôle décideur du jalon de clôture',
            value: def.closure?.deciderRole,
            set: (key: string | null) => apply(withClosureDeciderRole(def, key)),
            milestone: def.closure,
            target: { kind: 'closure' as const },
            base: ['closure'],
            name: 'du jalon de clôture',
          },
        ]
      : []),
  ];
  const lines = only === undefined ? every : every.filter((l) => (l.target.kind === 'point' ? only !== 'closure' && only.point === l.target.pointId : only === 'closure'));
  // Phrase d'information (mandat D-288) : celle d'avant tant qu'aucun jalon du bloc n'est à approbation réservée.
  const anyStrict = lines.some((l) => l.milestone?.strict);
  const anyReserved = lines.some((l) => l.milestone?.approval === 'reserved');
  return (
    <div className="studio-step-deciders" data-step-deciders>
      {only === undefined && <h4>Décideurs attendus</h4>}
      <p className="muted small">
        {anyReserved
          ? anyStrict
            ? 'Le rôle décideur et les délégataires prévus sont rappelés au moment de décider. Selon l’approbation choisie, la décision d’une autre personne est notée ou refusée.'
            : 'Le rôle décideur et les délégataires prévus sont rappelés au moment de décider. Une décision prise par une autre personne est notée dans l’historique.'
          : 'Information seulement : le rôle décideur est rappelé au moment de décider ; il ne donne ni ne retire aucun droit.'}
      </p>
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      {roles.length === 0 && <p className="muted small">Déclarez d’abord un rôle de projet (réglages avancés, partie « Étapes », fiche « Rôles de projet ») pour désigner un décideur.</p>}
      {roles.length > 0 ? (
        lines.map((l) => (
          <div key={l.id}>
            <div className="studio-label">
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
            <MilestoneApprovalControls def={def} milestone={l.milestone} target={l.target} base={l.base} name={l.name} onChange={onChange} />
          </div>
        ))
      ) : (
        <ul>
          {lines.map((l) => (
            <li key={l.id}>
              {l.label} : {labelOf(l.value)}
              {approvalWords(def, l.milestone)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface DeciderLine {
  id: string;
  label: string;
  value: string | undefined;
  set: (key: string | null) => void;
  milestone: MilestoneDef | undefined;
  target: MilestoneTarget;
  base: (string | number)[];
  name: string;
}

/** Approbation d'un jalon en toutes lettres (mandat D-288, EXT-A-4) : rien pour un jalon indicatif (texte d'avant). */
export function approvalWords(def: MethodDefinition, m: MilestoneDef | undefined): string {
  if (m?.approval !== 'reserved' || !m.deciderRole) return '';
  const labels = (m.delegateRoles ?? []).map((k) => def.projectRoles?.find((r) => r.key === k)?.label ?? 'Rôle absent de la méthode');
  return ` — approbation réservée au rôle${m.strict ? ', refusée aux autres' : ''}${labels.length > 0 ? ` ; délégataires prévus : ${labels.join(', ')}` : ''}`;
}

/**
 * Approbation d'un jalon (sortie, point ou clôture ; mandat D-288, EXT-A-4 et EXT-A-7), proposée seulement quand un rôle décideur de la
 * méthode est choisi : « Rôle indicatif » (information, comme avant), « Approbation réservée au rôle » (écart noté) ou « Refuser la décision des
 * autres personnes » (blocage strict, D-770) ; avec les deux dernières, une case par
 * autre rôle de projet (« Délégataires prévus »). Deux boutons d'option plutôt qu'une liste : le bloc « Décideurs attendus » garde une
 * seule liste par jalon (le rôle). Règles pures dans `withMilestoneApproval` (le Studio n'écrit jamais « indicatif » ni une liste
 * vide). Identifiants au chemin du contrat (`….approval`, `….delegateRoles`) : une erreur de validation y mène. Partagé par l'onglet
 * Étapes des réglages (sortie d'étape) et le panneau de l'étape (points, clôture).
 */
export function MilestoneApprovalControls({
  def,
  milestone,
  target,
  base,
  name,
  onChange,
}: {
  def: MethodDefinition;
  milestone: MilestoneDef | undefined;
  target: MilestoneTarget;
  base: (string | number)[];
  /** Fin des libellés : « du jalon de l’étape 1 », « du point « Revue » », « du jalon de clôture ». */
  name: string;
  onChange: (def: MethodDefinition) => void;
}) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const reserved = milestone?.approval === 'reserved';
  const strict = reserved && milestone?.strict === true;
  // Seulement avec un décideur choisi parmi les rôles de la méthode (ou déjà réservé, pour pouvoir revenir au rôle indicatif).
  if (!milestone?.deciderRole || (!reserved && !(def.projectRoles ?? []).some((r) => r.key === milestone.deciderRole))) return null;
  const delegates = milestone.delegateRoles ?? [];
  const candidates = (def.projectRoles ?? []).filter((r) => r.key !== milestone.deciderRole);
  const apply = (r: { def: MethodDefinition } | { refused: string }) => {
    if ('refused' in r) setRefusal(r.refused);
    else {
      setRefusal(null);
      onChange(r.def);
    }
  };
  const radio = fid(...base, 'approval');
  return (
    <div className="studio-milestone-approval" data-milestone-approval={fid(...base)}>
      <fieldset>
        <legend>Approbation {name}</legend>
        <label className="checkbox">
          <input type="radio" name={radio} id={`${radio}-indicative`} checked={!reserved} onChange={() => apply(withMilestoneApproval(def, target, 'indicative'))} />
          Rôle indicatif (information seulement)
        </label>
        <label className="checkbox">
          <input type="radio" name={radio} id={radio} checked={reserved && !strict} onChange={() => apply(withMilestoneApproval(def, target, 'reserved', delegates, false))} />
          Approbation réservée au rôle
        </label>
        <label className="checkbox">
          <input type="radio" name={radio} id={fid(...base, 'strict')} checked={strict} onChange={() => apply(withMilestoneApproval(def, target, 'reserved', delegates, true))} />
          Refuser la décision des autres personnes
        </label>
        {strict && (
          <span className="hint">Seul ce rôle décide, ou un délégataire pendant une absence déclarée. La personne responsable du projet peut inscrire une décision reçue, en disant où et quand elle a été prise.</span>
        )}
      </fieldset>
      {reserved && candidates.length > 0 && (
        <fieldset>
          <legend>Délégataires prévus {name}</legend>
          {candidates.map((r, k) => (
            <label key={r.key} className="checkbox">
              <input
                type="checkbox"
                {...(k === 0 ? { id: fid(...base, 'delegateRoles') } : {})}
                checked={delegates.includes(r.key)}
                onChange={(e) => apply(withMilestoneApproval(def, target, 'reserved', e.target.checked ? [...delegates, r.key] : delegates.filter((x) => x !== r.key)))}
              />
              {r.label}
            </label>
          ))}
          <span className="hint">{strict ? 'La personne qui tient un rôle de délégataire décide seulement pendant une absence déclarée du titulaire.' : 'La personne qui tient un rôle de délégataire décide à la place du titulaire.'}</span>
        </fieldset>
      )}
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
    </div>
  );
}
