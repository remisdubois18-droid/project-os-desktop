/**
 * Panneau de la case choisie dans le schéma de la méthode (D-764) : un document, une réunion, une validation, la sortie d'une étape, la fin du
 * projet, des statuts, les règles ou les rôles. Les réglages sont les composants des autres écrans, jamais une copie. L'étape garde `StepPanel`.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { canDuplicate, duplicateElement } from '../../../core/studio/duplicate';
import { gateLabel, stepOfItem, type MapItem } from '../../../core/studio/method-map';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { END_TITLE, type MapElement, type MapEdit } from './MethodMap';
import { statutsSansPrefixe } from './mots-methodes';
import { RulesEditor } from './RulesEditor';
import { StepDeliverables } from './StepDeliverables';
import { ProjectClosure, StepExit, StepExitDecider } from './StepExit';
import { StepMeetings } from './StepMeetings';
import { StepDeciders, type PanelFocusRequest } from './StepPanel';
import { StepPoints } from './StepPoints';
import { ProjectRolesEditor } from './ViewsPhasesEditor';
import { WorkflowsEditor } from './WorkflowsEditor';

export type ElementItem = Exclude<MapItem, { kind: 'step' }>;

/** Ces réglages demandent toute la largeur : leur panneau se place sous le schéma. */
export const isWidePanel = (item: MapItem | null): boolean => item?.kind === 'workflow' || item?.kind === 'rules';

export interface ElementPanelProps {
  def: MethodDefinition;
  item: ElementItem;
  onPick: (item: MapItem) => void;
  /** Range le document ou la réunion dans une autre étape (`null` : la fin du projet). */
  onMove: MapEdit['onMove'];
  onChange: (def: MethodDefinition) => void;
  /** Enregistre le brouillon s'il a changé ; `false` : l'enregistrement est refusé. */
  onSave: () => Promise<boolean>;
  /** Échap, ou « Fermer » : le focus retourne à la case. */
  onEscape: () => void;
  focusRequest?: PanelFocusRequest | null;
  onFocusHandled?: () => void;
}

/** Valeurs de la liste « Étape » qui ne sont pas un rang : une étape que la méthode n'a plus, la fin du projet. */
const LOST = -1;
const END = -2;

/** « Étape » d'un document ou d'une réunion : le même geste que glisser sa case. */
function StepChoice({ def, item, onMove }: { def: MethodDefinition; item: MapElement; onMove: MapEdit['onMove'] }) {
  const id = useId();
  const step = stepOfItem(def, item) ?? null;
  const rank = step === null ? END : def.phases.findIndex((p) => p.key === step);
  return (
    <div className="studio-label">
      <label htmlFor={id}>Étape</label>
      <select
        id={id}
        value={rank}
        onChange={(e) => onMove(item, def.phases[Number(e.target.value)]?.key ?? null)}
      >
        {rank === LOST && (
          <option value={LOST} disabled>
            Étape absente de la méthode
          </option>
        )}
        {def.phases.map((p, i) => (
          <option key={p.key} value={i}>
            {i + 1}. {p.label}
          </option>
        ))}
        <option value={END}>{END_TITLE}</option>
      </select>
    </div>
  );
}

export function ElementPanel({ def, item, onPick, onMove, onChange, onSave, onEscape, focusRequest, onFocusHandled }: ElementPanelProps) {
  const root = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const toast = useToast();
  useEffect(() => {
    if (!focusRequest) return;
    const name = focusRequest.kind === 'name' ? root.current?.querySelector<HTMLInputElement>('input:not([type="checkbox"], [type="radio"])') : null;
    if (name) {
      name.focus();
      name.select();
    } else title.current?.focus();
    onFocusHandled?.();
  }, [focusRequest, onFocusHandled]);

  const stepKey = stepOfItem(def, item) ?? null;
  const index = def.phases.findIndex((p) => p.key === stepKey);
  const step = def.phases[index];
  const place = step ? `Étape ${index + 1}, ${step.label}` : stepKey === null ? END_TITLE : 'étape absente de la méthode';
  const edit = { def, onChange };
  const rolesHint = (def.projectRoles ?? []).length === 0 && (
    <p>
      <Button size="sm" onClick={() => onPick({ kind: 'roles' })}>
        Ajouter les rôles de projet
      </Button>
    </p>
  );
  const last = def.phases.at(-1)?.key;

  const [heading, where, body] = ((): [string, string, ReactNode] => {
    switch (item.kind) {
      case 'document':
        return [
          def.deliverables?.find((d) => d.id === item.id)?.label ?? '',
          `Document · ${place}`,
          <>
            <StepChoice def={def} item={item} onMove={onMove} />
            <StepDeliverables {...edit} stepKey={stepKey} onSave={onSave} only={item.id} />
          </>,
        ];
      case 'meeting':
        return [
          def.expectedMeetings?.find((m) => m.id === item.id)?.label ?? '',
          `Réunion · ${place}`,
          <>
            <StepChoice def={def} item={item} onMove={onMove} />
            <StepMeetings {...edit} stepKey={stepKey} withAttendanceOption={false} only={item.id} />
          </>,
        ];
      case 'point':
        return [
          step?.points?.find((p) => p.id === item.id)?.label ?? '',
          `Validation · ${place}`,
          <>
            <StepDeciders {...edit} stepKey={item.step} only={{ point: item.id }} />
            {rolesHint}
            <StepPoints {...edit} stepKey={item.step} only={item.id} />
          </>,
        ];
      case 'exit':
        return [
          gateLabel(def, item.step),
          `Sortie · ${place}`,
          <>
            <p className="muted small">Ce qu’il faut pour passer à l’étape suivante. Les documents et les réunions obligatoires de l’étape y sont contrôlés aussi.</p>
            <StepExitDecider {...edit} index={index} />
            {rolesHint}
            <StepExit {...edit} index={index} />
          </>,
        ];
      case 'closure':
        return [
          gateLabel(def, null),
          `Clôture · ${END_TITLE}`,
          <>
            {last !== undefined && <StepDeciders {...edit} stepKey={last} only="closure" />}
            {rolesHint}
            <ProjectClosure {...edit} />
          </>,
        ];
      case 'end':
        return [
          END_TITLE,
          'Ce qui est attendu avant de clore le projet',
          <>
            <StepDeliverables {...edit} stepKey={null} onSave={onSave} />
            <StepMeetings {...edit} stepKey={null} withAttendanceOption={false} />
            <p>
              <Button size="sm" onClick={() => onPick({ kind: 'closure' })}>
                Régler la clôture
              </Button>
            </p>
          </>,
        ];
      case 'workflow':
        return [
          def.workflows[item.index] ? `Statuts : ${statutsSansPrefixe(def.workflows[item.index]!.label)}` : 'Statuts',
          'Le parcours d’un élément, du début à la fin',
          <>
            <div className="tab-panel">
              <WorkflowsEditor {...edit} selected={item.index} onSelect={(i) => onPick({ kind: 'workflow', index: i })} />
            </div>
          </>,
        ];
      case 'rules':
        return ['Règles « Si… alors… »', 'Ce qui devient obligatoire, facultatif, ajouté ou retiré selon le projet', <><RulesEditor {...edit} /></>];
      case 'roles':
        return ['Rôles de projet', 'Qui pilote, qui décide, qui valide', <><ProjectRolesEditor {...edit} /></>];
    }
  })();
  const isStepPart = step !== undefined && item.kind !== 'workflow';

  return (
    <section
      className="studio-step-panel studio-element-panel"
      aria-label={heading || where}
      ref={root}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.stopPropagation();
        onEscape();
      }}
    >
      <p className="muted small studio-element-where">{where}</p>
      <h2 tabIndex={-1} ref={title}>
        {heading || '(sans nom)'}
      </h2>
      {body}
      {isStepPart && (
        <p>
          <Button size="sm" onClick={() => onPick({ kind: 'step', key: step.key })}>
            Voir toute l’étape
          </Button>
        </p>
      )}
      {canDuplicate(item) && (
        <p>
          <Button
            size="sm"
            onClick={() => {
              const r = duplicateElement(def, item);
              if ('refused' in r) return void toast.error(r.refused);
              onChange(r.def);
              onPick(r.item);
            }}
          >
            Dupliquer
          </Button>
        </p>
      )}
    </section>
  );
}
